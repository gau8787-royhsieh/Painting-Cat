/**
 * 童趣手繪風 SVG 插畫元件（依使用者提供之圓滾滾麻糬／吐司小貓風格繪製）
 * 特徵：粗黑手繪外框、圓潤吐司坐姿、小圓點眼睛、腮邊短鬍鬚、右側捲起的小尾巴
 */

/** 頂部夜空橫幅插畫：彎月星空下並排坐著的兩隻圓滾滾吐司小貓（三花貓＋灰黑貓） */
export function renderHeaderCatsSvg() {
  return `
  <svg class="hero-cats-svg" viewBox="0 0 184 82" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <!-- 星空點綴與彎月 -->
    <circle cx="14" cy="18" r="2.2" fill="#F4C063"/>
    <circle cx="166" cy="15" r="2" fill="#FAF3E3"/>
    <circle cx="144" cy="10" r="1.6" fill="#F4C063"/>
    <circle cx="96" cy="14" r="1.5" fill="#FAF3E3"/>
    <path d="M29 10 A11 11 0 1 0 42 24 A8.5 8.5 0 1 1 29 10 Z" fill="#F4C063" stroke="#2D2620" stroke-width="2" stroke-linejoin="round"/>

    <!-- 左側：圓滾滾三花吐司小貓（白底＋暖橘與深灰斑塊） -->
    <g transform="translate(26, 26)">
      <!-- 身體主體（圓滾滾吐司輪廓＋兩隻圓潤貓耳） -->
      <path d="M10 38 C7 31 8 20 11 12 C12 7 15 6 19 9 L26 14 C31 12.5 38 12.5 43 14 L50 9 C54 6 57 7 58 12 C61 20 62 31 59 38 C56 45 48 47 34.5 47 C21 47 13 45 10 38 Z"
        fill="#FFFDF8" stroke="#231F20" stroke-width="2.8" stroke-linejoin="round"/>
      <!-- 三花頭頂色塊（左灰右橘，呼應附圖第二列第二隻） -->
      <path d="M11 13 C12 8 15 7 19 9.5 L26 14.5 C28 14 31 13.5 34 13.5 C31 20 22 23 11 22 C10 19 10.3 16 11 13 Z" fill="#7D7A7E"/>
      <path d="M58 13 C57 8 54 7 50 9.5 L43 14.5 C40 13.8 37 13.5 34 13.5 C36 20 46 23 58 21 C59 18 58.6 15.5 58 13 Z" fill="#F2B46D"/>
      <!-- 再次描邊保持粗黑手繪外框俐落 -->
      <path d="M10 38 C7 31 8 20 11 12 C12 7 15 6 19 9 L26 14 C31 12.5 38 12.5 43 14 L50 9 C54 6 57 7 58 12 C61 20 62 31 59 38 C56 45 48 47 34.5 47 C21 47 13 45 10 38 Z"
        fill="none" stroke="#231F20" stroke-width="2.8" stroke-linejoin="round"/>
      <!-- 右側捲起的小尾巴 -->
      <path d="M58 31 C67 31 70 36 69 41 C68 46 61 48 53 45 C50 44 51 40 55 40 C58 40 61 39 61 37 C61 35 58 35 56 35"
        fill="#F2B46D" stroke="#231F20" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- 小圓點眼睛與粉紅小臉頰 -->
      <circle cx="24" cy="29" r="2.2" fill="#231F20"/>
      <circle cx="43" cy="29" r="2.2" fill="#231F20"/>
      <ellipse cx="19" cy="33" rx="3.2" ry="1.8" fill="#F0A6B8" opacity="0.7"/>
      <ellipse cx="48" cy="33" rx="3.2" ry="1.8" fill="#F0A6B8" opacity="0.7"/>
      <path d="M31.5 31 Q33.5 33 35.5 31" stroke="#231F20" stroke-width="1.8" stroke-linecap="round"/>
      <!-- 腮邊短短手繪鬍鬚 -->
      <path d="M6 27 L11 28 M5.5 32 L11 32" stroke="#231F20" stroke-width="2" stroke-linecap="round"/>
      <path d="M58 28 L63 27 M58 32 L63.5 32" stroke="#231F20" stroke-width="2" stroke-linecap="round"/>
    </g>

    <!-- 右側：圓滾滾灰萌吐司小貓（呼應附圖第一列第三隻／第二列第一隻） -->
    <g transform="translate(106, 32) scale(0.86)">
      <path d="M10 38 C7 31 8 20 11 12 C12 7 15 6 19 9 L26 14 C31 12.5 38 12.5 43 14 L50 9 C54 6 57 7 58 12 C61 20 62 31 59 38 C56 45 48 47 34.5 47 C21 47 13 45 10 38 Z"
        fill="#A7ACB8" stroke="#231F20" stroke-width="3" stroke-linejoin="round"/>
      <path d="M58 31 C67 31 70 36 69 41 C68 46 61 48 53 45 C50 44 51 40 55 40 C58 40 61 39 61 37 C61 35 58 35 56 35"
        fill="#A7ACB8" stroke="#231F20" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="24" cy="29" r="2.3" fill="#231F20"/>
      <circle cx="43" cy="29" r="2.3" fill="#231F20"/>
      <ellipse cx="19" cy="33" rx="3" ry="1.7" fill="#F0A6B8" opacity="0.55"/>
      <ellipse cx="48" cy="33" rx="3" ry="1.7" fill="#F0A6B8" opacity="0.55"/>
      <path d="M6 27 L11 28 M5.5 32 L11 32" stroke="#231F20" stroke-width="2.1" stroke-linecap="round"/>
      <path d="M58 28 L63 27 M58 32 L63.5 32" stroke="#231F20" stroke-width="2.1" stroke-linecap="round"/>
    </g>
  </svg>`;
}

