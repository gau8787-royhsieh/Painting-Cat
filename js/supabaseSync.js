/**
 * 零依賴 Supabase Auth + PostgREST + Realtime WebSocket 跨裝置雙向同步引擎
 * - 支援 Email/密碼登入與註冊
 * - 單筆紀錄層級（Upsert + updated_at LWW 衝突合併），避免多裝置互相覆蓋
 * - 離線佇列（Offline Outbox）：離線記帳與拖曳排序後，恢復連線自動推送
 * - Realtime 即時訂閱：手機編輯後網頁秒速同步，無需手動重新整理
 */
import { DEFAULT_CLOUD_CONFIG } from './config.js';
import { STORAGE_KEYS } from './constants.js';
import { mergeRemoteRecord, saveState } from './storage.js';

/** 本機實體名稱 <-> Supabase 資料表名稱對照 */
const TABLE_MAP = {
  categories: 'pc_categories',
  paymentMethods: 'pc_payment_methods',
  transactions: 'pc_transactions',
  recurringExpenses: 'pc_recurring_expenses',
  settings: 'pc_user_settings',
};

const REVERSE_TABLE_MAP = Object.fromEntries(
  Object.entries(TABLE_MAP).map(([k, v]) => [v, k])
);

/** 將本機物件轉成 Supabase snake_case 資料列 */
function toRemoteRow(entity, item, userId) {
  if (entity === 'categories') {
    return {
      id: item.id,
      user_id: userId,
      type: item.type,
      name: item.name,
      icon: item.icon,
      color: item.color,
      subitems: Array.isArray(item.subitems) ? item.subitems : [],
      sort_order: item.sortOrder ?? 0,
      updated_at: item.updatedAt,
      deleted_at: item.deletedAt || null,
    };
  }
  if (entity === 'paymentMethods') {
    return {
      id: item.id,
      user_id: userId,
      name: item.name,
      icon: item.icon,
      is_credit_card: Boolean(item.isCreditCard),
      sort_order: item.sortOrder ?? 0,
      updated_at: item.updatedAt,
      deleted_at: item.deletedAt || null,
    };
  }
  if (entity === 'transactions') {
    return {
      id: item.id,
      user_id: userId,
      type: item.type,
      date: item.date,
      amount: Number(item.amount) || 0,
      category_id: item.categoryId,
      payment_method_id: item.paymentMethodId,
      subitem: item.subitem || '',
      note: item.note || '',
      installment_group_id: item.installmentGroupId || null,
      installment_index: item.installmentIndex ?? null,
      installment_total: item.installmentTotal ?? null,
      recurring_id: item.recurringId || null,
      recurring_ym: item.recurringYm || null,
      updated_at: item.updatedAt,
      deleted_at: item.deletedAt || null,
    };
  }
  if (entity === 'recurringExpenses') {
    return {
      id: item.id,
      user_id: userId,
      name: item.name,
      cycle: item.cycle,
      amount: Number(item.amount) || 0,
      category_id: item.categoryId,
      payment_method_id: item.paymentMethodId,
      subitem: item.subitem || '',
      start_date: item.startDate,
      note: item.note || '',
      sort_order: item.sortOrder ?? 0,
      updated_at: item.updatedAt,
      deleted_at: item.deletedAt || null,
    };
  }
  if (entity === 'settings') {
    return {
      user_id: userId,
      monthly_budget: Number(item.monthlyBudget) || 0,
      updated_at: item.updatedAt,
    };
  }
  return null;
}

