-- ============================================================================
-- Budgetku Enhanced - Initial PostgreSQL Schema, Triggers, Storage & RLS
-- ============================================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES (Auth + Manual Admin Approval Gate)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  is_approved boolean not null default false,
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  budget_start_day integer not null default 1 check (budget_start_day between 1 and 31),
  hide_balance boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Helper function for RLS: verifies user is both authenticated AND approved
create or replace function public.is_user_approved()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_approved = true
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. ACCOUNTS (Rekening & Dompet)
-- ----------------------------------------------------------------------------
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  type text not null check (type in ('cash', 'bank', 'ewallet', 'credit_card', 'savings', 'investment')),
  initial_balance numeric(18, 2) not null default 0,
  current_balance numeric(18, 2) not null default 0,
  is_archived boolean not null default false,
  include_in_net_worth boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_accounts_user_id on public.accounts(user_id);

-- ----------------------------------------------------------------------------
-- 3. CATEGORIES (100% Bahasa Indonesia + Ikon & Warna)
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  flow_type text not null check (flow_type in ('expense', 'income')),
  icon text not null default 'tag',
  color text not null default '#065F46',
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_categories_user_id on public.categories(user_id);

-- ----------------------------------------------------------------------------
-- 4. RECURRING SCHEDULES (Transaksi Berulang Otomatis)
-- ----------------------------------------------------------------------------
create table if not exists public.recurring_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  transaction_type text not null check (transaction_type in ('expense', 'income', 'transfer')),
  amount numeric(18, 2) not null check (amount > 0),
  account_id uuid not null references public.accounts(id) on delete cascade,
  destination_account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  interval_count integer not null default 1 check (interval_count >= 1),
  start_date date not null,
  end_date date,
  next_due_date date not null,
  auto_create boolean not null default true,
  is_active boolean not null default true,
  merchant text,
  notes text,
  last_generated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_recurring_user_due on public.recurring_schedules(user_id, is_active, next_due_date);

-- ----------------------------------------------------------------------------
-- 5. TRANSACTIONS (Pengeluaran, Pemasukan, Transfer, Penyesuaian Saldo + Soft Delete)
-- ----------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('expense', 'income', 'transfer', 'balance_adjustment')),
  transaction_date date not null default current_date,
  amount numeric(18, 2) not null,
  account_id uuid not null references public.accounts(id) on delete cascade,
  destination_account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  merchant text,
  notes text,
  receipt_path text,
  source text not null default 'manual' check (source in ('manual', 'import', 'recurring')),
  recurring_schedule_id uuid references public.recurring_schedules(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transactions_user_date on public.transactions(user_id, transaction_date desc) where deleted_at is null;
create index if not exists idx_transactions_trash on public.transactions(user_id, deleted_at) where deleted_at is not null;

-- Prevent duplicate auto-generated recurring transactions for the same schedule & due date
create unique index if not exists idx_transactions_recurring_idempotent
  on public.transactions(recurring_schedule_id, transaction_date)
  where recurring_schedule_id is not null and deleted_at is null;

-- ----------------------------------------------------------------------------
-- 6. BUDGET ITEMS (Bulanan) & BUDGET CYCLES (14 Hari)
-- ----------------------------------------------------------------------------
create table if not exists public.budget_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  cycle_month text not null, -- Format YYYY-MM
  limit_amount numeric(18, 2) not null check (limit_amount > 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, category_id, cycle_month)
);

