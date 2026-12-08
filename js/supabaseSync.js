/**
 * 零依賴 Supabase Auth + PostgREST + Realtime WebSocket 跨裝置雙向同步引擎（資安強化版）
 * - 嚴格驗證 Supabase HTTPS 官方網域，變更主機時自動清除舊權杖防止憑證外洩
 * - 登出時立即清除待同步定時器與 WebSocket 連線，杜絕登出後競態請求
 * - 遠端資料與 Realtime 事件皆強制檢查 user_id 歸屬並消毒所有欄位（防 CSS／格式注入）
 */
import { DEFAULT_CLOUD_CONFIG } from './config.js';
import { DEFAULT_SEED_TIMESTAMP, STORAGE_KEYS } from './constants.js';
import { mergeRemoteRecord, saveState } from './storage.js';
import {
  isValidUuid,
  safeJsonParse,
  sanitizeAmount,
  sanitizeDateStr,
  sanitizeHexColor,
  sanitizeSafeId,
  sanitizeText,
  validateSupabaseUrl,
} from './utils.js';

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
      id: sanitizeSafeId(item.id, 'cat'),
      user_id: userId,
      type: item.type === 'income' ? 'income' : 'expense',
      name: sanitizeText(item.name, 40),
      icon: sanitizeText(item.icon || '🏷️', 8),
      color: sanitizeHexColor(item.color),
      subitems: Array.isArray(item.subitems)
        ? item.subitems.slice(0, 100).map((s) => sanitizeText(s, 40))
        : [],
      sort_order: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : 0,
      updated_at: item.updatedAt,
      deleted_at: item.deletedAt || null,
    };
  }
  if (entity === 'paymentMethods') {
    return {
      id: sanitizeSafeId(item.id, 'pm'),
      user_id: userId,
      name: sanitizeText(item.name, 40),
      icon: sanitizeText(item.icon || '💳', 8),
      is_credit_card: Boolean(item.isCreditCard),
      sort_order: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : 0,
      updated_at: item.updatedAt,
      deleted_at: item.deletedAt || null,
    };
  }
  if (entity === 'transactions') {
    return {
      id: sanitizeSafeId(item.id, 'tx'),
      user_id: userId,
      type: item.type === 'income' ? 'income' : 'expense',
      date: sanitizeDateStr(item.date),
      amount: sanitizeAmount(item.amount),
      category_id: sanitizeSafeId(item.categoryId, 'cat'),
      payment_method_id: sanitizeSafeId(item.paymentMethodId, 'pm'),
      subitem: sanitizeText(item.subitem || '', 80),
      note: sanitizeText(item.note || '', 500),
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
      id: sanitizeSafeId(item.id, 'rec'),
      user_id: userId,
      name: sanitizeText(item.name, 60),
      cycle: ['monthly', 'semiannual', 'yearly'].includes(item.cycle) ? item.cycle : 'monthly',
      amount: sanitizeAmount(item.amount),
      category_id: sanitizeSafeId(item.categoryId, 'cat'),
      payment_method_id: sanitizeSafeId(item.paymentMethodId, 'pm'),
      subitem: sanitizeText(item.subitem || '', 80),
      start_date: sanitizeDateStr(item.startDate),
      note: sanitizeText(item.note || '', 500),
      sort_order: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : 0,
      updated_at: item.updatedAt,
      deleted_at: item.deletedAt || null,
    };
  }
  if (entity === 'settings') {
    return {
      user_id: userId,
      monthly_budget: sanitizeAmount(item.monthlyBudget),
      updated_at: item.updatedAt,
    };
  }
  return null;
}