/** 趴在「記一筆收支」卡片上緣的圓滾滾白貓＋橘白斑吐司貓 */
export function renderPeekingCatSvg() {
  return `
  <svg class="card-cat-deco card-cat-deco--peek" viewBox="0 0 88 54" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g transform="translate(6, 4)">
      <path d="M10 38 C7 31 8 20 11 12 C12 7 15 6 19 9 L26 14 C31 12.5 38 12.5 43 14 L50 9 C54 6 57 7 58 12 C61 20 62 31 59 38 C56 45 48 47 34.5 47 C21 47 13 45 10 38 Z"
        fill="#FFFDF8" stroke="#231F20" stroke-width="2.8" stroke-linejoin="round"/>
      <!-- 暖橘頭頂與左耳點綴（呼應附圖第四列第一隻） -->
      <path d="M11 13 C12 7.5 15 6.5 19 9 L26 14 C31 12.5 38 12.5 43 14 L50 9 C54 6.5 57 7.5 58 13 C59 17 59 20 57 22 C46 25 22 25 11 22 C10 19 10.2 16 11 13 Z" fill="#F8D49D"/>
      <path d="M10 38 C7 31 8 20 11 12 C12 7 15 6 19 9 L26 14 C31 12.5 38 12.5 43 14 L50 9 C54 6 57 7 58 12 C61 20 62 31 59 38 C56 45 48 47 34.5 47 C21 47 13 45 10 38 Z"
        fill="none" stroke="#231F20" stroke-width="2.8" stroke-linejoin="round"/>
      <!-- 捲起小尾巴 -->
      <path d="M58 31 C67 31 70 36 69 41 C68 46 61 48 53 45 C50 44 51 40 55 40 C58 40 61 39 61 37 C61 35 58 35 56 35"
        fill="#F8D49D" stroke="#231F20" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="24" cy="29" r="2.2" fill="#231F20"/>
      <circle cx="43" cy="29" r="2.2" fill="#231F20"/>
      <circle cx="33.5" cy="31" r="1.4" fill="#F0A6B8"/>
      <ellipse cx="18.5" cy="33" rx="3.2" ry="1.8" fill="#F0A6B8" opacity="0.65"/>
      <ellipse cx="48.5" cy="33" rx="3.2" ry="1.8" fill="#F0A6B8" opacity="0.65"/>
      <path d="M5.5 27 L11 28 M5 32 L11 32" stroke="#231F20" stroke-width="2" stroke-linecap="round"/>
      <path d="M58 28 L63.5 27 M58 32 L64 32" stroke="#231F20" stroke-width="2" stroke-linecap="round"/>
    </g>
  </svg>`;
}

