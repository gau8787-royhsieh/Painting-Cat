/**
 * 本機資料儲存、離線同步佇列（Outbox）、LWW 衝突合併與安全備份匯入／匯出模組
 */
import {
  APP_VERSION,
  DEFAULT_SEED_TIMESTAMP,
  STORAGE_KEYS,
  createDefaultCategories,
  createDefaultPaymentMethods,
} from './constants.js';
import {
  generateId,
  getTodayStr,
  safeJsonParse,
  sanitizeAmount,
  sanitizeDateStr,
  sanitizeHexColor,
  sanitizeSafeId,
  sanitizeText,
} from './utils.js';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 匯入 JSON 上限 5 MB
const MAX_IMPORT_TX = 50000;
const MAX_IMPORT_META = 500;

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
      updatedAt: DEFAULT_SEED_TIMESTAMP,
    },
    /** 待推送到雲端的變更佇列（格式：{ entity, id }） */
    pendingOps: [],
    lastSyncedAt: null,
  };
}

/** 載入本機資料，若結構缺漏則自動補齊預設值（防原型鏈汙染且完全相容既有資料） */
export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.STATE);
    if (!raw) return createInitialState();
    const parsed = safeJsonParse(raw);
    if (!parsed || typeof parsed !== 'object') return createInitialState();
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories.map((c) => ({
              ...c,
              color: sanitizeHexColor(c?.color),
            }))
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

