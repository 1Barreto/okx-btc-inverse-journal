import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Info,
  Plus,
} from 'lucide-react';
import type {
  AccountFilter,
  AppSettings,
  CalendarDisplayMode,
  DailySeriesPoint,
  OpenPosition,
  Trade,
  TradingAccount,
} from '../types/trading';
import type { ThemeId } from '../lib/themes';
import { computePeriodDecomposition, computeQuickStats } from '../lib/accounting';
import {
  formatBtc,
  formatDatePt,
  formatPct,
  formatPrice,
  formatUsd,
  getDistanceToLiqPct,
  MONTH_NAMES_PT,
  WEEKDAYS_PT,
} from '../lib/format';
import { DayDetailModal } from './DayDetailModal';

interface CalendarViewProps {
  theme: ThemeId;
  year: number;
  month: number; // 1-12
  onChangeMonth: (year: number, month: number) => void;
  series: DailySeriesPoint[];
  trades: Trade[];
  openPositions: OpenPosition[];
  accounts: TradingAccount[];
  accountFilter: AccountFilter;
  settings: AppSettings;
  onUpdateTrade: (tradeId: string, patch: Partial<Pick<Trade, 'tags' | 'notes' | 'initialRiskBtc'>>) => void;
  onOpenNewTrade: (date?: string) => void;
  onGoToSettings: () => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  theme,
  year,
  month,
  onChangeMonth,
  series,
  trades,
  openPositions,
  accounts,
  accountFilter,
  settings,
  onUpdateTrade,
  onOpenNewTrade,
  onGoToSettings,
}) => {
  const [displayMode, setDisplayMode] = useState<CalendarDisplayMode>('BTC_TRADES');
  const [btcReturnMode, setBtcReturnMode] = useState<'TOTAL_MTM' | 'REALIZED_ONLY'>('TOTAL_MTM');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const monthStr = `${year}-${String(month).padStart(2, '0')}`;
  const startDate = `${monthStr}-01`;
  const lastDayNum = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const endDate = `${monthStr}-${String(lastDayNum).padStart(2, '0')}`;

  const seriesByDate = useMemo(() => {
    const map = new Map<string, DailySeriesPoint>();
    for (const p of series) map.set(p.date, p);
    return map;
  }, [series]);

  const latestPoint = series.length > 0 ? series[series.length - 1] : null;

  const monthDecomp = useMemo(
    () => computePeriodDecomposition(series, startDate, endDate),
    [series, startDate, endDate]
  );

  const quickStats = useMemo(
    () => computeQuickStats(series, trades, startDate, endDate, accountFilter),
    [series, trades, startDate, endDate, accountFilter]
  );

  const visiblePositions = useMemo(
    () =>
      accountFilter === 'ALL'
        ? openPositions
        : openPositions.filter((p) => p.accountId === accountFilter),
    [openPositions, accountFilter]
  );

  const totalOpenUplBtc = visiblePositions.reduce((acc, p) => acc + p.uplBtc, 0);
  const totalOpenUplUsd = visiblePositions.reduce((acc, p) => acc + p.uplUsd, 0);

  const calendarCells = useMemo(() => {
    const firstDowUtc = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const leadingBlanks = (firstDowUtc + 6) % 7;
    const cells: Array<{ date: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push({ date: null, dayNum: null });
    for (let d = 1; d <= lastDayNum; d++) {
      cells.push({
        date: `${monthStr}-${String(d).padStart(2, '0')}`,
        dayNum: d,
      });
    }
    while (cells.length % 7 !== 0) cells.push({ date: null, dayNum: null });
    return cells;
  }, [year, month, monthStr, lastDayNum]);

  const handlePrevMonth = () => {
    if (month === 1) onChangeMonth(year - 1, 12);
    else onChangeMonth(year, month - 1);
  };

  const handleNextMonth = () => {
    if (month === 12) onChangeMonth(year + 1, 1);
    else onChangeMonth(year, month + 1);
  };

  const goalProgress = useMemo(() => {
    const target = settings.monthlyGoalTarget;
    let current = 0;
    let unitLabel = '';
    if (settings.monthlyGoalUnit === 'PCT_BTC') {
      current =
        btcReturnMode === 'TOTAL_MTM'
          ? monthDecomp.totalMtmBtcPct
          : monthDecomp.realizedBtcPct;
      unitLabel = '% BTC';
    } else if (settings.monthlyGoalUnit === 'BTC') {
      current =
        btcReturnMode === 'TOTAL_MTM'
          ? monthDecomp.totalBtcDelta
          : monthDecomp.deltaRealizedBtc;
      unitLabel = 'BTC';
    } else {
      current = monthDecomp.totalPatrimonialUsd;
      unitLabel = 'USD';
    }
    const pct = target > 0 ? Math.max(0, Math.min(100, (current / target) * 100)) : 0;
    return { current, target, pct, unitLabel };
  }, [settings.monthlyGoalTarget, settings.monthlyGoalUnit, monthDecomp, btcReturnMode]);

  const selectedDayTrades = useMemo(() => {
    if (!selectedDate) return [];
    return trades.filter(
      (t) =>
        t.closedDate === selectedDate &&
        (accountFilter === 'ALL' || t.accountId === accountFilter)
    );
  }, [selectedDate, trades, accountFilter]);

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;

  const activeBtcPct =
    btcReturnMode === 'TOTAL_MTM'
      ? monthDecomp.totalMtmBtcPct
      : monthDecomp.realizedBtcPct;

  const isBtcAlphaVsCollateralDivergence =
    monthDecomp.deltaRealizedBtc > 0 &&
    monthDecomp.collateralUsd < 0 &&
    monthDecomp.totalPatrimonialUsd < 0;

  // Proportional bar weights (used in Warm Graphite)
  const layerMagnitudes = useMemo(() => {
    const a = Math.abs(monthDecomp.collateralUsd);
    const b = Math.abs(monthDecomp.realizedUsd);
    const c = Math.abs(monthDecomp.mtmUsd);
    const sum = a + b + c || 1;
    return {
      colPct: Math.max(4, Math.round((a / sum) * 100)),
      realPct: Math.max(4, Math.round((b / sum) * 100)),
      mtmPct: Math.max(4, Math.round((c / sum) * 100)),
    };
  }, [monthDecomp.collateralUsd, monthDecomp.realizedUsd, monthDecomp.mtmUsd]);

  const isSeamlessGrid = theme === 'obsidian' || theme === 'oled';
  const isEditorialGrid = theme === 'forest';

  const modeTabs = (
    <div
      className={
        theme === 'obsidian' || theme === 'forest'
          ? 'inline-flex items-center gap-4 border-b border-[var(--border-subtle)] text-xs'
          : 'inline-flex items-center p-0.5 text-xs'
      }
      style={
        theme === 'obsidian' || theme === 'forest'
          ? undefined
          : {
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-control)',
            }
      }
      role="tablist"
      aria-label="Modo de exibição do calendário"
    >
      {(
        [
          { id: 'BTC_TRADES', label: 'BTC (Trades)' },
          { id: 'USD_TRADES', label: 'USD (Trades)' },
          { id: 'USD_EQUITY', label: 'USD (Patrimônio)' },
        ] as const
      ).map((mode) => {
        const active = displayMode === mode.id;
        if (theme === 'obsidian' || theme === 'forest') {
          return (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setDisplayMode(mode.id)}
              className="pb-2 font-medium transition-colors cursor-pointer -mb-px"
              style={{
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                borderBottom: active
                  ? `2px solid ${theme === 'forest' ? 'var(--profit)' : 'var(--text-primary)'}`
                  : '2px solid transparent',
              }}
            >
              {mode.label}
            </button>
          );
        }
        return (
          <button
            key={mode.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setDisplayMode(mode.id)}
            className="px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: active
                ? theme === 'oled'
                  ? 'var(--accent)'
                  : 'var(--accent-soft)'
                : 'transparent',
              color: active
                ? theme === 'oled'
                  ? 'var(--accent-fg)'
                  : 'var(--text-primary)'
                : 'var(--text-secondary)',
            }}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );

  const monthControls = (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={handlePrevMonth}
          className="btn-ghost p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <h2
          className={`min-w-[148px] text-center font-semibold text-[var(--text-primary)] ${
            theme === 'forest' ? 'font-display text-xl font-normal' : 'text-[15px]'
          }`}
        >
          {MONTH_NAMES_PT[month - 1]} {year}
        </h2>
        <button
          type="button"
          onClick={handleNextMonth}
          className="btn-ghost p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          aria-label="Próximo mês"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => onChangeMonth(2026, 12)}
        className="btn-ghost px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        Hoje
      </button>

      <button
        type="button"
        onClick={() => onOpenNewTrade(endDate)}
        className="btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer"
      >
        <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
        <span className="hidden sm:inline">Trade Manual</span>
      </button>
    </div>
  );

  /* ==========================================================================
     CALENDAR GRID (Adapts cell geometry to Seamless 1px, Editorial Top-Rule, or Tiles)
     ========================================================================== */
  const calendarGrid = (
    <section
      className={
        isSeamlessGrid
          ? 'overflow-hidden'
          : isEditorialGrid
          ? ''
          : 'surface-card p-4'
      }
      style={
        isSeamlessGrid
          ? {
              backgroundColor: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-card)',
            }
          : undefined
      }
    >
      {/* Weekday Headers */}
      <div
        className={
          isSeamlessGrid
            ? 'grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            : 'grid grid-cols-7 gap-2 mb-2'
        }
      >
        {WEEKDAYS_PT.map((wd) => (
          <div
            key={wd}
            className={`text-[11px] font-medium text-[var(--text-secondary)] ${
              isSeamlessGrid
                ? 'py-2 text-center'
                : isEditorialGrid
                ? 'px-1 uppercase tracking-wider'
                : 'py-1 text-center'
            }`}
          >
            {wd}
          </div>
        ))}
      </div>

      {/* Days */}
      <div
        className={
          isSeamlessGrid
            ? 'grid grid-cols-7'
            : 'grid grid-cols-7 gap-1.5 sm:gap-2'
        }
      >
        {calendarCells.map((cell, idx) => {
          const isLastCol = (idx + 1) % 7 === 0;
          const seamlessBorderStyle = isSeamlessGrid
            ? {
                borderRight: isLastCol ? 'none' : '1px solid var(--border-subtle)',
                borderBottom: '1px solid var(--border-subtle)',
              }
            : undefined;

          if (!cell.date || !cell.dayNum) {
            return (
              <div
                key={`blank-${idx}`}
                className="min-h-[82px] sm:min-h-[90px]"
                style={{
                  ...seamlessBorderStyle,
                  backgroundColor: isEditorialGrid ? 'transparent' : 'var(--bg-base)',
                  opacity: isSeamlessGrid ? 0.55 : 0.45,
                  borderRadius: isSeamlessGrid || isEditorialGrid ? 0 : 'var(--radius-control)',
                }}
              />
            );
          }

          const pt = seriesByDate.get(cell.date);
          const hasTrades = Boolean(pt && pt.tradeCount > 0);
          const isEquityMode = displayMode === 'USD_EQUITY';

          let value = 0;
          let formattedVal = '';
          let unitHint = '';
          let subLabel = '';

          if (pt) {
            if (displayMode === 'BTC_TRADES') {
              value = pt.tradesRealizedBtc;
              formattedVal = hasTrades
                ? formatBtc(value, { signed: true, decimals: 8, showUnit: false })
                : '';
              unitHint = hasTrades ? 'BTC' : '';
              subLabel = hasTrades ? `${pt.tradeCount} ${pt.tradeCount === 1 ? 'trade' : 'trades'}` : '';
            } else if (displayMode === 'USD_TRADES') {
              value = pt.tradesRealizedUsd;
              formattedVal = hasTrades ? formatUsd(value, { signed: true, compact: true }) : '';
              subLabel = hasTrades ? `${pt.tradeCount} ${pt.tradeCount === 1 ? 'trade' : 'trades'}` : '';
            } else {
              value = pt.totalPatrimonialUsd;
              formattedVal = formatUsd(value, { signed: true, compact: true });
              subLabel = hasTrades
                ? `${pt.tradeCount} ${pt.tradeCount === 1 ? 'trade' : 'trades'}`
                : `${formatPrice(pt.btcPrice)}`;
            }
          }

          const showColor = isEquityMode ? Boolean(pt) : hasTrades;
          const isPositive = value > 0.000000005;
          const isNegative = value < -0.000000005;

          const bgColor = !showColor
            ? isSeamlessGrid || isEditorialGrid
              ? 'transparent'
              : 'var(--bg-surface-2)'
            : isPositive
            ? 'var(--profit-soft)'
            : isNegative
            ? 'var(--loss-soft)'
            : isSeamlessGrid
            ? 'transparent'
            : 'var(--bg-surface-2)';

          const tileBorder = isSeamlessGrid
            ? seamlessBorderStyle
            : isEditorialGrid
            ? {
                borderTop: !showColor
                  ? '1px solid var(--border-subtle)'
                  : isPositive
                  ? '2px solid var(--profit)'
                  : isNegative
                  ? '2px solid var(--loss)'
                  : '1px solid var(--border-subtle)',
              }
            : {
                border: !showColor
                  ? '1px solid transparent'
                  : isPositive
                  ? '1px solid var(--profit-border)'
                  : isNegative
                  ? '1px solid var(--loss-border)'
                  : '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-control)',
              };

          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => setSelectedDate(cell.date!)}
              className="group relative flex flex-col justify-between min-h-[82px] sm:min-h-[90px] p-2.5 text-left transition-colors duration-150 cursor-pointer hover:brightness-125"
              style={{
                backgroundColor: bgColor,
                ...tileBorder,
              }}
            >
              <div className="flex items-center justify-between w-full">
                <span
                  className="num text-[11px]"
                  style={{
                    color: showColor ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: showColor ? 500 : 400,
                  }}
                >
                  {theme === 'oled' ? String(cell.dayNum).padStart(2, '0') : cell.dayNum}
                </span>

                <div className="flex items-center gap-1">
                  {pt && pt.externalFlowBtc !== 0 && (
                    <span
                      title="Aporte / Saque neste dia"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--collateral)' }}
                    />
                  )}
                  {showColor && isSeamlessGrid && (isPositive || isNegative) && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: isPositive ? 'var(--profit)' : 'var(--loss)',
                      }}
                    />
                  )}
                </div>
              </div>

              {formattedVal ? (
                <div className="my-auto pt-1 w-full">
                  <div
                    className={`num font-medium leading-tight ${
                      displayMode === 'BTC_TRADES'
                        ? 'text-[10.5px] sm:text-[11px] tracking-[-0.04em]'
                        : 'text-xs sm:text-[13px]'
                    }`}
                    style={{
                      color: isPositive
                        ? 'var(--profit)'
                        : isNegative
                        ? 'var(--loss)'
                        : 'var(--text-primary)',
                    }}
                  >
                    {formattedVal}
                  </div>
                  {unitHint && (
                    <div className="text-[9.5px] text-[var(--text-secondary)] leading-none mt-0.5">
                      {unitHint}
                    </div>
                  )}
                </div>
              ) : (
                <div className="my-auto text-[11px] text-[var(--text-muted)]/40">—</div>
              )}

              <div className="text-[10px] text-[var(--text-secondary)] truncate w-full">
                {subLabel}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );

  /* ==========================================================================
     OPEN POSITIONS TABLE (Clean borderless / Hedge-aware Liquidation)
     ========================================================================== */
  const openPositionsSection = (
    <section
      className={theme === 'obsidian' || theme === 'forest' ? 'space-y-3 pt-2' : 'surface-card overflow-hidden'}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          theme === 'obsidian' || theme === 'forest'
            ? 'pb-2 border-b border-[var(--border-subtle)]'
            : 'px-4 py-3.5 border-b border-[var(--border-subtle)]'
        }`}
      >
        <div className="flex items-center gap-2">
          <h3
            className={
              theme === 'forest'
                ? 'font-display text-lg text-[var(--text-primary)]'
                : 'text-[13px] font-semibold text-[var(--text-primary)]'
            }
          >
            Posições Abertas &amp; Risco
          </h3>
          <span className="num text-[11px] text-[var(--text-secondary)]">
            ({visiblePositions.length})
          </span>
        </div>
        <div className="flex items-center gap-2.5 text-xs">
          <span className="text-[var(--text-secondary)]">UPL:</span>
          <span
            className="num font-medium"
            style={{ color: totalOpenUplBtc >= 0 ? 'var(--mtm)' : 'var(--loss)' }}
          >
            {formatBtc(totalOpenUplBtc, { signed: true })}
          </span>
          <span className="num text-[var(--text-secondary)]">
            ({formatUsd(totalOpenUplUsd, { signed: true })})
          </span>
        </div>
      </div>

      {visiblePositions.length === 0 ? (
        <div className="py-6 text-center text-xs text-[var(--text-secondary)]">
          Nenhuma posição aberta na conta selecionada.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
                <th className="px-3 py-2.5 font-normal">Conta / Contrato</th>
                <th className="px-3 py-2.5 font-normal">Lado</th>
                <th className="px-3 py-2.5 font-normal text-right">Tamanho</th>
                <th className="px-3 py-2.5 font-normal text-right">Entrada → Mark</th>
                <th className="px-3 py-2.5 font-normal text-right">PnL Flutuante</th>
                <th className="px-3 py-2.5 font-normal text-right">Alav.</th>
                <th className="px-3 py-2.5 font-normal text-right">Liquidação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {visiblePositions.map((pos) => {
                const hasLiq = pos.liqPx > 0;
                const distPct = hasLiq ? getDistanceToLiqPct(pos.side, pos.markPx, pos.liqPx) : null;
                const openDays = Math.max(
                  1,
                  Math.round(
                    (Date.now() - new Date(pos.openedAt).getTime()) / 86_400_000
                  )
                );

                return (
                  <tr
                    key={pos.id}
                    className="transition-colors hover:bg-[var(--bg-elevated)]/50"
                  >
                    <td className="px-3 py-3">
                      <span className="font-medium text-[var(--text-primary)]">
                        {accountName(pos.accountId)}
                      </span>
                      <span className="ml-2 text-[11px] text-[var(--text-secondary)]">
                        {pos.instId} · {openDays}d
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className="text-[11px] font-semibold"
                        style={{
                          color: pos.side === 'LONG' ? 'var(--profit)' : 'var(--loss)',
                        }}
                      >
                        {pos.side}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right num text-[var(--text-primary)]">
                      {pos.contracts.toLocaleString('pt-BR')} cts
                      <span className="block text-[10.5px] text-[var(--text-secondary)]">
                        {formatUsd(pos.contracts * settings.contractValueUsd)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right num text-[var(--text-secondary)]">
                      <span className="text-[var(--text-primary)]">{formatPrice(pos.avgPx)}</span>
                      {' → '}
                      <span className="text-[var(--text-primary)]">{formatPrice(pos.markPx)}</span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div
                        className="num font-medium"
                        style={{ color: pos.uplBtc >= 0 ? 'var(--mtm)' : 'var(--loss)' }}
                      >
                        {formatBtc(pos.uplBtc, { signed: true })}
                      </div>
                      <div className="num text-[10.5px] text-[var(--text-secondary)]">
                        {formatUsd(pos.uplUsd, { signed: true })}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right num text-[var(--text-secondary)]">
                      {pos.leverage}x{' '}
                      <span className="text-[10px] uppercase">{pos.mgnMode}</span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {hasLiq && distPct !== null ? (
                        <div>
                          <div className="num font-medium" style={{ color: 'var(--loss)' }}>
                            {formatPrice(pos.liqPx)}
                          </div>
                          <div
                            className="inline-flex items-center gap-1 num text-[10px]"
                            style={{
                              color:
                                distPct < 10
                                  ? 'var(--loss)'
                                  : distPct < 20
                                  ? 'var(--collateral)'
                                  : 'var(--profit)',
                            }}
                          >
                            {distPct < 15 && <AlertTriangle className="h-2.5 w-2.5" />}
                            {distPct.toFixed(1)}% margem
                          </div>
                        </div>
                      ) : (
                        <span
                          title="Sem preço de liquidação (posição protegida em Hedge / margem ampla)"
                          className="text-[11px] text-[var(--text-secondary)]"
                        >
                          — Hedge
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  /* ==========================================================================
     QUIET STATS + GOAL LIST (Zero nested boxes!)
     ========================================================================== */
  const goalAndStatsBlock = (
    <div className="space-y-6">
      {/* Monthly Goal */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--text-primary)]">Meta Mensal</span>
          <button
            type="button"
            onClick={onGoToSettings}
            className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Meta:{' '}
            {settings.monthlyGoalUnit === 'PCT_BTC'
              ? `+${goalProgress.target.toFixed(1)}% BTC`
              : settings.monthlyGoalUnit === 'BTC'
              ? formatBtc(goalProgress.target)
              : formatUsd(goalProgress.target)}
          </button>
        </div>
        <div
          className="h-1.5 w-full rounded-full overflow-hidden"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${goalProgress.pct}%`,
              backgroundColor: 'var(--accent)',
            }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-[var(--text-secondary)] num">
          <span>
            Atual:{' '}
            {settings.monthlyGoalUnit === 'PCT_BTC'
              ? formatPct(goalProgress.current)
              : settings.monthlyGoalUnit === 'BTC'
              ? formatBtc(goalProgress.current, { signed: true })
              : formatUsd(goalProgress.current, { signed: true })}
          </span>
          <span>{goalProgress.pct.toFixed(0)}%</span>
        </div>
      </div>

      {/* Quick Stats Hairline List */}
      <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
        <div className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
          Estatísticas do Mês
        </div>
        <dl className="divide-y divide-[var(--border-subtle)] text-xs">
          <div className="py-2 flex justify-between gap-2">
            <dt className="text-[var(--text-secondary)]">Média diária</dt>
            <dd
              className="num font-medium"
              style={{ color: quickStats.dailyAvgBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}
            >
              {formatBtc(quickStats.dailyAvgBtc, { signed: true, showUnit: false })}
            </dd>
          </div>
          <div className="py-2 flex justify-between gap-2">
            <dt className="text-[var(--text-secondary)]">Melhor dia</dt>
            <dd className="num" style={{ color: 'var(--profit)' }}>
              {formatBtc(quickStats.highestProfitBtc, { signed: true, showUnit: false })}
              {quickStats.highestProfitDate && (
                <span className="ml-1.5 text-[10px] text-[var(--text-secondary)]">
                  ({formatDatePt(quickStats.highestProfitDate).slice(0, 5)})
                </span>
              )}
            </dd>
          </div>
          <div className="py-2 flex justify-between gap-2">
            <dt className="text-[var(--text-secondary)]">Pior dia</dt>
            <dd className="num" style={{ color: 'var(--loss)' }}>
              {formatBtc(quickStats.highestLossBtc, { signed: true, showUnit: false })}
              {quickStats.highestLossDate && (
                <span className="ml-1.5 text-[10px] text-[var(--text-secondary)]">
                  ({formatDatePt(quickStats.highestLossDate).slice(0, 5)})
                </span>
              )}
            </dd>
          </div>
          <div className="py-2 flex justify-between gap-2">
            <dt className="text-[var(--text-secondary)]">Dias / Trades</dt>
            <dd className="num text-[var(--text-primary)]">
              {quickStats.tradingDays}d · {quickStats.totalTrades} trades
            </dd>
          </div>
          <div className="py-2 flex justify-between gap-2">
            <dt className="text-[var(--text-secondary)]">Win Rate</dt>
            <dd className="num text-[var(--text-primary)]">
              {quickStats.tradeWinRatePct.toFixed(1)}%{' '}
              <span className="text-[var(--text-secondary)]">
                ({quickStats.dailyWinRatePct.toFixed(0)}% dia)
              </span>
            </dd>
          </div>
          <div className="py-2 flex justify-between gap-2">
            <dt className="text-[var(--text-secondary)]">Net Funding</dt>
            <dd
              className="num"
              style={{ color: quickStats.netFundingBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}
            >
              {formatBtc(quickStats.netFundingBtc, { signed: true, showUnit: false })}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );

  /* ==========================================================================
     3-LAYER DECOMPOSITION SHEET (Used in Graphite & Forest right column)
     ========================================================================== */
  const decompositionSheet = (
    <section className="surface-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
          Decomposição · 3 Camadas
        </span>
        <div
          className="inline-flex p-0.5 text-[10px]"
          style={{
            backgroundColor: 'var(--bg-base)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-control)',
          }}
        >
          <button
            type="button"
            onClick={() => setBtcReturnMode('TOTAL_MTM')}
            className="px-2 py-0.5 cursor-pointer"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: btcReturnMode === 'TOTAL_MTM' ? 'var(--bg-elevated)' : 'transparent',
              color: btcReturnMode === 'TOTAL_MTM' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            MTM
          </button>
          <button
            type="button"
            onClick={() => setBtcReturnMode('REALIZED_ONLY')}
            className="px-2 py-0.5 cursor-pointer"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: btcReturnMode === 'REALIZED_ONLY' ? 'var(--bg-elevated)' : 'transparent',
              color: btcReturnMode === 'REALIZED_ONLY' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            Real.
          </button>
        </div>
      </div>

      {/* Headline Total */}
      <div className="pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={`${theme === 'forest' ? 'font-display text-[34px]' : 'text-[28px] font-semibold'} num leading-none`}
            style={{
              color: monthDecomp.totalPatrimonialUsd >= 0 ? 'var(--profit)' : 'var(--loss)',
            }}
          >
            {formatUsd(monthDecomp.totalPatrimonialUsd, { signed: true })}
          </span>
          <span
            className="num text-xs font-semibold px-2 py-0.5"
            style={{
              borderRadius: 'var(--radius-pill)',
              backgroundColor:
                monthDecomp.usdReturnPct >= 0 ? 'var(--profit-soft)' : 'var(--loss-soft)',
              color: monthDecomp.usdReturnPct >= 0 ? 'var(--profit)' : 'var(--loss)',
            }}
          >
            {formatPct(monthDecomp.usdReturnPct)} USD
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)] num">
          <span>Base: {formatBtc(monthDecomp.eqBtc0, { showUnit: false })}</span>
          <span>
            {formatPrice(monthDecomp.p0)} → {formatPrice(monthDecomp.p1)}
          </span>
        </div>
      </div>

      {/* Proportional bar in Warm Graphite */}
      {theme === 'graphite' && (
        <div className="space-y-1.5">
          <div
            className="flex h-2 w-full rounded-full overflow-hidden gap-0.5"
            style={{ backgroundColor: 'var(--bg-base)' }}
          >
            <div style={{ width: `${layerMagnitudes.colPct}%`, backgroundColor: 'var(--collateral)' }} />
            <div
              style={{
                width: `${layerMagnitudes.realPct}%`,
                backgroundColor: monthDecomp.deltaRealizedBtc >= 0 ? 'var(--profit)' : 'var(--loss)',
              }}
            />
            <div style={{ width: `${layerMagnitudes.mtmPct}%`, backgroundColor: 'var(--mtm)' }} />
          </div>
          <div className="flex justify-between text-[10px] text-[var(--text-secondary)]">
            <span>Colateral</span>
            <span>Realizado</span>
            <span>MTM</span>
          </div>
        </div>
      )}

      {/* Clean Hairline 3-Layer Rows (Zero Nested Cards) */}
      <div className="divide-y divide-[var(--border-subtle)] text-xs">
        <div className="py-2.5 flex items-start justify-between gap-2">
          <div>
            <div className="text-[var(--text-primary)] font-medium">1. Trade Realizado</div>
            <div className="num text-[11px] text-[var(--text-secondary)]">
              {formatBtc(monthDecomp.deltaRealizedBtc, { signed: true })}
            </div>
          </div>
          <div className="text-right num">
            <div
              className="font-medium"
              style={{ color: monthDecomp.realizedUsd >= 0 ? 'var(--profit)' : 'var(--loss)' }}
            >
              {formatUsd(monthDecomp.realizedUsd, { signed: true })}
            </div>
            <div
              className="text-[11px]"
              style={{ color: monthDecomp.realizedBtcPct >= 0 ? 'var(--profit)' : 'var(--loss)' }}
            >
              {formatPct(monthDecomp.realizedBtcPct)} BTC
            </div>
          </div>
        </div>

        <div className="py-2.5 flex items-start justify-between gap-2">
          <div>
            <div className="text-[var(--text-primary)] font-medium">2. Posições Abertas (MTM)</div>
            <div className="num text-[11px] text-[var(--text-secondary)]">
              {formatBtc(monthDecomp.deltaUplBtc, { signed: true })}
            </div>
          </div>
          <div className="text-right num">
            <div className="font-medium" style={{ color: 'var(--mtm)' }}>
              {formatUsd(monthDecomp.mtmUsd, { signed: true })}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">ΔUPL no mês</div>
          </div>
        </div>

        <div className="py-2.5 flex items-start justify-between gap-2">
          <div>
            <div className="text-[var(--text-primary)] font-medium">3. Colateral (Preço BTC)</div>
            <div className="text-[11px] text-[var(--text-secondary)]">Efeito Beta</div>
          </div>
          <div className="text-right num">
            <div className="font-medium" style={{ color: 'var(--collateral)' }}>
              {formatUsd(monthDecomp.collateralUsd, { signed: true })}
            </div>
            <div
              className="text-[11px]"
              style={{ color: monthDecomp.btcPriceChangePct >= 0 ? 'var(--profit)' : 'var(--loss)' }}
            >
              {formatPct(monthDecomp.btcPriceChangePct)}
            </div>
          </div>
        </div>
      </div>

      {isBtcAlphaVsCollateralDivergence && (
        <div
          className="flex items-start gap-2 p-2.5 text-[11px] leading-relaxed"
          style={{
            backgroundColor: 'var(--collateral-soft)',
            borderRadius: 'var(--radius-control)',
            color: 'var(--text-primary)',
          }}
        >
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: 'var(--collateral)' }} />
          <span>
            Alpha positivo em BTC ({formatBtc(monthDecomp.totalBtcDelta, { signed: true })}); queda em USD veio do colateral BTC.
          </span>
        </div>
      )}
    </section>
  );

  /* ==========================================================================
     THEME-SPECIFIC PAGE COMPOSITIONS
     ========================================================================== */
  return (
    <div className="space-y-6">
      {/* LAYOUT 1: OBSIDIAN QUIET — Open Hero Strip + Seamless Calendar + Quiet Right Column */}
      {theme === 'obsidian' && (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-6 border-b border-[var(--border-subtle)]">
            <div className="lg:col-span-4 space-y-1">
              <div className="text-xs text-[var(--text-secondary)]">
                Patrimônio Consolidado · {MONTH_NAMES_PT[month - 1]} {year}
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-[32px] font-semibold tracking-tight text-[var(--text-primary)] num leading-none">
                  {formatUsd(latestPoint?.totalEqUsd ?? 0)}
                </span>
                <span
                  className="num text-xs font-medium"
                  style={{
                    color: monthDecomp.totalPatrimonialUsd >= 0 ? 'var(--profit)' : 'var(--loss)',
                  }}
                >
                  {formatUsd(monthDecomp.totalPatrimonialUsd, { signed: true })} ({formatPct(monthDecomp.usdReturnPct)})
                </span>
              </div>
              <div className="num text-xs text-[var(--text-secondary)]">
                {formatBtc(latestPoint?.totalEqBtc ?? 0)}
              </div>
            </div>

            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-5 lg:border-l lg:border-[var(--border-subtle)] lg:pl-7 items-center">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: monthDecomp.realizedUsd >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                  />
                  Realizado
                </div>
                <div
                  className="mt-1 num text-base font-medium"
                  style={{ color: monthDecomp.realizedUsd >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                >
                  {formatUsd(monthDecomp.realizedUsd, { signed: true })}
                </div>
                <div className="num text-[11px] text-[var(--text-secondary)]">
                  {formatBtc(monthDecomp.deltaRealizedBtc, { signed: true, showUnit: false })}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--mtm)' }} />
                  Aberto (MTM)
                </div>
                <div className="mt-1 num text-base font-medium" style={{ color: 'var(--mtm)' }}>
                  {formatUsd(monthDecomp.mtmUsd, { signed: true })}
                </div>
                <div className="num text-[11px] text-[var(--text-secondary)]">
                  {formatBtc(monthDecomp.deltaUplBtc, { signed: true, showUnit: false })}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--collateral)' }} />
                  Colateral BTC
                </div>
                <div className="mt-1 num text-base font-medium" style={{ color: 'var(--collateral)' }}>
                  {formatUsd(monthDecomp.collateralUsd, { signed: true })}
                </div>
                <div className="num text-[11px] text-[var(--text-secondary)]">
                  BTC {formatPct(monthDecomp.btcPriceChangePct)}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[var(--text-secondary)]">Operacional (% BTC)</div>
                <div
                  className="mt-1 num text-base font-medium"
                  style={{ color: activeBtcPct >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                >
                  {formatPct(activeBtcPct)}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {quickStats.tradingDays}d · {quickStats.totalTrades} trades
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-8 items-start">
            <div className="space-y-6 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {monthControls}
                {modeTabs}
              </div>
              {calendarGrid}
              {openPositionsSection}
            </div>

            <aside className="xl:border-l xl:border-[var(--border-subtle)] xl:pl-7">
              {goalAndStatsBlock}
            </aside>
          </div>
        </>
      )}

      {/* LAYOUT 2: PURE OLED — 6-Col Architectural Metric Bar + Full-Width Seamless Calendar */}
      {theme === 'oled' && (
        <>
          <div
            className="grid grid-cols-2 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <div className="p-3.5 col-span-2">
              <div className="text-[10px] uppercase tracking-widest text-[var(--text-secondary)]">
                EQUITY CONSOLIDADO
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="num text-lg font-semibold text-[var(--text-primary)]">
                  {formatBtc(latestPoint?.totalEqBtc ?? 0, { showUnit: false })}
                </span>
                <span className="num text-xs text-[var(--text-secondary)]">
                  {formatUsd(latestPoint?.totalEqUsd ?? 0)}
                </span>
              </div>
            </div>

            <div className="p-3.5">
              <div className="text-[10px] uppercase tracking-widest text-[var(--text-secondary)]">REALIZADO</div>
              <div
                className="mt-1 num text-sm font-medium"
                style={{ color: monthDecomp.realizedUsd >= 0 ? 'var(--profit)' : 'var(--loss)' }}
              >
                {formatUsd(monthDecomp.realizedUsd, { signed: true })}
              </div>
              <div className="num text-[10px] text-[var(--text-secondary)]">
                {formatBtc(monthDecomp.deltaRealizedBtc, { signed: true, showUnit: false })}
              </div>
            </div>

            <div className="p-3.5">
              <div className="text-[10px] uppercase tracking-widest text-[var(--text-secondary)]">ABERTO MTM</div>
              <div className="mt-1 num text-sm font-medium" style={{ color: 'var(--mtm)' }}>
                {formatUsd(monthDecomp.mtmUsd, { signed: true })}
              </div>
              <div className="num text-[10px] text-[var(--text-secondary)]">
                {formatBtc(monthDecomp.deltaUplBtc, { signed: true, showUnit: false })}
              </div>
            </div>

            <div className="p-3.5">
              <div className="text-[10px] uppercase tracking-widest text-[var(--text-secondary)]">COLATERAL</div>
              <div className="mt-1 num text-sm font-medium" style={{ color: 'var(--collateral)' }}>
                {formatUsd(monthDecomp.collateralUsd, { signed: true })}
              </div>
              <div className="num text-[10px] text-[var(--text-secondary)]">
                BTC {formatPct(monthDecomp.btcPriceChangePct)}
              </div>
            </div>

            <div className="p-3.5">
              <div className="text-[10px] uppercase tracking-widest text-[var(--text-secondary)]">PATRIMÔNIO MÊS</div>
              <div
                className="mt-1 num text-sm font-medium"
                style={{ color: monthDecomp.totalPatrimonialUsd >= 0 ? 'var(--profit)' : 'var(--loss)' }}
              >
                {formatUsd(monthDecomp.totalPatrimonialUsd, { signed: true })}
              </div>
              <div className="num text-[10px] text-[var(--text-secondary)]">
                {formatPct(monthDecomp.usdReturnPct)} TWR · {formatPct(activeBtcPct)} BTC
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {monthControls}
            <div className="flex flex-wrap items-center gap-4">
              <span className="hidden lg:inline num text-[11px] text-[var(--text-secondary)]">
                {quickStats.tradingDays}D · {quickStats.totalTrades} TRADES · WR {quickStats.tradeWinRatePct.toFixed(1)}% · FUNDING {formatBtc(quickStats.netFundingBtc, { signed: true, showUnit: false })}
              </span>
              {modeTabs}
            </div>
          </div>

          {calendarGrid}
          {openPositionsSection}
        </>
      )}

      {/* LAYOUT 3: MIDNIGHT SLATE — 4-Card Bento KPI Row + Calendar + Compact Stats Sidebar */}
      {theme === 'slate' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="surface-card p-4">
              <div className="text-[11px] text-[var(--text-secondary)]">Resultado Patrimonial ({MONTH_NAMES_PT[month - 1]})</div>
              <div className="mt-2 flex items-baseline justify-between">
                <span
                  className="num text-[22px] font-semibold"
                  style={{ color: monthDecomp.totalPatrimonialUsd >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                >
                  {formatUsd(monthDecomp.totalPatrimonialUsd, { signed: true })}
                </span>
                <span
                  className="num text-[11px] font-medium px-2 py-0.5 rounded-md"
                  style={{
                    backgroundColor: monthDecomp.usdReturnPct >= 0 ? 'var(--profit-soft)' : 'var(--loss-soft)',
                    color: monthDecomp.usdReturnPct >= 0 ? 'var(--profit)' : 'var(--loss)',
                  }}
                >
                  {formatPct(monthDecomp.usdReturnPct)}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Colateral + Realizado + MTM
              </div>
            </div>

            <div className="surface-card p-4">
              <div className="text-[11px] text-[var(--text-secondary)]">Trade Realizado (Alpha)</div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span
                  className="num text-[15px] font-semibold"
                  style={{ color: monthDecomp.deltaRealizedBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                >
                  {formatBtc(monthDecomp.deltaRealizedBtc, { signed: true, showUnit: false })}
                </span>
                <span
                  className="num text-[11px]"
                  style={{ color: monthDecomp.realizedBtcPct >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                >
                  {formatPct(monthDecomp.realizedBtcPct)}
                </span>
              </div>
              <div className="mt-1 num text-[11px] text-[var(--text-secondary)]">
                {formatUsd(monthDecomp.realizedUsd, { signed: true })} · {quickStats.totalTrades} trades
              </div>
            </div>

            <div className="surface-card p-4">
              <div className="text-[11px] text-[var(--text-secondary)]">Posições Abertas (MTM)</div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="num text-[15px] font-semibold" style={{ color: 'var(--mtm)' }}>
                  {formatBtc(monthDecomp.deltaUplBtc, { signed: true, showUnit: false })}
                </span>
                <span className="num text-[11px]" style={{ color: 'var(--mtm)' }}>
                  {formatUsd(monthDecomp.mtmUsd, { signed: true })}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {visiblePositions.length} posição(ões) ativa(s)
              </div>
            </div>

            <div className="surface-card p-4">
              <div className="text-[11px] text-[var(--text-secondary)]">Colateral (Preço BTC)</div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="num text-[22px] font-semibold" style={{ color: 'var(--collateral)' }}>
                  {formatUsd(monthDecomp.collateralUsd, { signed: true })}
                </span>
                <span
                  className="num text-[11px]"
                  style={{ color: monthDecomp.btcPriceChangePct >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                >
                  {formatPct(monthDecomp.btcPriceChangePct)}
                </span>
              </div>
              <div className="mt-1 num text-[11px] text-[var(--text-secondary)]">
                {formatPrice(monthDecomp.p0)} → {formatPrice(monthDecomp.p1)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[1fr_290px] gap-5 items-start">
            <div className="space-y-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {monthControls}
                {modeTabs}
              </div>
              {calendarGrid}
              {openPositionsSection}
            </div>
            <aside className="surface-card p-4">{goalAndStatsBlock}</aside>
          </div>
        </>
      )}

      {/* LAYOUT 4: FOREST QUANT EDITORIAL — Serif Hero + Top-Rule Calendar + Unified Statement Sheet */}
      {theme === 'forest' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_350px] gap-9 items-start">
          <div className="space-y-7 min-w-0">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
              <div>
                <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                  Portfólio Consolidado · {MONTH_NAMES_PT[month - 1]} {year}
                </div>
                <div className="mt-2 flex items-baseline gap-4">
                  <span className="font-display text-[42px] leading-none text-[var(--text-primary)] tabular-nums">
                    {formatUsd(latestPoint?.totalEqUsd ?? 0)}
                  </span>
                  <span
                    className="num text-sm"
                    style={{
                      color: monthDecomp.totalPatrimonialUsd >= 0 ? 'var(--profit)' : 'var(--loss)',
                    }}
                  >
                    {formatUsd(monthDecomp.totalPatrimonialUsd, { signed: true })} ({formatPct(monthDecomp.usdReturnPct)})
                  </span>
                </div>
                <div className="mt-1.5 num text-xs text-[var(--text-secondary)]">
                  {formatBtc(latestPoint?.totalEqBtc ?? 0)}
                </div>
              </div>
              {modeTabs}
            </div>

            <div className="flex items-center justify-between">{monthControls}</div>
            {calendarGrid}
            {openPositionsSection}
          </div>

          <aside className="space-y-5">
            {decompositionSheet}
            <div className="surface-card p-5">{goalAndStatsBlock}</div>
          </aside>
        </div>
      )}

      {/* LAYOUT 5: WARM GRAPHITE — Clean Balance Header + Warm Calendar + Proportional 3-Layer Sheet */}
      {theme === 'graphite' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_345px] gap-6 items-start">
          <div className="space-y-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <span className="num text-2xl font-semibold text-[var(--text-primary)]">
                  {formatBtc(latestPoint?.totalEqBtc ?? 0)}
                </span>
                <span className="num text-sm text-[var(--text-secondary)]">
                  {formatUsd(latestPoint?.totalEqUsd ?? 0)}
                </span>
              </div>
              {modeTabs}
            </div>

            <div className="flex items-center justify-between">{monthControls}</div>
            {calendarGrid}
            {openPositionsSection}
          </div>

          <aside className="space-y-4">
            {decompositionSheet}
            <div className="surface-card p-5">{goalAndStatsBlock}</div>
          </aside>
        </div>
      )}

      {/* Day Detail Modal */}
      {selectedDate && (
        <DayDetailModal
          date={selectedDate}
          dayPoint={seriesByDate.get(selectedDate)}
          trades={selectedDayTrades}
          accounts={accounts}
          onClose={() => setSelectedDate(null)}
          onUpdateTrade={onUpdateTrade}
          onOpenNewTrade={(d) => {
            setSelectedDate(null);
            onOpenNewTrade(d);
          }}
        />
      )}
    </div>
  );
};
