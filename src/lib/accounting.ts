import type {
  AccountFilter,
  DailySeriesPoint,
  DailySnapshot,
  JournalState,
  QuickStats,
  ThreeLayerDecomposition,
  Trade,
  Transfer,
} from '../types/trading';

/**
 * Calcula o fluxo de capital liquido (em BTC) que entra ou sai do escopo selecionado
 * em uma determinada data.
 *
 * REGRA CRITICA MULTI-CONTAS:
 * - No modo Consolidado ("ALL"), movimentacoes `INTERNAL_TRANSFER` entre Principal
 *   e Subconta(s) possuem efeito EXATAMENTE ZERO (nunca distorcem rentabilidade).
 * - No modo de conta individual, uma transferencia interna saindo da conta conta
 *   como fluxo negativo daquela conta e entrando conta como fluxo positivo,
 *   evitando distorcer a rentabilidade operacional da conta individual.
 */
export function getScopeFlowBtcOnDate(
  transfers: Transfer[],
  date: string,
  accountFilter: AccountFilter
): { btc: number; usd: number } {
  let btc = 0;
  let usd = 0;

  for (const t of transfers) {
    if (t.date !== date) continue;

    if (accountFilter === 'ALL') {
      if (t.type === 'INTERNAL_TRANSFER') continue; // sempre zero no Consolidado
      if (t.type === 'DEPOSIT') {
        btc += t.amountBtc;
        usd += t.amountBtc * t.btcPriceAtTransfer;
      } else if (t.type === 'WITHDRAWAL') {
        btc -= t.amountBtc;
        usd -= t.amountBtc * t.btcPriceAtTransfer;
      }
    } else {
      if (t.type === 'DEPOSIT' && t.toAccountId === accountFilter) {
        btc += t.amountBtc;
        usd += t.amountBtc * t.btcPriceAtTransfer;
      } else if (t.type === 'WITHDRAWAL' && t.fromAccountId === accountFilter) {
        btc -= t.amountBtc;
        usd -= t.amountBtc * t.btcPriceAtTransfer;
      } else if (t.type === 'INTERNAL_TRANSFER') {
        if (t.toAccountId === accountFilter) {
          btc += t.amountBtc;
          usd += t.amountBtc * t.btcPriceAtTransfer;
        }
        if (t.fromAccountId === accountFilter) {
          btc -= t.amountBtc;
          usd -= t.amountBtc * t.btcPriceAtTransfer;
        }
      }
    }
  }

  return { btc, usd };
}

/**
 * Constroi a serie diaria consolidada (ou filtrada por conta) com decomposicao
 * exata em 3 camadas (Colateral + Realizado + MTM) e benchmark Buy & Hold.
 */