/** 趴在「各項支出佔比大餅圖」上打瞌睡的圓滾滾橘虎斑吐司貓 */
export function renderSleepingCatSvg() {
  return `
  <svg class="card-cat-deco card-cat-deco--sleep" viewBox="0 0 96 54" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <text x="2" y="16" font-size="11" font-weight="800" fill="#5E7A4D" font-family="'Patrick Hand', sans-serif">Zz</text>
    <g transform="translate(14, 4)">
      <path d="M10 38 C7 31 8 20 11 12 C12 7 15 6 19 9 L26 14 C31 12.5 38 12.5 43 14 L50 9 C54 6 57 7 58 12 C61 20 62 31 59 38 C56 45 48 47 34.5 47 C21 47 13 45 10 38 Z"
        fill="#F4C78C" stroke="#231F20" stroke-width="2.8" stroke-linejoin="round"/>
      <!-- 橘貓虎斑條紋（呼應附圖第三列第四隻） -->
      <path d="M30 14 L30 20 M34.5 13.5 L34.5 21 M39 14 L39 20" stroke="#C87D45" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M11 24 L17 25 M58 24 L52 25" stroke="#C87D45" stroke-width="2.2" stroke-linecap="round"/>
      <!-- 虎斑小尾巴 -->
      <path d="M58 31 C67 31 70 36 69 41 C68 46 61 48 53 45 C50 44 51 40 55 40 C58 40 61 39 61 37 C61 35 58 35 56 35"
        fill="#F4C78C" stroke="#231F20" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M62 35 L66 36 M60 42 L64 43" stroke="#C87D45" stroke-width="2" stroke-linecap="round"/>
      <!-- 咪咪眼打瞌睡 -->
      <path d="M20.5 29 Q24 32 27.5 29" stroke="#231F20" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M39.5 29 Q43 32 46.5 29" stroke="#231F20" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="18.5" cy="34" rx="3" ry="1.7" fill="#E87A64" opacity="0.45"/>
      <ellipse cx="48.5" cy="34" rx="3" ry="1.7" fill="#E87A64" opacity="0.45"/>
      <path d="M5.5 27 L11 28 M5 32 L11 32" stroke="#231F20" stroke-width="2" stroke-linecap="round"/>
      <path d="M58 28 L63.5 27 M58 32 L64 32" stroke="#231F20" stroke-width="2" stroke-linecap="round"/>
    </g>
  </svg>`;
}

/** 趴在「年度收支曲線圖」上的圓滾滾賓士／灰白吐司小貓（呼應附圖第二列第四隻） */
export function renderYarnCatSvg() {
  return `
  <svg class="card-cat-deco card-cat-deco--yarn" viewBox="0 0 88 54" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g transform="translate(6, 4)">
      <path d="M10 38 C7 31 8 20 11 12 C12 7 15 6 19 9 L26 14 C31 12.5 38 12.5 43 14 L50 9 C54 6 57 7 58 12 C61 20 62 31 59 38 C56 45 48 47 34.5 47 C21 47 13 45 10 38 Z"
        fill="#FFFDF8" stroke="#231F20" stroke-width="2.8" stroke-linejoin="round"/>
      <!-- 八字瀏海賓士斑塊 -->
      <path d="M11 13 C12 7.5 15 6.5 19 9 L26 14 C29 13 32 13 34.5 13.5 C32 21 23 25 10 26 C9.5 21 10 16 11 13 Z" fill="#6F7178"/>
      <path d="M58 13 C57 7.5 54 6.5 50 9 L43 14 C40 13 37 13 34.5 13.5 C37 21 46 25 59 26 C59.5 21 59 16 58 13 Z" fill="#6F7178"/>
      <path d="M10 38 C7 31 8 20 11 12 C12 7 15 6 19 9 L26 14 C31 12.5 38 12.5 43 14 L50 9 C54 6 57 7 58 12 C61 20 62 31 59 38 C56 45 48 47 34.5 47 C21 47 13 45 10 38 Z"
        fill="none" stroke="#231F20" stroke-width="2.8" stroke-linejoin="round"/>
      <!-- 深灰捲尾巴 -->
      <path d="M58 31 C67 31 70 36 69 41 C68 46 61 48 53 45 C50 44 51 40 55 40 C58 40 61 39 61 37 C61 35 58 35 56 35"
        fill="#6F7178" stroke="#231F20" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="24" cy="30" r="2.2" fill="#231F20"/>
      <circle cx="43" cy="30" r="2.2" fill="#231F20"/>
      <path d="M31.5 32.5 Q33.5 34.5 35.5 32.5" stroke="#231F20" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M5.5 28 L11 29 M5 33 L11 33" stroke="#231F20" stroke-width="2" stroke-linecap="round"/>
      <path d="M58 29 L63.5 28 M58 33 L64 33" stroke="#231F20" stroke-width="2" stroke-linecap="round"/>
    </g>
  </svg>`;
}
