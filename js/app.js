/**
 * 小畫本記帳｜夜貓手繪雲端版 主應用控制器
 * 整合：
 * - 記帳與總覽（KPI、預算進度、支付累計、信用卡 0–24 期分期、SVG 圓餅與年度曲線圖、多條件篩選）
 * - 固定支出（週期管理、全年度預覽、防重複一鍵寫入）
 * - 自訂分類、細項與支付方式（全面支援桌機與手機觸控自由拖曳排序）
 * - 離線優先本機儲存 ＋ Supabase 跨裝置即時雙向同步 ＋ JSON/CSV 匯出入
 */
import { CRAYON_COLORS, CYCLE_LABELS } from './constants.js';
import {
  createInitialState,
  exportStateToJson,
  exportTransactionsToCsv,
  getActiveCategories,
  getActivePaymentMethods,
  getActiveRecurring,
  getActiveTransactions,
  loadState,
  parseImportedJson,
  queuePendingOp,
  saveState,
} from './storage.js';
import { CloudSyncManager } from './supabaseSync.js';
import { enableSortable } from './dnd.js';
import { renderAnnualCurveChart, renderExpenseDonutChart } from './charts.js';
import {
  renderHeaderCatsSvg,
  renderPeekingCatSvg,
  renderSleepingCatSvg,
  renderYarnCatSvg,
} from './illustrations.js';
import {
  addMonthsToDateStr,
  arrayMove,
  downloadTextFile,
  escapeHtml,
  formatCurrency,
  formatSyncTime,
  generateId,
  getCurrentYear,
  getCurrentYearMonth,
  getTodayStr,
  nextTimestamp,
  sanitizeHexColor,
  showToast,
} from './utils.js';

// ==================== 應用程式狀態 ====================
let state = loadState();

const ui = {
  activeTab: 'ledger',
  paymentSummaryExpanded: false,
  selectedSummaryPaymentId: '',
  formType: 'expense',
  selectedCategoryId: '',
  selectedPaymentId: '',
  donutMonth: getCurrentYearMonth(),
  annualYear: getCurrentYear(),
  recYear: getCurrentYear(),
  ledgerRange: 'month',
  ledgerMonth: getCurrentYearMonth(),
  filterType: 'all',
  filterCategory: 'all',
  filterPayment: 'all',
  filterKeyword: '',
  newCatColor: CRAYON_COLORS[0].hex,
  editCatColor: CRAYON_COLORS[0].hex,
  editCatSubitems: [],
  pendingConfirmAction: null,
};

// 初始化雲端同步管理員
const cloudSync = new CloudSyncManager({
  getState: () => state,
  onStateUpdated: () => {
    ensureValidSelections();
    renderAll();
    showToast('已從雲端同步最新帳本資料 ☁️', 'info');
  },
  onStatusChange: (statusInfo) => {
    renderSyncIndicators(statusInfo);
  },
});

/** 持久化變更並通知同步引擎自動排程推送 */
function commitChange(ops = []) {
  for (const { entity, id } of ops) {
    queuePendingOp(state, entity, id);
  }
  saveState(state);
  cloudSync.schedulePush();
  renderAll();
}

/** 確保表單目前選中的分類與支付方式仍有效 */
function ensureValidSelections() {
  const cats = getActiveCategories(state, ui.formType);
  if (!cats.some((c) => c.id === ui.selectedCategoryId)) {
    ui.selectedCategoryId = cats[0]?.id || '';
  }
  const pms = getActivePaymentMethods(state);
  if (!pms.some((p) => p.id === ui.selectedPaymentId)) {
    ui.selectedPaymentId = pms[0]?.id || '';
  }
}

// ==================== 導航與彈窗控制 ====================
function switchTab(tabName) {
  ui.activeTab = tabName;
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('is-active', p.id === `tab-${tabName}`);
  });
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.tab === tabName);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderAll();
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('is-open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('is-open');
}

function openConfirmModal(title, message, onConfirm) {
  document.getElementById('confirm-modal-title').textContent = title;
  document.getElementById('confirm-modal-message').textContent = message;
  ui.pendingConfirmAction = onConfirm;
  openModal('confirm-modal');
}

// ==================== 渲染：分頁 1 記帳與總覽 ====================
function renderKpisAndBudget() {
  const today = getTodayStr();
  const ym = getCurrentYearMonth();
  const txs = getActiveTransactions(state);

  let todayExp = 0;
  let todayExpCount = 0;
  let monthExp = 0;
  let monthExpCount = 0;
  let monthInc = 0;
  let monthIncCount = 0;

  for (const t of txs) {
    if (t.date === today && t.type === 'expense') {
      todayExp += t.amount;
      todayExpCount++;
    }
    if (t.date.startsWith(ym)) {
      if (t.type === 'expense') {
        monthExp += t.amount;
        monthExpCount++;
      } else {
        monthInc += t.amount;
        monthIncCount++;
      }
    }
  }

  const net = monthInc - monthExp;
  const kpiGrid = document.getElementById('kpi-grid');
  kpiGrid.innerHTML = `
    <div class="kpi-card">
      <div class="kpi-tape kpi-tape--orange"></div>
      <div class="kpi-label">今日累計花費</div>
      <div class="kpi-value kpi-value--expense">${formatCurrency(todayExp)}</div>
      <div class="kpi-sub">共 ${todayExpCount} 筆支出</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-tape kpi-tape--coral"></div>
      <div class="kpi-label">本月累計花費</div>
      <div class="kpi-value kpi-value--expense">${formatCurrency(monthExp)}</div>
      <div class="kpi-sub">${ym} 共 ${monthExpCount} 筆支出</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-tape kpi-tape--green"></div>
      <div class="kpi-label">本月累計收入</div>
      <div class="kpi-value kpi-value--income">${formatCurrency(monthInc)}</div>
      <div class="kpi-sub">${ym} 共 ${monthIncCount} 筆收入</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-tape kpi-tape--sky"></div>
      <div class="kpi-label">本月收支結餘</div>
      <div class="kpi-value ${net >= 0 ? 'kpi-value--positive' : 'kpi-value--negative'}">${formatCurrency(net, { showSign: true })}</div>
      <div class="kpi-sub">${net >= 0 ? '保持得很好喔 ✨' : '本月支出大於收入 🐾'}</div>
    </div>
  `;
}

function renderPaymentSummary() {
  const today = getTodayStr();
  const ym = getCurrentYearMonth();
  const y = String(getCurrentYear());
  const pms = getActivePaymentMethods(state);
  const txs = getActiveTransactions(state).filter((t) => t.type === 'expense');
  const container = document.getElementById('payment-summary-grid');

  if (pms.length === 0) {
    container.innerHTML = `<div class="chart-empty" style="padding:14px;"><div class="chart-empty__desc">尚未設定支付方式</div></div>`;
    return;
  }

  // 確保目前選中的支付頁籤仍有效，預設選取第一個支付方式
  if (!pms.some((p) => p.id === ui.selectedSummaryPaymentId)) {
    ui.selectedSummaryPaymentId = pms[0].id;
  }

  const activePm = pms.find((p) => p.id === ui.selectedSummaryPaymentId) || pms[0];
  let dSum = 0;
  let dCount = 0;
  let mSum = 0;
  let mCount = 0;
  let ySum = 0;
  let yCount = 0;

  for (const t of txs) {
    if (t.paymentMethodId !== activePm.id) continue;
    if (t.date === today) {
      dSum += t.amount;
      dCount++;
    }
    if (t.date.startsWith(ym)) {
      mSum += t.amount;
      mCount++;
    }
    if (t.date.startsWith(y)) {
      ySum += t.amount;
      yCount++;
    }
  }

  const tabsHtml = pms
    .map(
      (pm) => `
      <button type="button"
        class="payment-tab-btn ${pm.id === activePm.id ? 'is-active' : ''}"
        role="tab"
        aria-selected="${pm.id === activePm.id ? 'true' : 'false'}"
        data-summary-pm="${escapeHtml(pm.id)}">
        ${escapeHtml(pm.icon)} ${escapeHtml(pm.name)}
      </button>
    `
    )
    .join('');

  container.innerHTML = `
    <div class="payment-tabs-bar" role="tablist" aria-label="支付方式切換頁籤">
      ${tabsHtml}
    </div>
    <div class="payment-single-card" role="tabpanel">
      <div class="payment-single-head">
        <span class="payment-single-title">${escapeHtml(activePm.icon)} ${escapeHtml(activePm.name)}</span>
        ${activePm.isCreditCard ? '<span class="cc-tag">信用卡・可分期</span>' : '<span class="meta-pill">一般支付</span>'}
      </div>
      <div class="payment-single-stats">
        <div class="payment-stat-box">
          <div class="payment-stat-label">☀️ 今日消費</div>
          <div class="payment-stat-value">${formatCurrency(dSum)}</div>
          <div class="payment-stat-sub">${dCount} 筆</div>
        </div>
        <div class="payment-stat-box">
          <div class="payment-stat-label">🗓️ 本月消費</div>
          <div class="payment-stat-value">${formatCurrency(mSum)}</div>
          <div class="payment-stat-sub">${mCount} 筆</div>
        </div>
        <div class="payment-stat-box">
          <div class="payment-stat-label">📅 今年消費</div>
          <div class="payment-stat-value">${formatCurrency(ySum)}</div>
          <div class="payment-stat-sub">${yCount} 筆</div>
        </div>
      </div>
    </div>
  `;
}

