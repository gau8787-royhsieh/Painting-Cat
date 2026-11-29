/**
 * 本機資料儲存、離線同步佇列（Outbox）、LWW 衝突合併與備份匯入／匯出模組
 */
import {
  APP_VERSION,
  STORAGE_KEYS,
  createDefaultCategories,
  createDefaultPaymentMethods,
} from './constants.js';
import { generateId, getTodayStr } from './utils.js';

/** 建立全新的初始狀態 */
export function createInitialState() {
  return {
    version: APP_VERSION,
    transactions: [],
    categories: createDefaultCategories(),
    paymentMethods: createDefaultPaymentMethods(),
    recurringExpenses: [],
    settings: {
      monthlyBudget: 0,
      updatedAt: new Date().toISOString(),
    },
    /** 待推送到雲端的變更佇列（格式：{ entity, id }） */
    pendingOps: [],
    lastSyncedAt: null,
  };
}

/** 載入本機資料，若結構缺漏則自動補齊預設值 */
export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.STATE);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : base.categories,
      paymentMethods:
        Array.isArray(parsed.paymentMethods) && parsed.paymentMethods.length > 0
          ? parsed.paymentMethods
          : base.paymentMethods,
      recurringExpenses: Array.isArray(parsed.recurringExpenses)
        ? parsed.recurringExpenses
        : [],
      settings: {
        ...base.settings,
        ...(parsed.settings || {}),
      },
      pendingOps: Array.isArray(parsed.pendingOps) ? parsed.pendingOps : [],
      lastSyncedAt: parsed.lastSyncedAt || null,
    };
  } catch (err) {
    console.warn('讀取本機資料失敗，已回復預設狀態：', err);
    return createInitialState();
  }
}

/** 將完整狀態存入 localStorage */
export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEYS.STATE, JSON.stringify(state));
  } catch (err) {
    console.error('寫入本機儲存失敗：', err);
  }
}

/** 標記單筆實體變更需同步至雲端（自動去重） */
export function queuePendingOp(state, entity, id) {
  const exists = state.pendingOps.some((op) => op.entity === entity && op.id === id);
  if (!exists) {
    state.pendingOps.push({ entity, id });
  }
}

/** 依實體名稱取得對應陣列並以 Last-Write-Wins（updatedAt）合併單筆遠端紀錄 */
export function mergeRemoteRecord(state, entity, remoteRecord) {
  if (entity === 'settings') {
    const localTime = new Date(state.settings?.updatedAt || 0).getTime();
    const remoteTime = new Date(remoteRecord.updatedAt || 0).getTime();
    if (remoteTime >= localTime) {
      state.settings = {
        monthlyBudget: Number(remoteRecord.monthlyBudget) || 0,
        updatedAt: remoteRecord.updatedAt,
      };
      return true;
    }
    return false;
  }

  const list = state[entity];
  if (!Array.isArray(list)) return false;

  const idx = list.findIndex((item) => item.id === remoteRecord.id);
  if (idx === -1) {
    list.push(remoteRecord);
    return true;
  }

  const localTime = new Date(list[idx].updatedAt || 0).getTime();
  const remoteTime = new Date(remoteRecord.updatedAt || 0).getTime();
  if (remoteTime >= localTime) {
    list[idx] = remoteRecord;
    return true;
  }
  return false;
}