/** 將 Supabase 資料列轉回本機 camelCase 物件（並全面消毒外部欄位） */
function fromRemoteRow(entity, row) {
  if (!row || typeof row !== 'object') return null;
  if (entity === 'categories') {
    return {
      id: sanitizeSafeId(row.id, 'cat'),
      type: row.type === 'income' ? 'income' : 'expense',
      name: sanitizeText(row.name || '未命名分類', 40),
      icon: sanitizeText(row.icon || '🏷️', 8),
      color: sanitizeHexColor(row.color),
      subitems: Array.isArray(row.subitems)
        ? row.subitems.slice(0, 100).map((s) => sanitizeText(s, 40)).filter(Boolean)
        : [],
      sortOrder: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at || null,
    };
  }
  if (entity === 'paymentMethods') {
    return {
      id: sanitizeSafeId(row.id, 'pm'),
      name: sanitizeText(row.name || '未命名支付', 40),
      icon: sanitizeText(row.icon || '💳', 8),
      isCreditCard: Boolean(row.is_credit_card),
      sortOrder: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at || null,
    };
  }
  if (entity === 'transactions') {
    return {
      id: sanitizeSafeId(row.id, 'tx'),
      type: row.type === 'income' ? 'income' : 'expense',
      date: sanitizeDateStr(row.date),
      amount: sanitizeAmount(row.amount),
      categoryId: sanitizeSafeId(row.category_id, 'cat'),
      paymentMethodId: sanitizeSafeId(row.payment_method_id, 'pm'),
      subitem: sanitizeText(row.subitem || '', 80),
      note: sanitizeText(row.note || '', 500),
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
      id: sanitizeSafeId(row.id, 'rec'),
      name: sanitizeText(row.name || '固定支出', 60),
      cycle: ['monthly', 'semiannual', 'yearly'].includes(row.cycle) ? row.cycle : 'monthly',
      amount: sanitizeAmount(row.amount),
      categoryId: sanitizeSafeId(row.category_id, 'cat'),
      paymentMethodId: sanitizeSafeId(row.payment_method_id, 'pm'),
      subitem: sanitizeText(row.subitem || '', 80),
      startDate: sanitizeDateStr(row.start_date),
      note: sanitizeText(row.note || '', 500),
      sortOrder: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at || null,
    };
  }
  if (entity === 'settings') {
    return {
      monthlyBudget: sanitizeAmount(row.monthly_budget),
      updatedAt: row.updated_at,
    };
  }
  return null;
}