export function buildDailySeries(
  state: JournalState,
  accountFilter: AccountFilter
): DailySeriesPoint[] {
  const relevantSnapshots =
    accountFilter === 'ALL'
      ? state.snapshots
      : state.snapshots.filter((s) => s.accountId === accountFilter);

  const relevantTrades =
    accountFilter === 'ALL'
      ? state.trades
      : state.trades.filter((t) => t.accountId === accountFilter);

  // Agrupa snapshots por data
  const byDate = new Map<string, DailySnapshot[]>();
  for (const snap of relevantSnapshots) {
    const arr = byDate.get(snap.date);
    if (arr) arr.push(snap);
    else byDate.set(snap.date, [snap]);
  }

  // Agrupa trades fechados por data
  const tradesByDate = new Map<string, Trade[]>();
  for (const tr of relevantTrades) {
    const arr = tradesByDate.get(tr.closedDate);
    if (arr) arr.push(tr);
    else tradesByDate.set(tr.closedDate, [tr]);
  }

  const dates = Array.from(byDate.keys()).sort();
  if (dates.length === 0) return [];

  const points: DailySeriesPoint[] = [];
  let prevEqBtc = 0;
  let prevUplBtc = 0;
  let prevBtcPrice = 0;
  let buyHoldBtc = 0;

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i];
    const snaps = byDate.get(date)!;
    const btcPrice = snaps[0].btcClosePrice;

    const cashBalBtc = snaps.reduce((acc, s) => acc + s.cashBalBtc, 0);
    const uplBtc = snaps.reduce((acc, s) => acc + s.uplBtc, 0);
    const totalEqBtc = cashBalBtc + uplBtc;
    const totalEqUsd = totalEqBtc * btcPrice;

    const realizedDeltaBtc = snaps.reduce((acc, s) => acc + s.realizedDeltaBtc, 0);
    const fundingDeltaBtc = snaps.reduce((acc, s) => acc + s.fundingDeltaBtc, 0);
    const feesDeltaBtc = snaps.reduce((acc, s) => acc + s.feesDeltaBtc, 0);

    const dayTrades = tradesByDate.get(date) ?? [];
    const tradesRealizedBtc = dayTrades.reduce((acc, t) => acc + t.netPnlBtc, 0);
    const tradesRealizedUsd = dayTrades.reduce(
      (acc, t) => acc + t.netPnlBtc * t.exitBtcPrice,
      0
    );

    const flow = getScopeFlowBtcOnDate(state.transfers, date, accountFilter);

    if (i === 0) {
      // Ponto ancora (ex: 31/12 do ano anterior)
      prevEqBtc = totalEqBtc;
      prevUplBtc = uplBtc;
      prevBtcPrice = btcPrice;
      buyHoldBtc = totalEqBtc;

      points.push({
        date,
        btcPrice,
        prevBtcPrice: btcPrice,
        cashBalBtc,
        uplBtc,
        totalEqBtc,
        totalEqUsd,
        deltaRealizedBtc: 0,
        deltaUplBtc: 0,
        fundingDeltaBtc: 0,
        feesDeltaBtc: 0,
        externalFlowBtc: 0,
        collateralUsd: 0,
        realizedUsd: 0,
        mtmUsd: 0,
        totalPatrimonialUsd: 0,
        dailyUsdReturn: 0,
        dailyBtcReturn: 0,
        buyHoldBtc,
        buyHoldUsd: buyHoldBtc * btcPrice,
        tradeCount: dayTrades.length,
        tradesRealizedBtc,
        tradesRealizedUsd,
      });
      continue;
    }

    // Capital inicial ajustado por fluxos externos do dia (assumindo fluxo no fechamento ou preco do fluxo)
    const deltaUplBtc = uplBtc - prevUplBtc;
    const effectiveBtc0 = prevEqBtc;

    // Decomposicao exata em 3 camadas:
    // 1. Colateral (Efeito Preco BTC / Beta) = Eq_BTC0 * (P1 - P0) + fluxo * (P1 - P_flow)
    const flowPriceAdjustmentUsd = flow.btc * btcPrice - flow.usd;
    const collateralUsd = effectiveBtc0 * (btcPrice - prevBtcPrice) + flowPriceAdjustmentUsd;

    // 2. Trade Realizado (Fechados + Funding + Fees) = deltaRealizedBtc * P1
    const realizedUsd = realizedDeltaBtc * btcPrice;

    // 3. Posicoes Abertas (Variacao Flutuante / MTM) = deltaUplBtc * P1
    const mtmUsd = deltaUplBtc * btcPrice;

    // 4. Resultado Patrimonial Total (USD) = Colateral + Realizado + MTM
    const totalPatrimonialUsd = collateralUsd + realizedUsd + mtmUsd;

    // Denominador seguro para dias de aporte inicial (quando prevEqBtc era 0)
    const prevEqUsd = prevEqBtc * prevBtcPrice;
    const usdReturnBase = prevEqUsd > 0 ? prevEqUsd : flow.usd > 0 ? flow.usd : 0;
    const btcReturnBase = prevEqBtc > 0 ? prevEqBtc : flow.btc > 0 ? flow.btc : 0;
    const dailyUsdReturn = usdReturnBase > 0 ? totalPatrimonialUsd / usdReturnBase : 0;
    const dailyBtcReturn =
      btcReturnBase > 0 ? (realizedDeltaBtc + deltaUplBtc) / btcReturnBase : 0;

    // Buy & Hold acompanha os mesmos aportes/saques externos, sem operar
    buyHoldBtc = Math.max(0, buyHoldBtc + flow.btc);
    const buyHoldUsd = buyHoldBtc * btcPrice;

    points.push({
      date,
      btcPrice,
      prevBtcPrice,
      cashBalBtc,
      uplBtc,
      totalEqBtc,
      totalEqUsd,
      deltaRealizedBtc: realizedDeltaBtc,
      deltaUplBtc,
      fundingDeltaBtc,
      feesDeltaBtc,
      externalFlowBtc: flow.btc,
      collateralUsd,
      realizedUsd,
      mtmUsd,
      totalPatrimonialUsd,
      dailyUsdReturn,
      dailyBtcReturn,
      buyHoldBtc,
      buyHoldUsd,
      tradeCount: dayTrades.length,
      tradesRealizedBtc,
      tradesRealizedUsd,
    });

    prevEqBtc = totalEqBtc;
    prevUplBtc = uplBtc;
    prevBtcPrice = btcPrice;
  }

  return points;
}

