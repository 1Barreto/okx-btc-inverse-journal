import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ListFilter,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AccountFilter, NavSection, TradingAccount } from '../types/trading';
import { formatBtc, formatPct, formatPrice, formatTimestampPt, formatUsd } from '../lib/format';

interface LayoutProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  accounts: TradingAccount[];
  accountFilter: AccountFilter;
  onChangeAccountFilter: (filter: AccountFilter) => void;
  currentBtcPrice: number;
  btc24hChangePct: number;
  currentEqBtc: number;
  currentEqUsd: number;
  lastSyncAt: string;
  isSyncing: boolean;
  onSyncOkx: () => void;
  onLogoutClick: () => void;
  userEmail?: string | null;
  syncMode: 'DEMO_MOCK' | 'SUPABASE_LIVE';
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'calendar', label: 'P&L Calendar', icon: CalendarDays },
  { id: 'analytics', label: 'Analytics / Anual', icon: BarChart3 },
  { id: 'trades', label: 'Trades Log', icon: ListFilter },
  { id: 'transfers', label: 'Movimentações & Snapshots', icon: ArrowLeftRight },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  activeNav,
  onSelectNav,
  accounts,
  accountFilter,
  onChangeAccountFilter,
  currentBtcPrice,
  btc24hChangePct,
  currentEqBtc,
  currentEqUsd,
  lastSyncAt,
  isSyncing,
  onSyncOkx,
  onLogoutClick,
  userEmail,
  syncMode,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (id: NavSection) => {
    onSelectNav(id);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0e121a] border-r border-[#1f2633]">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between px-4 border-b border-[#1f2633]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f7931a]/15 border border-[#f7931a]/30">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 text-[#f7931a]" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 17L10 11L14 15L20 7" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M15 7H20V12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight text-[#e6edf3]">Inverse Desk</div>
            <div className="text-[11px] font-medium text-[#8b949e]">OKX • BTC-USD-SWAP</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden rounded-md p-1.5 text-[#8b949e] hover:bg-[#191f2e] hover:text-[#e6edf3]"
          aria-label="Fechar menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Navegação principal">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-[13px] font-medium transition-colors duration-150 ${
                active
                  ? 'bg-[#191f2e] text-[#e6edf3] border border-[#2d3748]'
                  : 'text-[#8b949e] border border-transparent hover:bg-[#131722] hover:text-[#e6edf3]'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-[#f7931a]' : 'text-[#8b949e]'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Sidebar Equity Summary & Account Status */}
      <div className="border-t border-[#1f2633] p-3 space-y-3">
        <div className="rounded-xl bg-[#131722] border border-[#1f2633] p-3">
          <div className="flex items-center justify-between text-[11px] text-[#8b949e]">
            <span>Equity ({accountFilter === 'ALL' ? 'Consolidado' : accounts.find((a) => a.id === accountFilter)?.name})</span>
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#00c896]" />
          </div>
          <div className="mt-1.5 num text-base font-semibold text-[#e6edf3]">
            {formatBtc(currentEqBtc, { decimals: 4 })}
          </div>
          <div className="mt-0.5 num text-xs text-[#8b949e]">
            {formatUsd(currentEqUsd, { decimals: 0 })}
          </div>
        </div>

        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#00c896]" />
            <div className="truncate">
              <div className="text-xs font-medium text-[#e6edf3] truncate" title={userEmail ?? undefined}>
                {syncMode === 'SUPABASE_LIVE'
                  ? userEmail || 'Sessão Autenticada'
                  : 'Aguardando .env.local'}
              </div>
              <div className="text-[11px] text-[#8b949e] truncate">
                {syncMode === 'SUPABASE_LIVE' ? 'Supabase RLS Ativo' : 'Modo Local (Fase 1/2)'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogoutClick}
            title="Sair"
            className="rounded-lg p-1.5 text-[#8b949e] transition-colors hover:bg-[#191f2e] hover:text-[#ff4976]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0b0e14] text-[#e6edf3] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-[256px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw] h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Global Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#0e121a]/95 backdrop-blur-sm border-b border-[#1f2633] px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg border border-[#1f2633] bg-[#131722] p-2 text-[#e6edf3] hover:bg-[#191f2e]"
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Account Filter Segmented Control (Desktop) */}
            <div className="hidden sm:inline-flex items-center rounded-lg bg-[#0b0e14] p-1 border border-[#1f2633]">
              <button
                type="button"
                onClick={() => onChangeAccountFilter('ALL')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                  accountFilter === 'ALL'
                    ? 'bg-[#191f2e] text-[#e6edf3] border border-[#2d3748]'
                    : 'text-[#8b949e] hover:text-[#e6edf3] border border-transparent'
                }`}
              >
                Consolidado
              </button>
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onChangeAccountFilter(acc.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    accountFilter === acc.id
                      ? 'bg-[#191f2e] text-[#e6edf3] border border-[#2d3748]'
                      : 'text-[#8b949e] hover:text-[#e6edf3] border border-transparent'
                  }`}
                >
                  {acc.name}
                </button>
              ))}
            </div>

            {/* Account Filter Select (Mobile) */}
            <div className="relative sm:hidden">
              <select
                value={accountFilter}
                onChange={(e) => onChangeAccountFilter(e.target.value)}
                aria-label="Filtrar conta"
                className="appearance-none rounded-lg border border-[#1f2633] bg-[#131722] py-1.5 pl-3 pr-8 text-xs font-medium text-[#e6edf3]"
              >
                <option value="ALL">Consolidado</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-2 h-3.5 w-3.5 text-[#8b949e]" />
            </div>
          </div>

          {/* Right Controls: BTC Mark Price + Sync OKX */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 rounded-lg border border-[#1f2633] bg-[#131722] px-3 py-1.5">
              <span className="h-2 w-2 rounded-full bg-[#f7931a]" />
              <span className="text-[11px] font-medium text-[#8b949e]">BTC-USD-SWAP</span>
              <span className="num text-xs font-semibold text-[#e6edf3]">
                {formatPrice(currentBtcPrice)}
              </span>
              <span
                className={`num text-[11px] font-medium ${
                  btc24hChangePct >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                }`}
              >
                {formatPct(btc24hChangePct, { decimals: 2 })}
              </span>
            </div>

            <div className="hidden xl:flex flex-col items-end leading-tight">
              <span className="text-[10px] uppercase tracking-wider text-[#8b949e]">
                Última sincronização
              </span>
              <span className="num text-[11px] text-[#e6edf3]">
                {formatTimestampPt(lastSyncAt)}
              </span>
            </div>

            <button
              type="button"
              onClick={onSyncOkx}
              disabled={isSyncing}
              className="inline-flex items-center gap-2 rounded-lg bg-[#f7931a] px-3.5 py-2 text-xs font-semibold text-[#0b0e14] transition-opacity duration-150 hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar OKX'}</span>
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