/** 依實體名稱取得對應陣列並以嚴格 Last-Write-Wins（remoteTime > localTime）合併單筆遠端紀錄 */
export function mergeRemoteRecord(state, entity, remoteRecord) {
  const seedMs = new Date(DEFAULT_SEED_TIMESTAMP).getTime();

  if (entity === 'settings') {
    const localTime = new Date(state.settings?.updatedAt || 0).getTime();
    const remoteTime = new Date(remoteRecord.updatedAt || 0).getTime();
    if (remoteTime > localTime) {
      state.settings = {
        monthlyBudget: sanitizeAmount(remoteRecord.monthlyBudget),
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

  const localItem = list[idx];
  const localTime = new Date(localItem.updatedAt || 0).getTime();
  const remoteTime = new Date(remoteRecord.updatedAt || 0).getTime();

  // 若遠端是未修改的預設種子而本機已有真實編輯，絕不覆蓋本機
  if (remoteTime <= seedMs && localTime > seedMs) {
    return false;
  }

  // 僅當遠端時間「嚴格大於」本機時間時才覆寫，避免同時間戳 Realtime 回聲蓋掉本機狀態
  if (remoteTime > localTime) {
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
 * 安全匯入 JSON 備份檔
 * - 限制檔案大小與筆數上限、防範原型鏈汙染、全面消毒 ID／色碼／日期／金額／字串
 * - 同時相容本新版與原版 Painting-Cat（sketchbook_ledger_YYYY-MM-DD.json）格式
 */
export function parseImportedJson(rawText, currentState) {
  if (typeof rawText !== 'string' || rawText.length > MAX_IMPORT_BYTES) {
    throw new Error('備份檔案過大（上限 5 MB）或格式異常');
  }
  const parsed = safeJsonParse(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JSON 檔案格式不正確');
  }

  const now = new Date().toISOString();
  const next = createInitialState();

  // 1. 處理支付方式
  const pmList =
    Array.isArray(parsed.paymentMethods) && parsed.paymentMethods.length > 0
      ? parsed.paymentMethods.slice(0, MAX_IMPORT_META).map((p, idx) => ({
          id: sanitizeSafeId(p?.id, 'pm'),
          name: sanitizeText(p?.name || '未命名支付', 40) || '未命名支付',
          icon: sanitizeText(p?.icon || (p?.isCreditCard ? '💳' : '💵'), 8) || '💳',
          isCreditCard: Boolean(p?.isCreditCard),
          sortOrder: Number.isFinite(Number(p?.sortOrder)) ? Number(p.sortOrder) : idx,
          updatedAt: now,
          deletedAt: null,
        }))
      : createDefaultPaymentMethods();
  next.paymentMethods = pmList;

  const resolvePaymentId = (rawPm) => {
    if (!rawPm) return pmList[0]?.id || 'pm_cash';
    const rawStr = sanitizeText(rawPm, 40);
    const byId = pmList.find((p) => p.id === rawStr);
    if (byId) return byId.id;
    const byName = pmList.find((p) => p.name === rawStr || `${p.icon} ${p.name}` === rawStr);
    if (byName) return byName.id;
    if (pmList.length >= MAX_IMPORT_META) return pmList[0]?.id || 'pm_cash';
    const newPm = {
      id: generateId('pm'),
      name: rawStr || '其他支付',
      icon: rawStr.includes('卡') ? '💳' : '💵',
      isCreditCard: rawStr.includes('卡'),
      sortOrder: pmList.length,
      updatedAt: now,
      deletedAt: null,
    };
    pmList.push(newPm);
    return newPm.id;
  };

  // 2. 處理分類（相容陣列格式或舊版 { expense: [...], income: [...] } 格式）
  const importedCats = [];
  const pushSanitizedCat = (c, fallbackType, idx) => {
    if (!c || typeof c !== 'object' || importedCats.length >= MAX_IMPORT_META) return;
    const rawSubs = Array.isArray(c.subitems)
      ? c.subitems
      : Array.isArray(c.items)
      ? c.items
      : [];
    importedCats.push({
      id: sanitizeSafeId(c.id, 'cat'),
      type: (c.type || fallbackType) === 'income' ? 'income' : 'expense',
      name: sanitizeText(c.name || '未命名分類', 40) || '未命名分類',
      icon: sanitizeText(c.icon || '🏷️', 8) || '🏷️',
      color: sanitizeHexColor(c.color, '#F2B46D'),
      subitems: rawSubs
        .slice(0, 100)
        .map((s) => sanitizeText(s, 40).trim())
        .filter(Boolean),
      sortOrder: Number.isFinite(Number(c.sortOrder)) ? Number(c.sortOrder) : idx,
      updatedAt: now,
      deletedAt: null,
    });
  };

  if (Array.isArray(parsed.categories)) {
    parsed.categories.forEach((c, idx) => pushSanitizedCat(c, 'expense', idx));
  } else if (parsed.categories && typeof parsed.categories === 'object') {
    ['expense', 'income'].forEach((t) => {
      const arr = parsed.categories[t];
      if (Array.isArray(arr)) {
        arr.forEach((c, idx) => pushSanitizedCat(c, t, idx));
      }
    });
  }

  if (importedCats.length > 0) {
    next.categories = importedCats;
  }

  // 3. 處理收支紀錄
  const rawTx = parsed.transactions || parsed.records || parsed.entries || [];
  if (Array.isArray(rawTx)) {
    next.transactions = rawTx.slice(0, MAX_IMPORT_TX).map((t) => ({
      id: sanitizeSafeId(t?.id, 'tx'),
      type: t?.type === 'income' ? 'income' : 'expense',
      date: sanitizeDateStr(t?.date, getTodayStr()),
      amount: sanitizeAmount(t?.amount),
      categoryId: sanitizeSafeId(
        t?.categoryId || t?.category || next.categories[0]?.id || 'cat_food',
        'cat'
      ),
      paymentMethodId: resolvePaymentId(t?.paymentMethodId || t?.paymentMethod || t?.payment),
      subitem: sanitizeText(t?.subitem || t?.item || '', 80).trim(),
      note: sanitizeText(t?.note || t?.memo || '', 500).trim(),
      installmentGroupId: t?.installmentGroupId ? sanitizeSafeId(t.installmentGroupId, 'inst') : null,
      installmentIndex: Number.isInteger(t?.installmentIndex) ? t.installmentIndex : null,
      installmentTotal: Number.isInteger(t?.installmentTotal) ? t.installmentTotal : null,
      recurringId: t?.recurringId ? sanitizeSafeId(t.recurringId, 'rec') : null,
      recurringYm:
        typeof t?.recurringYm === 'string' && /^\d{4}-\d{2}$/.test(t.recurringYm)
          ? t.recurringYm
          : null,
      updatedAt: now,
      deletedAt: null,
    }));
  }

  // 4. 處理固定支出
  const rawRec = parsed.recurringExpenses || parsed.recurring || parsed.fixedExpenses || [];
  if (Array.isArray(rawRec)) {
    next.recurringExpenses = rawRec.slice(0, MAX_IMPORT_META).map((r, idx) => ({
      id: sanitizeSafeId(r?.id, 'rec'),
      name: sanitizeText(r?.name || r?.title || '固定支出', 60).trim() || '固定支出',
      cycle: ['monthly', 'semiannual', 'yearly'].includes(r?.cycle) ? r.cycle : 'monthly',
      amount: sanitizeAmount(r?.amount),
      categoryId: sanitizeSafeId(
        r?.categoryId || r?.category || next.categories[0]?.id || 'cat_home',
        'cat'
      ),
      paymentMethodId: resolvePaymentId(r?.paymentMethodId || r?.paymentMethod || r?.payment),
      subitem: sanitizeText(r?.subitem || r?.item || '', 80).trim(),
      startDate: sanitizeDateStr(r?.startDate || r?.date, getTodayStr()),
      note: sanitizeText(r?.note || r?.memo || '', 500).trim(),
      sortOrder: Number.isFinite(Number(r?.sortOrder)) ? Number(r.sortOrder) : idx,
      updatedAt: now,
      deletedAt: null,
    }));
  }

  // 5. 設定
  next.settings = {
    monthlyBudget: sanitizeAmount(parsed.settings?.monthlyBudget),
    updatedAt: now,
  };

  next.pendingOps = [];
  next.categories.forEach((c) => queuePendingOp(next, 'categories', c.id));
  next.paymentMethods.forEach((p) => queuePendingOp(next, 'paymentMethods', p.id));
  next.transactions.forEach((t) => queuePendingOp(next, 'transactions', t.id));
  next.recurringExpenses.forEach((r) => queuePendingOp(next, 'recurringExpenses', r.id));
  queuePendingOp(next, 'settings', 'user_settings');

  next.lastSyncedAt = currentState?.lastSyncedAt || null;
  return next;
}

/** 防止試算表 CSV 公式注入（凡以 =, +, -, @, Tab, CR 開頭的文字欄位自動前綴單引號） */
function csvSafeText(val) {
  const s = String(val ?? '');
  const neutralized = /^[\s]*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/** 匯出收支明細為 UTF-8 BOM CSV（防公式注入且 Excel 開啟不亂碼） */
export function exportTransactionsToCsv(state) {
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const pmMap = new Map(state.paymentMethods.map((p) => [p.id, p]));
  const header = ['日期', '類型', '分類', '細項', '支付方式', '金額', '分期資訊', '附註'];

  const rows = getActiveTransactions(state).map((t) => {
    const cat = catMap.get(t.categoryId);
    const pm = pmMap.get(t.paymentMethodId);
    const inst =
      t.installmentTotal && t.installmentTotal > 1
        ? `第 ${t.installmentIndex}/${t.installmentTotal} 期`
        : '';
    const numericAmount = t.type === 'income' ? sanitizeAmount(t.amount) : -sanitizeAmount(t.amount);
    return [
      csvSafeText(t.date),
      csvSafeText(t.type === 'income' ? '收入' : '支出'),
      csvSafeText(cat ? cat.name : t.categoryId),
      csvSafeText(t.subitem),
      csvSafeText(pm ? pm.name : t.paymentMethodId),
      String(numericAmount),
      csvSafeText(inst),
      csvSafeText(t.note),
    ].join(',');
  });

  return '\uFEFF' + [header.map(csvSafeText).join(','), ...rows].join('\n');
}