const CUSTOM_SUBITEM_VALUE = '__custom__';

/**
 * 渲染「細項名稱」下拉式選單，並依目前值自動決定是否展開自訂細項輸入框
 * @param {HTMLSelectElement} selectEl - 細項下拉選單元素
 * @param {HTMLInputElement} inputEl - 自訂細項文字輸入框
 * @param {string[]} subitems - 依拖曳順序排列的預設細項清單
 * @param {string} currentValue - 目前已選或已填入的細項名稱
 */
function populateSubitemSelect(selectEl, inputEl, subitems = [], currentValue = '') {
  if (!selectEl || !inputEl) return;
  const list = Array.isArray(subitems) ? subitems : [];
  const trimmed = String(currentValue || '').trim();

  const opts = [
    `<option value="">-- 請選擇細項（未選則帶入分類名稱）--</option>`,
    ...list.map((sub) => `<option value="${escapeHtml(sub)}">${escapeHtml(sub)}</option>`),
    `<option value="${CUSTOM_SUBITEM_VALUE}">✏️ 自行輸入其他細項...</option>`,
  ];
  selectEl.innerHTML = opts.join('');

  if (trimmed && list.includes(trimmed)) {
    selectEl.value = trimmed;
    inputEl.value = trimmed;
    inputEl.hidden = true;
  } else if (trimmed) {
    selectEl.value = CUSTOM_SUBITEM_VALUE;
    inputEl.value = trimmed;
    inputEl.hidden = false;
  } else if (list.length === 0) {
    selectEl.value = CUSTOM_SUBITEM_VALUE;
    inputEl.value = '';
    inputEl.hidden = false;
  } else {
    selectEl.value = '';
    inputEl.value = '';
    inputEl.hidden = true;
  }
}

/** 綁定細項下拉式選單變更事件：選預設項目自動帶入，選「自行輸入」則展開輸入框 */
function bindSubitemSelect(selectId, inputId) {
  const selectEl = document.getElementById(selectId);
  const inputEl = document.getElementById(inputId);
  if (!selectEl || !inputEl) return;
  selectEl.addEventListener('change', () => {
    if (selectEl.value === CUSTOM_SUBITEM_VALUE) {
      inputEl.hidden = false;
      inputEl.value = '';
      inputEl.focus();
    } else {
      inputEl.value = selectEl.value;
      inputEl.hidden = true;
    }
  });
}

function renderTxFormOptions() {
  ensureValidSelections();

  // 收支切換按鈕狀態
  document.querySelectorAll('#tx-form .type-toggle-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.type === ui.formType);
  });

  // 依拖曳順序顯示分類下拉選單
  const cats = getActiveCategories(state, ui.formType);
  const catSelect = document.getElementById('tx-category');
  catSelect.innerHTML = cats
    .map(
      (c) =>
        `<option value="${escapeHtml(c.id)}" ${c.id === ui.selectedCategoryId ? 'selected' : ''}>${escapeHtml(c.icon)} ${escapeHtml(c.name)}</option>`
    )
    .join('');

  // 依拖曳順序顯示支付方式下拉選單
  const pms = getActivePaymentMethods(state);
  const pmSelect = document.getElementById('tx-payment');
  pmSelect.innerHTML = pms
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}" ${p.id === ui.selectedPaymentId ? 'selected' : ''}>${escapeHtml(p.icon)} ${escapeHtml(p.name)}</option>`
    )
    .join('');

  // 動態判斷是否顯示信用卡分期選單
  const selectedPm = pms.find((p) => p.id === ui.selectedPaymentId);
  const instBox = document.getElementById('tx-installment-box');
  const showInst = Boolean(ui.formType === 'expense' && selectedPm?.isCreditCard);
  instBox.hidden = !showInst;
  if (showInst) {
    updateInstallmentPreview();
  }

  // 依拖曳順序顯示目前分類的細項下拉式選單
  const selectedCat = cats.find((c) => c.id === ui.selectedCategoryId);
  const subSelect = document.getElementById('tx-subitem-select');
  const subInput = document.getElementById('tx-subitem');
  populateSubitemSelect(subSelect, subInput, selectedCat?.subitems || [], subInput.value);
}

function updateInstallmentPreview() {
  const count = Number(document.getElementById('tx-installments').value) || 0;
  const amount = Number(document.getElementById('tx-amount').value) || 0;
  const preview = document.getElementById('tx-installment-preview');
  if (count <= 1) {
    preview.textContent = '一次付清，將記為 1 筆消費紀錄。';
    return;
  }
  if (amount <= 0) {
    preview.textContent = `將自動拆分為 ${count} 期跨月帳單。`;
    return;
  }
  const base = Math.floor(amount / count);
  const remainder = amount - base * count;
  const firstAmount = base + remainder;
  preview.textContent = `將自動建立 ${count} 筆跨月紀錄：首期 ${formatCurrency(firstAmount)}，後續每期 ${formatCurrency(base)}。`;
}

function renderCharts() {
  const txs = getActiveTransactions(state);
  const cats = getActiveCategories(state);

  // 月份選擇器同步
  const donutPicker = document.getElementById('donut-month-picker');
  if (donutPicker.value !== ui.donutMonth) {
    donutPicker.value = ui.donutMonth;
  }
  renderExpenseDonutChart(document.getElementById('donut-chart-mount'), {
    transactions: txs,
    categories: cats,
    yearMonth: ui.donutMonth,
  });

  // 年份下拉選單（涵蓋今年、去年、明年以及歷史資料所有年份）
  const years = new Set([getCurrentYear() - 1, getCurrentYear(), getCurrentYear() + 1]);
  txs.forEach((t) => {
    const y = Number(t.date.slice(0, 4));
    if (y > 2000) years.add(y);
  });
  const sortedYears = Array.from(years).sort((a, b) => b - a);
  const yearSelect = document.getElementById('annual-year-select');
  yearSelect.innerHTML = sortedYears
    .map((y) => `<option value="${y}" ${y === ui.annualYear ? 'selected' : ''}>${y} 年</option>`)
    .join('');

  renderAnnualCurveChart(document.getElementById('annual-chart-mount'), {
    transactions: txs,
    year: ui.annualYear,
  });
}

function renderTransactionList() {
  const allTxs = getActiveTransactions(state);
  const cats = getActiveCategories(state);
  const pms = getActivePaymentMethods(state);
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const pmMap = new Map(state.paymentMethods.map((p) => [p.id, p]));

  // 更新篩選下拉選單（保留目前選項）
  const filterCatEl = document.getElementById('filter-category');
  filterCatEl.innerHTML =
    `<option value="all">全部分類</option>` +
    cats
      .map(
        (c) =>
          `<option value="${escapeHtml(c.id)}" ${ui.filterCategory === c.id ? 'selected' : ''}>${escapeHtml(c.icon)} ${escapeHtml(c.name)}</option>`
      )
      .join('');

  const filterPmEl = document.getElementById('filter-payment');
  filterPmEl.innerHTML =
    `<option value="all">全部支付方式</option>` +
    pms
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" ${ui.filterPayment === p.id ? 'selected' : ''}>${escapeHtml(p.icon)} ${escapeHtml(p.name)}</option>`
      )
      .join('');

  const today = getTodayStr();
  const selectedMonth = ui.ledgerMonth || getCurrentYearMonth();
  const y = String(getCurrentYear());
  const kw = ui.filterKeyword.trim().toLowerCase();

  // 若先前殘留不支援的範圍值，預設退回月份檢視
  if (!['today', 'month', 'year'].includes(ui.ledgerRange)) {
    ui.ledgerRange = 'month';
  }

  const filtered = allTxs.filter((t) => {
    if (ui.ledgerRange === 'today' && t.date !== today) return false;
    if (ui.ledgerRange === 'month' && !t.date.startsWith(selectedMonth)) return false;
    if (ui.ledgerRange === 'year' && !t.date.startsWith(y)) return false;
    if (ui.filterType !== 'all' && t.type !== ui.filterType) return false;
    if (ui.filterCategory !== 'all' && t.categoryId !== ui.filterCategory) return false;
    if (ui.filterPayment !== 'all' && t.paymentMethodId !== ui.filterPayment) return false;
    if (kw) {
      const catName = catMap.get(t.categoryId)?.name || '';
      const pmName = pmMap.get(t.paymentMethodId)?.name || '';
      const haystack = `${t.subitem} ${t.note} ${catName} ${pmName}`.toLowerCase();
      if (!haystack.includes(kw)) return false;
    }
    return true;
  });

  document.getElementById('tx-count-badge').textContent = `${filtered.length} 筆`;

  // 時間範圍分頁樣式與月份選擇器顯示控制
  document.querySelectorAll('#ledger-range-tabs .range-tab').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.range === ui.ledgerRange);
  });
  const monthWrap = document.getElementById('ledger-month-wrap');
  const monthPicker = document.getElementById('ledger-month-picker');
  if (monthWrap) {
    monthWrap.hidden = ui.ledgerRange !== 'month';
  }
  if (monthPicker && monthPicker.value !== selectedMonth) {
    monthPicker.value = selectedMonth;
  }

  const listEl = document.getElementById('tx-list');
  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="chart-empty" style="padding:26px 12px;">
        <div class="chart-empty__icon">📒</div>
        <div class="chart-empty__title">目前篩選條件下沒有收支紀錄</div>
        <div class="chart-empty__desc">在上方記一筆收支，或切換時間範圍看看吧！</div>
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered
    .map((t) => {
      const cat = catMap.get(t.categoryId);
      const pm = pmMap.get(t.paymentMethodId);
      const title = t.subitem || (cat ? cat.name : '未命名項目');
      const instBadge =
        t.installmentTotal && t.installmentTotal > 1
          ? `<span class="meta-pill meta-pill--inst">分期 ${t.installmentIndex}/${t.installmentTotal}</span>`
          : '';
      const signedVal = t.type === 'income' ? t.amount : -t.amount;

      return `
        <article class="tx-item">
          <div class="tx-icon-badge" style="background:${sanitizeHexColor(cat?.color || '#F2B46D')}">
            ${escapeHtml(cat?.icon || '🏷️')}
          </div>
          <div class="tx-main">
            <div class="tx-title-row">
              <span class="tx-title">${escapeHtml(title)}</span>
              <span class="meta-pill">${escapeHtml(cat?.name || '未分類')}</span>
              <span class="meta-pill">${escapeHtml(pm ? `${pm.icon} ${pm.name}` : '未知支付')}</span>
              ${instBadge}
            </div>
            <div class="tx-sub-row">
              <span>${escapeHtml(t.date)}</span> ・ <span>${t.note ? escapeHtml(t.note) : '（無附註）'}</span>
            </div>
          </div>
          <div class="tx-right">
            <div class="tx-amount ${t.type === 'income' ? 'tx-amount--income' : 'tx-amount--expense'}">
              ${formatCurrency(signedVal, { showSign: true })}
            </div>
            <button type="button" class="btn btn--soft btn--sm" data-edit-tx="${escapeHtml(t.id)}">編輯</button>
          </div>
        </article>
      `;
    })
    .join('');
}