create table if not exists public.budget_cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  limit_amount numeric(18, 2) not null check (limit_amount > 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7. SAVINGS GOALS & CONTRIBUTIONS (Target Tabungan)
-- ----------------------------------------------------------------------------
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  target_amount numeric(18, 2) not null check (target_amount > 0),
  target_date date,
  linked_account_id uuid references public.accounts(id) on delete set null,
  icon text not null default 'piggy-bank',
  status text not null default 'active' check (status in ('active', 'achieved', 'archived')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  amount numeric(18, 2) not null check (amount > 0),
  contributed_at date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 8. TRIGGERS: Auto-Create Profile & Seed Default Indonesian Categories
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, is_approved)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email, ''), '@', 1)),
    false
  )
  on conflict (id) do nothing;

  -- Seed Default Expense Categories (Bahasa Indonesia)
  insert into public.categories (user_id, name, flow_type, icon, color, is_default) values
    (new.id, 'Makanan & Minuman', 'expense', 'utensils', '#EA580C', true),
    (new.id, 'Transportasi', 'expense', 'car', '#2563EB', true),
    (new.id, 'Belanja', 'expense', 'shopping-bag', '#DB2777', true),
    (new.id, 'Tagihan & Utilitas', 'expense', 'receipt', '#D97706', true),
    (new.id, 'Hiburan', 'expense', 'film', '#7C3AED', true),
    (new.id, 'Kesehatan & Olahraga', 'expense', 'heart-pulse', '#DC2626', true),
    (new.id, 'Pendidikan', 'expense', 'graduation-cap', '#0284C7', true),
    (new.id, 'Donasi & Hadiah', 'expense', 'gift', '#059669', true),
    (new.id, 'Perjalanan', 'expense', 'plane', '#0D9488', true),
    (new.id, 'Biaya Keuangan Lainnya', 'expense', 'landmark', '#475569', true),
    (new.id, 'Pengeluaran Lainnya', 'expense', 'ellipsis', '#64748B', true),
    -- Seed Default Income Categories (Bahasa Indonesia)
    (new.id, 'Gaji', 'income', 'briefcase', '#047857', true),
    (new.id, 'Freelance', 'income', 'laptop', '#0D9488', true),
    (new.id, 'Bonus', 'income', 'sparkles', '#16A34A', true),
    (new.id, 'Hasil Investasi', 'income', 'trending-up', '#0284C7', true),
    (new.id, 'Hadiah Diterima', 'income', 'gift', '#10B981', true),
    (new.id, 'Pemasukan Lainnya', 'income', 'plus-circle', '#64748B', true);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.recurring_schedules enable row level security;
alter table public.transactions enable row level security;
alter table public.budget_items enable row level security;
alter table public.budget_cycles enable row level security;
alter table public.savings_goals enable row level security;
alter table public.goal_contributions enable row level security;

-- Profiles: user can read own profile (to check approval status) and update preferences if approved
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Approved users can update own preferences"
  on public.profiles for update
  using (auth.uid() = id and is_approved = true)
  with check (auth.uid() = id and is_approved = true);

-- Macro policy pattern for all domain tables: must own row AND be approved
create policy "Approved users manage own accounts"
  on public.accounts for all
  using (auth.uid() = user_id and public.is_user_approved())
  with check (auth.uid() = user_id and public.is_user_approved());

create policy "Approved users manage own categories"
  on public.categories for all
  using (auth.uid() = user_id and public.is_user_approved())
  with check (auth.uid() = user_id and public.is_user_approved());

create policy "Approved users manage own recurring_schedules"
  on public.recurring_schedules for all
  using (auth.uid() = user_id and public.is_user_approved())
  with check (auth.uid() = user_id and public.is_user_approved());

create policy "Approved users manage own transactions"
  on public.transactions for all
  using (auth.uid() = user_id and public.is_user_approved())
  with check (auth.uid() = user_id and public.is_user_approved());

create policy "Approved users manage own budget_items"
  on public.budget_items for all
  using (auth.uid() = user_id and public.is_user_approved())
  with check (auth.uid() = user_id and public.is_user_approved());

create policy "Approved users manage own budget_cycles"
  on public.budget_cycles for all
  using (auth.uid() = user_id and public.is_user_approved())
  with check (auth.uid() = user_id and public.is_user_approved());

create policy "Approved users manage own savings_goals"
  on public.savings_goals for all
  using (auth.uid() = user_id and public.is_user_approved())
  with check (auth.uid() = user_id and public.is_user_approved());

create policy "Approved users manage own goal_contributions"
  on public.goal_contributions for all
  using (auth.uid() = user_id and public.is_user_approved())
  with check (auth.uid() = user_id and public.is_user_approved());

-- ----------------------------------------------------------------------------
-- 10. SUPABASE STORAGE: Receipt Photos Bucket (`receipts`)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy "Approved users can upload own receipts"
  on storage.objects for insert
  with check (
    bucket_id = 'receipts'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.is_user_approved()
  );

create policy "Approved users can view own receipts"
  on storage.objects for select
  using (
    bucket_id = 'receipts'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.is_user_approved()
  );

create policy "Approved users can delete own receipts"
  on storage.objects for delete
  using (
    bucket_id = 'receipts'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.is_user_approved()
  );
