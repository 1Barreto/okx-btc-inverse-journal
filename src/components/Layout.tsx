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
  X,
} from 'lucide-react';
import type { AccountFilter, NavSection, TradingAccount } from '../types/trading';
import { getThemeMeta, type ThemeId } from '../lib/themes';
import { formatBtc, formatPct, formatPrice, formatTimestampPt, formatUsd } from '../lib/format';
import { ThemeSwitcher } from './ThemeSwitcher';

interface LayoutProps {
  theme: ThemeId;
  onChangeTheme: (next: ThemeId) => void;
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

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'calendar', label: 'P&L Calendar', shortLabel: 'Calendário', icon: CalendarDays },
  { id: 'analytics', label: 'Analytics / Anual', shortLabel: 'Anual', icon: BarChart3 },
  { id: 'trades', label: 'Trades Log', shortLabel: 'Trades', icon: ListFilter },
  { id: 'transfers', label: 'Movimentações', shortLabel: 'Fluxos', icon: ArrowLeftRight },
  { id: 'settings', label: 'Configurações', shortLabel: 'Ajustes', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  theme,
  onChangeTheme,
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
  const themeMeta = getThemeMeta(theme);
  const isTopNavShell =
    themeMeta.shell === 'topnav' ||
    themeMeta.shell === 'editorial' ||
    themeMeta.shell === 'oledbar';
  const isRailShell = themeMeta.shell === 'rail';
  const isSidebarShell = themeMeta.shell === 'sidebar';

  const handleNavClick = (id: NavSection) => {
    onSelectNav(id);
    setMobileMenuOpen(false);
  };

  const userInitials = userEmail
    ? userEmail.slice(0, 2).toUpperCase()
    : 'ID';

  const accountSelector = (
    <>
      <div
        className="hidden sm:inline-flex items-center p-0.5 text-xs"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-control)',
        }}
      >
        <button
          type="button"
          onClick={() => onChangeAccountFilter('ALL')}
          className="px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer"
          style={{
            borderRadius: 'calc(var(--radius-control) - 2px)',
            backgroundColor: accountFilter === 'ALL' ? 'var(--bg-elevated)' : 'transparent',
            color: accountFilter === 'ALL' ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          Consolidado
        </button>
        {accounts.map((acc) => (
          <button
            key={acc.id}
            type="button"
            onClick={() => onChangeAccountFilter(acc.id)}
            className="px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: accountFilter === acc.id ? 'var(--bg-elevated)' : 'transparent',
              color: accountFilter === acc.id ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            {acc.name}
          </button>
        ))}
      </div>

      <div className="relative sm:hidden">
        <select
          value={accountFilter}
          onChange={(e) => onChangeAccountFilter(e.target.value)}
          aria-label="Filtrar conta"
          className="input-field appearance-none py-1.5 pl-2.5 pr-7 text-xs font-medium"
        >
          <option value="ALL">Consolidado</option>
          {accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.name}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2 top-2 h-3.5 w-3.5 text-[var(--text-secondary)]" />
      </div>
    </>
  );

  const mobileDrawer = mobileMenuOpen && (
    <div className="fixed inset-0 z-50 flex lg:hidden">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
        onClick={() => setMobileMenuOpen(false)}
      />
      <div
        className="relative z-10 w-64 max-w-[82vw] h-full flex flex-col justify-between p-4"
        style={{
          backgroundColor: 'var(--bg-chrome)',
          borderRight: '1px solid var(--border-subtle)',
        }}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <span className="font-display text-base font-semibold text-[var(--text-primary)]">
              Inverse Desk
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Fechar menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left text-[13px] font-medium transition-colors"
                  style={{
                    borderRadius: 'var(--radius-control)',
                    backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
          <div>
            <div className="text-[11px] text-[var(--text-secondary)]">Equity</div>
            <div className="num text-xs font-semibold text-[var(--text-primary)]">
              {formatBtc(currentEqBtc)}
            </div>
            <div className="num text-[11px] text-[var(--text-secondary)]">
              {formatUsd(currentEqUsd)}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogoutClick}
            className="flex w-full items-center gap-2 text-xs text-[var(--text-secondary)] hover:text-[var(--loss)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sair ({userEmail || 'Sessão'})</span>
          </button>
        </div>
      </div>
    </div>
  );

  /* ==========================================================================
     SHELL A: TOP HORIZONTAL NAV (Obsidian Quiet / Forest Quant / Pure OLED)
     ========================================================================== */
  if (isTopNavShell) {
    const isOled = theme === 'oled';
    const isForest = theme === 'forest';

    return (
      <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-base)' }}>
        {mobileDrawer}

        <header
          className="sticky top-0 z-30 backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-chrome) 92%, transparent)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div
            className={`mx-auto flex items-center justify-between gap-3 px-4 sm:px-6 ${
              isOled ? 'h-12 max-w-[1460px]' : isForest ? 'h-16 max-w-[1380px]' : 'h-14 max-w-[1420px]'
            }`}
          >
            <div className="flex items-center gap-5 lg:gap-7 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Abrir menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Brand */}
              <button
                type="button"
                onClick={() => handleNavClick('calendar')}
                className="flex items-center gap-2.5 cursor-pointer shrink-0"
              >
                {!isForest && !isOled && (
                  <span
                    className="flex h-6 w-6 items-center justify-center text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: '6px',
                    }}
                  >
                    I
                  </span>
                )}
                <span
                  className={
                    isForest
                      ? 'font-display text-[21px] text-[var(--text-primary)]'
                      : isOled
                      ? 'num text-xs font-semibold tracking-wider text-[var(--text-primary)]'
                      : 'text-[13.5px] font-semibold tracking-tight text-[var(--text-primary)]'
                  }
                >
                  {isOled ? 'INVERSE//DESK' : 'Inverse Desk'}
                </span>
              </button>

              {/* Horizontal Nav */}
              <nav className="hidden lg:flex items-center gap-1" aria-label="Navegação principal">
                {NAV_ITEMS.map((item) => {
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`px-2.5 py-1.5 transition-colors cursor-pointer ${
                        isOled ? 'num text-[11px] uppercase tracking-wider' : 'text-[13px]'
                      }`}
                      style={{
                        borderRadius: 'var(--radius-control)',
                        backgroundColor:
                          active && !isForest && !isOled ? 'var(--accent-soft)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                        fontWeight: active ? 500 : 400,
                      }}
                    >
                      {isOled ? item.shortLabel : item.shortLabel}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              {accountSelector}

              <div className="hidden xl:flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <span>BTC</span>
                <span className="num font-medium text-[var(--text-primary)]">
                  {formatPrice(currentBtcPrice)}
                </span>
                <span
                  className="num text-[11px]"
                  style={{
                    color: btc24hChangePct >= 0 ? 'var(--profit)' : 'var(--loss)',
                  }}
                >
                  {formatPct(btc24hChangePct)}
                </span>
              </div>

              <ThemeSwitcher theme={theme} onChangeTheme={onChangeTheme} />

              <button
                type="button"
                onClick={onSyncOkx}
                disabled={isSyncing}
                title={`Última sincronização: ${formatTimestampPt(lastSyncAt)}`}
                className="btn-primary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">
                  {isSyncing ? 'Sincronizando...' : isOled ? 'SYNC OKX' : 'Sincronizar OKX'}
                </span>
              </button>

              <button
                type="button"
                onClick={onLogoutClick}
                title={userEmail ? `Sair (${userEmail})` : 'Sair'}
                className="hidden sm:inline-flex h-8 w-8 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--loss)] transition-colors cursor-pointer"
                style={{
                  borderRadius: 'var(--radius-control)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        <main
          className={`flex-1 w-full mx-auto px-4 sm:px-6 py-6 ${
            isOled ? 'max-w-[1460px]' : isForest ? 'max-w-[1380px] py-8' : 'max-w-[1420px]'
          }`}
        >
          {children}
        </main>
      </div>
    );
  }

  /* ==========================================================================
     SHELL B: COMPACT ICON RAIL (Warm Graphite) OR SLIM SIDEBAR (Midnight Slate)
     ========================================================================== */
  return (
    <div className="min-h-screen flex" style={{ backgroundColor: 'var(--bg-base)' }}>
      {mobileDrawer}

      {/* Desktop Left Chrome */}
      {isRailShell ? (
        <aside
          className="hidden lg:flex w-[64px] shrink-0 sticky top-0 h-screen flex-col items-center justify-between py-5"
          style={{
            backgroundColor: 'var(--bg-chrome)',
            borderRight: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex flex-col items-center gap-6">
            <button
              type="button"
              onClick={() => handleNavClick('calendar')}
              title="Inverse Desk — OKX BTC-USD-SWAP"
              className="flex h-9 w-9 items-center justify-center text-sm font-semibold cursor-pointer"
              style={{
                borderRadius: '10px',
                backgroundColor: 'var(--accent-soft)',
                border: '1px solid var(--border-strong)',
                color: 'var(--accent)',
              }}
            >
              I
            </button>

            <nav className="flex flex-col items-center gap-1.5" aria-label="Navegação principal">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    onClick={() => handleNavClick(item.id)}
                    className="flex h-10 w-10 items-center justify-center transition-colors cursor-pointer"
                    style={{
                      borderRadius: '10px',
                      backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col items-center gap-3">
            <div
              title={userEmail || 'Sessão autenticada'}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              {userInitials}
            </div>
            <button
              type="button"
              onClick={onLogoutClick}
              title="Sair"
              className="p-2 text-[var(--text-secondary)] hover:text-[var(--loss)] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </aside>
      ) : (
        /* Slim 208px Sidebar (Midnight Slate) */
        <aside
          className="hidden lg:flex w-[212px] shrink-0 sticky top-0 h-screen flex-col justify-between px-3.5 py-5"
          style={{
            backgroundColor: 'var(--bg-chrome)',
            borderRight: '1px solid var(--border-subtle)',
          }}
        >
          <div className="space-y-7">
            <div className="flex items-center gap-2.5 px-2">
              <div
                className="flex h-7 w-7 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              </div>
              <div className="leading-tight">
                <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Inverse Desk
                </div>
                <div className="text-[10.5px] text-[var(--text-secondary)]">OKX BTC-USD-SWAP</div>
              </div>
            </div>

            <nav className="space-y-1" aria-label="Navegação principal">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-[13px] font-medium transition-colors cursor-pointer"
                    style={{
                      borderRadius: 'var(--radius-control)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon
                      className="h-4 w-4 shrink-0"
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)] px-2 space-y-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                Equity ({accountFilter === 'ALL' ? 'Consolidado' : accounts.find((a) => a.id === accountFilter)?.name})
              </div>
              <div className="mt-1 num text-xs font-semibold text-[var(--text-primary)]">
                {formatBtc(currentEqBtc)}
              </div>
              <div className="num text-[11px] text-[var(--text-secondary)]">
                {formatUsd(currentEqUsd)}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="min-w-0">
                <div
                  className="text-[11px] font-medium text-[var(--text-primary)] truncate"
                  title={userEmail ?? undefined}
                >
                  {syncMode === 'SUPABASE_LIVE' ? userEmail || 'Autenticado' : 'Modo Local'}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">
                  {syncMode === 'SUPABASE_LIVE' ? 'Supabase RLS' : 'Demo'}
                </div>
              </div>
              <button
                type="button"
                onClick={onLogoutClick}
                title="Sair"
                className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--loss)] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className="sticky top-0 z-30 h-14 px-4 sm:px-6 flex items-center justify-between gap-3 backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-base) 92%, transparent)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            {accountSelector}
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <span>BTC</span>
              <span className="num font-medium text-[var(--text-primary)]">
                {formatPrice(currentBtcPrice)}
              </span>
              <span
                className="num text-[11px]"
                style={{ color: btc24hChangePct >= 0 ? 'var(--profit)' : 'var(--loss)' }}
              >
                {formatPct(btc24hChangePct)}
              </span>
            </div>

            <ThemeSwitcher theme={theme} onChangeTheme={onChangeTheme} />

            <button
              type="button"
              onClick={onSyncOkx}
              disabled={isSyncing}
              title={`Última sincronização: ${formatTimestampPt(lastSyncAt)}`}
              className="btn-primary inline-flex h-8 items-center gap-1.5 px-3.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {isSyncing ? 'Sincronizando...' : 'Sincronizar OKX'}
              </span>
            </button>
          </div>
        </header>

        <main
          className={`flex-1 w-full mx-auto px-4 sm:px-6 py-6 ${
            isSidebarShell ? 'max-w-[1360px]' : 'max-w-[1440px]'
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
};