// ==================== 渲染：分頁 2 固定支出 ====================
function computeRecurringOccurrences(rec, year) {
  const results = [];
  const [startY, startM, startD] = (rec.startDate || getTodayStr()).split('-').map(Number);
  if (!startY || !startM || !startD) return results;

  for (let m = 1; m <= 12; m++) {
    // 不可早於起始年月
    if (year < startY || (year === startY && m < startM)) continue;

    let match = false;
    if (rec.cycle === 'monthly') {
      match = true;
    } else if (rec.cycle === 'semiannual') {
      const diffMonths = (year - startY) * 12 + (m - startM);
      match = diffMonths >= 0 && diffMonths % 6 === 0;
    } else if (rec.cycle === 'yearly') {
      match = m === startM;
    }

    if (match) {
      const lastDay = new Date(year, m, 0).getDate();
      const day = Math.min(startD, lastDay);
      const dateStr = `${year}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      results.push({
        month: m,
        ym: `${year}-${String(m).padStart(2, '0')}`,
        date: dateStr,
        rec,
      });
    }
  }
  return results;
}

function renderRecurringTab() {
  const expCats = getActiveCategories(state, 'expense');
  const pms = getActivePaymentMethods(state);
  const recs = getActiveRecurring(state);
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const pmMap = new Map(state.paymentMethods.map((p) => [p.id, p]));

  // 表單分類與支付方式選項
  const recCatEl = document.getElementById('rec-category');
  const prevRecCat = recCatEl.value || expCats[0]?.id || '';
  recCatEl.innerHTML = expCats
    .map(
      (c) =>
        `<option value="${escapeHtml(c.id)}" ${c.id === prevRecCat ? 'selected' : ''}>${escapeHtml(c.icon)} ${escapeHtml(c.name)}</option>`
    )
    .join('');

  const recPmEl = document.getElementById('rec-payment');
  const prevRecPm = recPmEl.value || pms[0]?.id || '';
  recPmEl.innerHTML = pms
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}" ${p.id === prevRecPm ? 'selected' : ''}>${escapeHtml(p.icon)} ${escapeHtml(p.name)}</option>`
    )
    .join('');

  // 固定支出細項下拉式選單
  const currentCat = expCats.find((c) => c.id === recCatEl.value) || expCats[0];
  const recSubSelect = document.getElementById('rec-subitem-select');
  const recSubInput = document.getElementById('rec-subitem');
  populateSubitemSelect(recSubSelect, recSubInput, currentCat?.subitems || [], recSubInput.value);

  // 年份下拉
  const curY = getCurrentYear();
  const yearOptions = [curY + 1, curY, curY - 1];
  document.getElementById('rec-year-select').innerHTML = yearOptions
    .map((y) => `<option value="${y}" ${y === ui.recYear ? 'selected' : ''}>${y} 全年度</option>`)
    .join('');

  // 已設定清單
  const recListEl = document.getElementById('recurring-list');
  if (recs.length === 0) {
    recListEl.innerHTML = `<div class="chart-empty" style="padding:20px;"><div class="chart-empty__desc">尚未設定固定支出，從上方表單新增一筆吧 🐾</div></div>`;
  } else {
    recListEl.innerHTML = recs
      .map((r) => {
        const cat = catMap.get(r.categoryId);
        const pm = pmMap.get(r.paymentMethodId);
        return `
          <div class="recurring-item">
            <div>
              <div style="font-weight:800;font-size:0.96rem;">
                ${escapeHtml(cat?.icon || '🔁')} ${escapeHtml(r.name)}
                <span class="meta-pill">${escapeHtml(CYCLE_LABELS[r.cycle] || r.cycle)}</span>
                <span class="meta-pill">${escapeHtml(pm ? `${pm.icon} ${pm.name}` : '')}</span>
              </div>
              <div style="font-size:0.8rem;color:var(--ink-muted);margin-top:2px;">
                基準日：${escapeHtml(r.startDate)} ・ 細項：${escapeHtml(r.subitem || r.name)}${r.note ? ` ・ ${escapeHtml(r.note)}` : ''}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-family:'Patrick Hand',sans-serif;font-size:1.15rem;color:#C9523D;">${formatCurrency(r.amount)}</strong>
              <button type="button" class="btn btn--soft btn--sm" data-edit-rec="${escapeHtml(r.id)}">編輯</button>
              <button type="button" class="btn btn--danger btn--sm" data-delete-rec="${escapeHtml(r.id)}">刪除</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // 全年度 1–12 月自動列舉預覽
  const byMonth = Array.from({ length: 12 }, () => []);
  let annualTotal = 0;

  for (const r of recs) {
    const occs = computeRecurringOccurrences(r, ui.recYear);
    for (const occ of occs) {
      byMonth[occ.month - 1].push(occ);
      annualTotal += occ.rec.amount;
    }
  }

  document.getElementById('rec-annual-total').textContent = `${ui.recYear} 年度合計：${formatCurrency(annualTotal)}`;

  const gridEl = document.getElementById('rec-schedule-grid');
  gridEl.innerHTML = byMonth
    .map((items, idx) => {
      const mTotal = items.reduce((sum, x) => sum + x.rec.amount, 0);
      const rowsHtml =
        items.length === 0
          ? `<div style="font-size:0.78rem;color:var(--ink-muted);">本月無固定扣款</div>`
          : items
              .map(
                (x) => `
                <div class="schedule-month-row">
                  <span>${escapeHtml(x.date.slice(5))} ${escapeHtml(x.rec.name)}</span>
                  <strong>${formatCurrency(x.rec.amount)}</strong>
                </div>
              `
              )
              .join('');
      return `
        <div class="schedule-month-card">
          <div class="schedule-month-head">
            <span>${idx + 1} 月</span>
            <span>${formatCurrency(mTotal)}</span>
          </div>
          ${rowsHtml}
        </div>
      `;
    })
    .join('');
}

// ==================== 渲染：分頁 3 自訂分類、細項與支付方式（含拖曳排序） ====================
function renderColorSwatches(containerId, selectedHex, onPick) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = CRAYON_COLORS.map(
    (c) => `
      <button type="button" class="swatch-btn ${c.hex === selectedHex ? 'is-selected' : ''}"
        style="background:${c.hex}" title="${c.name}" data-swatch-hex="${c.hex}" aria-label="${c.name}"></button>
    `
  ).join('');
  el.querySelectorAll('.swatch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      onPick(btn.dataset.swatchHex);
      renderColorSwatches(containerId, btn.dataset.swatchHex, onPick);
    });
  });
}

function renderCategoryColumn(containerId, type) {
  const container = document.getElementById(containerId);
  const cats = getActiveCategories(state, type);

  if (cats.length === 0) {
    container.innerHTML = `<div class="chart-empty" style="padding:18px;"><div class="chart-empty__desc">目前尚無分類</div></div>`;
    return;
  }

  container.innerHTML = cats
    .map(
      (cat) => `
      <div class="category-manage-card" data-cat-id="${escapeHtml(cat.id)}">
        <div class="cat-card-header">
          <div class="cat-card-left">
            <span class="drag-handle cat-drag-handle" title="按住拖曳調整分類順序" aria-label="拖曳分類排序">⠿</span>
            <span class="cat-color-badge" style="background:${sanitizeHexColor(cat.color)}">${escapeHtml(cat.icon)}</span>
            <span class="cat-card-name">${escapeHtml(cat.name)}</span>
          </div>
          <div class="cat-card-actions">
            <button type="button" class="btn btn--soft btn--sm" data-edit-cat="${escapeHtml(cat.id)}">編輯</button>
            <button type="button" class="btn btn--danger btn--sm" data-delete-cat="${escapeHtml(cat.id)}">刪除</button>
          </div>
        </div>

        <div class="sortable-subitems" data-subitems-cat="${escapeHtml(cat.id)}">
          ${
            cat.subitems.length === 0
              ? '<span style="font-size:0.78rem;color:var(--ink-muted);">尚無細項，可從下方新增</span>'
              : cat.subitems
                  .map(
                    (sub, sIdx) => `
                    <span class="draggable-subitem-chip" data-subitem-idx="${sIdx}" title="按住拖曳調整細項順序">
                      <span class="chip-grip">⋮⋮</span>
                      <span>${escapeHtml(sub)}</span>
                      <button type="button" class="chip-remove-btn" data-no-drag="true"
                        data-remove-sub-cat="${escapeHtml(cat.id)}" data-remove-sub-idx="${sIdx}"
                        aria-label="移除 ${escapeHtml(sub)}">×</button>
                    </span>
                  `
                  )
                  .join('')
          }
        </div>

        <div class="inline-add-row">
          <input class="sketch-input" type="text" placeholder="新增細項名稱..." data-inline-sub-input="${escapeHtml(cat.id)}" />
          <button type="button" class="btn btn--soft btn--sm" data-inline-sub-add="${escapeHtml(cat.id)}">+ 新增</button>
        </div>
      </div>
    `
    )
    .join('');

  // 1. 啟用分類卡片垂直拖曳排序
  enableSortable(container, {
    itemSelector: '.category-manage-card',
    handleSelector: '.cat-drag-handle',
    layout: 'vertical',
    onReorder: (fromIdx, toIdx) => {
      const currentCats = getActiveCategories(state, type);
      const reordered = arrayMove(currentCats, fromIdx, toIdx);
      const ops = [];
      reordered.forEach((c, idx) => {
        c.sortOrder = idx;
        c.updatedAt = nextTimestamp(c.updatedAt);
        ops.push({ entity: 'categories', id: c.id });
      });
      commitChange(ops);
      showToast('已更新分類排列順序 🐾');
    },
  });

  // 2. 啟用每個分類內細項 Chips 的自由拖曳排序（自動換行格狀拖曳）
  container.querySelectorAll('.sortable-subitems').forEach((subContainer) => {
    const catId = subContainer.dataset.subitemsCat;
    enableSortable(subContainer, {
      itemSelector: '.draggable-subitem-chip',
      layout: 'grid',
      onReorder: (fromIdx, toIdx) => {
        const cat = state.categories.find((c) => c.id === catId && !c.deletedAt);
        if (!cat) return;
        cat.subitems = arrayMove(cat.subitems, fromIdx, toIdx);
        cat.updatedAt = nextTimestamp(cat.updatedAt);
        commitChange([{ entity: 'categories', id: cat.id }]);
        showToast(`已更新「${cat.name}」細項排列順序 ✨`);
      },
    });
  });
}

function renderPaymentManageList() {
  const listEl = document.getElementById('pm-manage-list');
  const pms = getActivePaymentMethods(state);

  listEl.innerHTML = pms
    .map(
      (pm) => `
      <div class="pm-manage-item" data-pm-id="${escapeHtml(pm.id)}">
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="drag-handle pm-drag-handle" title="按住拖曳調整支付方式順序">⠿</span>
          <strong style="font-size:0.95rem;">${escapeHtml(pm.icon)} ${escapeHtml(pm.name)}</strong>
          ${pm.isCreditCard ? '<span class="cc-tag">信用卡（支援分期）</span>' : '<span class="meta-pill">一般支付</span>'}
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" class="btn btn--soft btn--sm" data-toggle-pm-cc="${escapeHtml(pm.id)}">
            ${pm.isCreditCard ? '改為一般支付' : '設為信用卡'}
          </button>
          <button type="button" class="btn btn--danger btn--sm" data-delete-pm="${escapeHtml(pm.id)}">刪除</button>
        </div>
      </div>
    `
    )
    .join('');

  // 啟用支付方式自由拖曳排序
  enableSortable(listEl, {
    itemSelector: '.pm-manage-item',
    handleSelector: '.pm-drag-handle',
    layout: 'vertical',
    onReorder: (fromIdx, toIdx) => {
      const currentPms = getActivePaymentMethods(state);
      const reordered = arrayMove(currentPms, fromIdx, toIdx);
      const now = new Date().toISOString();
      const ops = [];
      reordered.forEach((p, idx) => {
        p.sortOrder = idx;
        p.updatedAt = now;
        ops.push({ entity: 'paymentMethods', id: p.id });
      });
      commitChange(ops);
      showToast('已更新支付方式順序 💳');
    },
  });
}

function renderCategoriesTab() {
  renderColorSwatches('new-cat-swatches', ui.newCatColor, (hex) => {
    ui.newCatColor = hex;
  });
  renderCategoryColumn('expense-category-list', 'expense');
  renderCategoryColumn('income-category-list', 'income');
  renderPaymentManageList();
}

// ==================== 渲染：編輯分類彈窗內的細項拖曳列 ====================
function renderEditCatModalSubitems() {
  const listEl = document.getElementById('edit-cat-subitems-list');
  if (ui.editCatSubitems.length === 0) {
    listEl.innerHTML = `<div style="font-size:0.82rem;color:var(--ink-muted);padding:8px;">尚未新增細項，請點擊右上角「+ 新增一欄細項」。</div>`;
    return;
  }

  listEl.innerHTML = ui.editCatSubitems
    .map(
      (val, idx) => `
      <div class="modal-subitem-row" data-modal-sub-idx="${idx}">
        <span class="drag-handle modal-sub-handle" title="按住拖曳調整順序">⠿</span>
        <input class="sketch-input modal-subitem-input" type="text" value="${escapeHtml(val)}" data-sub-input-idx="${idx}" placeholder="輸入細項名稱" />
        <button type="button" class="btn btn--danger btn--sm" data-modal-del-sub="${idx}" aria-label="刪除此細項">刪除</button>
      </div>
    `
    )
    .join('');

  // 同步輸入值到暫存陣列
  listEl.querySelectorAll('.modal-subitem-input').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.subInputIdx);
      ui.editCatSubitems[idx] = inp.value;
    });
  });

  // 刪除單一細項列
  listEl.querySelectorAll('[data-modal-del-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.modalDelSub);
      ui.editCatSubitems.splice(idx, 1);
      renderEditCatModalSubitems();
    });
  });

  // 彈窗內細項列垂直拖曳排序
  enableSortable(listEl, {
    itemSelector: '.modal-subitem-row',
    handleSelector: '.modal-sub-handle',
    layout: 'vertical',
    onReorder: (fromIdx, toIdx) => {
      ui.editCatSubitems = arrayMove(ui.editCatSubitems, fromIdx, toIdx);
      renderEditCatModalSubitems();
    },
  });
}

// ==================== 渲染：雲端同步狀態與彈窗 ====================
function renderSyncIndicators(info) {
  const dotClass = `sync-dot sync-dot--${info.status}`;
  const dDot = document.getElementById('desktop-sync-dot');
  const mDot = document.getElementById('mobile-sync-dot');
  if (dDot) dDot.className = dotClass;
  if (mDot) mDot.className = dotClass;

  const statusLabels = {
    local: '本機模式（資料儲存在此裝置，尚未啟用雲端同步）',
    synced: '雲端已同步（手機與網頁即時雙向連動中）',
    syncing: '正在與雲端雙向同步中...',
    offline: `離線模式（已本機暫存，尚有 ${info.pendingCount} 筆變更待連線自動上傳）`,
    error: `同步發生錯誤：${info.error || '請檢查網路與連線設定'}`,
  };

  const statusCard = document.getElementById('sync-status-card');
  if (statusCard) {
    statusCard.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;font-weight:800;margin-bottom:4px;">
        <span class="${dotClass}"></span>
        <span>${escapeHtml(statusLabels[info.status] || statusLabels.local)}</span>
      </div>
      <div style="font-size:0.8rem;color:var(--ink-muted);">
        上次同步時間：${escapeHtml(formatSyncTime(info.lastSyncedAt))}
        ${info.pendingCount > 0 ? ` ・ 待同步變更：${info.pendingCount} 筆` : ''}
      </div>
    `;
  }

  const authWrap = document.getElementById('sync-auth-section');
  if (!authWrap) return;

  if (info.isAuthenticated) {
    authWrap.innerHTML = `
      <div style="background:#EEF7EA;border:2px solid var(--ink);border-radius:14px;padding:12px 14px;">
        <div style="font-weight:800;margin-bottom:8px;">✅ 已登入帳號：${escapeHtml(info.email)}</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="btn btn--primary btn--sm" id="manual-sync-now-btn">🔄 立即雙向同步</button>
          <button type="button" class="btn btn--danger btn--sm" id="cloud-signout-btn">登出帳號</button>
        </div>
      </div>
    `;
    document.getElementById('manual-sync-now-btn').addEventListener('click', async () => {
      try {
        await cloudSync.syncAll();
        showToast('雙向同步完成！☁️');
      } catch (err) {
        showToast(err.message || '同步失敗', 'error');
      }
    });
    document.getElementById('cloud-signout-btn').addEventListener('click', async () => {
      await cloudSync.signOut();
      showToast('已登出雲端帳號（本機資料仍完整保留）', 'info');
    });
  } else {
    authWrap.innerHTML = `
      <form id="cloud-auth-form" style="background:#FFFDF8;border:2px solid var(--ink);border-radius:14px;padding:12px 14px;">
        <div style="font-weight:800;margin-bottom:8px;">👤 登入或註冊同步帳號</div>
        <div class="form-grid-2">
          <div class="form-group" style="margin-bottom:8px;">
            <label class="form-label" for="auth-email">Email 信箱</label>
            <input class="sketch-input" type="email" id="auth-email" placeholder="you@example.com" required />
          </div>
          <div class="form-group" style="margin-bottom:8px;">
            <label class="form-label" for="auth-password">密碼（至少 6 碼）</label>
            <input class="sketch-input" type="password" id="auth-password" minlength="6" placeholder="••••••" required />
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px;">
          <button type="submit" class="btn btn--primary btn--sm" data-auth-mode="signin">登入並同步</button>
          <button type="button" class="btn btn--soft btn--sm" id="cloud-signup-btn">註冊新帳號</button>
        </div>
      </form>
    `;

    const authForm = document.getElementById('cloud-auth-form');
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('auth-email').value;
      const passwordInput = document.getElementById('auth-password');
      const password = passwordInput.value;
      passwordInput.value = '';
      try {
        await cloudSync.signIn(email, password);
        showToast('登入成功！已啟動即時跨裝置同步 ☁️');
      } catch (err) {
        showToast(err.message || '登入失敗', 'error');
      }
    });

    document.getElementById('cloud-signup-btn').addEventListener('click', async () => {
      const email = document.getElementById('auth-email').value;
      const passwordInput = document.getElementById('auth-password');
      const password = passwordInput.value;
      if (!email || password.length < 6) {
        showToast('請輸入有效 Email 與至少 6 碼密碼', 'error');
        return;
      }
      passwordInput.value = '';
      try {
        const res = await cloudSync.signUp(email, password);
        if (res.needsEmailConfirm) {
          showToast('註冊成功！請至信箱點擊驗證連結後再登入 ✉️', 'info');
        } else {
          showToast('註冊並登入成功！已啟動即時同步 ☁️');
        }
      } catch (err) {
        showToast(err.message || '註冊失敗', 'error');
      }
    });
  }
}

// ==================== 全畫面渲染入口 ====================
function renderAll() {
  renderKpisAndBudget();
  renderPaymentSummary();
  renderTxFormOptions();
  renderCharts();
  renderTransactionList();
  if (ui.activeTab === 'recurring') {
    renderRecurringTab();
  }
  if (ui.activeTab === 'categories') {
    renderCategoriesTab();
  }
  cloudSync.emitStatus();
}

// ==================== 事件綁定 ====================
function initEventListeners() {
  // 導航切換（桌機＋手機底部列＋文內跳轉連結）
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      switchTab(btn.dataset.jumpTab);
    });
  });

  // 各支付方式消費累計：預設收合，點選標題列切換展開／收合
  const pmToggleEl = document.getElementById('payment-summary-toggle');
  const togglePaymentSummary = () => {
    ui.paymentSummaryExpanded = !ui.paymentSummaryExpanded;
    const card = document.getElementById('payment-summary-card');
    const body = document.getElementById('payment-summary-body');
    const label = document.getElementById('payment-summary-toggle-label');
    if (card) card.classList.toggle('is-collapsed', !ui.paymentSummaryExpanded);
    if (body) body.hidden = !ui.paymentSummaryExpanded;
    if (pmToggleEl) pmToggleEl.setAttribute('aria-expanded', String(ui.paymentSummaryExpanded));
    if (label) label.textContent = ui.paymentSummaryExpanded ? '收合 ▴' : '點此展開 ▾';
  };
  if (pmToggleEl) {
    pmToggleEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-jump-tab]')) return;
      togglePaymentSummary();
    });
    pmToggleEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        togglePaymentSummary();
      }
    });
  }

  // 支付方式頁籤切換（一次只顯示一種支付方式）
  document.getElementById('payment-summary-grid').addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-summary-pm]');
    if (!tabBtn) return;
    ui.selectedSummaryPaymentId = tabBtn.dataset.summaryPm;
    renderPaymentSummary();
  });

  // 關閉彈窗按鈕與背景點擊關閉
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.remove('is-open');
    });
  });

  // 開啟同步彈窗
  const openSync = () => {
    document.getElementById('supabase-url-input').value = cloudSync.config.supabaseUrl;
    document.getElementById('supabase-key-input').value = cloudSync.config.supabaseAnonKey;
    document.getElementById('sync-auto-toggle').checked = cloudSync.config.autoSync;
    cloudSync.emitStatus();
    openModal('sync-modal');
  };
  document.getElementById('open-sync-modal-btn').addEventListener('click', openSync);
  document.getElementById('mobile-sync-modal-btn').addEventListener('click', openSync);

  // 儲存 Supabase 連線設定（含嚴格 HTTPS 網域驗證）
  document.getElementById('sync-config-form').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      cloudSync.saveConfig({
        supabaseUrl: document.getElementById('supabase-url-input').value,
        supabaseAnonKey: document.getElementById('supabase-key-input').value,
        autoSync: document.getElementById('sync-auto-toggle').checked,
      });
      showToast('已儲存雲端連線設定 ☁️');
    } catch (err) {
      showToast(err.message || '連線設定格式錯誤', 'error');
    }
  });

  // 複製 Supabase 建表 SQL
  document.getElementById('copy-sql-btn').addEventListener('click', async () => {
    try {
      const res = await fetch('./supabase/schema.sql');
      const sql = await res.text();
      await navigator.clipboard.writeText(sql);
      showToast('已複製 Supabase 建表 SQL！請貼到 SQL Editor 執行 📋');
    } catch (_) {
      showToast('無法自動複製，請直接開啟專案內的 supabase/schema.sql 檔案', 'info');
    }
  });

  // 記帳表單：支出／收入切換
  document.querySelectorAll('#tx-form .type-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.formType = btn.dataset.type;
      document.getElementById('tx-subitem').value = '';
      renderTxFormOptions();
    });
  });

  // 記帳表單：選擇分類／支付方式／細項下拉式選單
  document.getElementById('tx-category').addEventListener('change', (e) => {
    ui.selectedCategoryId = e.target.value;
    document.getElementById('tx-subitem').value = '';
    renderTxFormOptions();
  });

  document.getElementById('tx-payment').addEventListener('change', (e) => {
    ui.selectedPaymentId = e.target.value;
    renderTxFormOptions();
  });

  bindSubitemSelect('tx-subitem-select', 'tx-subitem');

  document.getElementById('tx-installments').addEventListener('change', updateInstallmentPreview);
  document.getElementById('tx-amount').addEventListener('input', updateInstallmentPreview);

  // 記帳表單送出（支援一次付清與信用卡 2–24 期自動拆帳）
  document.getElementById('tx-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('tx-date').value || getTodayStr();
    const amount = Math.round(Number(document.getElementById('tx-amount').value) || 0);
    if (amount <= 0) {
      showToast('請輸入大於 0 的金額', 'error');
      return;
    }

    const cat = getActiveCategories(state, ui.formType).find((c) => c.id === ui.selectedCategoryId);
    const pm = getActivePaymentMethods(state).find((p) => p.id === ui.selectedPaymentId);
    if (!cat || !pm) {
      showToast('請先選擇分類與支付方式', 'error');
      return;
    }

    const rawSubitem = document.getElementById('tx-subitem').value.trim();
    const note = document.getElementById('tx-note').value.trim();
    const instCount =
      ui.formType === 'expense' && pm.isCreditCard
        ? Number(document.getElementById('tx-installments').value) || 0
        : 0;

    const now = new Date().toISOString();
    const ops = [];

    if (instCount >= 2) {
      const groupId = generateId('inst');
      const base = Math.floor(amount / instCount);
      const remainder = amount - base * instCount;
      for (let i = 0; i < instCount; i++) {
        const txId = generateId('tx');
        const periodAmount = i === 0 ? base + remainder : base;
        const periodDate = addMonthsToDateStr(date, i);
        state.transactions.push({
          id: txId,
          type: 'expense',
          date: periodDate,
          amount: periodAmount,
          categoryId: cat.id,
          paymentMethodId: pm.id,
          subitem: rawSubitem || cat.name,
          note,
          installmentGroupId: groupId,
          installmentIndex: i + 1,
          installmentTotal: instCount,
          recurringId: null,
          recurringYm: null,
          updatedAt: now,
          deletedAt: null,
        });
        ops.push({ entity: 'transactions', id: txId });
      }
      showToast(`已建立 ${instCount} 期信用卡分期紀錄！💳`);
    } else {
      const txId = generateId('tx');
      state.transactions.push({
        id: txId,
        type: ui.formType,
        date,
        amount,
        categoryId: cat.id,
        paymentMethodId: pm.id,
        subitem: rawSubitem || cat.name,
        note,
        installmentGroupId: null,
        installmentIndex: null,
        installmentTotal: null,
        recurringId: null,
        recurringYm: null,
        updatedAt: now,
        deletedAt: null,
      });
      ops.push({ entity: 'transactions', id: txId });
      showToast('已寫進小畫本！✏️');
    }

    // 重設金額、細項、附註與分期
    document.getElementById('tx-amount').value = '';
    document.getElementById('tx-subitem').value = '';
    document.getElementById('tx-note').value = '';
    document.getElementById('tx-installments').value = '0';

    commitChange(ops);
  });

  // 圖表月份／年份切換
  document.getElementById('donut-month-picker').addEventListener('change', (e) => {
    ui.donutMonth = e.target.value || getCurrentYearMonth();
    renderCharts();
  });

  document.getElementById('annual-year-select').addEventListener('change', (e) => {
    ui.annualYear = Number(e.target.value) || getCurrentYear();
    renderCharts();
  });

  // 明細篩選列與月份切換
  document.getElementById('ledger-range-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-range]');
    if (!btn) return;
    ui.ledgerRange = btn.dataset.range;
    renderTransactionList();
  });

  const shiftLedgerMonth = (delta) => {
    const base = ui.ledgerMonth || getCurrentYearMonth();
    const [yStr, mStr] = base.split('-');
    const shifted = addMonthsToDateStr(`${yStr}-${mStr}-01`, delta);
    ui.ledgerMonth = shifted.slice(0, 7);
    ui.ledgerRange = 'month';
    renderTransactionList();
  };

  document.getElementById('ledger-month-picker').addEventListener('change', (e) => {
    ui.ledgerMonth = e.target.value || getCurrentYearMonth();
    ui.ledgerRange = 'month';
    renderTransactionList();
  });
  document.getElementById('ledger-month-prev').addEventListener('click', () => shiftLedgerMonth(-1));
  document.getElementById('ledger-month-next').addEventListener('click', () => shiftLedgerMonth(1));
  document.getElementById('filter-type').addEventListener('change', (e) => {
    ui.filterType = e.target.value;
    renderTransactionList();
  });
  document.getElementById('filter-category').addEventListener('change', (e) => {
    ui.filterCategory = e.target.value;
    renderTransactionList();
  });
  document.getElementById('filter-payment').addEventListener('change', (e) => {
    ui.filterPayment = e.target.value;
    renderTransactionList();
  });
  document.getElementById('filter-keyword').addEventListener('input', (e) => {
    ui.filterKeyword = e.target.value;
    renderTransactionList();
  });

  // 開啟編輯收支彈窗
  document.getElementById('tx-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-edit-tx]');
    if (!btn) return;
    openEditTxModal(btn.dataset.editTx);
  });

  document.getElementById('edit-tx-type').addEventListener('change', () => {
    document.getElementById('edit-tx-subitem').value = '';
    populateEditTxCategorySelect(document.getElementById('edit-tx-type').value);
  });
  document.getElementById('edit-tx-category').addEventListener('change', () => {
    document.getElementById('edit-tx-subitem').value = '';
    renderEditTxSubitemSelect(document.getElementById('edit-tx-category').value, '');
  });
  bindSubitemSelect('edit-tx-subitem-select', 'edit-tx-subitem');

  // 儲存收支編輯
  document.getElementById('edit-tx-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-tx-id').value;
    const tx = state.transactions.find((t) => t.id === id);
    if (!tx) return;

    tx.type = document.getElementById('edit-tx-type').value;
    tx.date = document.getElementById('edit-tx-date').value;
    tx.categoryId = document.getElementById('edit-tx-category').value;
    tx.amount = Math.max(1, Math.round(Number(document.getElementById('edit-tx-amount').value) || 0));
    tx.paymentMethodId = document.getElementById('edit-tx-payment').value;
    tx.subitem = document.getElementById('edit-tx-subitem').value.trim();
    tx.note = document.getElementById('edit-tx-note').value.trim();
    tx.updatedAt = new Date().toISOString();

    closeModal('edit-tx-modal');
    commitChange([{ entity: 'transactions', id: tx.id }]);
    showToast('已儲存收支修改 💾');
  });

  // 刪除收支紀錄（軟刪除，確保多裝置同步刪除）
  document.getElementById('delete-tx-btn').addEventListener('click', () => {
    const id = document.getElementById('edit-tx-id').value;
    const tx = state.transactions.find((t) => t.id === id);
    if (!tx) return;
    const now = new Date().toISOString();
    tx.deletedAt = now;
    tx.updatedAt = now;
    closeModal('edit-tx-modal');
    commitChange([{ entity: 'transactions', id: tx.id }]);
    showToast('已刪除該筆收支紀錄 🗑️', 'info');
  });

  // ---------- 固定支出事件 ----------
  document.getElementById('rec-category').addEventListener('change', () => {
    document.getElementById('rec-subitem').value = '';
    renderRecurringTab();
  });
  bindSubitemSelect('rec-subitem-select', 'rec-subitem');
  document.getElementById('rec-year-select').addEventListener('change', (e) => {
    ui.recYear = Number(e.target.value) || getCurrentYear();
    renderRecurringTab();
  });

  document.getElementById('rec-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('rec-name').value.trim();
    const amount = Math.round(Number(document.getElementById('rec-amount').value) || 0);
    if (!name || amount <= 0) return;
    const now = new Date().toISOString();
    const id = generateId('rec');
    state.recurringExpenses.push({
      id,
      name,
      cycle: document.getElementById('rec-cycle').value,
      amount,
      categoryId: document.getElementById('rec-category').value,
      paymentMethodId: document.getElementById('rec-payment').value,
      subitem: document.getElementById('rec-subitem').value.trim() || name,
      startDate: document.getElementById('rec-start-date').value || getTodayStr(),
      note: document.getElementById('rec-note').value.trim(),
      sortOrder: getActiveRecurring(state).length,
      updatedAt: now,
      deletedAt: null,
    });
    e.target.reset();
    document.getElementById('rec-start-date').value = getTodayStr();
    commitChange([{ entity: 'recurringExpenses', id }]);
    showToast(`已新增固定支出「${name}」🔁`);
  });

  document.getElementById('recurring-list').addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-edit-rec]');
    if (editBtn) {
      openEditRecModal(editBtn.dataset.editRec);
      return;
    }

    const delBtn = e.target.closest('[data-delete-rec]');
    if (!delBtn) return;
    const rec = state.recurringExpenses.find((r) => r.id === delBtn.dataset.deleteRec);
    if (!rec) return;
    const now = nextTimestamp(rec.updatedAt);
    rec.deletedAt = now;
    rec.updatedAt = now;
    commitChange([{ entity: 'recurringExpenses', id: rec.id }]);
    showToast('已刪除固定支出項目', 'info');
  });

  // 編輯固定支出彈窗事件
  document.getElementById('edit-rec-category').addEventListener('change', () => {
    document.getElementById('edit-rec-subitem').value = '';
    renderEditRecSubitemSelect(document.getElementById('edit-rec-category').value, '');
  });
  bindSubitemSelect('edit-rec-subitem-select', 'edit-rec-subitem');
  document.getElementById('edit-rec-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-rec-id').value;
    const rec = state.recurringExpenses.find((r) => r.id === id);
    if (!rec) return;

    const name = document.getElementById('edit-rec-name').value.trim();
    const amount = Math.round(Number(document.getElementById('edit-rec-amount').value) || 0);
    if (!name || amount <= 0) {
      showToast('請輸入有效的固定支出名稱與大於 0 的金額', 'error');
      return;
    }

    rec.name = name;
    rec.cycle = document.getElementById('edit-rec-cycle').value;
    rec.amount = amount;
    rec.startDate = document.getElementById('edit-rec-start-date').value || rec.startDate;
    rec.categoryId = document.getElementById('edit-rec-category').value;
    rec.paymentMethodId = document.getElementById('edit-rec-payment').value;
    rec.subitem = document.getElementById('edit-rec-subitem').value.trim() || name;
    rec.note = document.getElementById('edit-rec-note').value.trim();
    rec.updatedAt = nextTimestamp(rec.updatedAt);

    closeModal('edit-rec-modal');
    commitChange([{ entity: 'recurringExpenses', id: rec.id }]);
    showToast(`已更新固定支出「${rec.name}」💾`);
  });
  document.getElementById('delete-rec-modal-btn').addEventListener('click', () => {
    const id = document.getElementById('edit-rec-id').value;
    const rec = state.recurringExpenses.find((r) => r.id === id);
    if (!rec) return;
    const now = nextTimestamp(rec.updatedAt);
    rec.deletedAt = now;
    rec.updatedAt = now;
    closeModal('edit-rec-modal');
    commitChange([{ entity: 'recurringExpenses', id: rec.id }]);
    showToast('已刪除固定支出項目 🗑️', 'info');
  });

  // 一鍵防重複寫入全年度固定支出
  document.getElementById('rec-batch-post-btn').addEventListener('click', () => {
    const recs = getActiveRecurring(state);
    if (recs.length === 0) {
      showToast('請先新增至少一筆固定支出項目', 'info');
      return;
    }
    const existingKeys = new Set(
      getActiveTransactions(state)
        .filter((t) => t.recurringId && t.recurringYm)
        .map((t) => `${t.recurringId}__${t.recurringYm}`)
    );

    const now = new Date().toISOString();
    const ops = [];
    let added = 0;
    let skipped = 0;

    for (const r of recs) {
      const occs = computeRecurringOccurrences(r, ui.recYear);
      for (const occ of occs) {
        const key = `${r.id}__${occ.ym}`;
        if (existingKeys.has(key)) {
          skipped++;
          continue;
        }
        const txId = generateId('tx');
        state.transactions.push({
          id: txId,
          type: 'expense',
          date: occ.date,
          amount: r.amount,
          categoryId: r.categoryId,
          paymentMethodId: r.paymentMethodId,
          subitem: r.subitem || r.name,
          note: r.note ? `[固定支出] ${r.note}` : `[固定支出] ${r.name}`,
          installmentGroupId: null,
          installmentIndex: null,
          installmentTotal: null,
          recurringId: r.id,
          recurringYm: occ.ym,
          updatedAt: now,
          deletedAt: null,
        });
        existingKeys.add(key);
        ops.push({ entity: 'transactions', id: txId });
        added++;
      }
    }

    if (added > 0) {
      commitChange(ops);
      showToast(`已寫入 ${ui.recYear} 年共 ${added} 筆固定支出（略過 ${skipped} 筆已入帳）✍️`);
    } else {
      showToast(`${ui.recYear} 年度固定支出皆已入帳，無需重複寫入 ✨`, 'info');
    }
  });

  // ---------- 分類、細項、支付方式與備份事件 ----------
  // 新增分類
  document.getElementById('add-cat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const type = document.getElementById('new-cat-type').value;
    const icon = document.getElementById('new-cat-icon').value.trim() || '🏷️';
    const name = document.getElementById('new-cat-name').value.trim();
    if (!name) return;

    const rawSubs = document.getElementById('new-cat-subitems').value;
    const subitems = rawSubs
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const now = new Date().toISOString();
    const id = generateId('cat');
    const existingCount = getActiveCategories(state, type).length;

    state.categories.push({
      id,
      type,
      name,
      icon,
      color: ui.newCatColor,
      subitems,
      sortOrder: existingCount,
      updatedAt: now,
      deletedAt: null,
    });

    document.getElementById('new-cat-name').value = '';
    document.getElementById('new-cat-subitems').value = '';
    commitChange([{ entity: 'categories', id }]);
    showToast(`已新增分類「${icon} ${name}」🎨`);
  });

  // 分類欄位操作（移除細項、快速新增細項、編輯分類、刪除分類）
  const handleCategoryListClick = (e) => {
    const removeSubBtn = e.target.closest('[data-remove-sub-cat]');
    if (removeSubBtn) {
      const cat = state.categories.find((c) => c.id === removeSubBtn.dataset.removeSubCat);
      const idx = Number(removeSubBtn.dataset.removeSubIdx);
      if (cat && idx >= 0 && idx < cat.subitems.length) {
        cat.subitems.splice(idx, 1);
        cat.updatedAt = nextTimestamp(cat.updatedAt);
        commitChange([{ entity: 'categories', id: cat.id }]);
      }
      return;
    }

    const addSubBtn = e.target.closest('[data-inline-sub-add]');
    if (addSubBtn) {
      const catId = addSubBtn.dataset.inlineSubAdd;
      const input = addSubBtn.closest('.inline-add-row')?.querySelector('input');
      const val = input?.value.trim();
      if (!val) return;
      const cat = state.categories.find((c) => c.id === catId);
      if (!cat) return;
      if (!cat.subitems.includes(val)) {
        cat.subitems.push(val);
        cat.updatedAt = nextTimestamp(cat.updatedAt);
        commitChange([{ entity: 'categories', id: cat.id }]);
        showToast(`已新增細項「${val}」`);
      }
      return;
    }

    const editCatBtn = e.target.closest('[data-edit-cat]');
    if (editCatBtn) {
      openEditCatModal(editCatBtn.dataset.editCat);
      return;
    }

    const delCatBtn = e.target.closest('[data-delete-cat]');
    if (delCatBtn) {
      const cat = state.categories.find((c) => c.id === delCatBtn.dataset.deleteCat);
      if (!cat) return;
      const siblings = getActiveCategories(state, cat.type);
      if (siblings.length <= 1) {
        showToast('至少需保留一個分類喔！', 'error');
        return;
      }
      openConfirmModal(
        `刪除「${cat.name}」分類？`,
        '刪除後不會遺失歷史收支紀錄，但無法再選擇此分類記帳。',
        () => {
          const now = new Date().toISOString();
          cat.deletedAt = now;
          cat.updatedAt = now;
          ensureValidSelections();
          commitChange([{ entity: 'categories', id: cat.id }]);
          showToast(`已刪除分類「${cat.name}」`, 'info');
        }
      );
    }
  };

  document.getElementById('expense-category-list').addEventListener('click', handleCategoryListClick);
  document.getElementById('income-category-list').addEventListener('click', handleCategoryListClick);

  // 細項快速輸入框按 Enter 直接新增（透過 DOM 鄰近節點查找，避免選擇器注入）
  const handleInlineSubKeydown = (e) => {
    if (e.key !== 'Enter') return;
    const input = e.target.closest('[data-inline-sub-input]');
    if (!input) return;
    e.preventDefault();
    const btn = input.closest('.inline-add-row')?.querySelector('[data-inline-sub-add]');
    if (btn) btn.click();
  };
  document.getElementById('expense-category-list').addEventListener('keydown', handleInlineSubKeydown);
  document.getElementById('income-category-list').addEventListener('keydown', handleInlineSubKeydown);

  // 編輯分類彈窗事件
  document.getElementById('modal-add-subitem-row-btn').addEventListener('click', () => {
    ui.editCatSubitems.push('');
    renderEditCatModalSubitems();
  });

  document.getElementById('edit-cat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-cat-id').value;
    const cat = state.categories.find((c) => c.id === id);
    if (!cat) return;

    // 直接由目前表單中的細項輸入框讀取最新值，避免行動裝置中文輸入法未失焦時遺漏最後編輯字元
    const liveSubinputs = Array.from(
      document.querySelectorAll('#edit-cat-subitems-list .modal-subitem-input')
    );
    const collectedSubitems =
      liveSubinputs.length > 0
        ? liveSubinputs.map((inp) => inp.value.trim()).filter(Boolean)
        : ui.editCatSubitems.map((s) => s.trim()).filter(Boolean);

    cat.icon = document.getElementById('edit-cat-icon').value.trim() || '🏷️';
    cat.name = document.getElementById('edit-cat-name').value.trim() || cat.name;
    cat.color = ui.editCatColor;
    cat.subitems = collectedSubitems;
    cat.updatedAt = nextTimestamp(cat.updatedAt);

    closeModal('edit-cat-modal');
    commitChange([{ entity: 'categories', id: cat.id }]);
    showToast(`已更新「${cat.name}」分類與細項順序 💾`);
  });

  // 新增／編輯／刪除支付方式
  document.getElementById('add-pm-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const icon = document.getElementById('new-pm-icon').value.trim() || '💳';
    const name = document.getElementById('new-pm-name').value.trim();
    const isCreditCard = document.getElementById('new-pm-credit').checked;
    if (!name) return;

    const now = new Date().toISOString();
    const id = generateId('pm');
    state.paymentMethods.push({
      id,
      name,
      icon,
      isCreditCard,
      sortOrder: getActivePaymentMethods(state).length,
      updatedAt: now,
      deletedAt: null,
    });
    document.getElementById('new-pm-name').value = '';
    document.getElementById('new-pm-credit').checked = false;
    commitChange([{ entity: 'paymentMethods', id }]);
    showToast(`已新增支付方式「${icon} ${name}」`);
  });

  document.getElementById('pm-manage-list').addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('[data-toggle-pm-cc]');
    if (toggleBtn) {
      const pm = state.paymentMethods.find((p) => p.id === toggleBtn.dataset.togglePmCc);
      if (!pm) return;
      pm.isCreditCard = !pm.isCreditCard;
      pm.updatedAt = new Date().toISOString();
      commitChange([{ entity: 'paymentMethods', id: pm.id }]);
      showToast(`已將「${pm.name}」設為${pm.isCreditCard ? '信用卡（支援分期）' : '一般支付'}`);
      return;
    }

    const delBtn = e.target.closest('[data-delete-pm]');
    if (delBtn) {
      const activePms = getActivePaymentMethods(state);
      if (activePms.length <= 1) {
        showToast('至少需保留一種支付方式喔！', 'error');
        return;
      }
      const pm = state.paymentMethods.find((p) => p.id === delBtn.dataset.deletePm);
      if (!pm) return;
      const now = new Date().toISOString();
      pm.deletedAt = now;
      pm.updatedAt = now;
      ensureValidSelections();
      commitChange([{ entity: 'paymentMethods', id: pm.id }]);
      showToast(`已刪除支付方式「${pm.name}」`, 'info');
    }
  });

  // JSON 匯出、JSON 匯入、CSV 匯出與清空重設
  document.getElementById('export-json-btn').addEventListener('click', () => {
    const content = exportStateToJson(state);
    downloadTextFile(`sketchbook_ledger_${getTodayStr()}.json`, content);
    showToast('已匯出 JSON 完整備份檔 💾');
  });

  document.getElementById('import-json-btn').addEventListener('click', () => {
    document.getElementById('import-json-input').click();
  });

  document.getElementById('import-json-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) {
        throw new Error('備份檔案超過 5 MB 上限');
      }
      const text = await file.text();
      const imported = parseImportedJson(text, state);
      state = imported;
      ensureValidSelections();
      saveState(state);
      cloudSync.schedulePush();
      renderAll();
      showToast(`匯入成功！共載入 ${getActiveTransactions(state).length} 筆收支與 ${getActiveCategories(state).length} 個分類 📥`);
    } catch (err) {
      showToast(`匯入失敗：${err.message}`, 'error');
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('export-csv-btn').addEventListener('click', () => {
    const csv = exportTransactionsToCsv(state);
    downloadTextFile(`sketchbook_ledger_${getTodayStr()}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('已匯出 CSV 表格檔（可用 Excel / Google 試算表開啟）📊');
  });

  document.getElementById('reset-all-btn').addEventListener('click', () => {
    openConfirmModal(
      '🤔 清空所有記帳資料？',
      '這將清空本機所有收支明細、固定支出並回復預設分類與支付方式。建議先匯出 JSON 備份喔！',
      () => {
        const now = new Date().toISOString();
        // 若已登入雲端，將既有資料標為軟刪除並推回預設資料
        const prevTxs = state.transactions.map((t) => ({ ...t, deletedAt: now, updatedAt: now }));
        const prevRecs = state.recurringExpenses.map((r) => ({ ...r, deletedAt: now, updatedAt: now }));
        state = createInitialState();
        state.transactions = prevTxs;
        state.recurringExpenses = prevRecs;
        const ops = [
          ...prevTxs.map((t) => ({ entity: 'transactions', id: t.id })),
          ...prevRecs.map((r) => ({ entity: 'recurringExpenses', id: r.id })),
          ...state.categories.map((c) => ({ entity: 'categories', id: c.id })),
          ...state.paymentMethods.map((p) => ({ entity: 'paymentMethods', id: p.id })),
          { entity: 'settings', id: 'user_settings' },
        ];
        ensureValidSelections();
        commitChange(ops);
        showToast('已清空紀錄，歡迎重新開始！✨', 'info');
      }
    );
  });

  // 通用確認彈窗執行
  document.getElementById('confirm-modal-ok-btn').addEventListener('click', () => {
    const fn = ui.pendingConfirmAction;
    ui.pendingConfirmAction = null;
    closeModal('confirm-modal');
    if (typeof fn === 'function') fn();
  });
}

// ==================== 編輯彈窗開啟輔助函式 ====================
function populateEditTxCategorySelect(type, selectedId = '', currentSubitem = '') {
  const cats = getActiveCategories(state, type);
  const el = document.getElementById('edit-tx-category');
  el.innerHTML = cats
    .map(
      (c) =>
        `<option value="${escapeHtml(c.id)}" ${c.id === selectedId ? 'selected' : ''}>${escapeHtml(c.icon)} ${escapeHtml(c.name)}</option>`
    )
    .join('');
  renderEditTxSubitemSelect(el.value, currentSubitem);
}

function renderEditTxSubitemSelect(catId, currentSubitem = '') {
  const cat = state.categories.find((c) => c.id === catId);
  populateSubitemSelect(
    document.getElementById('edit-tx-subitem-select'),
    document.getElementById('edit-tx-subitem'),
    cat?.subitems || [],
    currentSubitem
  );
}

function openEditTxModal(txId) {
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) return;
  document.getElementById('edit-tx-id').value = tx.id;
  document.getElementById('edit-tx-type').value = tx.type;
  document.getElementById('edit-tx-date').value = tx.date;
  document.getElementById('edit-tx-amount').value = tx.amount;
  document.getElementById('edit-tx-note').value = tx.note || '';

  populateEditTxCategorySelect(tx.type, tx.categoryId, tx.subitem || '');

  const pms = getActivePaymentMethods(state);
  document.getElementById('edit-tx-payment').innerHTML = pms
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}" ${p.id === tx.paymentMethodId ? 'selected' : ''}>${escapeHtml(p.icon)} ${escapeHtml(p.name)}</option>`
    )
    .join('');

  openModal('edit-tx-modal');
}

function openEditCatModal(catId) {
  const cat = state.categories.find((c) => c.id === catId);
  if (!cat) return;
  document.getElementById('edit-cat-id').value = cat.id;
  document.getElementById('edit-cat-icon').value = cat.icon;
  document.getElementById('edit-cat-name').value = cat.name;
  ui.editCatColor = cat.color || CRAYON_COLORS[0].hex;
  ui.editCatSubitems = [...cat.subitems];

  renderColorSwatches('edit-cat-swatches', ui.editCatColor, (hex) => {
    ui.editCatColor = hex;
  });
  renderEditCatModalSubitems();
  openModal('edit-cat-modal');
}

function renderEditRecSubitemSelect(catId, currentSubitem = '') {
  const cat = state.categories.find((c) => c.id === catId);
  populateSubitemSelect(
    document.getElementById('edit-rec-subitem-select'),
    document.getElementById('edit-rec-subitem'),
    cat?.subitems || [],
    currentSubitem
  );
}

function openEditRecModal(recId) {
  const rec = state.recurringExpenses.find((r) => r.id === recId && !r.deletedAt);
  if (!rec) return;
  document.getElementById('edit-rec-id').value = rec.id;
  document.getElementById('edit-rec-name').value = rec.name || '';
  document.getElementById('edit-rec-cycle').value = rec.cycle || 'monthly';
  document.getElementById('edit-rec-amount').value = rec.amount;
  document.getElementById('edit-rec-start-date').value = rec.startDate || getTodayStr();
  document.getElementById('edit-rec-note').value = rec.note || '';

  const expCats = getActiveCategories(state, 'expense');
  document.getElementById('edit-rec-category').innerHTML = expCats
    .map(
      (c) =>
        `<option value="${escapeHtml(c.id)}" ${c.id === rec.categoryId ? 'selected' : ''}>${escapeHtml(c.icon)} ${escapeHtml(c.name)}</option>`
    )
    .join('');
  renderEditRecSubitemSelect(document.getElementById('edit-rec-category').value, rec.subitem || '');

  const pms = getActivePaymentMethods(state);
  document.getElementById('edit-rec-payment').innerHTML = pms
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}" ${p.id === rec.paymentMethodId ? 'selected' : ''}>${escapeHtml(p.icon)} ${escapeHtml(p.name)}</option>`
    )
    .join('');

  openModal('edit-rec-modal');
}