/** 將 Supabase 資料列轉回本機 camelCase 物件 */
function fromRemoteRow(entity, row) {
  if (entity === 'categories') {
    return {
      id: row.id,
      type: row.type,
      name: row.name,
      icon: row.icon || '🏷️',
      color: row.color || '#F2B46D',
      subitems: Array.isArray(row.subitems) ? row.subitems : [],
      sortOrder: Number(row.sort_order) || 0,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at || null,
    };
  }
  if (entity === 'paymentMethods') {
    return {
      id: row.id,
      name: row.name,
      icon: row.icon || '💳',
      isCreditCard: Boolean(row.is_credit_card),
      sortOrder: Number(row.sort_order) || 0,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at || null,
    };
  }
  if (entity === 'transactions') {
    return {
      id: row.id,
      type: row.type,
      date: row.date,
      amount: Number(row.amount) || 0,
      categoryId: row.category_id,
      paymentMethodId: row.payment_method_id,
      subitem: row.subitem || '',
      note: row.note || '',
      installmentGroupId: row.installment_group_id || null,
      installmentIndex: row.installment_index ?? null,
      installmentTotal: row.installment_total ?? null,
      recurringId: row.recurring_id || null,
      recurringYm: row.recurring_ym || null,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at || null,
    };
  }
  if (entity === 'recurringExpenses') {
    return {
      id: row.id,
      name: row.name,
      cycle: row.cycle,
      amount: Number(row.amount) || 0,
      categoryId: row.category_id,
      paymentMethodId: row.payment_method_id,
      subitem: row.subitem || '',
      startDate: row.start_date,
      note: row.note || '',
      sortOrder: Number(row.sort_order) || 0,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at || null,
    };
  }
  if (entity === 'settings') {
    return {
      monthlyBudget: Number(row.monthly_budget) || 0,
      updatedAt: row.updated_at,
    };
  }
  return null;
}

export class CloudSyncManager {
  constructor({ getState, onStateUpdated, onStatusChange }) {
    this.getState = getState;
    this.onStateUpdated = onStateUpdated;
    this.onStatusChange = onStatusChange;

    this.config = this.loadConfig();
    this.session = this.loadSession();
    this.status = 'local'; // 'local' | 'syncing' | 'synced' | 'offline' | 'error'
    this.lastError = '';

    this.ws = null;
    this.heartbeatTimer = null;
    this.reconnectTimer = null;
    this.pushDebounceTimer = null;
    this.refCounter = 1;
    this.isSyncing = false;

    // 監聽瀏覽器恢復連線事件，自動補傳離線佇列
    window.addEventListener('online', () => {
      if (this.isAuthenticated()) {
        this.syncAll({ silent: true });
        this.connectRealtime();
      }
    });
    window.addEventListener('offline', () => {
      if (this.isAuthenticated()) {
        this.setStatus('offline');
      }
    });
  }

