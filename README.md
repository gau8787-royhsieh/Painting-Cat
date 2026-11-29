# 小畫本記帳｜夜貓手繪雲端版（Painting-Cat Pro）

延續童趣手繪貓咪筆記風格的跨平台記帳 App，支援 **網頁版＋手機 PWA（可加入主畫面像原生 App 使用）＋ Capacitor 原生封裝**，並內建 **Supabase 多裝置即時雙向同步** 與 **自由拖曳排序分類／細項／支付方式**。

---

## 核心功能一覽

- **記帳與總覽**：4 張頂部紙膠帶 KPI 統計、每月支出預算進度條、各支付方式消費累計（今日／本月／今年）、收支表單、**信用卡 0–24 期自動分期拆帳**、每月支出佔比圓餅圖、年度收支曲線圖（含貓掌節點與互動查詢）、多條件篩選與編輯刪除。
- **固定支出**：支援每月／每半年／每年扣款週期、全年度 1–12 月自動列舉預覽，以及防重複一鍵寫入全年收支紀錄。
- **自由拖曳排序（手機觸控＋電腦滑鼠皆適用）**：
  - 支出分類與收入分類皆可按住 `⠿` 把手自由上下拖動排序。
  - 每個分類下的**細項標籤**可直接拖曳調整排列順序（於「編輯分類」彈窗內亦可拖曳排序）。
  - 自訂支付方式清單同樣支援自由拖曳排序與信用卡分期開關。
  - 拖曳後的順序會即時套用到記帳表單，並同步到其他裝置。
- **離線優先＋即時雙向雲端同步（Supabase）**：
  - 沒網路時可照常記帳與排序，恢復連線後自動上傳離線佇列。
  - 採用單筆紀錄層級更新與 `updated_at` 合併，手機與網頁同時編輯不會整包互蓋。
  - 透過 Supabase Realtime WebSocket，任一裝置編輯後另一端即自動更新。
- **完整資料遷移與備份**：支援 JSON 匯出／匯入（完整相容原版 Painting-Cat 匯出的 `sketchbook_ledger_*.json`）與 CSV 匯出。

---

## 快速開始：部署到網頁與手機安裝

### 1. 部署網頁（免編譯、直接推送即可）
將本資料夾所有檔案推送到 **GitHub Pages**、**Cloudflare Pages**、**Netlify** 或 **Vercel** 即可上線（不需要 Node.js 建置步驟）。

### 2. 安裝到手機主畫面（PWA）
- **iPhone (Safari)**：開啟部署後的網址 → 點擊底部「分享」圖示 → 選擇 **加入主畫面（Add to Home Screen）**。
- **Android (Chrome)**：開啟網址 → 點擊右上角選單 → 選擇 **安裝應用程式（Install app）** 或 **加到主畫面**。

### 3. 開啟手機與網頁即時雙向同步（3 分鐘免費設定）
1. 前往 [Supabase](https://supabase.com/) 建立免費專案。
2. 開啟左側 **SQL Editor**，貼上專案內的 `supabase/schema.sql` 並執行（Run）。
3. 前往 **Project Settings → API** 取得 **Project URL** 與 **anon public key**：
   - 可直接在 App 右上角「**☁️ 跨裝置同步**」填入並儲存；
   - 或直接填入 `js/config.js` 的 `DEFAULT_CLOUD_CONFIG` 後推送部署，讓所有裝置免重複輸入連線位址。
4. 在手機與網頁版使用同一組 Email 帳號登入，即可開始秒速雙向同步！

### 4. 未來封裝為 iOS / Android 原生 App（選用）
若日後想上架 App Store / Google Play，專案已內建 `capacitor.config.json` 與 `package.json`，安裝 Node.js 後執行：
```bash
npm install
npm run cap:init
npm run cap:sync
npm run cap:ios      # 開啟 Xcode
npm run cap:android  # 開啟 Android Studio
```
