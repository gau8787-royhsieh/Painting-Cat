/**
 * 童趣手繪風 SVG 插畫元件（夜空雙貓、偷看三花貓、睡覺綠貓、毛線球黑貓）
 */

/** 頂部夜空橫幅插畫：月亮、星星與拿著小畫本的兩隻小貓 */
export function renderHeaderCatsSvg() {
  return `
  <svg class="hero-cats-svg" viewBox="0 0 180 86" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <!-- 星星與彎月 -->
    <circle cx="18" cy="18" r="2.5" fill="#F4C063"/>
    <circle cx="158" cy="16" r="2" fill="#FAF3E3"/>
    <circle cx="136" cy="10" r="1.8" fill="#F4C063"/>
    <path d="M36 12 A12 12 0 1 0 50 28 A9.5 9.5 0 1 1 36 12 Z" fill="#F4C063" stroke="#2D2620" stroke-width="2"/>
    <!-- 左邊三花小貓 -->
    <path d="M52 54 L57 34 L70 46 C76 44 82 44 88 46 L101 34 L106 54 C111 61 110 74 103 82 L55 82 C48 74 47 61 52 54 Z" fill="#FFFDF8" stroke="#2D2620" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M57 34 L70 46 C63 49 56 54 52 60 L52 54 Z" fill="#F2B46D"/>
    <path d="M101 34 L88 46 C95 49 102 54 106 60 L106 54 Z" fill="#6B5E54"/>
    <circle cx="69" cy="60" r="2.4" fill="#2D2620"/>
    <circle cx="89" cy="60" r="2.4" fill="#2D2620"/>
    <circle cx="63" cy="65" r="3.2" fill="#F0A6B8" opacity="0.7"/>
    <circle cx="95" cy="65" r="3.2" fill="#F0A6B8" opacity="0.7"/>
    <path d="M76 64 Q79 67 82 64" stroke="#2D2620" stroke-width="2" stroke-linecap="round"/>
    <!-- 小黃畫本 -->
    <rect x="65" y="68" width="32" height="16" rx="4" fill="#F4C063" stroke="#2D2620" stroke-width="2.2"/>
    <line x1="72" y1="68" x2="72" y2="84" stroke="#2D2620" stroke-width="1.8"/>
    <!-- 右邊小黑貓 -->
    <path d="M116 58 L120 42 L130 51 C135 50 140 50 145 51 L155 42 L159 58 C163 64 162 75 156 82 L119 82 C113 75 112 64 116 58 Z" fill="#3B3532" stroke="#2D2620" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="130" cy="63" r="2.3" fill="#F4C063"/>
    <circle cx="145" cy="63" r="2.3" fill="#F4C063"/>
    <path d="M135 67 Q137.5 69.5 140 67" stroke="#FAF3E3" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}

/** 趴在卡片邊緣偷看的三花貓 */
export function renderPeekingCatSvg() {
  return `
  <svg class="card-cat-deco card-cat-deco--peek" viewBox="0 0 92 46" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M18 42 C18 24 22 14 26 8 L37 18 C43 16 49 16 55 18 L66 8 C70 14 74 24 74 42 Z" fill="#FFFDF8" stroke="#2D2620" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M26 8 L37 18 C31 20 25 24 21 30 L22 18 Z" fill="#F2B46D"/>
    <path d="M66 8 L55 18 C61 20 67 24 71 30 L70 18 Z" fill="#6B5E54"/>
    <circle cx="37" cy="29" r="2.5" fill="#2D2620"/>
    <circle cx="55" cy="29" r="2.5" fill="#2D2620"/>
    <circle cx="31" cy="34" r="3" fill="#F0A6B8" opacity="0.65"/>
    <circle cx="61" cy="34" r="3" fill="#F0A6B8" opacity="0.65"/>
    <path d="M43 33 Q46 36 49 33" stroke="#2D2620" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="26" cy="41" rx="7" ry="4.5" fill="#FFFDF8" stroke="#2D2620" stroke-width="2.4"/>
    <ellipse cx="66" cy="41" rx="7" ry="4.5" fill="#FFFDF8" stroke="#2D2620" stroke-width="2.4"/>
  </svg>`;
}

/** 趴在圓餅圖上打瞌睡的抹茶綠小貓 */
export function renderSleepingCatSvg() {
  return `
  <svg class="card-cat-deco card-cat-deco--sleep" viewBox="0 0 96 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <text x="6" y="13" font-size="10" font-weight="700" fill="#5E7A4D" font-family="'Patrick Hand', sans-serif">Zz</text>
    <ellipse cx="52" cy="28" rx="28" ry="12" fill="#C9D87D" stroke="#2D2620" stroke-width="2.5"/>
    <path d="M22 25 L25 14 L34 21 C38 20 42 20 45 22 L49 14 L52 24 C53 31 46 38 36 38 C26 38 20 32 22 25 Z" fill="#FFFDF8" stroke="#2D2620" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M29 28 Q32 31 35 28" stroke="#2D2620" stroke-width="2" stroke-linecap="round"/>
    <path d="M40 28 Q43 31 46 28" stroke="#2D2620" stroke-width="2" stroke-linecap="round"/>
    <path d="M77 25 C86 21 90 28 84 33" stroke="#2D2620" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  </svg>`;
}

/** 玩毛線球的黑貓 */
export function renderYarnCatSvg() {
  return `
  <svg class="card-cat-deco card-cat-deco--yarn" viewBox="0 0 92 46" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M18 42 L22 18 L31 27 C36 25 42 25 47 27 L56 18 L60 42 Z" fill="#3B3532" stroke="#2D2620" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="32" cy="33" r="2.2" fill="#F4C063"/>
    <circle cx="46" cy="33" r="2.2" fill="#F4C063"/>
    <path d="M37 37 Q39 39 41 37" stroke="#FAF3E3" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="74" cy="34" r="9" fill="#F2B46D" stroke="#2D2620" stroke-width="2.4"/>
    <path d="M67 31 Q74 35 81 30 M68 38 Q75 33 80 40" stroke="#2D2620" stroke-width="1.6" fill="none"/>
  </svg>`;
}