/** 根據 HTTP 狀態碼回傳不暴露後端內部架構的友善錯誤訊息 */
function formatSafeHttpError(actionLabel, status) {
  if (status === 401) return `${actionLabel}失敗：登入憑證無效或已過期，請重新登入`;
  if (status === 403) return `${actionLabel}失敗：存取權限不足（請確認資料庫 RLS 與 GRANT 權限）`;
  if (status === 404) return `${actionLabel}失敗：找不到目標資料表（請確認已執行 schema.sql）`;
  if (status === 429) return `${actionLabel}失敗：連線請求過於頻繁，請稍後再試`;
  return `${actionLabel}失敗（HTTP ${status}），請稍後重試`;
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

  /** 載入 Supabase 連線設定並驗證安全網址格式 */
  loadConfig() {
    const defaultCheck = validateSupabaseUrl(DEFAULT_CLOUD_CONFIG.supabaseUrl || '');
    const defaultUrl = defaultCheck.valid ? defaultCheck.url : '';

    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SYNC_CONFIG);
      if (raw) {
        const parsed = safeJsonParse(raw);
        const check = validateSupabaseUrl(parsed?.supabaseUrl || defaultUrl);
        return {
          supabaseUrl: check.valid ? check.url : defaultUrl,
          supabaseAnonKey: String(parsed?.supabaseAnonKey || DEFAULT_CLOUD_CONFIG.supabaseAnonKey || '').trim(),
          autoSync: parsed?.autoSync !== false,
        };
      }
    } catch (_) {
      // 忽略損毀設定，退回預設
    }
    return {
      supabaseUrl: defaultUrl,
      supabaseAnonKey: String(DEFAULT_CLOUD_CONFIG.supabaseAnonKey || '').trim(),
      autoSync: true,
    };
  }

  /** 儲存連線設定；若更換 Supabase 主機網址則自動清除舊 Session 避免權杖外洩 */
  saveConfig(nextConfig) {
    const urlCheck = validateSupabaseUrl(nextConfig.supabaseUrl || '');
    if (!urlCheck.valid) {
      throw new Error(urlCheck.error);
    }

    const prevUrl = this.config.supabaseUrl;
    const nextUrl = urlCheck.url;

    this.config = {
      supabaseUrl: nextUrl,
      supabaseAnonKey: String(nextConfig.supabaseAnonKey || '').trim(),
      autoSync: nextConfig.autoSync !== false,
    };
    localStorage.setItem(STORAGE_KEYS.SYNC_CONFIG, JSON.stringify(this.config));

    if (prevUrl && nextUrl !== prevUrl) {
      this.cancelPendingPush();
      this.disconnectRealtime();
      this.saveSession(null);
      this.setStatus('local');
    } else {
      this.emitStatus();
    }
  }

  loadSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      if (!raw) return null;
      const parsed = safeJsonParse(raw);
      if (!parsed?.access_token || !isValidUuid(parsed?.user?.id)) return null;
      return parsed;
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
    const check = validateSupabaseUrl(this.config.supabaseUrl);
    return Boolean(check.valid && check.url && this.config.supabaseAnonKey);
  }

  isAuthenticated() {
    return Boolean(
      this.isConfigured() &&
        this.session?.access_token &&
        isValidUuid(this.session?.user?.id)
    );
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

  cancelPendingPush() {
    if (this.pushDebounceTimer) {
      clearTimeout(this.pushDebounceTimer);
      this.pushDebounceTimer = null;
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) {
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
      throw new Error('請先填寫並儲存有效的 Supabase Project URL 與 Anon Key');
    }
    const res = await fetch(`${this.config.supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: this.config.supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token || !isValidUuid(data.user?.id)) {
      throw new Error(data.error_description || data.msg || '登入失敗，請檢查帳號密碼');
    }
    this.saveSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user,
    });

    await this.syncAll({ fullPush: true });
    this.connectRealtime();
  }

  /** 註冊新帳號 */
  async signUp(email, password) {
    if (!this.isConfigured()) {
      throw new Error('請先填寫並儲存有效的 Supabase Project URL 與 Anon Key');
    }
    const res = await fetch(`${this.config.supabaseUrl}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        apikey: this.config.supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error_description || data.msg || '註冊失敗，請確認信箱格式與密碼強度');
    }
    if (data.access_token && isValidUuid(data.user?.id)) {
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

  /** 登出、取消待推送佇列定時器並關閉 Realtime 連線 */
  async signOut() {
    this.cancelPendingPush();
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
    this.cancelPendingPush();
    this.pushDebounceTimer = setTimeout(() => {
      this.pushDebounceTimer = null;
      this.pushPending().catch((err) => {
        this.setStatus('error', err.message || '自動同步失敗');
      });
    }, 600);
  }

  /** 僅推送待同步佇列（版本化 Outbox：若傳輸期間使用者又編輯了同一項目，保留該筆並立即續傳） */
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
    let hasNewerEditsDuringFlight = false;
    try {
      await this.ensureValidToken();
      if (!this.isAuthenticated()) return;
      const userId = this.session.user.id;
      const opsToProcess = [...state.pendingOps];
      // 記錄每筆送出當時的版本時間戳，防止傳輸中再次修改被誤刪出佇列
      const uploadedVersions = new Map();

      const grouped = new Map();
      for (const op of opsToProcess) {
        if (!TABLE_MAP[op.entity]) continue;
        if (!grouped.has(op.entity)) grouped.set(op.entity, []);
        if (op.entity === 'settings') {
          const row = toRemoteRow('settings', state.settings, userId);
          grouped.get(op.entity).push(row);
          uploadedVersions.set(`settings::user_settings`, new Date(state.settings?.updatedAt || 0).getTime());
        } else {
          const item = (state[op.entity] || []).find((x) => x.id === op.id);
          if (item) {
            grouped.get(op.entity).push(toRemoteRow(op.entity, item, userId));
            uploadedVersions.set(`${op.entity}::${op.id}`, new Date(item.updatedAt || 0).getTime());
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
          throw new Error(formatSafeHttpError('雲端上傳同步', res.status));
        }
      }

      // 僅清除「上傳後本機未再變更」的項目；若上傳途中又有新編輯則保留繼續同步
      state.pendingOps = state.pendingOps.filter((op) => {
        const key = op.entity === 'settings' ? 'settings::user_settings' : `${op.entity}::${op.id}`;
        if (!uploadedVersions.has(key)) {
          // 該項目不在這次送出清單內（可能是傳輸期間新增的待同步項目）
          return true;
        }
        const uploadedMs = uploadedVersions.get(key);
        const currentIso =
          op.entity === 'settings'
            ? state.settings?.updatedAt
            : (state[op.entity] || []).find((x) => x.id === op.id)?.updatedAt;
        const currentMs = new Date(currentIso || 0).getTime();
        if (currentMs > uploadedMs) {
          hasNewerEditsDuringFlight = true;
          return true;
        }
        return false;
      });
      state.lastSyncedAt = new Date().toISOString();
      saveState(state);
      this.setStatus(state.pendingOps.length > 0 ? 'syncing' : 'synced');
    } catch (err) {
      this.setStatus('error', err.message || '雲端上傳失敗');
      throw err;
    } finally {
      this.isSyncing = false;
      if (hasNewerEditsDuringFlight && this.isAuthenticated() && navigator.onLine) {
        this.schedulePush();
      }
    }
  }

  /** 完整雙向同步：先拉取雲端合併（保留雙方最新修改，絕不以新裝置預設值反蓋雲端自訂項目），再推送本機較新資料 */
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
    const seedMs = new Date(DEFAULT_SEED_TIMESTAMP).getTime();
    try {
      await this.ensureValidToken();
      if (!this.isAuthenticated()) return;
      const state = this.getState();
      const userId = this.session.user.id;
      let changedFromRemote = false;

      for (const [entity, table] of Object.entries(TABLE_MAP)) {
        const res = await fetch(
          `${this.config.supabaseUrl}/rest/v1/${table}?user_id=eq.${encodeURIComponent(userId)}&select=*`,
          { headers: this.authHeaders() }
        );
        if (!res.ok) {
          throw new Error(formatSafeHttpError('讀取雲端帳本', res.status));
        }
        const remoteRows = await res.json();
        const remoteMap = new Map();
        for (const row of remoteRows) {
          // 防禦性驗證：僅接受屬於目前登入使用者的資料列
          if (row?.user_id && row.user_id !== userId) continue;
          const converted = fromRemoteRow(entity, row);
          if (!converted) continue;
          const key = entity === 'settings' ? 'user_settings' : converted.id;
          remoteMap.set(key, converted);
          if (mergeRemoteRecord(state, entity, converted)) {
            changedFromRemote = true;
          }
        }

        // 僅推送「本機確有更新」或「雲端尚無該實體資料」的項目；絕不拿未編輯的預設種子覆蓋雲端
        if (entity === 'settings') {
          const remoteSetting = remoteMap.get('user_settings');
          const localTime = new Date(state.settings.updatedAt || 0).getTime();
          const remoteTime = new Date(remoteSetting?.updatedAt || 0).getTime();
          const shouldPush =
            (!remoteSetting && (localTime > seedMs || fullPush)) ||
            (remoteSetting && localTime > remoteTime);
          if (shouldPush) {
            if (!state.pendingOps.some((op) => op.entity === 'settings')) {
              state.pendingOps.push({ entity: 'settings', id: 'user_settings' });
            }
          }
        } else {
          const cloudHasAnyRows = remoteMap.size > 0;
          for (const localItem of state[entity]) {
            const remoteItem = remoteMap.get(localItem.id);
            const localTime = new Date(localItem.updatedAt || 0).getTime();
            const remoteTime = new Date(remoteItem?.updatedAt || 0).getTime();
            const isUntouchedSeed = localTime <= seedMs;

            // 若雲端已經有資料，未修改過的本機預設種子不應該再被推上去干擾雲端
            if (isUntouchedSeed && cloudHasAnyRows) {
              continue;
            }

            const shouldPush =
              (!remoteItem && (!isUntouchedSeed || !cloudHasAnyRows)) ||
              (remoteItem && localTime > remoteTime);

            if (shouldPush) {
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

  /** 建立 Supabase Realtime WebSocket 訂閱（強制加密 wss:// 與使用者歸屬比對） */
  connectRealtime() {
    if (!this.isAuthenticated() || !navigator.onLine) return;
    this.disconnectRealtime();

    const wsBase = this.config.supabaseUrl.replace(/^https:\/\//, 'wss://');
    if (!wsBase.startsWith('wss://')) return;
    const wsUrl = `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(this.config.supabaseAnonKey)}&vsn=1.0.0`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (!this.isAuthenticated()) {
          this.disconnectRealtime();
          return;
        }
        const userId = this.session.user.id;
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
          if (!this.isAuthenticated()) return;
          const msg = safeJsonParse(evt.data);
          if (msg?.event === 'postgres_changes' && msg.payload?.data) {
            const { table, record } = msg.payload.data;
            const entity = REVERSE_TABLE_MAP[table];
            if (!entity || !record) return;
            // 強制驗證事件歸屬使用者，防止異常推播污染本機資料
            if (record.user_id !== this.session.user.id) return;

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
