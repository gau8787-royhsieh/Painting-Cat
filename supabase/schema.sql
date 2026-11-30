-- ============================================================
-- 小畫本記帳｜Supabase 雲端跨裝置即時同步資料表結構
-- 使用方式：登入 Supabase -> 左側 SQL Editor -> 貼上並執行 (Run)
-- ============================================================

-- 1. 自訂分類與細項表（含自由拖曳排序欄位 sort_order 與細項順序陣列 subitems）
create table if not exists public.pc_categories (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('expense', 'income')),
  name text not null,
  icon text not null default '🏷️',
  color text not null default '#F2B46D',
  subitems jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 2. 支付方式表（支援拖曳排序與信用卡分期旗標）
create table if not exists public.pc_payment_methods (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  icon text not null default '💳',
  is_credit_card boolean not null default false,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 3. 收支明細紀錄表（支援信用卡分期與固定支出來源追蹤）
create table if not exists public.pc_transactions (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('expense', 'income')),
  date text not null,
  amount numeric(12, 2) not null default 0,
  category_id text not null,
  payment_method_id text not null,
  subitem text not null default '',
  note text not null default '',
  installment_group_id text,
  installment_index integer,
  installment_total integer,
  recurring_id text,
  recurring_ym text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 4. 固定支出項目表
create table if not exists public.pc_recurring_expenses (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  cycle text not null check (cycle in ('monthly', 'semiannual', 'yearly')),
  amount numeric(12, 2) not null default 0,
  category_id text not null,
  payment_method_id text not null,
  subitem text not null default '',
  start_date text not null,
  note text not null default '',
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 5. 個人偏好設定表（例如每月支出預算）
create table if not exists public.pc_user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  monthly_budget numeric(12, 2) not null default 0,
  updated_at timestamptz not null default now()
);

-- ============================================================
-- 回收匿名與公開存取，僅授予已登入使用者 (authenticated) 資料表操作權限（仍受下方 RLS 嚴格隔離）
-- ============================================================
revoke all on table public.pc_categories from anon, public;
revoke all on table public.pc_payment_methods from anon, public;
revoke all on table public.pc_transactions from anon, public;
revoke all on table public.pc_recurring_expenses from anon, public;
revoke all on table public.pc_user_settings from anon, public;

grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.pc_categories to authenticated;
grant select, insert, update, delete on table public.pc_payment_methods to authenticated;
grant select, insert, update, delete on table public.pc_transactions to authenticated;
grant select, insert, update, delete on table public.pc_recurring_expenses to authenticated;
grant select, insert, update, delete on table public.pc_user_settings to authenticated;

-- ============================================================
-- 啟用 Row Level Security (RLS)：確保每位使用者只能讀寫自己的帳本
-- ============================================================
alter table public.pc_categories enable row level security;
alter table public.pc_payment_methods enable row level security;
alter table public.pc_transactions enable row level security;
alter table public.pc_recurring_expenses enable row level security;
alter table public.pc_user_settings enable row level security;

drop policy if exists "pc_categories_owner" on public.pc_categories;
create policy "pc_categories_owner" on public.pc_categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "pc_payment_methods_owner" on public.pc_payment_methods;
create policy "pc_payment_methods_owner" on public.pc_payment_methods
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "pc_transactions_owner" on public.pc_transactions;
create policy "pc_transactions_owner" on public.pc_transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "pc_recurring_expenses_owner" on public.pc_recurring_expenses;
create policy "pc_recurring_expenses_owner" on public.pc_recurring_expenses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "pc_user_settings_owner" on public.pc_user_settings;
create policy "pc_user_settings_owner" on public.pc_user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- 啟用 Supabase Realtime 即時同步（手機與網頁秒速雙向更新）
-- ============================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pc_categories'
  ) then
    alter publication supabase_realtime add table public.pc_categories;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pc_payment_methods'
  ) then
    alter publication supabase_realtime add table public.pc_payment_methods;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pc_transactions'
  ) then
    alter publication supabase_realtime add table public.pc_transactions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pc_recurring_expenses'
  ) then
    alter publication supabase_realtime add table public.pc_recurring_expenses;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pc_user_settings'
  ) then
    alter publication supabase_realtime add table public.pc_user_settings;
  end if;
end $$;