/**
 * Calcula a Decomposicao em 3 Camadas para qualquer periodo [startDate, endDate]
 * (Dia, Mes ou Ano) seguindo rigorosamente as formulas da Secao 4:
 *
 * - Eq_BTC0 = Equity inicial consolidado (Saldo Realizado0 + UPL0)
 * - Colateral (USD) = Eq_BTC0 * (P1 - P0) (com ajuste exato para fluxos externos)
 * - Realizado (USD) = deltaRealizedBtc * P1
 * - MTM (USD) = deltaUplBtc * P1
 * - Total (USD) = Colateral + Realizado + MTM
 * - Rentabilidade % USD = Time-Weighted Return composto no periodo (livre de aportes/saques)
 */
export function computePeriodDecomposition(
  series: DailySeriesPoint[],
  startDate: string,
  endDate: string
): ThreeLayerDecomposition {
  const periodPoints = series.filter((p) => p.date >= startDate && p.date <= endDate);

  if (periodPoints.length === 0) {
    return {
      startDate,
      endDate,
      eqBtc0: 0,
      eqBtc1: 0,
      eqUsd0: 0,
      eqUsd1: 0,
      p0: 0,
      p1: 0,
      btcPriceChangePct: 0,
      uplBtc0: 0,
      uplBtc1: 0,
      deltaRealizedBtc: 0,
      deltaUplBtc: 0,
      totalBtcDelta: 0,
      netExternalFlowBtc: 0,
      netExternalFlowUsd: 0,
      collateralUsd: 0,
      realizedUsd: 0,
      mtmUsd: 0,
      totalPatrimonialUsd: 0,
      realizedBtcPct: 0,
      totalMtmBtcPct: 0,
      usdReturnPct: 0,
    };
  }

  const firstIdx = series.findIndex((p) => p.date === periodPoints[0].date);
  const anchor = firstIdx > 0 ? series[firstIdx - 1] : periodPoints[0];
  const last = periodPoints[periodPoints.length - 1];

  const eqBtc0 = anchor.totalEqBtc;
  const eqBtc1 = last.totalEqBtc;
  const p0 = anchor.btcPrice;
  const p1 = last.btcPrice;
  const eqUsd0 = eqBtc0 * p0;
  const eqUsd1 = eqBtc1 * p1;
  const uplBtc0 = anchor.uplBtc;
  const uplBtc1 = last.uplBtc;

  const deltaRealizedBtc = periodPoints.reduce((acc, p) => acc + p.deltaRealizedBtc, 0);
  const deltaUplBtc = uplBtc1 - uplBtc0;
  const totalBtcDelta = deltaRealizedBtc + deltaUplBtc;
  const netExternalFlowBtc = periodPoints.reduce((acc, p) => acc + p.externalFlowBtc, 0);
  const netExternalFlowUsd = periodPoints.reduce(
    (acc, p) => acc + p.externalFlowBtc * p.btcPrice,
    0
  );

  // Decomposicao exata do periodo:
  // Se houver fluxo externo dentro do periodo, o colateral considera o ganho/perda
  // do Eq_BTC0 em todo o periodo + o ganho/perda do fluxo externo desde o dia do aporte ate P1.
  const externalFlowPriceDriftUsd = periodPoints.reduce(
    (acc, p) => acc + p.externalFlowBtc * (p1 - p.btcPrice),
    0
  );

  const collateralUsd = eqBtc0 * (p1 - p0) + externalFlowPriceDriftUsd;
  const realizedUsd = deltaRealizedBtc * p1;
  const mtmUsd = deltaUplBtc * p1;
  const totalPatrimonialUsd = collateralUsd + realizedUsd + mtmUsd;

  // Base de capital em BTC: usa Eq_BTC0 quando existente; se conta iniciou/recebeu aporte no meio do periodo (Eq_BTC0 = 0),
  // usa o capital liquido aportado ou o primeiro equity positivo do periodo para nunca exibir 0.00% artificial.
  const firstFundedPoint = periodPoints.find((p) => p.totalEqBtc > 0);
  const effectiveBtcBase =
    eqBtc0 > 0
      ? eqBtc0
      : netExternalFlowBtc > 0
      ? netExternalFlowBtc
      : firstFundedPoint?.totalEqBtc ?? 0;

  const realizedBtcPct = effectiveBtcBase > 0 ? (deltaRealizedBtc / effectiveBtcBase) * 100 : 0;
  const totalMtmBtcPct = effectiveBtcBase > 0 ? (totalBtcDelta / effectiveBtcBase) * 100 : 0;

  // Preco BTC efetivo de referencia: quando Eq_BTC0 = 0 (conta financiada no meio do mes), usa preco medio ponderado dos aportes
  const effectiveP0 =
    eqBtc0 > 0
      ? p0
      : netExternalFlowBtc > 0 && netExternalFlowUsd > 0
      ? netExternalFlowUsd / netExternalFlowBtc
      : firstFundedPoint?.btcPrice ?? p0;

  // Time-Weighted Return (TWR) composto diario em USD — ignora distorcoes de aportes/saques
  const twrUsdFactor = periodPoints.reduce((acc, p) => acc * (1 + p.dailyUsdReturn), 1);
  const usdReturnPct = (twrUsdFactor - 1) * 100;

  const btcPriceChangePct = effectiveP0 > 0 ? ((p1 - effectiveP0) / effectiveP0) * 100 : 0;

  return {
    startDate,
    endDate,
    eqBtc0: effectiveBtcBase,
    eqBtc1,
    eqUsd0: eqBtc0 > 0 ? eqUsd0 : netExternalFlowUsd,
    eqUsd1,
    p0: effectiveP0,
    p1,
    btcPriceChangePct,
    uplBtc0,
    uplBtc1,
    deltaRealizedBtc,
    deltaUplBtc,
    totalBtcDelta,
    netExternalFlowBtc,
    netExternalFlowUsd,
    collateralUsd,
    realizedUsd,
    mtmUsd,
    totalPatrimonialUsd,
    realizedBtcPct,
    totalMtmBtcPct,
    usdReturnPct,
  };
}

