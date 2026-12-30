import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Info,
  Layers,
  Plus,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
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

  // Build Mon-Sun calendar cells
  const calendarCells = useMemo(() => {
    const firstDowUtc = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
    const leadingBlanks = (firstDowUtc + 6) % 7; // Convert so Mon=0..Sun=6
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

  // Monthly Goal Calculation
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

  // Detecta cenario classico: Alpha positivo em BTC com Patrimonio USD negativo por queda do colateral
  const isBtcAlphaVsCollateralDivergence =
    monthDecomp.deltaRealizedBtc > 0 &&
    monthDecomp.collateralUsd < 0 &&
    monthDecomp.totalPatrimonialUsd < 0;

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Month Selector + 3-Mode Toggle */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center rounded-lg border border-[#1f2633] bg-[#131722] p-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="rounded-md p-1.5 text-[#8b949e] hover:bg-[#191f2e] hover:text-[#e6edf3] cursor-pointer"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h1 className="min-w-[168px] text-center text-sm font-semibold text-[#e6edf3]">
              {MONTH_NAMES_PT[month - 1]} {year}
            </h1>
            <button
              type="button"
              onClick={handleNextMonth}
              className="rounded-md p-1.5 text-[#8b949e] hover:bg-[#191f2e] hover:text-[#e6edf3] cursor-pointer"
              aria-label="Próximo mês"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onChangeMonth(2026, 12)}
            className="rounded-lg border border-[#1f2633] bg-[#131722] px-3 py-2 text-xs font-medium text-[#8b949e] hover:text-[#e6edf3] hover:border-[#2d3748] cursor-pointer"
          >
            Mês Atual
          </button>

          <button
            type="button"
            onClick={() => onOpenNewTrade(endDate)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d3748] bg-[#191f2e] px-3 py-2 text-xs font-medium text-[#e6edf3] hover:border-[#f7931a]/60 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[#f7931a]" />
            <span className="hidden sm:inline">Trade Manual</span>
          </button>
        </div>

        {/* 3-Mode Calendar Toggle */}
        <div
          className="inline-flex items-center rounded-lg border border-[#1f2633] bg-[#131722] p-1 self-start md:self-auto"
          role="tablist"
          aria-label="Modo de exibição do calendário"
        >
          {(
            [
              { id: 'BTC_TRADES', label: 'BTC (Trades)' },
              { id: 'USD_TRADES', label: 'USD (Trades)' },
              { id: 'USD_EQUITY', label: 'USD (Patrimônio)' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={displayMode === mode.id}
              onClick={() => setDisplayMode(mode.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                displayMode === mode.id
                  ? 'bg-[#f7931a]/15 text-[#f7931a] border border-[#f7931a]/35'
                  : 'text-[#8b949e] hover:text-[#e6edf3] border border-transparent'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Calendar + Open Positions (Left) | 3-Layer Panel + Goal + Stats (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_370px] gap-5 items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-5 min-w-0">
          {/* Calendar Card */}
          <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-4">
            {/* Weekday Headers */}
            <div className="grid grid-cols-7 gap-2 mb-2">
              {WEEKDAYS_PT.map((wd) => (
                <div
                  key={wd}
                  className="text-center text-[11px] font-medium uppercase tracking-wider text-[#8b949e] py-1"
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {calendarCells.map((cell, idx) => {
                if (!cell.date || !cell.dayNum) {
                  return (
                    <div
                      key={`blank-${idx}`}
                      className="min-h-[82px] sm:min-h-[94px] rounded-lg bg-[#0b0e14]/45 border border-[#1f2633]/40"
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
                      : `BTC ${formatPrice(pt.btcPrice)}`;
                  }
                }

                const showColor = isEquityMode ? Boolean(pt) : hasTrades;
                const isPositive = value > 0.0000001;
                const isNegative = value < -0.0000001;

                let cellStyle =
                  'bg-[#0e121a] border-[#1f2633] hover:border-[#2d3748]';
                if (showColor && isPositive) {
                  cellStyle =
                    'bg-[#00c896]/[0.09] border-[#00c896]/30 hover:border-[#00c896]/60';
                } else if (showColor && isNegative) {
                  cellStyle =
                    'bg-[#ff4976]/[0.09] border-[#ff4976]/30 hover:border-[#ff4976]/60';
                }

                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDate(cell.date!)}
                    className={`group relative flex flex-col justify-between min-h-[82px] sm:min-h-[94px] rounded-lg border p-2 text-left transition-colors duration-150 cursor-pointer ${cellStyle}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`num text-[11px] font-medium ${
                          showColor ? 'text-[#e6edf3]' : 'text-[#8b949e]'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {pt && pt.externalFlowBtc !== 0 && (
                        <span
                          title="Movimentação de capital neste dia"
                          className="h-1.5 w-1.5 rounded-full bg-[#f7931a]"
                        />
                      )}
                      {pt && pt.uplBtc !== 0 && isEquityMode && (
                        <span
                          title="Posição aberta (MTM ativo)"
                          className="h-1.5 w-1.5 rounded-full bg-[#3b82f6]"
                        />
                      )}
                    </div>

                    {formattedVal ? (
                      <div className="my-auto pt-1 w-full">
                        <div
                          className={`num font-semibold leading-tight ${
                            displayMode === 'BTC_TRADES'
                              ? 'text-[10.5px] sm:text-[11px] tracking-[-0.04em]'
                              : 'text-xs sm:text-[13px]'
                          } ${
                            isPositive
                              ? 'text-[#00c896]'
                              : isNegative
                              ? 'text-[#ff4976]'
                              : 'text-[#e6edf3]'
                          }`}
                        >
                          {formattedVal}
                        </div>
                        {unitHint && (
                          <div className="text-[10px] text-[#8b949e] leading-none mt-0.5">{unitHint}</div>
                        )}
                      </div>
                    ) : (
                      <div className="my-auto text-[11px] text-[#8b949e]/35 num">—</div>
                    )}

                    <div className="flex items-center justify-between text-[10px] text-[#8b949e] truncate w-full">
                      <span className="truncate">{subLabel}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Subtle Calendar Legend */}
            <div className="mt-3.5 pt-3 border-t border-[#1f2633] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8b949e]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#00c896]/25 border border-[#00c896]/50" />
                  Positivo
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#ff4976]/25 border border-[#ff4976]/50" />
                  Negativo
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#3b82f6]" />
                  MTM Ativo
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#f7931a]" />
                  Aporte / Transferência
                </span>
              </div>
              <span>Clique em qualquer dia para ver trades, tags e anotações</span>
            </div>
          </section>

          {/* Open Positions & Risk Widget */}
          <section className="rounded-xl border border-[#1f2633] bg-[#131722] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2633] px-4 py-3.5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#3b82f6]" />
                <h2 className="text-sm font-semibold text-[#e6edf3]">
                  Posições Abertas &amp; Risco (Mark-to-Market)
                </h2>
                <span className="rounded-full bg-[#3b82f6]/15 px-2 py-0.5 text-[11px] font-medium text-[#3b82f6] num">
                  {visiblePositions.length} {visiblePositions.length === 1 ? 'ativa' : 'ativas'}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-[#8b949e]">UPL Aberto Total:</span>
                <span
                  className={`num font-semibold ${
                    totalOpenUplBtc >= 0 ? 'text-[#3b82f6]' : 'text-[#ff4976]'
                  }`}
                >
                  {formatBtc(totalOpenUplBtc, { signed: true, decimals: 4 })}
                </span>
                <span className="num text-[#8b949e]">
                  ({formatUsd(totalOpenUplUsd, { signed: true })})
                </span>
              </div>
            </div>

            {visiblePositions.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#8b949e]">
                Nenhuma posição aberta na conta selecionada.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#1f2633] bg-[#0e121a] text-[11px] uppercase tracking-wider text-[#8b949e]">
                      <th className="px-4 py-2.5 font-medium">Conta / Contrato</th>
                      <th className="px-3 py-2.5 font-medium">Lado</th>
                      <th className="px-3 py-2.5 font-medium text-right">Tamanho</th>
                      <th className="px-3 py-2.5 font-medium text-right">Entrada (avgPx)</th>
                      <th className="px-3 py-2.5 font-medium text-right">Atual (Mark)</th>
                      <th className="px-3 py-2.5 font-medium text-right">PnL Flutuante</th>
                      <th className="px-3 py-2.5 font-medium text-right">Alav.</th>
                      <th className="px-4 py-2.5 font-medium text-right">Liquidação (liqPx)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1f2633]">
                    {visiblePositions.map((pos) => {
                      const distPct = getDistanceToLiqPct(pos.side, pos.markPx, pos.liqPx);
                      const liqRiskColor =
                        distPct < 10
                          ? 'text-[#ff4976] bg-[#ff4976]/15'
                          : distPct < 20
                          ? 'text-[#f7931a] bg-[#f7931a]/15'
                          : 'text-[#00c896] bg-[#00c896]/10';
                      const openDays = Math.max(
                        1,
                        Math.round(
                          (new Date('2026-12-29T20:00:00Z').getTime() -
                            new Date(pos.openedAt).getTime()) /
                            86_400_000
                        )
                      );

                      return (
                        <tr
                          key={pos.id}
                          className="hover:bg-[#191f2e]/50 transition-colors"
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#e6edf3]">{accountName(pos.accountId)}</div>
                            <div className="text-[11px] text-[#8b949e]">
                              {pos.instId} • aberta há {openDays}d
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                                pos.side === 'LONG'
                                  ? 'bg-[#00c896]/15 text-[#00c896]'
                                  : 'bg-[#ff4976]/15 text-[#ff4976]'
                              }`}
                            >
                              {pos.side === 'LONG' ? (
                                <TrendingUp className="h-3 w-3" />
                              ) : (
                                <TrendingDown className="h-3 w-3" />
                              )}
                              {pos.side}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="num font-medium text-[#e6edf3]">
                              {pos.contracts.toLocaleString('pt-BR')} cts
                            </div>
                            <div className="num text-[11px] text-[#8b949e]">
                              {formatUsd(pos.contracts * settings.contractValueUsd)}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right num text-[#e6edf3]">
                            {formatPrice(pos.avgPx)}
                          </td>
                          <td className="px-3 py-3 text-right num text-[#e6edf3]">
                            {formatPrice(pos.markPx)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div
                              className={`num font-semibold ${
                                pos.uplBtc >= 0 ? 'text-[#3b82f6]' : 'text-[#ff4976]'
                              }`}
                            >
                              {formatBtc(pos.uplBtc, { signed: true, decimals: 4 })}
                            </div>
                            <div className="num text-[11px] text-[#8b949e]">
                              {formatUsd(pos.uplUsd, { signed: true })}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className="num rounded bg-[#191f2e] px-1.5 py-0.5 text-[11px] font-medium text-[#e6edf3]">
                              {pos.leverage}x
                            </span>
                            <div className="text-[10px] uppercase text-[#8b949e] mt-0.5">
                              {pos.mgnMode}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="num font-semibold text-[#ff4976]">
                              {formatPrice(pos.liqPx)}
                            </div>
                            <span
                              className={`mt-0.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 num text-[10px] font-medium ${liqRiskColor}`}
                            >
                              {distPct < 15 && <AlertTriangle className="h-2.5 w-2.5" />}
                              {distPct.toFixed(1)}% margem
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT SIDE PANEL */}
        <aside className="space-y-4">
          {/* Card 1: 3-Layer Month Decomposition */}
          <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#f7931a]" />
                <h2 className="text-sm font-semibold text-[#e6edf3]">
                  Decomposição do Mês
                </h2>
              </div>
              <div className="inline-flex rounded-md bg-[#0b0e14] p-0.5 border border-[#1f2633] text-[10px]">
                <button
                  type="button"
                  onClick={() => setBtcReturnMode('TOTAL_MTM')}
                  className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                    btcReturnMode === 'TOTAL_MTM'
                      ? 'bg-[#191f2e] text-[#e6edf3]'
                      : 'text-[#8b949e]'
                  }`}
                >
                  Total MTM
                </button>
                <button
                  type="button"
                  onClick={() => setBtcReturnMode('REALIZED_ONLY')}
                  className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                    btcReturnMode === 'REALIZED_ONLY'
                      ? 'bg-[#191f2e] text-[#e6edf3]'
                      : 'text-[#8b949e]'
                  }`}
                >
                  Realizado
                </button>
              </div>
            </div>

            {/* Equity Context Strip */}
            <div className="flex items-center justify-between rounded-lg bg-[#0e121a] border border-[#1f2633] px-3 py-2 text-[11px]">
              <span className="text-[#8b949e]">
                Eq₀:{' '}
                <strong className="num text-[#e6edf3]">
                  {formatBtc(monthDecomp.eqBtc0, { decimals: 4 })}
                </strong>
              </span>
              <span className="text-[#8b949e]">
                BTC:{' '}
                <strong className="num text-[#e6edf3]">
                  {formatPrice(monthDecomp.p0)} → {formatPrice(monthDecomp.p1)}
                </strong>
              </span>
            </div>

            {/* The 3 Layers */}
            <div className="space-y-2.5">
              {/* Layer 1: Trade Realizado */}
              <div className="rounded-lg bg-[#0e121a] border border-[#1f2633] p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#e6edf3]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#00c896]" />
                    1. Trade Realizado
                  </div>
                  <span
                    className={`num text-xs font-semibold ${
                      monthDecomp.realizedBtcPct >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                    }`}
                  >
                    {formatPct(monthDecomp.realizedBtcPct)} BTC
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span
                    className={`num text-sm font-semibold ${
                      monthDecomp.deltaRealizedBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                    }`}
                  >
                    {formatBtc(monthDecomp.deltaRealizedBtc, { signed: true, decimals: 4 })}
                  </span>
                  <span className="num text-xs text-[#8b949e]">
                    {formatUsd(monthDecomp.realizedUsd, { signed: true })}
                  </span>
                </div>
              </div>

              {/* Layer 2: Posições Abertas (MTM) */}
              <div className="rounded-lg bg-[#0e121a] border border-[#1f2633] p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#e6edf3]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#3b82f6]" />
                    2. Posições Abertas (MTM)
                  </div>
                  <span className="text-[11px] text-[#8b949e]">ΔUPL no mês</span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="num text-sm font-semibold text-[#3b82f6]">
                    {formatBtc(monthDecomp.deltaUplBtc, { signed: true, decimals: 4 })}
                  </span>
                  <span className="num text-xs text-[#8b949e]">
                    {formatUsd(monthDecomp.mtmUsd, { signed: true })}
                  </span>
                </div>
              </div>

              {/* Layer 3: Colateral (Preço BTC / Beta) */}
              <div className="rounded-lg bg-[#0e121a] border border-[#1f2633] p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#e6edf3]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#f7931a]" />
                    3. Colateral (Preço BTC)
                  </div>
                  <span
                    className={`num text-xs font-medium ${
                      monthDecomp.btcPriceChangePct >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                    }`}
                  >
                    {formatPct(monthDecomp.btcPriceChangePct)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="num text-sm font-semibold text-[#f7931a]">
                    {formatUsd(monthDecomp.collateralUsd, { signed: true })}
                  </span>
                  <span className="text-[11px] text-[#8b949e]">Efeito Beta</span>
                </div>
              </div>
            </div>

            {/* Layer 4: Resultado Patrimonial Total */}
            <div className="border-t border-[#1f2633] pt-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#e6edf3]">
                  Resultado Patrimonial Total
                </span>
                <span
                  className={`num rounded px-2 py-0.5 text-xs font-semibold ${
                    monthDecomp.usdReturnPct >= 0
                      ? 'bg-[#00c896]/15 text-[#00c896]'
                      : 'bg-[#ff4976]/15 text-[#ff4976]'
                  }`}
                >
                  {formatPct(monthDecomp.usdReturnPct)} USD
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span
                  className={`num text-xl font-bold ${
                    monthDecomp.totalPatrimonialUsd >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                  }`}
                >
                  {formatUsd(monthDecomp.totalPatrimonialUsd, { signed: true })}
                </span>
                <span
                  className={`num text-xs font-semibold ${
                    (btcReturnMode === 'TOTAL_MTM'
                      ? monthDecomp.totalMtmBtcPct
                      : monthDecomp.realizedBtcPct) >= 0
                      ? 'text-[#00c896]'
                      : 'text-[#ff4976]'
                  }`}
                >
                  {formatPct(
                    btcReturnMode === 'TOTAL_MTM'
                      ? monthDecomp.totalMtmBtcPct
                      : monthDecomp.realizedBtcPct
                  )}{' '}
                  BTC ({btcReturnMode === 'TOTAL_MTM' ? 'MTM' : 'Real.'})
                </span>
              </div>

              {isBtcAlphaVsCollateralDivergence && (
                <div className="mt-2 flex items-start gap-2 rounded-lg bg-[#f7931a]/10 border border-[#f7931a]/25 p-2.5 text-[11px] leading-relaxed text-[#e6edf3]">
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#f7931a] mt-0.5" />
                  <span>
                    <strong>Alpha vs Beta:</strong> seu operacional fechou positivo em BTC (
                    <span className="num text-[#00c896]">
                      {formatBtc(monthDecomp.totalBtcDelta, { signed: true, decimals: 4 })}
                    </span>
                    ); a queda em USD veio exclusivamente da desvalorização do colateral BTC.
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Card 2: Monthly Goal */}
          <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-[#00c896]" />
                <h2 className="text-sm font-semibold text-[#e6edf3]">Monthly Goal</h2>
              </div>
              <button
                type="button"
                onClick={onGoToSettings}
                className="text-[11px] text-[#8b949e] hover:text-[#f7931a] cursor-pointer"
              >
                Editar meta
              </button>
            </div>

            <div className="flex items-baseline justify-between">
              <div className="num text-base font-semibold text-[#e6edf3]">
                {settings.monthlyGoalUnit === 'PCT_BTC'
                  ? formatPct(goalProgress.current)
                  : settings.monthlyGoalUnit === 'BTC'
                  ? formatBtc(goalProgress.current, { signed: true, decimals: 4 })
                  : formatUsd(goalProgress.current, { signed: true })}
              </div>
              <div className="num text-xs text-[#8b949e]">
                Meta:{' '}
                {settings.monthlyGoalUnit === 'PCT_BTC'
                  ? `+${goalProgress.target.toFixed(1)}% BTC`
                  : settings.monthlyGoalUnit === 'BTC'
                  ? formatBtc(goalProgress.target, { decimals: 3 })
                  : formatUsd(goalProgress.target)}
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-[#0b0e14] border border-[#1f2633] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#00c896] transition-all duration-300"
                style={{ width: `${goalProgress.pct}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#8b949e]">
              <span>Progresso ({goalProgress.unitLabel})</span>
              <span className="num font-medium text-[#e6edf3]">
                {goalProgress.pct.toFixed(0)}% concluído
              </span>
            </div>
          </section>

          {/* Card 3: Quick Stats */}
          <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[#e6edf3]">Quick Stats</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-[#0e121a] border border-[#1f2633] p-2.5">
                <div className="text-[11px] text-[#8b949e]">Média Diária</div>
                <div
                  className={`mt-1 num text-xs font-semibold ${
                    quickStats.dailyAvgBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                  }`}
                >
                  {formatBtc(quickStats.dailyAvgBtc, { signed: true, decimals: 4 })}
                </div>
                <div className="num text-[10px] text-[#8b949e]">
                  {formatUsd(quickStats.dailyAvgUsd, { signed: true })}
                </div>
              </div>

              <div className="rounded-lg bg-[#0e121a] border border-[#1f2633] p-2.5">
                <div className="text-[11px] text-[#8b949e]">Dias Operados</div>
                <div className="mt-1 num text-xs font-semibold text-[#e6edf3]">
                  {quickStats.tradingDays} dias
                </div>
                <div className="num text-[10px] text-[#8b949e]">
                  {quickStats.totalTrades} trades fechados
                </div>
              </div>

              <div className="rounded-lg bg-[#0e121a] border border-[#1f2633] p-2.5">
                <div className="text-[11px] text-[#8b949e]">Maior Lucro</div>
                <div className="mt-1 num text-xs font-semibold text-[#00c896]">
                  {formatBtc(quickStats.highestProfitBtc, { signed: true, decimals: 4 })}
                </div>
                <div className="num text-[10px] text-[#8b949e]">
                  {quickStats.highestProfitDate ? formatDatePt(quickStats.highestProfitDate) : '—'}
                </div>
              </div>

              <div className="rounded-lg bg-[#0e121a] border border-[#1f2633] p-2.5">
                <div className="text-[11px] text-[#8b949e]">Maior Prejuízo</div>
                <div className="mt-1 num text-xs font-semibold text-[#ff4976]">
                  {formatBtc(quickStats.highestLossBtc, { signed: true, decimals: 4 })}
                </div>
                <div className="num text-[10px] text-[#8b949e]">
                  {quickStats.highestLossDate ? formatDatePt(quickStats.highestLossDate) : '—'}
                </div>
              </div>

              <div className="rounded-lg bg-[#0e121a] border border-[#1f2633] p-2.5">
                <div className="text-[11px] text-[#8b949e]">Win Rate</div>
                <div className="mt-1 num text-xs font-semibold text-[#e6edf3]">
                  {quickStats.tradeWinRatePct.toFixed(1)}%{' '}
                  <span className="text-[10px] font-normal text-[#8b949e]">trades</span>
                </div>
                <div className="num text-[10px] text-[#8b949e]">
                  {quickStats.dailyWinRatePct.toFixed(1)}% diário
                </div>
              </div>

              <div className="rounded-lg bg-[#0e121a] border border-[#1f2633] p-2.5">
                <div className="text-[11px] text-[#8b949e]">Net Funding</div>
                <div
                  className={`mt-1 num text-xs font-semibold ${
                    quickStats.netFundingBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                  }`}
                >
                  {formatBtc(quickStats.netFundingBtc, { signed: true, decimals: 5 })}
                </div>
                <div className="num text-[10px] text-[#8b949e]">
                  {formatUsd(quickStats.netFundingUsd, { signed: true })}
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>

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
