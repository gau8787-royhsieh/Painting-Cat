/**
 * 手繪風格 SVG 圖表模組：
 * 1. 每月各項支出佔比大餅圖（粗墨線＋粉蠟筆配色＋圖例）
 * 2. 年度收支曲線圖（平滑面積曲線＋可愛貓掌資料節點＋互動提示）
 */
import { escapeHtml, formatCurrency, sanitizeHexColor } from './utils.js';

/** 繪製每月支出佔比甜甜圈大餅圖 */
export function renderExpenseDonutChart(container, { transactions, categories, yearMonth }) {
  if (!container) return;

  const monthExpenses = transactions.filter(
    (t) => t.type === 'expense' && t.date.startsWith(yearMonth)
  );

  if (monthExpenses.length === 0) {
    container.innerHTML = `
      <div class="chart-empty">
        <div class="chart-empty__icon">🎨</div>
        <div class="chart-empty__title">這個月還沒有支出紀錄喔！</div>
        <div class="chart-empty__desc">新增支出後，這裡會顯示各分類佔比與金額喔！</div>
      </div>
    `;
    return;
  }

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totalsByCat = new Map();
  let grandTotal = 0;

  for (const tx of monthExpenses) {
    const prev = totalsByCat.get(tx.categoryId) || 0;
    totalsByCat.set(tx.categoryId, prev + tx.amount);
    grandTotal += tx.amount;
  }

  const slices = Array.from(totalsByCat.entries())
    .map(([catId, amount]) => {
      const cat = catMap.get(catId);
      return {
        id: catId,
        name: cat ? cat.name : '未分類',
        icon: cat ? cat.icon : '🏷️',
        color: sanitizeHexColor(cat ? cat.color : '#F2B46D'),
        amount,
        ratio: grandTotal > 0 ? amount / grandTotal : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 92;
  const innerR = 52;

  let currentAngle = -Math.PI / 2;
  const paths = slices
    .map((s) => {
      // 單一分類佔 100% 時改用完整圓環避免 SVG 弧線首尾重疊消失
      if (slices.length === 1) {
        return `
          <circle cx="${cx}" cy="${cy}" r="${(outerR + innerR) / 2}"
            fill="none" stroke="${escapeHtml(s.color)}" stroke-width="${outerR - innerR}" />
          <circle cx="${cx}" cy="${cy}" r="${outerR}" fill="none" stroke="#2D2620" stroke-width="2.5" />
          <circle cx="${cx}" cy="${cy}" r="${innerR}" fill="#FFFDF8" stroke="#2D2620" stroke-width="2.5" />
        `;
      }

      const angle = s.ratio * Math.PI * 2;
      const endAngle = currentAngle + angle;
      const largeArc = angle > Math.PI ? 1 : 0;

      const x1 = cx + outerR * Math.cos(currentAngle);
      const y1 = cy + outerR * Math.sin(currentAngle);
      const x2 = cx + outerR * Math.cos(endAngle);
      const y2 = cy + outerR * Math.sin(endAngle);

      const ix1 = cx + innerR * Math.cos(endAngle);
      const iy1 = cy + innerR * Math.sin(endAngle);
      const ix2 = cx + innerR * Math.cos(currentAngle);
      const iy2 = cy + innerR * Math.sin(currentAngle);

      const d = [
        `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
        `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
        `L ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
        `A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2.toFixed(2)} ${iy2.toFixed(2)}`,
        'Z',
      ].join(' ');

      currentAngle = endAngle;
      return `
        <path class="donut-slice" d="${d}" fill="${escapeHtml(s.color)}"
          stroke="#2D2620" stroke-width="2.4" stroke-linejoin="round">
          <title>${escapeHtml(s.icon)} ${escapeHtml(s.name)}：${formatCurrency(s.amount)} (${(s.ratio * 100).toFixed(1)}%)</title>
        </path>
      `;
    })
    .join('');

  const legendHtml = slices
    .map(
      (s) => `
      <div class="donut-legend-item">
        <span class="donut-legend-dot" style="background:${escapeHtml(s.color)}"></span>
        <span class="donut-legend-name">${escapeHtml(s.icon)} ${escapeHtml(s.name)}</span>
        <span class="donut-legend-amount">${formatCurrency(s.amount)}</span>
        <span class="donut-legend-pct">${(s.ratio * 100).toFixed(1)}%</span>
      </div>
    `
    )
    .join('');

  container.innerHTML = `
    <div class="donut-layout">
      <div class="donut-svg-wrap">
        <svg viewBox="0 0 ${size} ${size}" class="donut-svg" role="img" aria-label="各項支出佔比圖">
          ${paths}
          <text x="${cx}" y="${cy - 6}" text-anchor="middle" class="donut-center-label">本月總支出</text>
          <text x="${cx}" y="${cy + 16}" text-anchor="middle" class="donut-center-value">${formatCurrency(grandTotal)}</text>
        </svg>
      </div>
      <div class="donut-legend">${legendHtml}</div>
    </div>
  `;
}

/** 繪製貓掌印小圖標 */
function renderPawMarker(x, y, fill) {
  return `
    <g class="paw-marker" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
      <ellipse cx="0" cy="1.8" rx="4.2" ry="3.3" fill="${fill}" stroke="#2D2620" stroke-width="1.5"/>
      <circle cx="-4.2" cy="-2.8" r="1.7" fill="${fill}" stroke="#2D2620" stroke-width="1.2"/>
      <circle cx="0" cy="-4.3" r="1.8" fill="${fill}" stroke="#2D2620" stroke-width="1.2"/>
      <circle cx="4.2" cy="-2.8" r="1.7" fill="${fill}" stroke="#2D2620" stroke-width="1.2"/>
    </g>
  `;
}

/** 繪製年度 1–12 月收支曲線圖 */
export function renderAnnualCurveChart(container, { transactions, year }) {
  if (!container) return;

  const yearStr = String(year);
  const incomeByMonth = new Array(12).fill(0);
  const expenseByMonth = new Array(12).fill(0);

  for (const tx of transactions) {
    if (!tx.date.startsWith(yearStr)) continue;
    const monthIdx = Number(tx.date.slice(5, 7)) - 1;
    if (monthIdx < 0 || monthIdx > 11) continue;
    if (tx.type === 'income') incomeByMonth[monthIdx] += tx.amount;
    else expenseByMonth[monthIdx] += tx.amount;
  }

  const maxVal = Math.max(1000, ...incomeByMonth, ...expenseByMonth);
  // 向上取整至漂亮刻度
  const niceMax = Math.ceil(maxVal / 1000) * 1000;

  const width = 760;
  const height = 270;
  const pad = { top: 26, right: 24, bottom: 38, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xFor = (i) => pad.left + (plotW / 11) * i;
  const yFor = (val) => pad.top + plotH - (val / niceMax) * plotH;

  // 水平參考格線（4 格）
  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const val = Math.round(niceMax * ratio);
      const y = yFor(val);
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${width - pad.right}" y2="${y.toFixed(1)}"
          stroke="#E5DBC8" stroke-width="1.4" stroke-dasharray="5 5" />
        <text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="axis-label">
          ${val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : val}
        </text>
      `;
    })
    .join('');

  // 建立平滑折線路徑
  const buildLinePath = (arr) =>
    arr
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(v).toFixed(1)}`)
      .join(' ');

  const buildAreaPath = (arr) => {
    const line = buildLinePath(arr);
    const baseY = (pad.top + plotH).toFixed(1);
    return `${line} L ${xFor(11).toFixed(1)} ${baseY} L ${xFor(0).toFixed(1)} ${baseY} Z`;
  };

  const xLabels = Array.from({ length: 12 }, (_, i) => {
    const x = xFor(i);
    return `<text x="${x.toFixed(1)}" y="${height - 12}" text-anchor="middle" class="axis-label">${i + 1}月</text>`;
  }).join('');

  const incomeMarkers = incomeByMonth
    .map((v, i) => (v > 0 ? renderPawMarker(xFor(i), yFor(v), '#7FA670') : ''))
    .join('');
  const expenseMarkers = expenseByMonth
    .map((v, i) => (v > 0 ? renderPawMarker(xFor(i), yFor(v), '#E87A64') : ''))
    .join('');

  // 每月透明互動柱體，滑鼠停駐或手機點擊可顯示當月收入／支出／結餘
  const hoverBands = Array.from({ length: 12 }, (_, i) => {
    const colW = plotW / 11;
    const x = Math.max(pad.left, xFor(i) - colW / 2);
    const inc = incomeByMonth[i];
    const exp = expenseByMonth[i];
    const net = inc - exp;
    return `
      <rect class="annual-hover-band" x="${x.toFixed(1)}" y="${pad.top}" width="${colW.toFixed(1)}" height="${plotH}"
        fill="transparent"
        data-month="${i + 1}" data-inc="${inc}" data-exp="${exp}" data-net="${net}">
        <title>${year}年${i + 1}月｜收入 ${formatCurrency(inc)} / 支出 ${formatCurrency(exp)} / 結餘 ${formatCurrency(net, { showSign: true })}</title>
      </rect>
    `;
  }).join('');

  const totalYearIncome = incomeByMonth.reduce((a, b) => a + b, 0);
  const totalYearExpense = expenseByMonth.reduce((a, b) => a + b, 0);

  container.innerHTML = `
    <div class="annual-legend">
      <span class="annual-legend__item"><i style="background:#7FA670"></i>每月收入（年計 ${formatCurrency(totalYearIncome)}）</span>
      <span class="annual-legend__item"><i style="background:#E87A64"></i>每月支出（年計 ${formatCurrency(totalYearExpense)}）</span>
      <span class="annual-legend__tip" id="annual-chart-hover-tip">點擊或移至月份查看收支詳情 🐾</span>
    </div>
    <div class="annual-svg-scroll">
      <svg viewBox="0 0 ${width} ${height}" class="annual-svg" role="img" aria-label="${year}年度收支曲線圖">
        ${gridLines}
        <path d="${buildAreaPath(incomeByMonth)}" fill="rgba(127, 166, 112, 0.16)" />
        <path d="${buildAreaPath(expenseByMonth)}" fill="rgba(232, 122, 100, 0.16)" />
        <path d="${buildLinePath(incomeByMonth)}" fill="none" stroke="#5E7A4D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        <path d="${buildLinePath(expenseByMonth)}" fill="none" stroke="#E87A64" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        ${incomeMarkers}
        ${expenseMarkers}
        ${xLabels}
        ${hoverBands}
      </svg>
    </div>
  `;

  const tipEl = container.querySelector('#annual-chart-hover-tip');
  if (tipEl) {
    container.querySelectorAll('.annual-hover-band').forEach((band) => {
      const showInfo = () => {
        const m = band.dataset.month;
        const inc = Number(band.dataset.inc);
        const exp = Number(band.dataset.exp);
        const net = Number(band.dataset.net);
        tipEl.textContent = `${year} 年 ${m} 月｜收入 ${formatCurrency(inc)}・支出 ${formatCurrency(exp)}・結餘 ${formatCurrency(net, { showSign: true })}`;
      };
      band.addEventListener('mouseenter', showInfo);
      band.addEventListener('click', showInfo);
    });
  }
}
