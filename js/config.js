/**
 * 預設雲端連線設定（Supabase 公開 Client 連線資訊）
 * 本設定僅包含公開 Project URL 與受 Row Level Security (RLS) 保護的公開 anon key，
 * 讓手機與網頁開啟後皆可免重複貼上連線位址，直接登入個人帳號即刻同步。
 */
export const DEFAULT_CLOUD_CONFIG = {
  supabaseUrl: 'https://owdhplxateybahexorcn.supabase.co',
  supabaseAnonKey:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im93ZGhwbHhhdGV5YmFoZXhvcmNuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5Mzk0MTcsImV4cCI6MjExMTUxNTQxN30.J1FpEQqFo1RO8xkOCcarkn-G3DYz6RB-VPDl-XVdUdg',
};