  /** 載入 Supabase 連線設定（優先使用本機手動設定，次之使用 config.js 預設） */
  loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SYNC_CONFIG);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          supabaseUrl: (parsed.supabaseUrl || DEFAULT_CLOUD_CONFIG.supabaseUrl || '').replace(/\/+$/, ''),
          supabaseAnonKey: parsed.supabaseAnonKey || DEFAULT_CLOUD_CONFIG.supabaseAnonKey || '',
          autoSync: parsed.autoSync !== false,
        };
      }
    } catch (_) {
      // 忽略格式錯誤
    }
    return {
      supabaseUrl: (DEFAULT_CLOUD_CONFIG.supabaseUrl || '').replace(/\/+$/, ''),
      supabaseAnonKey: DEFAULT_CLOUD_CONFIG.supabaseAnonKey || '',
      autoSync: true,
    };
  }

  saveConfig(nextConfig) {
    this.config = {
      supabaseUrl: (nextConfig.supabaseUrl || '').trim().replace(/\/+$/, ''),
      supabaseAnonKey: (nextConfig.supabaseAnonKey || '').trim(),
      autoSync: nextConfig.autoSync !== false,
    };
    localStorage.setItem(STORAGE_KEYS.SYNC_CONFIG, JSON.stringify(this.config));
    this.emitStatus();
  }

  loadSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  saveSession(session) {
    this.session = session;
    if (session) {
      localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(session));
    } else {
      localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
    }
    this.emitStatus();
  }

  isConfigured() {
    return Boolean(this.config.supabaseUrl && this.config.supabaseAnonKey);
  }

  isAuthenticated() {
    return Boolean(this.isConfigured() && this.session?.access_token && this.session?.user?.id);
  }

  getUserEmail() {
    return this.session?.user?.email || '';
  }

  setStatus(status, errorMessage = '') {
    this.status = status;
    this.lastError = errorMessage;
    this.emitStatus();
  }

  emitStatus() {
    if (this.onStatusChange) {
      this.onStatusChange({
        status: this.status,
        error: this.lastError,
        isConfigured: this.isConfigured(),
        isAuthenticated: this.isAuthenticated(),
        email: this.getUserEmail(),
        pendingCount: this.getState().pendingOps.length,
        lastSyncedAt: this.getState().lastSyncedAt,
      });
    }
  }

  /** 啟動時自動還原登入與即時連線 */
  async init() {
    if (!this.isAuthenticated()) {
      this.setStatus('local');
      return;
    }
    if (!navigator.onLine) {
      this.setStatus('offline');
      return;
    }
    try {
      await this.ensureValidToken();
      await this.syncAll({ silent: true });
      this.connectRealtime();
    } catch (err) {
      this.setStatus('error', err.message || '自動連線失敗');
    }
  }

  /** 檢查 Access Token 是否即將過期，若過期則自動以 Refresh Token 更新 */
  async ensureValidToken() {
    if (!this.session?.expires_at || !this.session?.refresh_token) return;
    const nowSec = Math.floor(Date.now() / 1000);
    if (this.session.expires_at - nowSec > 90) return;

    const res = await fetch(`${this.config.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: this.config.supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: this.session.refresh_token }),
    });
    const data = await res.json();
    if (!res.ok) {
      this.saveSession(null);
      throw new Error('登入憑證已過期，請重新登入');
    }
    this.saveSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user || this.session.user,
    });
  }

  /** 使用 Email 與密碼登入 Supabase */
  async signIn(email, password) {
    if (!this.isConfigured()) {
      throw new Error('請先填寫並儲存 Supabase Project URL 與 Anon Key');
    }
    const res = await fetch(`${this.config.supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: this.config.supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error_description || data.msg || '登入失敗，請檢查帳號密碼');
    }
    this.saveSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user,
    });

    // 初次登入時，將本機現有資料全部排入合併上傳，並從雲端拉回合併
    await this.syncAll({ fullPush: true });
    this.connectRealtime();
  }

  /** 註冊新帳號 */
  async signUp(email, password) {
    if (!this.isConfigured()) {
      throw new Error('請先填寫並儲存 Supabase Project URL 與 Anon Key');
    }
    const res = await fetch(`${this.config.supabaseUrl}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        apikey: this.config.supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error_description || data.msg || '註冊失敗');
    }
    if (data.access_token && data.user) {
      this.saveSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
        user: data.user,
      });
      await this.syncAll({ fullPush: true });
      this.connectRealtime();
      return { needsEmailConfirm: false };
    }
    return { needsEmailConfirm: true };
  }

  /** 登出並關閉 Realtime 連線 */
  async signOut() {
    this.disconnectRealtime();
    if (this.isAuthenticated() && navigator.onLine) {
      try {
        await fetch(`${this.config.supabaseUrl}/auth/v1/logout`, {
          method: 'POST',
          headers: this.authHeaders(),
        });
      } catch (_) {
        // 即使網路失敗仍清除本機登入態
      }
    }
    this.saveSession(null);
    this.setStatus('local');
  }

  authHeaders(extra = {}) {
    return {
      apikey: this.config.supabaseAnonKey,
      Authorization: `Bearer ${this.session.access_token}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  /** 資料異動後節流自動推送（預設延遲 600ms 合併多次連續拖曳） */
  schedulePush() {
    this.emitStatus();
    if (!this.isAuthenticated() || !this.config.autoSync) return;
    if (!navigator.onLine) {
      this.setStatus('offline');
      return;
    }
    if (this.pushDebounceTimer) clearTimeout(this.pushDebounceTimer);
    this.pushDebounceTimer = setTimeout(() => {
      this.pushPending().catch((err) => {
        this.setStatus('error', err.message || '自動同步失敗');
      });
    }, 600);
  }

  /** 僅推送待同步佇列（pendingOps） */
  async pushPending() {
    if (!this.isAuthenticated() || this.isSyncing) return;
    if (!navigator.onLine) {
      this.setStatus('offline');
      return;
    }
    const state = this.getState();
    if (state.pendingOps.length === 0) {
      this.setStatus('synced');
      return;
    }

    this.isSyncing = true;
    this.setStatus('syncing');
    try {
      await this.ensureValidToken();
      const userId = this.session.user.id;
      const opsToProcess = [...state.pendingOps];

      // 依資料表分組批次 upsert
      const grouped = new Map();
      for (const op of opsToProcess) {
        if (!grouped.has(op.entity)) grouped.set(op.entity, []);
        if (op.entity === 'settings') {
          grouped.get(op.entity).push(toRemoteRow('settings', state.settings, userId));
        } else {
          const item = (state[op.entity] || []).find((x) => x.id === op.id);
          if (item) {
            grouped.get(op.entity).push(toRemoteRow(op.entity, item, userId));
          }
        }
      }

      for (const [entity, rows] of grouped.entries()) {
        if (!rows.length) continue;
        const table = TABLE_MAP[entity];
        const conflictCols = entity === 'settings' ? 'user_id' : 'user_id,id';
        const res = await fetch(
          `${this.config.supabaseUrl}/rest/v1/${table}?on_conflict=${conflictCols}`,
          {
            method: 'POST',
            headers: this.authHeaders({
              Prefer: 'resolution=merge-duplicates,return=minimal',
            }),
            body: JSON.stringify(rows),
          }
        );
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`同步 ${table} 失敗：${text.slice(0, 120)}`);
        }
      }

      // 清除已成功推送的項目
      state.pendingOps = state.pendingOps.filter(
        (op) => !opsToProcess.some((done) => done.entity === op.entity && done.id === op.id)
      );
      state.lastSyncedAt = new Date().toISOString();
      saveState(state);
      this.setStatus('synced');
    } catch (err) {
      this.setStatus('error', err.message || '雲端上傳失敗');
      throw err;
    } finally {
      this.isSyncing = false;
    }
  }

  /** 完整雙向同步：先拉取雲端合併（保留雙方最新修改），再推送本機待上傳／較新資料 */
  async syncAll({ fullPush = false, silent = false } = {}) {
    if (!this.isAuthenticated()) {
      if (!silent) throw new Error('尚未登入雲端帳號');
      return;
    }
    if (!navigator.onLine) {
      this.setStatus('offline');
      if (!silent) throw new Error('目前處於離線狀態，待連線後會自動同步');
      return;
    }
    if (this.isSyncing) return;

    this.isSyncing = true;
    this.setStatus('syncing');
    try {
      await this.ensureValidToken();
      const state = this.getState();
      const userId = this.session.user.id;
      let changedFromRemote = false;

      // 1. 拉取所有資料表並以 LWW 合併
      for (const [entity, table] of Object.entries(TABLE_MAP)) {
        const res = await fetch(
          `${this.config.supabaseUrl}/rest/v1/${table}?user_id=eq.${encodeURIComponent(userId)}&select=*`,
          { headers: this.authHeaders() }
        );
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`讀取雲端資料表 ${table} 失敗（請確認已執行 schema.sql）：${text.slice(0, 120)}`);
        }
        const remoteRows = await res.json();
        const remoteMap = new Map();
        for (const row of remoteRows) {
          const converted = fromRemoteRow(entity, row);
          if (!converted) continue;
          const key = entity === 'settings' ? 'user_settings' : converted.id;
          remoteMap.set(key, converted);
          if (mergeRemoteRecord(state, entity, converted)) {
            changedFromRemote = true;
          }
        }

        // 若本機紀錄比雲端新、或雲端尚未擁有，排入推送
        if (entity === 'settings') {
          const remoteSetting = remoteMap.get('user_settings');
          const localTime = new Date(state.settings.updatedAt || 0).getTime();
          const remoteTime = new Date(remoteSetting?.updatedAt || 0).getTime();
          if (fullPush || !remoteSetting || localTime > remoteTime) {
            if (!state.pendingOps.some((op) => op.entity === 'settings')) {
              state.pendingOps.push({ entity: 'settings', id: 'user_settings' });
            }
          }
        } else {
          for (const localItem of state[entity]) {
            const remoteItem = remoteMap.get(localItem.id);
            const localTime = new Date(localItem.updatedAt || 0).getTime();
            const remoteTime = new Date(remoteItem?.updatedAt || 0).getTime();
            if (fullPush || !remoteItem || localTime > remoteTime) {
              if (!state.pendingOps.some((op) => op.entity === entity && op.id === localItem.id)) {
                state.pendingOps.push({ entity, id: localItem.id });
              }
            }
          }
        }
      }

      saveState(state);
      if (changedFromRemote && this.onStateUpdated) {
        this.onStateUpdated();
      }

      // 釋放鎖以執行 pushPending
      this.isSyncing = false;
      await this.pushPending();

      state.lastSyncedAt = new Date().toISOString();
      saveState(state);
      this.setStatus('synced');
    } catch (err) {
      this.isSyncing = false;
      this.setStatus('error', err.message || '雙向同步失敗');
      if (!silent) throw err;
    }
  }

  /** 建立 Supabase Realtime WebSocket 訂閱（多裝置秒級更新） */
  connectRealtime() {
    if (!this.isAuthenticated() || !navigator.onLine) return;
    this.disconnectRealtime();

    const wsBase = this.config.supabaseUrl.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://');
    const wsUrl = `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(this.config.supabaseAnonKey)}&vsn=1.0.0`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        const userId = this.session.user.id;
        // 訂閱所有 5 張資料表的 INSERT / UPDATE / DELETE
        const postgresChanges = Object.values(TABLE_MAP).map((table) => ({
          event: '*',
          schema: 'public',
          table,
          filter: `user_id=eq.${userId}`,
        }));

        ws.send(
          JSON.stringify({
            topic: `realtime:public:user_${userId}`,
            event: 'phx_join',
            payload: {
              config: {
                broadcast: { self: false },
                presence: { key: '' },
                postgres_changes: postgresChanges,
              },
              access_token: this.session.access_token,
            },
            ref: String(this.refCounter++),
          })
        );

        // 每 25 秒發送心跳維持連線
        this.heartbeatTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                topic: 'phoenix',
                event: 'heartbeat',
                payload: {},
                ref: String(this.refCounter++),
              })
            );
          }
        }, 25000);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.event === 'postgres_changes' && msg.payload?.data) {
            const { table, record } = msg.payload.data;
            const entity = REVERSE_TABLE_MAP[table];
            if (!entity || !record) return;
            const converted = fromRemoteRow(entity, record);
            if (!converted) return;

            const state = this.getState();
            if (mergeRemoteRecord(state, entity, converted)) {
              state.lastSyncedAt = new Date().toISOString();
              saveState(state);
              if (this.onStateUpdated) this.onStateUpdated();
              this.setStatus('synced');
            }
          }
        } catch (_) {
          // 忽略非資料事件
        }
      };

      ws.onclose = () => {
        if (this.heartbeatTimer) {
          clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
        // 若仍在登入狀態且有網路，5 秒後自動重連
        if (this.isAuthenticated() && navigator.onLine) {
          this.reconnectTimer = setTimeout(() => this.connectRealtime(), 5000);
        }
      };

      ws.onerror = () => {
        // 交由 onclose 處理重連
      };
    } catch (err) {
      console.warn('Realtime WebSocket 連線初始化失敗：', err);
    }
  }

  disconnectRealtime() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch (_) {
        // 忽略關閉例外
      }
      this.ws = null;
    }
  }
}
