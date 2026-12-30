import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight } from 'lucide-react';
import type { DailySeriesPoint, ThreeLayerDecomposition } from '../types/trading';
import { getThemeMeta, type ThemeId } from '../lib/themes';
import { computePeriodDecomposition } from '../lib/accounting';
import { formatBtc, formatPct, formatUsd, MONTH_SHORT_PT } from '../lib/format';

interface AnalyticsViewProps {
  theme: ThemeId;
  year: number;
  series: DailySeriesPoint[];
  onSelectMonthInCalendar: (year: number, month: number) => void;
}

interface MonthlyAnalyticsRow {
  month: number;
  label: string;
  decomp: ThreeLayerDecomposition;
  realizedUsdRounded: number;
  mtmUsdRounded: number;
  collateralUsdRounded: number;
  totalUsdRounded: number;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  theme,
  year,
  series,
  onSelectMonthInCalendar,
}) => {
  const swatches = getThemeMeta(theme).swatches;
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  const annualDecomp = useMemo(
    () => computePeriodDecomposition(series, yearStart, yearEnd),
    [series, yearStart, yearEnd]
  );

  const monthlyRows: MonthlyAnalyticsRow[] = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const mStr = `${year}-${String(m).padStart(2, '0')}`;
      const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
      const decomp = computePeriodDecomposition(
        series,
        `${mStr}-01`,
        `${mStr}-${String(lastDay).padStart(2, '0')}`
      );
      return {
        month: m,
        label: MONTH_SHORT_PT[i],
        decomp,
        realizedUsdRounded: Math.round(decomp.realizedUsd),
        mtmUsdRounded: Math.round(decomp.mtmUsd),
        collateralUsdRounded: Math.round(decomp.collateralUsd),
        totalUsdRounded: Math.round(decomp.totalPatrimonialUsd),
      };
    });
  }, [series, year]);

  const equityCurveData = useMemo(() => {
    const yearSeries = series.filter((p) => p.date >= `${year - 1}-12-31` && p.date <= yearEnd);
    return yearSeries
      .filter((p, idx) => {
        if (idx === 0 || idx === yearSeries.length - 1) return true;
        const day = Number(p.date.slice(8, 10));
        return day === 1 || day === 8 || day === 15 || day === 22 || day >= 28;
      })
      .map((p) => ({
        date: p.date,
        label: `${p.date.slice(8, 10)}/${p.date.slice(5, 7)}`,
        eqBtc: Number(p.totalEqBtc.toFixed(6)),
        eqUsd: Math.round(p.totalEqUsd),
        buyHoldUsd: Math.round(p.buyHoldUsd),
        btcPrice: p.btcPrice,
      }));
  }, [series, year, yearEnd]);

  const latestPoint = series.length > 0 ? series[series.length - 1] : null;
  const alphaVsBuyHoldUsd = latestPoint
    ? latestPoint.totalEqUsd - latestPoint.buyHoldUsd
    : 0;
  const alphaVsBuyHoldBtc = latestPoint
    ? latestPoint.totalEqBtc - latestPoint.buyHoldBtc
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
        <div>
          <h1
            className={
              theme === 'forest'
                ? 'font-display text-3xl text-[var(--text-primary)]'
                : 'text-lg font-semibold tracking-tight text-[var(--text-primary)]'
            }
          >
            Analytics &amp; Visão Anual {year}
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Retorno composto (TWR), decomposição mensal em 3 camadas e comparativo Buy &amp; Hold.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 text-xs">
          <span className="text-[var(--text-secondary)]">Alpha vs Buy &amp; Hold:</span>
          <span
            className="num font-semibold"
            style={{ color: alphaVsBuyHoldUsd >= 0 ? 'var(--profit)' : 'var(--loss)' }}
          >
            {formatUsd(alphaVsBuyHoldUsd, { signed: true })} ({formatBtc(alphaVsBuyHoldBtc, { signed: true })})
          </span>
        </div>
      </div>

      {/* Annual Consolidated Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
        <div className="surface-card p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--profit)' }} />
            Trade Realizado ({year})
          </div>
          <div
            className="mt-2 num text-base font-semibold"
            style={{ color: annualDecomp.deltaRealizedBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}
          >
            {formatBtc(annualDecomp.deltaRealizedBtc, { signed: true })}
          </div>
          <div className="mt-0.5 num text-xs text-[var(--text-secondary)]">
            {formatUsd(annualDecomp.realizedUsd, { signed: true })} · {formatPct(annualDecomp.realizedBtcPct)} BTC
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--mtm)' }} />
            Posições Abertas (MTM)
          </div>
          <div className="mt-2 num text-base font-semibold" style={{ color: 'var(--mtm)' }}>
            {formatBtc(annualDecomp.deltaUplBtc, { signed: true })}
          </div>
          <div className="mt-0.5 num text-xs text-[var(--text-secondary)]">
            {formatUsd(annualDecomp.mtmUsd, { signed: true })} flutuante
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--collateral)' }} />
            Colateral (Preço BTC)
          </div>
          <div className="mt-2 num text-lg font-semibold" style={{ color: 'var(--collateral)' }}>
            {formatUsd(annualDecomp.collateralUsd, { signed: true })}
          </div>
          <div className="mt-0.5 num text-xs text-[var(--text-secondary)]">
            BTC {formatPct(annualDecomp.btcPriceChangePct)} no período
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="text-xs text-[var(--text-secondary)]">Resultado Patrimonial</div>
          <div
            className="mt-2 num text-lg font-semibold"
            style={{ color: annualDecomp.totalPatrimonialUsd >= 0 ? 'var(--profit)' : 'var(--loss)' }}
          >
            {formatUsd(annualDecomp.totalPatrimonialUsd, { signed: true })}
          </div>
          <div className="mt-0.5 num text-xs text-[var(--text-secondary)]">
            TWR: <span className="text-[var(--text-primary)]">{formatPct(annualDecomp.usdReturnPct)}</span>
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="text-xs text-[var(--text-secondary)]">Rentabilidade BTC (MTM)</div>
          <div
            className="mt-2 num text-lg font-semibold"
            style={{ color: annualDecomp.totalMtmBtcPct >= 0 ? 'var(--profit)' : 'var(--loss)' }}
          >
            {formatPct(annualDecomp.totalMtmBtcPct)}
          </div>
          <div className="mt-0.5 num text-xs text-[var(--text-secondary)]">
            {formatBtc(annualDecomp.totalBtcDelta, { signed: true })}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="surface-card p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-4">
            Decomposição Mensal (USD) — Realizado vs MTM vs Colateral
          </h2>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyRows} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#8a8f98', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: '#8a8f98', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => formatUsd(v, { compact: true })}
                />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.14)" />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={{
                    backgroundColor: swatches.surface,
                    borderColor: 'rgba(255,255,255,0.14)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#fafafa',
                  }}
                  formatter={(value: unknown, name: string) => [
                    formatUsd(Number(value), { signed: true }),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Bar dataKey="realizedUsdRounded" name="Trade Realizado" fill={swatches.profit} radius={[2, 2, 0, 0]} />
                <Bar dataKey="mtmUsdRounded" name="Posições Abertas (MTM)" fill={swatches.mtm} radius={[2, 2, 0, 0]} />
                <Bar dataKey="collateralUsdRounded" name="Colateral (Preço BTC)" fill={swatches.collateral} radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="surface-card p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-4">
            Dual Equity Curve — BTC vs USD vs Buy &amp; Hold
          </h2>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={equityCurveData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#8a8f98', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={28} />
                <YAxis
                  yAxisId="btc"
                  orientation="left"
                  domain={['auto', 'auto']}
                  tick={{ fill: swatches.collateral, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${v.toFixed(4)}₿`}
                />
                <YAxis
                  yAxisId="usd"
                  orientation="right"
                  domain={['auto', 'auto']}
                  tick={{ fill: '#8a8f98', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => formatUsd(v, { compact: true })}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: swatches.surface,
                    borderColor: 'rgba(255,255,255,0.14)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#fafafa',
                  }}
                  formatter={(value: unknown, name: string) => {
                    if (name === 'Equity (BTC)') {
                      return [formatBtc(Number(value)), name];
                    }
                    return [formatUsd(Number(value)), name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Line yAxisId="btc" type="monotone" dataKey="eqBtc" name="Equity (BTC)" stroke={swatches.collateral} strokeWidth={2} dot={false} />
                <Line yAxisId="usd" type="monotone" dataKey="eqUsd" name="Equity (USD)" stroke={swatches.profit} strokeWidth={2} dot={false} />
                <Line yAxisId="usd" type="monotone" dataKey="buyHoldUsd" name="Buy & Hold (USD)" stroke="#8a8f98" strokeWidth={1.5} strokeDasharray="5 4" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* 12 Monthly Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Consolidado Mensal ({year})
          </h2>
          <span className="text-[11px] text-[var(--text-secondary)]">
            Clique em um mês para abrir no P&amp;L Calendar
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {monthlyRows.map(({ month, label, decomp }) => {
            const totalUsdPos = decomp.totalPatrimonialUsd >= 0;
            const btcTotalPos = decomp.totalMtmBtcPct >= 0;
            return (
              <button
                key={month}
                type="button"
                onClick={() => onSelectMonthInCalendar(year, month)}
                className="group surface-card text-left p-4 transition-colors duration-150 hover:border-[var(--border-strong)] cursor-pointer"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {label} {year}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <span
                    className="num text-[11px] font-medium"
                    style={{ color: btcTotalPos ? 'var(--profit)' : 'var(--loss)' }}
                  >
                    {formatPct(decomp.totalMtmBtcPct)} BTC
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Realizado</span>
                    <span
                      className="num"
                      style={{ color: decomp.deltaRealizedBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                    >
                      {formatBtc(decomp.deltaRealizedBtc, { signed: true, showUnit: false })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">MTM (ΔUPL)</span>
                    <span className="num" style={{ color: 'var(--mtm)' }}>
                      {formatBtc(decomp.deltaUplBtc, { signed: true, showUnit: false })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Colateral</span>
                    <span className="num" style={{ color: 'var(--collateral)' }}>
                      {formatUsd(decomp.collateralUsd, { signed: true, compact: true })}
                    </span>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex items-baseline justify-between">
                  <span
                    className="num text-sm font-semibold"
                    style={{ color: totalUsdPos ? 'var(--profit)' : 'var(--loss)' }}
                  >
                    {formatUsd(decomp.totalPatrimonialUsd, { signed: true })}
                  </span>
                  <span className="num text-[11px] text-[var(--text-secondary)]">
                    {formatPct(decomp.usdReturnPct)} USD
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
