-- ============================================================================
-- Inverse Desk (OKX BTC-USD-SWAP) — Schema Inicial Multi-Contas + RLS
-- Execute este arquivo inteiro no SQL Editor do seu projeto Supabase.
-- ============================================================================

create extension if not exists pgcrypto;

-- Funcao auxiliar para atualizar coluna updated_at automaticamente
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. ACCOUNTS (Conta Principal e Subcontas OKX)
-- ============================================================================
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  okx_account_key text, -- identificador interno que casa com OKX_ACCOUNTS_JSON na Fase 3 (ex: "main", "sub1")
  name text not null,
  label text not null default '',
  type text not null check (type in ('MAIN', 'SUB')),
  exchange text not null default 'OKX',
  initial_btc_balance numeric(18, 8) not null default 0,
  is_active boolean not null default true,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint accounts_user_name_unique unique (user_id, name),
  constraint accounts_user_okx_key_unique unique (user_id, okx_account_key)
);

-- ============================================================================
-- 2. TRADES (Posicoes Fechadas: OKX API, CSV ou Manual)
-- ============================================================================
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  okx_pos_id text,
  inst_id text not null default 'BTC-USD-SWAP',
  side text not null check (side in ('LONG', 'SHORT')),
  contracts numeric(18, 4) not null,
  avg_entry_px numeric(18, 4) not null,
  avg_exit_px numeric(18, 4) not null,
  leverage numeric(10, 2) not null default 1,
  gross_pnl_btc numeric(18, 8) not null default 0,
  fee_btc numeric(18, 8) not null default 0,
  funding_btc numeric(18, 8) not null default 0,
  net_pnl_btc numeric(18, 8) not null default 0,
  exit_btc_price numeric(18, 4) not null default 0,
  opened_at timestamptz not null,
  closed_at timestamptz not null,
  closed_date date not null,
  tags text[] not null default '{}',
  notes text not null default '',
  initial_risk_btc numeric(18, 8),
  source text not null default 'OKX_API' check (source in ('OKX_API', 'CSV_IMPORT', 'MANUAL')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Chave unica obrigatoria para evitar duplicacao na sincronizacao OKX:
  constraint trades_account_okx_pos_unique unique (account_id, okx_pos_id)
);

create index if not exists idx_trades_user_closed_date on public.trades (user_id, closed_date desc);
create index if not exists idx_trades_account_closed_date on public.trades (account_id, closed_date desc);

-- ============================================================================
-- 3. BILLS (Funding Fees a cada 8h e Trading Fees reais da OKX)
-- ============================================================================
create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  okx_bill_id text,
  inst_id text not null default 'BTC-USD-SWAP',
  type text not null check (type in ('FUNDING', 'TRADE_FEE', 'LIQUIDATION_FEE')),
  amount_btc numeric(18, 8) not null,
  timestamp timestamptz not null,
  date date not null,
  pos_id text,
  created_at timestamptz not null default now(),
  -- Chave unica obrigatoria para evitar duplicacao na sincronizacao OKX:
  constraint bills_account_okx_bill_unique unique (account_id, okx_bill_id)
);

create index if not exists idx_bills_user_date on public.bills (user_id, date desc);
create index if not exists idx_bills_account_date on public.bills (account_id, date desc);

-- ============================================================================
-- 4. OPEN_POSITIONS (Posicoes Abertas atuais para Risco e MTM)
-- ============================================================================
create table if not exists public.open_positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  okx_pos_id text not null,
  inst_id text not null default 'BTC-USD-SWAP',
  side text not null check (side in ('LONG', 'SHORT')),
  contracts numeric(18, 4) not null,
  avg_px numeric(18, 4) not null,
  mark_px numeric(18, 4) not null,
  upl_btc numeric(18, 8) not null default 0,
  upl_usd numeric(18, 4) not null default 0,
  leverage numeric(10, 2) not null default 1,
  margin_btc numeric(18, 8) not null default 0,
  liq_px numeric(18, 4) not null default 0,
  mgn_mode text not null default 'cross' check (mgn_mode in ('cross', 'isolated')),
  opened_at timestamptz not null default now(),
  cum_funding_btc numeric(18, 8) not null default 0,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  constraint open_positions_account_okx_pos_unique unique (account_id, okx_pos_id)
);

