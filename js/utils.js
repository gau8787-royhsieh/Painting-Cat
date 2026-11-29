/**
 * 通用工具函式：ID 生成、日期計算、金額格式化、HTML 跳脫與 Toast 通知
 */

/** 產生唯一識別碼（支援無 crypto.randomUUID 的舊瀏覽器） */
export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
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
  const [y, m, d] = dateStr.split('-').map(Number);
  const targetMonthIndex = (m - 1) + monthsToAdd;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(d, lastDayOfTargetMonth);
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/** 格式化金額（加上千分位與 NT$ 或 $） */
export function formatCurrency(amount, { showSign = false, prefix = '$' } = {}) {
  const num = Number(amount) || 0;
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
  el.textContent = message;
  el.className = `toast toast--${type} toast--visible`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('toast--visible');
  }, 2800);
}
