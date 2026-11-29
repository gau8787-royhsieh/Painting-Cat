/**
 * 小畫本記帳｜常數、預設分類、預設支付方式與蠟筆色票定義
 */

export const APP_VERSION = '2.0.0';

/** 本機儲存空間鍵值 */
export const STORAGE_KEYS = {
  STATE: 'painting_cat_pro_state_v2',
  SYNC_CONFIG: 'painting_cat_pro_sync_config_v2',
  AUTH_SESSION: 'painting_cat_pro_auth_session_v2',
};

/** 8 種童趣手繪蠟筆配色 */
export const CRAYON_COLORS = [
  { name: '暖橘', hex: '#F2B46D' },
  { name: '珊瑚紅', hex: '#E87A64' },
  { name: '月光黃', hex: '#F4C063' },
  { name: '嫩芽綠', hex: '#C9D87D' },
  { name: '森苔綠', hex: '#7FA670' },
  { name: '晴空藍', hex: '#7FB5C9' },
  { name: '薰衣草紫', hex: '#B89FD4' },
  { name: '櫻花粉', hex: '#F0A6B8' },
];

/** 扣款週期對應文字 */
export const CYCLE_LABELS = {
  monthly: '每月一次',
  semiannual: '每半年一次',
  yearly: '每年一次',
};

/** 預設支付方式（皆可自由編輯與拖曳排序） */
export function createDefaultPaymentMethods() {
  const now = new Date().toISOString();
  return [
    { id: 'pm_cash', name: '現金', icon: '💵', isCreditCard: false, sortOrder: 0, updatedAt: now, deletedAt: null },
    { id: 'pm_ctbc', name: '中信卡', icon: '💳', isCreditCard: true, sortOrder: 1, updatedAt: now, deletedAt: null },
    { id: 'pm_esun', name: '玉山卡', icon: '💳', isCreditCard: true, sortOrder: 2, updatedAt: now, deletedAt: null },
    { id: 'pm_cathay', name: '國泰卡', icon: '💳', isCreditCard: true, sortOrder: 3, updatedAt: now, deletedAt: null },
    { id: 'pm_dbs', name: '星展卡', icon: '💳', isCreditCard: true, sortOrder: 4, updatedAt: now, deletedAt: null },
  ];
}

/** 預設收支分類與細項（皆可自由拖曳排序） */
export function createDefaultCategories() {
  const now = new Date().toISOString();
  return [
    {
      id: 'cat_food',
      type: 'expense',
      name: '飲食餐飲',
      icon: '🍙',
      color: '#F2B46D',
      subitems: ['早餐', '午餐', '晚餐', '飲料點心', '買菜食材'],
      sortOrder: 0,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'cat_transport',
      type: 'expense',
      name: '交通出行',
      icon: '🚌',
      color: '#7FB5C9',
      subitems: ['捷運公車', '加油', '停車費', '計程車'],
      sortOrder: 1,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'cat_home',
      type: 'expense',
      name: '居家生活',
      icon: '🏠',
      color: '#C9D87D',
      subitems: ['房租', '水電瓦斯', '日用品', '網路費'],
      sortOrder: 2,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'cat_fun',
      type: 'expense',
      name: '娛樂學習',
      icon: '🎨',
      color: '#B89FD4',
      subitems: ['買書', '電影展覽', '手作材料', '訂閱服務'],
      sortOrder: 3,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'cat_other_exp',
      type: 'expense',
      name: '其他支出',
      icon: '🧸',
      color: '#E87A64',
      subitems: ['醫療保健', '送禮', '雜支'],
      sortOrder: 4,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'cat_salary',
      type: 'income',
      name: '正職薪資',
      icon: '💼',
      color: '#7FA670',
      subitems: ['月薪', '加班費', '獎金'],
      sortOrder: 0,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'cat_side',
      type: 'income',
      name: '副業接案',
      icon: '✨',
      color: '#F4C063',
      subitems: ['設計接案', '市集擺攤', '商品銷售'],
      sortOrder: 1,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'cat_other_inc',
      type: 'income',
      name: '其他收入',
      icon: '🎁',
      color: '#F0A6B8',
      subitems: ['利息股息', '發票中獎', '退款'],
      sortOrder: 2,
      updatedAt: now,
      deletedAt: null,
    },
  ];
}