-- ============================================================================
-- 5. DAILY_SNAPSHOTS (Saldo Realizado, UPL, Equity e Fechamento Diario BTC)
-- ============================================================================
create table if not exists public.daily_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  date date not null,
  btc_close_price numeric(18, 4) not null,
  cash_bal_btc numeric(18, 8) not null default 0,
  upl_btc numeric(18, 8) not null default 0,
  total_eq_btc numeric(18, 8) not null default 0,
  realized_delta_btc numeric(18, 8) not null default 0,
  funding_delta_btc numeric(18, 8) not null default 0,
  fees_delta_btc numeric(18, 8) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Chave unica obrigatoria por conta + dia:
  constraint daily_snapshots_account_date_unique unique (account_id, date)
);

create index if not exists idx_snapshots_user_date on public.daily_snapshots (user_id, date asc);

-- ============================================================================
-- 6. TRANSFERS (Aportes Externos, Saques e Transferencias Internas)
-- ============================================================================
create table if not exists public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  date date not null,
  timestamp timestamptz not null default now(),
  type text not null check (type in ('DEPOSIT', 'WITHDRAWAL', 'INTERNAL_TRANSFER')),
  amount_btc numeric(18, 8) not null check (amount_btc > 0),
  from_account_id uuid references public.accounts(id) on delete set null,
  to_account_id uuid references public.accounts(id) on delete set null,
  btc_price_at_transfer numeric(18, 4) not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_transfers_user_date on public.transfers (user_id, date desc);

-- ============================================================================
-- 7. SETTINGS (Configuracoes, Metas e Parametros OKX por Usuario)
-- ============================================================================
create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  contract_value_usd numeric(18, 4) not null default 100,
  default_maker_fee_pct numeric(10, 4) not null default 0.02,
  default_taker_fee_pct numeric(10, 4) not null default 0.05,
  monthly_goal_unit text not null default 'PCT_BTC' check (monthly_goal_unit in ('PCT_BTC', 'BTC', 'USD')),
  monthly_goal_target numeric(18, 4) not null default 5.0,
  reference_initial_btc numeric(18, 8) not null default 1.0,
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint settings_user_unique unique (user_id)
);

-- ============================================================================
-- TRIGGERS DE UPDATED_AT
-- ============================================================================
drop trigger if exists trg_accounts_updated_at on public.accounts;
create trigger trg_accounts_updated_at before update on public.accounts
  for each row execute function public.set_updated_at();

drop trigger if exists trg_trades_updated_at on public.trades;
create trigger trg_trades_updated_at before update on public.trades
  for each row execute function public.set_updated_at();

drop trigger if exists trg_open_positions_updated_at on public.open_positions;
create trigger trg_open_positions_updated_at before update on public.open_positions
  for each row execute function public.set_updated_at();

drop trigger if exists trg_daily_snapshots_updated_at on public.daily_snapshots;
create trigger trg_daily_snapshots_updated_at before update on public.daily_snapshots
  for each row execute function public.set_updated_at();

drop trigger if exists trg_settings_updated_at on public.settings;
create trigger trg_settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — PROTECAO TOTAL POR auth.uid()
-- ============================================================================
alter table public.accounts enable row level security;
alter table public.trades enable row level security;
alter table public.bills enable row level security;
alter table public.open_positions enable row level security;
alter table public.daily_snapshots enable row level security;
alter table public.transfers enable row level security;
alter table public.settings enable row level security;

-- Helper block: recria politicas de forma idempotente em todas as 7 tabelas
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'accounts',
    'trades',
    'bills',
    'open_positions',
    'daily_snapshots',
    'transfers',
    'settings'
  ]
  loop
    execute format('drop policy if exists "%s_select_own" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "%s_insert_own" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "%s_update_own" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "%s_delete_own" on public.%I;', tbl, tbl);

    execute format(
      'create policy "%s_select_own" on public.%I for select to authenticated using ((select auth.uid()) = user_id);',
      tbl, tbl
    );
    execute format(
      'create policy "%s_insert_own" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id);',
      tbl, tbl
    );
    execute format(
      'create policy "%s_update_own" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);',
      tbl, tbl
    );
    execute format(
      'create policy "%s_delete_own" on public.%I for delete to authenticated using ((select auth.uid()) = user_id);',
      tbl, tbl
    );
  end loop;
end;
$$;