// ==================== 初始化啟動 ====================
function bootstrap() {
  // 掛載手繪貓咪 SVG 插畫
  document.getElementById('header-cats-mount').innerHTML = renderHeaderCatsSvg();
  document.getElementById('peeking-cat-mount').innerHTML = renderPeekingCatSvg();
  document.getElementById('sleeping-cat-mount').innerHTML = renderSleepingCatSvg();
  document.getElementById('yarn-cat-mount').innerHTML = renderYarnCatSvg();

  // 初始化預設日期與 0–24 期分期選項
  const today = getTodayStr();
  document.getElementById('tx-date').value = today;
  document.getElementById('rec-start-date').value = today;

  const instSelect = document.getElementById('tx-installments');
  const instOpts = [
    `<option value="0">0 期（不分期／一次付清）</option>`,
    `<option value="1">1 期（一次付清）</option>`,
  ];
  for (let i = 2; i <= 24; i++) {
    instOpts.push(`<option value="${i}">分 ${i} 期</option>`);
  }
  instSelect.innerHTML = instOpts.join('');

  ensureValidSelections();
  initEventListeners();
  renderAll();

  // 啟動雲端自動還原連線與即時同步
  cloudSync.init();

  // 註冊 PWA Service Worker（支援手機加入主畫面與離線運作）
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // 本機非 HTTPS 或 file:// 環境時靜默忽略
      });
    });
  }
}

bootstrap();