/**
 * Calcula metricas rapidas (Quick Stats) para um mes ou periodo selecionado.
 */
export function computeQuickStats(
  series: DailySeriesPoint[],
  trades: Trade[],
  startDate: string,
  endDate: string,
  accountFilter: AccountFilter
): QuickStats {
  const periodDays = series.filter((p) => p.date >= startDate && p.date <= endDate);
  const periodTrades = trades.filter(
    (t) =>
      t.closedDate >= startDate &&
      t.closedDate <= endDate &&
      (accountFilter === 'ALL' || t.accountId === accountFilter)
  );

  const activeDays = periodDays.filter((d) => d.tradeCount > 0);
  const tradingDays = activeDays.length;

  let winningDays = 0;
  let sumDailyBtc = 0;
  let sumDailyUsd = 0;
  let highestProfitBtc = 0;
  let highestProfitUsd = 0;
  let highestProfitDate: string | undefined;
  let highestLossBtc = 0;
  let highestLossUsd = 0;
  let highestLossDate: string | undefined;

  for (const d of activeDays) {
    sumDailyBtc += d.tradesRealizedBtc;
    sumDailyUsd += d.tradesRealizedUsd;
    if (d.tradesRealizedBtc > 0) winningDays++;

    if (d.tradesRealizedBtc > highestProfitBtc) {
      highestProfitBtc = d.tradesRealizedBtc;
      highestProfitUsd = d.tradesRealizedUsd;
      highestProfitDate = d.date;
    }
    if (d.tradesRealizedBtc < highestLossBtc) {
      highestLossBtc = d.tradesRealizedBtc;
      highestLossUsd = d.tradesRealizedUsd;
      highestLossDate = d.date;
    }
  }

  const netFundingBtc = periodDays.reduce((acc, d) => acc + d.fundingDeltaBtc, 0);
  const lastPrice = periodDays.length > 0 ? periodDays[periodDays.length - 1].btcPrice : 0;
  const netFundingUsd = netFundingBtc * lastPrice;
  const totalFeesBtc = periodDays.reduce((acc, d) => acc + d.feesDeltaBtc, 0);

  const totalTrades = periodTrades.length;
  const winningTrades = periodTrades.filter((t) => t.netPnlBtc > 0).length;

  const grossWinBtc = periodTrades
    .filter((t) => t.netPnlBtc > 0)
    .reduce((acc, t) => acc + t.netPnlBtc, 0);
  const grossLossBtc = Math.abs(
    periodTrades
      .filter((t) => t.netPnlBtc < 0)
      .reduce((acc, t) => acc + t.netPnlBtc, 0)
  );

  const profitFactor = grossLossBtc > 0 ? grossWinBtc / grossLossBtc : grossWinBtc > 0 ? 99 : null;

  const rTrades = periodTrades.filter((t) => t.initialRiskBtc && t.initialRiskBtc > 0);
  const avgRMultiple =
    rTrades.length > 0
      ? rTrades.reduce((acc, t) => acc + t.netPnlBtc / t.initialRiskBtc!, 0) / rTrades.length
      : null;

  return {
    dailyAvgBtc: tradingDays > 0 ? sumDailyBtc / tradingDays : 0,
    dailyAvgUsd: tradingDays > 0 ? sumDailyUsd / tradingDays : 0,
    highestProfitBtc,
    highestProfitUsd,
    highestProfitDate,
    highestLossBtc,
    highestLossUsd,
    highestLossDate,
    tradingDays,
    winningDays,
    dailyWinRatePct: tradingDays > 0 ? (winningDays / tradingDays) * 100 : 0,
    totalTrades,
    winningTrades,
    tradeWinRatePct: totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0,
    netFundingBtc,
    netFundingUsd,
    totalFeesBtc,
    profitFactor,
    avgRMultiple,
  };
}