/** 取得目前有效（未軟刪除）且依 sortOrder 排序的分類清單 */
export function getActiveCategories(state, type = null) {
  return state.categories
    .filter((c) => !c.deletedAt && (!type || c.type === type))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

/** 取得目前有效（未軟刪除）且依 sortOrder 排序的支付方式清單 */
export function getActivePaymentMethods(state) {
  return state.paymentMethods
    .filter((p) => !p.deletedAt)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

/** 取得目前有效（未軟刪除）的收支明細，預設依日期新到舊排序 */
export function getActiveTransactions(state) {
  return state.transactions
    .filter((t) => !t.deletedAt)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
}

/** 取得目前有效（未軟刪除）的固定支出清單 */
export function getActiveRecurring(state) {
  return state.recurringExpenses
    .filter((r) => !r.deletedAt)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

/** 匯出完整 JSON 備份字串 */
export function exportStateToJson(state) {
  const payload = {
    app: 'painting-cat-pro',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    transactions: getActiveTransactions(state),
    categories: getActiveCategories(state),
    paymentMethods: getActivePaymentMethods(state),
    recurringExpenses: getActiveRecurring(state),
    settings: state.settings,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * 匯入 JSON 備份檔
 * 同時相容：
 * 1. 本新版匯出的 JSON 格式
 * 2. 原版 Painting-Cat（sketchbook_ledger_YYYY-MM-DD.json）的備份格式
 */
export function parseImportedJson(rawText, currentState) {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('JSON 檔案格式不正確');
  }

  const now = new Date().toISOString();
  const next = createInitialState();

  // 1. 處理支付方式（若舊版無自訂支付方式，保留預設並補入舊資料出現過的支付名稱）
  const pmList = Array.isArray(parsed.paymentMethods) && parsed.paymentMethods.length > 0
    ? parsed.paymentMethods.map((p, idx) => ({
        id: p.id || generateId('pm'),
        name: String(p.name || '未命名支付'),
        icon: p.icon || (p.isCreditCard ? '💳' : '💵'),
        isCreditCard: Boolean(p.isCreditCard),
        sortOrder: typeof p.sortOrder === 'number' ? p.sortOrder : idx,
        updatedAt: now,
        deletedAt: null,
      }))
    : createDefaultPaymentMethods();
  next.paymentMethods = pmList;

  // 協助把舊版「現金／中信卡」中文名稱對應到 paymentMethodId
  const resolvePaymentId = (rawPm) => {
    if (!rawPm) return pmList[0]?.id || 'pm_cash';
    const byId = pmList.find((p) => p.id === rawPm);
    if (byId) return byId.id;
    const byName = pmList.find((p) => p.name === rawPm || `${p.icon} ${p.name}` === rawPm);
    if (byName) return byName.id;
    const newPm = {
      id: generateId('pm'),
      name: String(rawPm),
      icon: String(rawPm).includes('卡') ? '💳' : '💵',
      isCreditCard: String(rawPm).includes('卡'),
      sortOrder: pmList.length,
      updatedAt: now,
      deletedAt: null,
    };
    pmList.push(newPm);
    return newPm.id;
  };

  // 2. 處理分類（相容陣列格式或舊版 { expense: [...], income: [...] } 格式）
  const importedCats = [];
  if (Array.isArray(parsed.categories)) {
    parsed.categories.forEach((c, idx) => {
      importedCats.push({
        id: c.id || generateId('cat'),
        type: c.type === 'income' ? 'income' : 'expense',
        name: String(c.name || '未命名分類'),
        icon: c.icon || '🏷️',
        color: c.color || '#F2B46D',
        subitems: Array.isArray(c.subitems)
          ? c.subitems.map((s) => String(s)).filter(Boolean)
          : Array.isArray(c.items)
          ? c.items.map((s) => String(s)).filter(Boolean)
          : [],
        sortOrder: typeof c.sortOrder === 'number' ? c.sortOrder : idx,
        updatedAt: now,
        deletedAt: null,
      });
    });
  } else if (parsed.categories && typeof parsed.categories === 'object') {
    ['expense', 'income'].forEach((t) => {
      const arr = parsed.categories[t];
      if (Array.isArray(arr)) {
        arr.forEach((c, idx) => {
          importedCats.push({
            id: c.id || generateId('cat'),
            type: t,
            name: String(c.name || '未命名分類'),
            icon: c.icon || '🏷️',
            color: c.color || '#F2B46D',
            subitems: Array.isArray(c.subitems)
              ? c.subitems.map(String)
              : Array.isArray(c.items)
              ? c.items.map(String)
              : [],
            sortOrder: idx,
            updatedAt: now,
            deletedAt: null,
          });
        });
      }
    });
  }

  if (importedCats.length > 0) {
    next.categories = importedCats;
  }

  // 3. 處理收支紀錄（相容 transactions / records / entries）
  const rawTx =
    parsed.transactions || parsed.records || parsed.entries || [];
  if (Array.isArray(rawTx)) {
    next.transactions = rawTx.map((t) => ({
      id: t.id || generateId('tx'),
      type: t.type === 'income' ? 'income' : 'expense',
      date: t.date || getTodayStr(),
      amount: Math.max(0, Number(t.amount) || 0),
      categoryId: t.categoryId || t.category || next.categories[0]?.id || 'cat_food',
      paymentMethodId: resolvePaymentId(t.paymentMethodId || t.paymentMethod || t.payment),
      subitem: String(t.subitem || t.item || ''),
      note: String(t.note || t.memo || ''),
      installmentGroupId: t.installmentGroupId || null,
      installmentIndex: t.installmentIndex ?? null,
      installmentTotal: t.installmentTotal ?? null,
      recurringId: t.recurringId || null,
      recurringYm: t.recurringYm || null,
      updatedAt: now,
      deletedAt: null,
    }));
  }

  // 4. 處理固定支出（相容 recurringExpenses / recurring / fixedExpenses）
  const rawRec =
    parsed.recurringExpenses || parsed.recurring || parsed.fixedExpenses || [];
  if (Array.isArray(rawRec)) {
    next.recurringExpenses = rawRec.map((r, idx) => ({
      id: r.id || generateId('rec'),
      name: String(r.name || r.title || '固定支出'),
      cycle: ['monthly', 'semiannual', 'yearly'].includes(r.cycle)
        ? r.cycle
        : 'monthly',
      amount: Math.max(0, Number(r.amount) || 0),
      categoryId: r.categoryId || r.category || next.categories[0]?.id || 'cat_home',
      paymentMethodId: resolvePaymentId(r.paymentMethodId || r.paymentMethod || r.payment),
      subitem: String(r.subitem || r.item || ''),
      startDate: r.startDate || r.date || getTodayStr(),
      note: String(r.note || r.memo || ''),
      sortOrder: typeof r.sortOrder === 'number' ? r.sortOrder : idx,
      updatedAt: now,
      deletedAt: null,
    }));
  }

  // 5. 預算與設定
  next.settings = {
    monthlyBudget: Number(parsed.settings?.monthlyBudget) || 0,
    updatedAt: now,
  };

  // 將舊有存在但未出現在匯入中的資料標為軟刪除，或全部標記待同步以便推到雲端
  next.pendingOps = [];
  next.categories.forEach((c) => queuePendingOp(next, 'categories', c.id));
  next.paymentMethods.forEach((p) => queuePendingOp(next, 'paymentMethods', p.id));
  next.transactions.forEach((t) => queuePendingOp(next, 'transactions', t.id));
  next.recurringExpenses.forEach((r) => queuePendingOp(next, 'recurringExpenses', r.id));
  queuePendingOp(next, 'settings', 'user_settings');

  // 保留先前的 lastSyncedAt 供參考
  next.lastSyncedAt = currentState?.lastSyncedAt || null;

  return next;
}

/** 匯出收支明細為 UTF-8 BOM CSV（Excel 開啟不亂碼） */
export function exportTransactionsToCsv(state) {
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const pmMap = new Map(state.paymentMethods.map((p) => [p.id, p]));
  const header = ['日期', '類型', '分類', '細項', '支付方式', '金額', '分期資訊', '附註'];
  const csvEscape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const rows = getActiveTransactions(state).map((t) => {
    const cat = catMap.get(t.categoryId);
    const pm = pmMap.get(t.paymentMethodId);
    const inst =
      t.installmentTotal && t.installmentTotal > 1
        ? `第 ${t.installmentIndex}/${t.installmentTotal} 期`
        : '';
    return [
      t.date,
      t.type === 'income' ? '收入' : '支出',
      cat ? cat.name : t.categoryId,
      t.subitem,
      pm ? pm.name : t.paymentMethodId,
      t.type === 'income' ? t.amount : -t.amount,
      inst,
      t.note,
    ]
      .map(csvEscape)
      .join(',');
  });

  return '\uFEFF' + [header.map(csvEscape).join(','), ...rows].join('\n');
}
