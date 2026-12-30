import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { CheckCircle2, Database, Info, Lock } from 'lucide-react';
import { createMockJournalState } from './data/mockData';
import { buildDailySeries } from './lib/accounting';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { getSavedTheme, THEME_STORAGE_KEY, type ThemeId } from './lib/themes';
import {
  clearAllUserDataInSupabase,
  fetchJournalStateFromSupabase,
  importCsvTradesToSupabase,
  insertAccountInSupabase,
  insertManualTradeInSupabase,
  insertTransferInSupabase,
  seedStateToSupabase,
  updateSettingsInSupabase,
  updateTradeMetaInSupabase,
  upsertSnapshotsInSupabase,
} from './lib/supabaseRepo';
import type {
  AccountFilter,
  AppSettings,
  JournalState,
  NavSection,
  Trade,
  TradingAccount,
  Transfer,
} from './types/trading';
import { Layout } from './components/Layout';
import { CalendarView } from './components/CalendarView';
import { AnalyticsView } from './components/AnalyticsView';
import { TradesLogView } from './components/TradesLogView';
import { TransfersSnapshotsView } from './components/TransfersSnapshotsView';
import { SettingsView } from './components/SettingsView';
import { ManualTradeModal } from './components/ManualTradeModal';
import { LoginScreen } from './components/LoginScreen';

const STORAGE_KEY = 'inverse_desk_phase1_v1';

function parseHashNav(): NavSection {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  if (
    hash === 'calendar' ||
    hash === 'analytics' ||
    hash === 'trades' ||
    hash === 'transfers' ||
    hash === 'settings'
  ) {
    return hash;
  }
  return 'calendar';
}

function loadLocalFallbackState(): JournalState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as JournalState;
      if (parsed && Array.isArray(parsed.accounts) && Array.isArray(parsed.snapshots)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to mock state
  }
  return createMockJournalState();
}