/**
 * Calcula PnL bruto em BTC para um contrato Inverse BTC-USD-SWAP:
 * - LONG:  contracts * contractValueUsd * (1 / entryPx - 1 / exitPx)
 * - SHORT: contracts * contractValueUsd * (1 / exitPx - 1 / entryPx)
 */
export function calculateInversePnlBtc(
  side: 'LONG' | 'SHORT',
  contracts: number,
  entryPx: number,
  exitPx: number,
  contractValueUsd = 100
): number {
  if (!contracts || !entryPx || !exitPx) return 0;
  const notionalUsd = contracts * contractValueUsd;
  if (side === 'LONG') {
    return notionalUsd * (1 / entryPx - 1 / exitPx);
  }
  return notionalUsd * (1 / exitPx - 1 / entryPx);
}

/**
 * Estima taxa de execucao em BTC (entrada + saida) apenas para lancamentos manuais.
 */
export function estimateManualFeeBtc(
  contracts: number,
  entryPx: number,
  exitPx: number,
  feeRatePct: number,
  contractValueUsd = 100
): number {
  if (!contracts || !entryPx || !exitPx || !feeRatePct) return 0;
  const rate = feeRatePct / 100;
  const notionalUsd = contracts * contractValueUsd;
  const entryBtc = notionalUsd / entryPx;
  const exitBtc = notionalUsd / exitPx;
  return -((entryBtc + exitBtc) * rate);
}

/**
 * Parser de CSV exportado da OKX (Position history / Order history).
 */
