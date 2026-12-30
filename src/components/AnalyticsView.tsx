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
import { ArrowUpRight, BarChart3, TrendingUp } from 'lucide-react';
import type { DailySeriesPoint, ThreeLayerDecomposition } from '../types/trading';
import { computePeriodDecomposition } from '../lib/accounting';
import { formatBtc, formatPct, formatUsd, MONTH_SHORT_PT } from '../lib/format';

interface AnalyticsViewProps {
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
  year,
  series,
  onSelectMonthInCalendar,
}) => {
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

  // Dual Equity Curve: amostra pontos semanais + fechamentos de mes + ultimo dia disponivel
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
        eqBtc: Number(p.totalEqBtc.toFixed(4)),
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
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#e6edf3]">
            Analytics &amp; Visão Anual {year}
          </h1>
          <p className="text-xs text-[#8b949e]">
            Retorno composto (Time-Weighted Return), decomposição em 3 camadas e comparativo Buy &amp; Hold.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-[#1f2633] bg-[#131722] px-3 py-1.5 text-xs">
          <span className="text-[#8b949e]">Alpha vs Buy &amp; Hold:</span>
          <span
            className={`num font-semibold ${
              alphaVsBuyHoldUsd >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
            }`}
          >
            {formatUsd(alphaVsBuyHoldUsd, { signed: true })} ({formatBtc(alphaVsBuyHoldBtc, { signed: true, decimals: 3 })})
          </span>
        </div>
      </div>

      {/* Annual Consolidated Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        <div className="rounded-xl border border-[#1f2633] bg-[#131722] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#8b949e]">
            <span className="h-2 w-2 rounded-full bg-[#00c896]" />
            Trade Realizado ({year})
          </div>
          <div
            className={`mt-2 num text-lg font-bold ${
              annualDecomp.deltaRealizedBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
            }`}
          >
            {formatBtc(annualDecomp.deltaRealizedBtc, { signed: true, decimals: 4 })}
          </div>
          <div className="mt-0.5 num text-xs text-[#8b949e]">
            {formatUsd(annualDecomp.realizedUsd, { signed: true })} • {formatPct(annualDecomp.realizedBtcPct)} BTC
          </div>
        </div>

        <div className="rounded-xl border border-[#1f2633] bg-[#131722] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#8b949e]">
            <span className="h-2 w-2 rounded-full bg-[#3b82f6]" />
            Posições Abertas (MTM)
          </div>
          <div className="mt-2 num text-lg font-bold text-[#3b82f6]">
            {formatBtc(annualDecomp.deltaUplBtc, { signed: true, decimals: 4 })}
          </div>
          <div className="mt-0.5 num text-xs text-[#8b949e]">
            {formatUsd(annualDecomp.mtmUsd, { signed: true })} flutuante líquido
          </div>
        </div>

        <div className="rounded-xl border border-[#1f2633] bg-[#131722] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#8b949e]">
            <span className="h-2 w-2 rounded-full bg-[#f7931a]" />
            Colateral (Preço BTC)
          </div>
          <div className="mt-2 num text-lg font-bold text-[#f7931a]">
            {formatUsd(annualDecomp.collateralUsd, { signed: true })}
          </div>
          <div className="mt-0.5 num text-xs text-[#8b949e]">
            BTC {formatPct(annualDecomp.btcPriceChangePct)} no ano
          </div>
        </div>

        <div className="rounded-xl border border-[#1f2633] bg-[#131722] p-4">
          <div className="text-xs text-[#8b949e]">Resultado Patrimonial Total</div>
          <div
            className={`mt-2 num text-lg font-bold ${
              annualDecomp.totalPatrimonialUsd >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
            }`}
          >
            {formatUsd(annualDecomp.totalPatrimonialUsd, { signed: true })}
          </div>
          <div className="mt-0.5 num text-xs text-[#8b949e]">
            Retorno Composto TWR:{' '}
            <span className="text-[#e6edf3] font-medium">
              {formatPct(annualDecomp.usdReturnPct)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#1f2633] bg-[#131722] p-4">
          <div className="text-xs text-[#8b949e]">Rentabilidade BTC (Total MTM)</div>
          <div
            className={`mt-2 num text-lg font-bold ${
              annualDecomp.totalMtmBtcPct >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
            }`}
          >
            {formatPct(annualDecomp.totalMtmBtcPct)}
          </div>
          <div className="mt-0.5 num text-xs text-[#8b949e]">
            {formatBtc(annualDecomp.totalBtcDelta, { signed: true, decimals: 4 })} acumulados
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Chart 1: Monthly 3-Layer Decomposition Bar Chart */}
        <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#f7931a]" />
              <h2 className="text-sm font-semibold text-[#e6edf3]">
                Decomposição Mensal (USD) — Realizado vs MTM vs Colateral
              </h2>
            </div>
          </div>
          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyRows} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="#1f2633" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#8b949e', fontSize: 11 }}
                  axisLine={{ stroke: '#1f2633' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#8b949e', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => formatUsd(v, { compact: true })}
                />
                <ReferenceLine y={0} stroke="#2d3748" />
                <Tooltip
                  cursor={{ fill: '#191f2e', opacity: 0.45 }}
                  contentStyle={{
                    backgroundColor: '#0e121a',
                    borderColor: '#2d3748',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#e6edf3',
                  }}
                  formatter={(value: unknown, name: string) => [
                    formatUsd(Number(value), { signed: true }),
                    name,
                  ]}
                />
                <Legend
                  wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                />
                <Bar
                  dataKey="realizedUsdRounded"
                  name="Trade Realizado"
                  fill="#00c896"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="mtmUsdRounded"
                  name="Posições Abertas (MTM)"
                  fill="#3b82f6"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="collateralUsdRounded"
                  name="Colateral (Preço BTC)"
                  fill="#f7931a"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Chart 2: Dual Equity Curve (BTC Left vs USD Right + Buy & Hold Dashed) */}
        <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#00c896]" />
              <h2 className="text-sm font-semibold text-[#e6edf3]">
                Dual Equity Curve — BTC vs USD vs Buy &amp; Hold
              </h2>
            </div>
          </div>
          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={equityCurveData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="#1f2633" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#8b949e', fontSize: 11 }}
                  axisLine={{ stroke: '#1f2633' }}
                  tickLine={false}
                  minTickGap={28}
                />
                <YAxis
                  yAxisId="btc"
                  orientation="left"
                  domain={['auto', 'auto']}
                  tick={{ fill: '#f7931a', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${v.toFixed(2)}₿`}
                />
                <YAxis
                  yAxisId="usd"
                  orientation="right"
                  domain={['auto', 'auto']}
                  tick={{ fill: '#8b949e', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => formatUsd(v, { compact: true })}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0e121a',
                    borderColor: '#2d3748',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#e6edf3',
                  }}
                  formatter={(value: unknown, name: string) => {
                    if (name === 'Equity (BTC)') {
                      return [formatBtc(Number(value), { decimals: 4 }), name];
                    }
                    return [formatUsd(Number(value)), name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Line
                  yAxisId="btc"
                  type="monotone"
                  dataKey="eqBtc"
                  name="Equity (BTC)"
                  stroke="#f7931a"
                  strokeWidth={2.2}
                  dot={false}
                />
                <Line
                  yAxisId="usd"
                  type="monotone"
                  dataKey="eqUsd"
                  name="Equity (USD)"
                  stroke="#00c896"
                  strokeWidth={2.2}
                  dot={false}
                />
                <Line
                  yAxisId="usd"
                  type="monotone"
                  dataKey="buyHoldUsd"
                  name="Buy & Hold (USD)"
                  stroke="#8b949e"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* 12 Monthly Cards Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#e6edf3]">
            Consolidado Mensal ({year}) — Clique em um mês para abrir no P&amp;L Calendar
          </h2>
          <span className="text-[11px] text-[#8b949e]">
            MTM evita dupla contagem no mês de fechamento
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
                className="group text-left rounded-xl border border-[#1f2633] bg-[#131722] p-4 transition-colors duration-150 hover:border-[#2d3748] hover:bg-[#161b28] cursor-pointer"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#e6edf3]">
                      {label} {year}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#8b949e] opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <span
                    className={`num rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                      btcTotalPos
                        ? 'bg-[#00c896]/15 text-[#00c896]'
                        : 'bg-[#ff4976]/15 text-[#ff4976]'
                    }`}
                  >
                    {formatPct(decomp.totalMtmBtcPct)} BTC
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#8b949e]">Realizado</span>
                    <span
                      className={`num font-medium ${
                        decomp.deltaRealizedBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                      }`}
                    >
                      {formatBtc(decomp.deltaRealizedBtc, { signed: true, decimals: 4 })}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[#8b949e]">MTM (ΔUPL)</span>
                    <span className="num font-medium text-[#3b82f6]">
                      {formatBtc(decomp.deltaUplBtc, { signed: true, decimals: 4 })}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[#8b949e]">Colateral</span>
                    <span className="num font-medium text-[#f7931a]">
                      {formatUsd(decomp.collateralUsd, { signed: true, compact: true })}
                    </span>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#1f2633] flex items-baseline justify-between">
                  <span
                    className={`num text-sm font-bold ${
                      totalUsdPos ? 'text-[#00c896]' : 'text-[#ff4976]'
                    }`}
                  >
                    {formatUsd(decomp.totalPatrimonialUsd, { signed: true })}
                  </span>
                  <span className="num text-[11px] text-[#8b949e]">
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