export const App: React.FC = () => {
  const [theme, setTheme] = useState<ThemeId>(() => getSavedTheme());
  // Supabase Auth Session state
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(isSupabaseConfigured);
  const [cloudLoading, setCloudLoading] = useState<boolean>(false);
  const [cloudBusy, setCloudBusy] = useState<boolean>(false);
  const [previewLogin, setPreviewLogin] = useState<boolean>(false);

  const [state, setState] = useState<JournalState>(() =>
    isSupabaseConfigured
      ? {
          accounts: [],
          trades: [],
          bills: [],
          openPositions: [],
          snapshots: [],
          transfers: [],
          settings: {
            contractValueUsd: 100,
            defaultMakerFeePct: 0.02,
            defaultTakerFeePct: 0.05,
            monthlyGoalUnit: 'PCT_BTC',
            monthlyGoalTarget: 5.0,
            referenceInitialBtc: 1.0,
            lastSyncAt: new Date().toISOString(),
            syncMode: 'SUPABASE_LIVE',
          },
        }
      : loadLocalFallbackState()
  );

  const [activeNav, setActiveNav] = useState<NavSection>(() => parseHashNav());
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('ALL');
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(12);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<{ kind: 'success' | 'info' | 'error'; message: string } | null>(null);
  const [manualTradeDate, setManualTradeDate] = useState<string | null>(null);

  // Apply & persist active dark theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const showToast = useCallback((kind: 'success' | 'info' | 'error', message: string) => {
    setToast({ kind, message });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  // Monitor Supabase Auth Session
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthChecking(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      setAuthChecking(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setAuthChecking(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Load authenticated user's data from Supabase PostgreSQL
  const loadCloudData = useCallback(
    async (userId: string) => {
      setCloudLoading(true);
      try {
        const fetched = await fetchJournalStateFromSupabase(userId);
        setState(fetched);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao carregar dados da nuvem.';
        showToast('error', msg);
      } finally {
        setCloudLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (isSupabaseConfigured && session?.user?.id) {
      void loadCloudData(session.user.id);
    }
  }, [session?.user?.id, loadCloudData]);

  // Persist locally ONLY when running in non-Supabase local preview mode
  useEffect(() => {
    if (isSupabaseConfigured) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  // Sync Hash navigation (evita 404 no GitHub Pages)
  useEffect(() => {
    const onHashChange = () => setActiveNav(parseHashNav());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSelectNav = (nav: NavSection) => {
    setActiveNav(nav);
    window.location.hash = `#/${nav}`;
  };

  const series = useMemo(
    () => buildDailySeries(state, accountFilter),
    [state, accountFilter]
  );

  const latestPoint = series.length > 0 ? series[series.length - 1] : null;
  const prevPoint = series.length > 1 ? series[series.length - 2] : latestPoint;
  const currentBtcPrice = latestPoint?.btcPrice ?? 94200;
  const btc24hChangePct =
    prevPoint && prevPoint.btcPrice > 0
      ? ((currentBtcPrice - prevPoint.btcPrice) / prevPoint.btcPrice) * 100
      : 0;

  const isLiveCloud = isSupabaseConfigured && Boolean(session?.user?.id);
  const userId = session?.user?.id ?? '';

  // Auth Guards when Supabase is configured
  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)' }}>
        <div className="flex flex-col items-center gap-3">
          <div className="h-7 w-7 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
          <span className="text-xs text-[var(--text-secondary)]">Verificando sessão autenticada...</span>
        </div>
      </div>
    );
  }

  if (isSupabaseConfigured && !session) {
    return <LoginScreen />;
  }

  if (!isSupabaseConfigured && previewLogin) {
    return <LoginScreen previewMode onExitPreview={() => setPreviewLogin(false)} />;
  }

  const handleSyncOkx = async () => {
    setIsSyncing(true);
    try {
      if (isLiveCloud && supabase && session?.access_token) {
        const { data, error } = await supabase.functions.invoke('sync-okx', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          body: {},
        });

        if (error) {
          let detail = error.message;
          const ctx = (error as { context?: Response }).context;
          if (ctx && typeof ctx.json === 'function') {
            try {
              const errBody = (await ctx.json()) as { error?: string };
              if (errBody?.error) detail = errBody.error;
            } catch {
              // keep default error message
            }
          }
          showToast('error', detail);
          return;
        }

        const result = data as {
          ok?: boolean;
          error?: string;
          accountsSynced?: number;
          tradesInserted?: number;
          openPositions?: number;
          warnings?: string[];
        };

        if (!result?.ok) {
          showToast('error', result?.error ?? 'Falha na sincronização com a OKX.');
          return;
        }

        await loadCloudData(userId);
        const warnSuffix =
          result.warnings && result.warnings.length > 0
            ? ` (${result.warnings.length} aviso(s): ${result.warnings[0]})`
            : '';
        showToast(
          'success',
          `OKX sincronizada! ${result.accountsSynced ?? 0} conta(s), ${result.tradesInserted ?? 0} novo(s) trade(s), ${result.openPositions ?? 0} posição(ões) aberta(s).${warnSuffix}`
        );
      } else {
        window.setTimeout(() => {
          const nowIso = new Date().toISOString();
          setState((prev) => ({
            ...prev,
            settings: { ...prev.settings, lastSyncAt: nowIso },
          }));
          showToast(
            'info',
            'Modo local ativo. Faça login no Supabase para acionar a Edge Function sync-okx.'
          );
        }, 500);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Falha ao sincronizar com a OKX.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLogout = async () => {
    if (isLiveCloud && supabase) {
      await supabase.auth.signOut();
      setSession(null);
      setAccountFilter('ALL');
    } else {
      setPreviewLogin(true);
    }
  };

  const handleUpdateTrade = async (
    tradeId: string,
    patch: Partial<Pick<Trade, 'tags' | 'notes' | 'initialRiskBtc'>>
  ) => {
    setState((prev) => ({
      ...prev,
      trades: prev.trades.map((t) => (t.id === tradeId ? { ...t, ...patch } : t)),
    }));
    if (isLiveCloud) {
      try {
        await updateTradeMetaInSupabase(tradeId, patch);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao salvar edição no Supabase.');
      }
    }
  };

  const handleAddTrade = async (tradeData: Omit<Trade, 'id'>) => {
    try {
      const createdTrade: Trade = isLiveCloud
        ? await insertManualTradeInSupabase(userId, tradeData)
        : { ...tradeData, id: `tr-manual-${Date.now()}` };

      let snapshotsToPersist: JournalState['snapshots'] = [];

      setState((prev) => {
        const hasSnapshotOnDate = prev.snapshots.some(
          (s) => s.accountId === createdTrade.accountId && s.date === createdTrade.closedDate
        );

        let updatedSnapshots = prev.snapshots.map((snap) => {
          if (snap.accountId !== createdTrade.accountId) return snap;
          if (snap.date === createdTrade.closedDate) {
            const nextCash = snap.cashBalBtc + createdTrade.netPnlBtc;
            return {
              ...snap,
              cashBalBtc: nextCash,
              totalEqBtc: nextCash + snap.uplBtc,
              realizedDeltaBtc: snap.realizedDeltaBtc + createdTrade.netPnlBtc,
              feesDeltaBtc: snap.feesDeltaBtc + createdTrade.feeBtc,
              fundingDeltaBtc: snap.fundingDeltaBtc + createdTrade.fundingBtc,
            };
          }
          if (snap.date > createdTrade.closedDate) {
            const nextCash = snap.cashBalBtc + createdTrade.netPnlBtc;
            return {
              ...snap,
              cashBalBtc: nextCash,
              totalEqBtc: nextCash + snap.uplBtc,
            };
          }
          return snap;
        });

        if (!hasSnapshotOnDate) {
          const acc = prev.accounts.find((a) => a.id === createdTrade.accountId);
          const baseBal = acc?.initialBtcBalance ?? 0;
          updatedSnapshots = [
            ...updatedSnapshots,
            {
              id: `snap-${createdTrade.accountId}-${createdTrade.closedDate}`,
              accountId: createdTrade.accountId,
              date: createdTrade.closedDate,
              btcClosePrice: createdTrade.exitBtcPrice,
              cashBalBtc: baseBal + createdTrade.netPnlBtc,
              uplBtc: 0,
              totalEqBtc: baseBal + createdTrade.netPnlBtc,
              realizedDeltaBtc: createdTrade.netPnlBtc,
              fundingDeltaBtc: createdTrade.fundingBtc,
              feesDeltaBtc: createdTrade.feeBtc,
            },
          ].sort((a, b) => a.date.localeCompare(b.date));
        }

        snapshotsToPersist = updatedSnapshots.filter(
          (s) => s.accountId === createdTrade.accountId && s.date >= createdTrade.closedDate
        );

        return {
          ...prev,
          trades: [createdTrade, ...prev.trades].sort((a, b) =>
            b.closedAt.localeCompare(a.closedAt)
          ),
          snapshots: updatedSnapshots,
        };
      });

      if (isLiveCloud && snapshotsToPersist.length > 0) {
        await upsertSnapshotsInSupabase(userId, snapshotsToPersist);
      }

      showToast(
        'success',
        isLiveCloud
          ? 'Trade salvo no Supabase e snapshots reconciliados.'
          : 'Trade manual registrado e snapshots reconciliados.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar trade.');
    }
  };

  const handleAddTransfer = async (txData: Omit<Transfer, 'id'>) => {
    try {
      const createdTx: Transfer = isLiveCloud
        ? await insertTransferInSupabase(userId, txData)
        : { ...txData, id: `tx-${Date.now()}` };

      let affectedSnaps: JournalState['snapshots'] = [];

      setState((prev) => {
        const updatedSnapshots = prev.snapshots.map((snap) => {
          if (snap.date < createdTx.date) return snap;
          let delta = 0;
          if (createdTx.toAccountId === snap.accountId) delta += createdTx.amountBtc;
          if (createdTx.fromAccountId === snap.accountId) delta -= createdTx.amountBtc;
          if (delta === 0) return snap;
          const nextCash = snap.cashBalBtc + delta;
          const updated = {
            ...snap,
            cashBalBtc: nextCash,
            totalEqBtc: nextCash + snap.uplBtc,
          };
          affectedSnaps.push(updated);
          return updated;
        });

        return {
          ...prev,
          transfers: [createdTx, ...prev.transfers],
          snapshots: updatedSnapshots,
        };
      });

      if (isLiveCloud && affectedSnaps.length > 0) {
        await upsertSnapshotsInSupabase(userId, affectedSnaps);
      }

      showToast(
        'success',
        createdTx.type === 'INTERNAL_TRANSFER'
          ? 'Transferência interna salva (impacto zero no Consolidado).'
          : 'Movimentação salva e saldos atualizados.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar movimentação.');
    }
  };

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
    if (isLiveCloud) {
      try {
        await updateSettingsInSupabase(userId, patch);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao salvar configurações.');
      }
    }
  };

  const handleAddAccount = async (accData: Omit<TradingAccount, 'id'>) => {
    try {
      const createdAcc: TradingAccount = isLiveCloud
        ? await insertAccountInSupabase(userId, accData)
        : { ...accData, id: `acc-sub-${Date.now()}` };

      let newSnaps: JournalState['snapshots'] = [];
      setState((prev) => {
        const uniqueDates = Array.from(new Set(prev.snapshots.map((s) => s.date))).sort();
        const priceByDate = new Map(prev.snapshots.map((s) => [s.date, s.btcClosePrice]));
        newSnaps = uniqueDates.map((date) => ({
          id: `snap-${createdAcc.id}-${date}`,
          accountId: createdAcc.id,
          date,
          btcClosePrice: priceByDate.get(date) ?? currentBtcPrice,
          cashBalBtc: createdAcc.initialBtcBalance,
          uplBtc: 0,
          totalEqBtc: createdAcc.initialBtcBalance,
          realizedDeltaBtc: 0,
          fundingDeltaBtc: 0,
          feesDeltaBtc: 0,
        }));
        return {
          ...prev,
          accounts: [...prev.accounts, createdAcc],
          snapshots: [...prev.snapshots, ...newSnaps],
        };
      });

      if (isLiveCloud && newSnaps.length > 0) {
        await upsertSnapshotsInSupabase(userId, newSnaps);
      }
      showToast('success', `Subconta "${createdAcc.name}" salva.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao criar subconta.');
    }
  };

  const handleImportCsvTrades = async (imported: Trade[]): Promise<number> => {
    if (isLiveCloud) {
      try {
        const added = await importCsvTradesToSupabase(userId, imported);
        await loadCloudData(userId);
        return added;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao importar CSV.');
        return 0;
      }
    }

    let addedCount = 0;
    setState((prev) => {
      const existingKeys = new Set(
        prev.trades
          .filter((t) => t.okxPosId)
          .map((t) => `${t.accountId}|${t.okxPosId}`)
      );
      const fresh = imported.filter(
        (t) => !t.okxPosId || !existingKeys.has(`${t.accountId}|${t.okxPosId}`)
      );
      addedCount = fresh.length;
      if (fresh.length === 0) return prev;
      return {
        ...prev,
        trades: [...fresh, ...prev.trades].sort((a, b) =>
          b.closedAt.localeCompare(a.closedAt)
        ),
      };
    });
    return addedCount;
  };

  const handleResetDemoData = async () => {
    if (isLiveCloud) {
      setCloudBusy(true);
      try {
        const demo = createMockJournalState();
        const seeded = await seedStateToSupabase(userId, demo);
        setState(seeded);
        setAccountFilter('ALL');
        showToast('success', 'Dados Demo 2026 gravados no seu banco Supabase com sucesso!');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao popular dados no Supabase.');
      } finally {
        setCloudBusy(false);
      }
      return;
    }

    const fresh = createMockJournalState();
    setState(fresh);
    localStorage.removeItem(STORAGE_KEY);
    showToast('info', 'Dados de demonstração 2026 restaurados.');
  };

  const handleClearCloudData = async () => {
    if (!isLiveCloud) return;
    setCloudBusy(true);
    try {
      await clearAllUserDataInSupabase();
      const fresh = await fetchJournalStateFromSupabase(userId);
      setState(fresh);
      setAccountFilter('ALL');
      showToast('info', 'Banco limpo e pronto para receber seus dados reais da OKX na Fase 3.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao limpar banco.');
    } finally {
      setCloudBusy(false);
    }
  };

  return (
    <Layout
      theme={theme}
      onChangeTheme={setTheme}
      activeNav={activeNav}
      onSelectNav={handleSelectNav}
      accounts={state.accounts}
      accountFilter={accountFilter}
      onChangeAccountFilter={setAccountFilter}
      currentBtcPrice={currentBtcPrice}
      btc24hChangePct={btc24hChangePct}
      currentEqBtc={latestPoint?.totalEqBtc ?? 0}
      currentEqUsd={latestPoint?.totalEqUsd ?? 0}
      lastSyncAt={state.settings.lastSyncAt}
      isSyncing={isSyncing}
      onSyncOkx={handleSyncOkx}
      onLogoutClick={handleLogout}
      userEmail={session?.user?.email ?? null}
      syncMode={isLiveCloud ? 'SUPABASE_LIVE' : 'DEMO_MOCK'}
    >
      {/* Banner quando Supabase ainda nao foi configurado no .env.local */}
      {!isSupabaseConfigured && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 surface-card px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[var(--text-primary)]">
            <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--collateral)' }} />
            <span>
              <strong>Modo local:</strong> aguardando <code className="num">.env.local</code> com as chaves públicas do Supabase.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPreviewLogin(true)}
            className="btn-ghost px-3 py-1 text-[11px] font-medium cursor-pointer"
          >
            Pré-visualizar Login
          </button>
        </div>
      )}

      {/* Banner de boas-vindas quando o banco Supabase esta autenticado mas ainda vazio */}
      {isLiveCloud && !cloudLoading && state.trades.length === 0 && state.snapshots.length === 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 surface-card px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
            <Database className="h-4 w-4 shrink-0" style={{ color: 'var(--profit)' }} />
            <span>
              <strong>Supabase conectado com RLS.</strong> Clique em <strong>Sincronizar OKX</strong> no topo para importar seus dados reais ou teste com o conjunto demo.
            </span>
          </div>
          <button
            type="button"
            disabled={cloudBusy}
            onClick={handleResetDemoData}
            className="btn-primary px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
          >
            {cloudBusy ? 'Gravando...' : 'Testar com Dados Demo'}
          </button>
        </div>
      )}

      {cloudLoading ? (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-5 animate-pulse">
          <div className="h-[520px] surface-card" />
          <div className="space-y-4">
            <div className="h-[260px] surface-card" />
            <div className="h-[140px] surface-card" />
          </div>
        </div>
      ) : (
        <>
          {activeNav === 'calendar' && (
            <CalendarView
              theme={theme}
              year={calYear}
              month={calMonth}
              onChangeMonth={(y, m) => {
                setCalYear(y);
                setCalMonth(m);
              }}
              series={series}
              trades={state.trades}
              openPositions={state.openPositions}
              accounts={state.accounts}
              accountFilter={accountFilter}
              settings={state.settings}
              onUpdateTrade={handleUpdateTrade}
              onOpenNewTrade={(date) => setManualTradeDate(date || '2026-12-29')}
              onGoToSettings={() => handleSelectNav('settings')}
            />
          )}

          {activeNav === 'analytics' && (
            <AnalyticsView
              theme={theme}
              year={2026}
              series={series}
              onSelectMonthInCalendar={(y, m) => {
                setCalYear(y);
                setCalMonth(m);
                handleSelectNav('calendar');
              }}
            />
          )}

          {activeNav === 'trades' && (
            <TradesLogView
              trades={state.trades}
              accounts={state.accounts}
              accountFilter={accountFilter}
              onUpdateTrade={handleUpdateTrade}
              onOpenNewTrade={() => setManualTradeDate('2026-12-29')}
            />
          )}

          {activeNav === 'transfers' && (
            <TransfersSnapshotsView
              transfers={state.transfers}
              series={series}
              accounts={state.accounts}
              currentBtcPrice={currentBtcPrice}
              onAddTransfer={handleAddTransfer}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsView
              theme={theme}
              onChangeTheme={setTheme}
              state={state}
              onUpdateSettings={handleUpdateSettings}
              onAddAccount={handleAddAccount}
              onImportCsvTrades={handleImportCsvTrades}
              onRestoreState={async (next) => {
                if (isLiveCloud) {
                  setCloudBusy(true);
                  try {
                    const seeded = await seedStateToSupabase(userId, next);
                    setState(seeded);
                    showToast('success', 'Backup JSON restaurado no Supabase.');
                  } catch (err) {
                    showToast('error', err instanceof Error ? err.message : 'Erro ao restaurar JSON.');
                  } finally {
                    setCloudBusy(false);
                  }
                } else {
                  setState(next);
                  showToast('success', 'Estado restaurado a partir do backup JSON.');
                }
              }}
              onResetDemoData={handleResetDemoData}
              onClearCloudData={handleClearCloudData}
              isBusyCloud={cloudBusy}
            />
          )}
        </>
      )}

      {manualTradeDate && (
        <ManualTradeModal
          accounts={state.accounts}
          settings={state.settings}
          defaultDate={manualTradeDate}
          defaultBtcPrice={currentBtcPrice}
          onClose={() => setManualTradeDate(null)}
          onAddTrade={handleAddTrade}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-2.5 surface-card px-4 py-3 text-xs text-[var(--text-primary)] shadow-2xl"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--profit)' }} />
          ) : toast.kind === 'error' ? (
            <Info className="h-4 w-4 shrink-0" style={{ color: 'var(--loss)' }} />
          ) : (
            <Info className="h-4 w-4 shrink-0" style={{ color: 'var(--collateral)' }} />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </Layout>
  );
};

export default App;
