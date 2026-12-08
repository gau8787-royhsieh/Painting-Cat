/**
 * 通用工具函式：ID 生成、日期計算、金額格式化、HTML 跳脫、資安輸入消毒與 Toast 通知
 */

const SAFE_HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const SAFE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** 產生唯一識別碼（支援無 crypto.randomUUID 的舊瀏覽器） */
export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

/** 產生嚴格遞增的 ISO 時間戳（防多裝置時鐘些微誤差或同毫秒連續修改） */
export function nextTimestamp(prevIso = null) {
  const nowMs = Date.now();
  const prevMs = prevIso ? new Date(prevIso).getTime() : 0;
  const nextMs = Number.isFinite(prevMs) && prevMs >= nowMs ? prevMs + 1 : nowMs;
  return new Date(nextMs).toISOString();
}

/** 取得今日日期字串 YYYY-MM-DD（以使用者本地時區為準） */
export function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 取得本月字串 YYYY-MM */
export function getCurrentYearMonth() {
  return getTodayStr().slice(0, 7);
}

/** 取得今年年份數字 */
export function getCurrentYear() {
  return new Date().getFullYear();
}

/** 將日期字串往後加上指定月份，自動處理月底日期（如 1/31 + 1 月 -> 2/28） */
export function addMonthsToDateStr(dateStr, monthsToAdd) {
  const safe = sanitizeDateStr(dateStr);
  const [y, m, d] = safe.split('-').map(Number);
  const targetMonthIndex = (m - 1) + monthsToAdd;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(d, lastDayOfTargetMonth);
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/** 格式化金額（加上千分位與 NT$ 或 $） */
export function formatCurrency(amount, { showSign = false, prefix = '$' } = {}) {
  const num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const absFormatted = Math.round(Math.abs(num)).toLocaleString('zh-TW');
  if (showSign) {
    if (num > 0) return `+${prefix}${absFormatted}`;
    if (num < 0) return `-${prefix}${absFormatted}`;
    return `${prefix}0`;
  }
  return num < 0 ? `-${prefix}${absFormatted}` : `${prefix}${absFormatted}`;
}

/** HTML 字元跳脫，防止 XSS */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 嚴格驗證 6 位 Hex 色碼，防止透過 inline style 進行 CSS 注入 */
export function sanitizeHexColor(val, fallback = '#F2B46D') {
  const s = String(val ?? '').trim();
  return SAFE_HEX_COLOR_RE.test(s) ? s : fallback;
}

/** 驗證並正規化日期字串（YYYY-MM-DD） */
export function sanitizeDateStr(val, fallback = null) {
  const s = String(val ?? '').trim();
  if (!SAFE_DATE_RE.test(s)) return fallback || getTodayStr();
  const [y, m, d] = s.split('-').map(Number);
  if (y < 1970 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
    return fallback || getTodayStr();
  }
  return s;
}

/** 驗證識別碼僅含安全字元，避免 DOM 選擇器或查詢注入 */
export function sanitizeSafeId(val, fallbackPrefix = 'id') {
  const s = String(val ?? '').trim();
  return SAFE_ID_RE.test(s) ? s : generateId(fallbackPrefix);
}

/** 驗證 UUID 格式（用於比對 Supabase user_id） */
export function isValidUuid(val) {
  return UUID_RE.test(String(val ?? '').trim());
}

/** 限制文字長度並移除不可見控制字元（保留換行） */
export function sanitizeText(val, maxLen = 200) {
  return String(val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .slice(0, maxLen);
}

/** 消毒金額為安全非負有限整數（上限 10 億，防止 NaN / Infinity / 負數注入） */
export function sanitizeAmount(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(1_000_000_000, Math.round(num));
}

/** 安全解析 JSON 並濾除原型鏈汙染關鍵字（__proto__ / constructor / prototype） */
export function safeJsonParse(rawText) {
  return JSON.parse(rawText, (key, value) => {
    if (FORBIDDEN_JSON_KEYS.has(key)) return undefined;
    return value;
  });
}

/** 嚴格驗證 Supabase Project URL（強制 HTTPS 且限合法 Supabase 網域，防止憑證外洩） */
export function validateSupabaseUrl(rawUrl) {
  const trimmed = String(rawUrl ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return { valid: true, url: '' };
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') {
      return { valid: false, error: 'Supabase 網址必須使用安全的 https:// 協定' };
    }
    if (u.username || u.password) {
      return { valid: false, error: '網址不可包含帳號或密碼資訊' };
    }
    if (u.search || u.hash || (u.pathname && u.pathname !== '/')) {
      return { valid: false, error: '請填寫純專案根網址（例如 https://xxxx.supabase.co）' };
    }
    const host = u.hostname.toLowerCase();
    const isSupabaseHost =
      /^[a-z0-9-]+\.supabase\.(co|in)$/.test(host);
    if (!isSupabaseHost) {
      return {
        valid: false,
        error: '為保護登入憑證安全，僅允許官方 *.supabase.co 或 *.supabase.in 專案網址',
      };
    }
    return { valid: true, url: u.origin };
  } catch (_) {
    return { valid: false, error: 'Supabase 網址格式不正確' };
  }
}

/** 移動陣列中指定索引的元素到新位置（回傳新陣列，不改動原陣列） */
export function arrayMove(list, fromIndex, toIndex) {
  const result = [...list];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= result.length ||
    toIndex >= result.length ||
    fromIndex === toIndex
  ) {
    return result;
  }
  const [moved] = result.splice(fromIndex, 1);
  result.splice(toIndex, 0, moved);
  return result;
}

/** 格式化同步時間（友善中文顯示） */
export function formatSyncTime(isoStr) {
  if (!isoStr) return '尚未同步';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '尚未同步';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** 下載文字檔（JSON / CSV） */
export function downloadTextFile(filename, content, mimeType = 'application/json;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 顯示右下角手繪風格 Toast 輕提示 */
let toastTimer = null;
export function showToast(message, type = 'success') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = String(message ?? '');
  const safeType = ['success', 'error', 'info'].includes(type) ? type : 'success';
  el.className = `toast toast--${safeType} toast--visible`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('toast--visible');
  }, 3000);
}