export function parseOkxCsv(
  csvText: string,
  accountId: string,
  contractValueUsd = 100
): { trades: Trade[]; warnings: string[] } {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const warnings: string[] = [];
  if (lines.length < 2) {
    return { trades: [], warnings: ['CSV vazio ou sem linhas de dados.'] };
  }

  const splitRow = (row: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase());
  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const idxInst = findCol(['instid', 'instrument', 'contract', 'symbol', 'instrumento']);
  const idxSide = findCol(['direction', 'side', 'posside', 'direcao', 'lado']);
  const idxOpen = findCol(['open avg', 'open price', 'avgpx', 'entry', 'preco entrada']);
  const idxClose = findCol(['close avg', 'close price', 'closeavgpx', 'exit', 'preco saida']);
  const idxPnl = findCol(['realized pnl', 'realizedpnl', 'pnl', 'lucro']);
  const idxFee = findCol(['fee', 'taxa']);
  const idxFunding = findCol(['funding']);
  const idxSize = findCol(['close qty', 'max size', 'size', 'contracts', 'contratos', 'amount']);
  const idxLever = findCol(['leverage', 'lever', 'alavancagem']);
  const idxCloseTime = findCol(['close time', 'utime', 'update time', 'time', 'data']);
  const idxOpenTime = findCol(['open time', 'ctime', 'create time']);
  const idxPosId = findCol(['posid', 'position id', 'order id', 'id']);

  if (idxOpen === -1 || idxClose === -1) {
    warnings.push(
      'Colunas de preço de entrada/saída não detectadas automaticamente. Verifique se o arquivo é um CSV de Position History da OKX.'
    );
    return { trades: [], warnings };
  }

  const trades: Trade[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    if (cols.length < 3) continue;

    const instId = (idxInst >= 0 ? cols[idxInst] : 'BTC-USD-SWAP') || 'BTC-USD-SWAP';
    const rawSide = (idxSide >= 0 ? cols[idxSide] : 'LONG').toUpperCase();
    const side: 'LONG' | 'SHORT' = rawSide.includes('SHORT') || rawSide.includes('SELL') ? 'SHORT' : 'LONG';

    const avgEntryPx = parseFloat((cols[idxOpen] ?? '').replace(/[^0-9.-]/g, ''));
    const avgExitPx = parseFloat((cols[idxClose] ?? '').replace(/[^0-9.-]/g, ''));
    if (!Number.isFinite(avgEntryPx) || !Number.isFinite(avgExitPx) || avgEntryPx <= 0 || avgExitPx <= 0) {
      warnings.push(`Linha ${i + 1}: preços inválidos ignorados.`);
      continue;
    }

    const contracts =
      idxSize >= 0
        ? Math.abs(parseFloat((cols[idxSize] ?? '100').replace(/[^0-9.-]/g, ''))) || 100
        : 100;
    const leverage =
      idxLever >= 0
        ? Math.max(1, parseFloat((cols[idxLever] ?? '3').replace(/[^0-9.-]/g, '')) || 3)
        : 3;

    const parsedPnl =
      idxPnl >= 0 ? parseFloat((cols[idxPnl] ?? '').replace(/[^0-9.-]/g, '')) : Number.NaN;
    const feeBtc =
      idxFee >= 0 ? parseFloat((cols[idxFee] ?? '0').replace(/[^0-9.-]/g, '')) || 0 : 0;
    const fundingBtc =
      idxFunding >= 0 ? parseFloat((cols[idxFunding] ?? '0').replace(/[^0-9.-]/g, '')) || 0 : 0;

    const computedGross = calculateInversePnlBtc(side, contracts, avgEntryPx, avgExitPx, contractValueUsd);
    const grossPnlBtc = Number.isFinite(parsedPnl) ? parsedPnl - feeBtc - fundingBtc : computedGross;
    const netPnlBtc = Number.isFinite(parsedPnl) ? parsedPnl : computedGross + feeBtc + fundingBtc;

    const rawCloseTime = idxCloseTime >= 0 ? cols[idxCloseTime] : '';
    const parsedClose = rawCloseTime ? new Date(rawCloseTime) : new Date();
    const closedAt = Number.isNaN(parsedClose.getTime())
      ? new Date().toISOString()
      : parsedClose.toISOString();
    const closedDate = closedAt.slice(0, 10);

    const rawOpenTime = idxOpenTime >= 0 ? cols[idxOpenTime] : '';
    const parsedOpen = rawOpenTime ? new Date(rawOpenTime) : new Date(new Date(closedAt).getTime() - 3600_000 * 6);
    const openedAt = Number.isNaN(parsedOpen.getTime()) ? closedAt : parsedOpen.toISOString();

    const posId = idxPosId >= 0 && cols[idxPosId] ? cols[idxPosId] : `csv-${closedDate}-${i}`;

    trades.push({
      id: `tr-csv-${posId}-${i}`,
      accountId,
      okxPosId: posId,
      instId,
      side,
      contracts,
      avgEntryPx,
      avgExitPx,
      leverage,
      grossPnlBtc,
      feeBtc: feeBtc > 0 ? -feeBtc : feeBtc,
      fundingBtc,
      netPnlBtc,
      exitBtcPrice: avgExitPx,
      openedAt,
      closedAt,
      closedDate,
      tags: ['CSV OKX'],
      notes: 'Importado via CSV da OKX.',
      source: 'CSV_IMPORT',
    });
  }

  return { trades, warnings };
}
