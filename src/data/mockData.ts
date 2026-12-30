import { calculateInversePnlBtc } from '../lib/accounting';
import type {
  AppSettings,
  Bill,
  DailySnapshot,
  JournalState,
  OpenPosition,
  Trade,
  TradingAccount,
  Transfer,
} from '../types/trading';

/**
 * Gerador deterministico de dados ficticios realistas para 2026 (Jan–Dez).
 *
 * Cenarios embutidos para validacao completa das 3 dores principais:
 * 1. Conta Principal com posicao LONG aberta desde Outubro/2026 (mantida por meses)
 *    + Subconta 01 ativa recebendo transferencias internas de margem liberada.
 * 2. Posicao anterior (Mai–Jul/2026) na Principal mostrando MTM positivo em Maio e Junho
 *    e realizacao em Julho SEM dupla contagem (Delta UPL negativo compensando Realizado).
 * 3. DEZEMBRO 2026 (mes padrao): POSITIVO EM BTC (+Alpha operacional nos trades e hedge)
 *    e NEGATIVO EM USD no patrimonio total devido a queda do colateral BTC ($103.8k -> $94.2k).
 * 4. Reconciliacao matematica exata (8 casas decimais) entre trades, fees, funding,
 *    transferencias e snapshots diarios.
 */

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function generateDailyBtcPrices(): Map<string, number> {
  // Pontos de controle mensais realistas para 2026 (em USD)
  // Destaque: Nov fecha em $103,800 e Dez cai para $94,200 (-9.25%) -> cria mes +BTC / -USD!
  const monthlyAnchors: Array<{ date: string; price: number }> = [
    { date: '2025-12-31', price: 84500 },
    { date: '2026-01-31', price: 89200 },
    { date: '2026-02-28', price: 83400 },
    { date: '2026-03-31', price: 91600 },
    { date: '2026-04-30', price: 96400 },
    { date: '2026-05-31', price: 93800 },
    { date: '2026-06-30', price: 99400 },
    { date: '2026-07-31', price: 103500 },
    { date: '2026-08-31', price: 95100 },
    { date: '2026-09-30', price: 89600 },
    { date: '2026-10-31', price: 96200 },
    { date: '2026-11-30', price: 103800 },
    { date: '2026-12-29', price: 94200 },
  ];

  const rand = seededRandom(20261229);
  const prices = new Map<string, number>();

  for (let i = 0; i < monthlyAnchors.length - 1; i++) {
    const start = monthlyAnchors[i];
    const end = monthlyAnchors[i + 1];
    const dates: string[] = [];
    let cur = start.date;
    while (cur <= end.date) {
      dates.push(cur);
      cur = addDays(cur, 1);
    }

    const steps = dates.length - 1;
    let wobble = 0;
    for (let k = 0; k < dates.length; k++) {
      const t = k / steps;
      const linear = start.price + (end.price - start.price) * t;
      // Oscilacao diaria suave que zera exatamente nas ancoras
      const envelope = Math.sin(Math.PI * t);
      wobble = wobble * 0.65 + (rand() - 0.5) * 0.036;
      const px = k === 0 ? start.price : k === steps ? end.price : Math.round(linear * (1 + wobble * envelope));
      prices.set(dates[k], px);
    }
  }

  return prices;
}

export function createMockJournalState(): JournalState {
  const accounts: TradingAccount[] = [
    {
      id: 'acc-main',
      name: 'Principal',
      label: 'OKX Main • Colateral & Swing',
      type: 'MAIN',
      exchange: 'OKX',
      initialBtcBalance: 2.4,
      isActive: true,
      lastSyncedAt: '2026-12-29T20:05:00Z',
    },
    {
      id: 'acc-sub1',
      name: 'Subconta 01',
      label: 'OKX Sub 01 • Execução Ativa',
      type: 'SUB',
      exchange: 'OKX',
      initialBtcBalance: 0.6,
      isActive: true,
      lastSyncedAt: '2026-12-29T20:05:00Z',
    },
  ];

  const prices = generateDailyBtcPrices();
  const allDates = Array.from(prices.keys()).sort();

  // Movimentacoes: aportes externos + saque externo + transferencias internas (Principal -> Subconta 01)
  const transfers: Transfer[] = [
    {
      id: 'tx-1',
      date: '2026-04-10',
      timestamp: '2026-04-10T14:20:00Z',
      type: 'DEPOSIT',
      amountBtc: 0.25,
      toAccountId: 'acc-main',
      btcPriceAtTransfer: prices.get('2026-04-10') ?? 93500,
      notes: 'Aporte externo via cold wallet (aumento de colateral BTC).',
    },
    {
      id: 'tx-2',
      date: '2026-06-15',
      timestamp: '2026-06-15T11:05:00Z',
      type: 'INTERNAL_TRANSFER',
      amountBtc: 0.12,
      fromAccountId: 'acc-main',
      toAccountId: 'acc-sub1',
      btcPriceAtTransfer: prices.get('2026-06-15') ?? 97200,
      notes: 'Margem liberada do Swing Long na Principal transferida para Subconta 01.',
    },
    {
      id: 'tx-3',
      date: '2026-08-20',
      timestamp: '2026-08-20T18:40:00Z',
      type: 'WITHDRAWAL',
      amountBtc: 0.15,
      fromAccountId: 'acc-main',
      btcPriceAtTransfer: prices.get('2026-08-20') ?? 98000,
      notes: 'Realização parcial de lucros enviada para autocustódia.',
    },
    {
      id: 'tx-4',
      date: '2026-11-14',
      timestamp: '2026-11-14T13:15:00Z',
      type: 'INTERNAL_TRANSFER',
      amountBtc: 0.15,
      fromAccountId: 'acc-main',
      toAccountId: 'acc-sub1',
      btcPriceAtTransfer: prices.get('2026-11-14') ?? 99800,
      notes: 'Alavancagem de posição vencedora na Principal -> BTC transferido para Subconta 01.',
    },
    {
      id: 'tx-5',
      date: '2026-12-08',
      timestamp: '2026-12-08T09:30:00Z',
      type: 'INTERNAL_TRANSFER',
      amountBtc: 0.2,
      fromAccountId: 'acc-main',
      toAccountId: 'acc-sub1',
      btcPriceAtTransfer: prices.get('2026-12-08') ?? 100500,
      notes: 'Transferência interna de margem da Principal para operar shorts táticos na Subconta 01.',
    },
  ];

  // Posicoes de longo prazo na Principal (para MTM autentico mes a mes):
  // 1) Long historico aberto em 2026-05-12 @ $86,200 (1,000 contratos) e fechado em 2026-07-18 @ $103,500
  const histLongStart = '2026-05-12';
  const histLongClose = '2026-07-18';
  const histLongEntry = 86200;
  const histLongContracts = 1000;

  // 2) Long ATIVO aberto em 2026-10-14 @ $88,400 (1,200 contratos, 3x) -> ainda aberto em 2026-12-29!
  const activeMainStart = '2026-10-14';
  const activeMainEntry = 88400;
  const activeMainContracts = 1200;

  // 3) Short ATIVO na Subconta 01 aberto em 2026-12-26 @ $97,600 (450 contratos, 5x) -> ainda aberto em 2026-12-29!
  const activeSubStart = '2026-12-26';
  const activeSubEntry = 97600;
  const activeSubContracts = 450;

  const trades: Trade[] = [];
  const bills: Bill[] = [];
  const rand = seededRandom(77419);

  // Helper para registrar trade fechado e suas bills de taxa/funding
  let tradeSeq = 1;
  let billSeq = 1;

  const pushTrade = (params: {
    accountId: string;
    side: 'LONG' | 'SHORT';
    contracts: number;
    avgEntryPx: number;
    avgExitPx: number;
    leverage: number;
    openedAt: string;
    closedAt: string;
    tags: string[];
    notes: string;
    initialRiskBtc?: number;
    fundingOverrideBtc?: number;
  }) => {
    const grossPnlBtc = calculateInversePnlBtc(
      params.side,
      params.contracts,
      params.avgEntryPx,
      params.avgExitPx,
      100
    );
    const notionalEntryBtc = (params.contracts * 100) / params.avgEntryPx;
    const notionalExitBtc = (params.contracts * 100) / params.avgExitPx;
    // Mix realista de maker (0.02%) e taker (0.05%) da OKX
    const feeBtc = -(notionalEntryBtc * 0.0002 + notionalExitBtc * 0.0005);
    const fundingBtc =
      params.fundingOverrideBtc !== undefined
        ? params.fundingOverrideBtc
        : params.side === 'SHORT'
        ? +(notionalEntryBtc * 0.00018)
        : -(notionalEntryBtc * 0.00015);
    const netPnlBtc = grossPnlBtc + feeBtc + fundingBtc;
    const closedDate = params.closedAt.slice(0, 10);
    const okxPosId = `OKX-POS-2026-${String(tradeSeq).padStart(4, '0')}`;

    trades.push({
      id: `tr-${tradeSeq++}`,
      accountId: params.accountId,
      okxPosId,
      instId: 'BTC-USD-SWAP',
      side: params.side,
      contracts: params.contracts,
      avgEntryPx: params.avgEntryPx,
      avgExitPx: params.avgExitPx,
      leverage: params.leverage,
      grossPnlBtc,
      feeBtc,
      fundingBtc,
      netPnlBtc,
      exitBtcPrice: params.avgExitPx,
      openedAt: params.openedAt,
      closedAt: params.closedAt,
      closedDate,
      tags: params.tags,
      notes: params.notes,
      initialRiskBtc: params.initialRiskBtc,
      source: 'OKX_API',
    });

    bills.push({
      id: `bill-${billSeq++}`,
      accountId: params.accountId,
      okxBillId: `OKX-BILL-${billSeq}`,
      instId: 'BTC-USD-SWAP',
      type: 'TRADE_FEE',
      amountBtc: feeBtc,
      timestamp: params.closedAt,
      date: closedDate,
      posId: okxPosId,
    });
  };

  // 1) Fechamento do Swing Long de 2 meses na Principal (Mai–Jul) -> mostra MTM -> Realizado sem dupla contagem
  pushTrade({
    accountId: 'acc-main',
    side: 'LONG',
    contracts: histLongContracts,
    avgEntryPx: histLongEntry,
    avgExitPx: prices.get(histLongClose) ?? 102200,
    leverage: 3,
    openedAt: '2026-05-12T10:15:00Z',
    closedAt: '2026-07-18T16:40:00Z',
    tags: ['Swing', 'Breakout'],
    notes:
      'Posição aberta por 67 dias na Principal. Lucro flutuante foi contabilizado via MTM em Maio e Junho; fechamento em Julho realiza o restante sem dupla contagem.',
    initialRiskBtc: 0.045,
    fundingOverrideBtc: -0.0085,
  });

  // 2) Trades curados em DEZEMBRO 2026 para deixar o calendario super rico, realista e
  //    com Alpha positivo em BTC (+~0.168 BTC realizados) enquanto o BTC cai de $103.8k -> $94.2k!
  const decCuratedTrades: Array<{
    date: string;
    accountId: 'acc-main' | 'acc-sub1';
    side: 'LONG' | 'SHORT';
    contracts: number;
    entry: number;
    exit: number;
    lever: number;
    tags: string[];
    notes: string;
    riskBtc: number;
  }> = [
    {
      date: '2026-12-01',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 380,
      entry: 103700,
      exit: 101850,
      lever: 5,
      tags: ['Short Hedge', 'Scalp'],
      notes: 'Rejeição na resistência de $104k; hedge curto para proteger colateral da Principal.',
      riskBtc: 0.004,
    },
    {
      date: '2026-12-02',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 420,
      entry: 102600,
      exit: 100400,
      lever: 5,
      tags: ['Breakout', 'Short Hedge'],
      notes: 'Perda de estrutura H4 com volume vendedor.',
      riskBtc: 0.005,
    },
    {
      date: '2026-12-03',
      accountId: 'acc-sub1',
      side: 'LONG',
      contracts: 300,
      entry: 101200,
      exit: 99850,
      lever: 4,
      tags: ['Scalp'],
      notes: 'Tentativa prematura de fundo local; stop curto respeitado.',
      riskBtc: 0.0045,
    },
    {
      date: '2026-12-05',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 520,
      entry: 101900,
      exit: 98700,
      lever: 5,
      tags: ['Swing', 'Short Hedge'],
      notes: 'Sweep de liquidez acima de $101.8k seguido de queda limpa.',
      riskBtc: 0.006,
    },
    {
      date: '2026-12-08',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 600,
      entry: 100900,
      exit: 98200,
      lever: 5,
      tags: ['Short Hedge'],
      notes: 'Uso da margem transferida internamente da Principal para escalar short tático.',
      riskBtc: 0.007,
    },
    {
      date: '2026-12-09',
      accountId: 'acc-sub1',
      side: 'LONG',
      contracts: 450,
      entry: 97800,
      exit: 99600,
      lever: 4,
      tags: ['Scalp'],
      notes: 'Repique técnico no suporte diário com alvo rápido.',
      riskBtc: 0.005,
    },
    {
      date: '2026-12-10',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 350,
      entry: 98900,
      exit: 100150,
      lever: 5,
      tags: ['Scalp'],
      notes: 'Stopado em short squeeze rápido após CPI.',
      riskBtc: 0.0045,
    },
    {
      date: '2026-12-12',
      accountId: 'acc-main',
      side: 'SHORT',
      contracts: 650,
      entry: 100400,
      exit: 96900,
      lever: 3,
      tags: ['Short Hedge', 'Swing'],
      notes: 'Hedge parcial na Principal travando lucro em BTC durante correção.',
      riskBtc: 0.009,
    },
    {
      date: '2026-12-14',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 580,
      entry: 98500,
      exit: 95400,
      lever: 5,
      tags: ['Breakout'],
      notes: 'Continuação da tendência baixista intradia.',
      riskBtc: 0.0065,
    },
    {
      date: '2026-12-16',
      accountId: 'acc-sub1',
      side: 'LONG',
      contracts: 480,
      entry: 94900,
      exit: 97300,
      lever: 4,
      tags: ['Swing'],
      notes: 'Divergência de CVD no suporte de $95k; realização em 2 parciais.',
      riskBtc: 0.0055,
    },
    {
      date: '2026-12-17',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 400,
      entry: 96800,
      exit: 97700,
      lever: 5,
      tags: ['Scalp'],
      notes: 'Entrada adiantada sem confirmação de candle M15.',
      riskBtc: 0.004,
    },
    {
      date: '2026-12-19',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 620,
      entry: 98100,
      exit: 94600,
      lever: 5,
      tags: ['Short Hedge', 'Breakout'],
      notes: 'Excelente assimetria Inverse: +3.6% de queda gerou +0.023 BTC.',
      riskBtc: 0.007,
    },
    {
      date: '2026-12-21',
      accountId: 'acc-sub1',
      side: 'LONG',
      contracts: 420,
      entry: 94200,
      exit: 95900,
      lever: 4,
      tags: ['Scalp'],
      notes: 'Captura de liquidez de fim de semana.',
      riskBtc: 0.0045,
    },
    {
      date: '2026-12-23',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 540,
      entry: 96700,
      exit: 94100,
      lever: 5,
      tags: ['Short Hedge'],
      notes: 'Proteção pré-feriado com baixa liquidez no book.',
      riskBtc: 0.006,
    },
    {
      date: '2026-12-24',
      accountId: 'acc-sub1',
      side: 'LONG',
      contracts: 320,
      entry: 94600,
      exit: 93800,
      lever: 4,
      tags: ['Scalp'],
      notes: 'Stop técnico na véspera de Natal; encerrado sem insistir.',
      riskBtc: 0.003,
    },
    {
      date: '2026-12-27',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 600,
      entry: 96900,
      exit: 94350,
      lever: 5,
      tags: ['Breakout', 'Short Hedge'],
      notes: 'Rejeição limpa na média de 200 H1.',
      riskBtc: 0.006,
    },
    {
      date: '2026-12-28',
      accountId: 'acc-sub1',
      side: 'LONG',
      contracts: 460,
      entry: 93600,
      exit: 95250,
      lever: 4,
      tags: ['Scalp'],
      notes: 'Reversão à VWAP semanal com bom risco/retorno.',
      riskBtc: 0.004,
    },
    {
      date: '2026-12-29',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 500,
      entry: 95500,
      exit: 94200,
      lever: 5,
      tags: ['Scalp', 'Short Hedge'],
      notes: 'Trade de fechamento do dia garantindo positivo em BTC no mês.',
      riskBtc: 0.0045,
    },
  ];

  // Mais um segundo trade em alguns dias de dezembro para exibir "2 trades" / "3 trades" nos cards
  const decExtraTrades: typeof decCuratedTrades = [
    {
      date: '2026-12-05',
      accountId: 'acc-sub1',
      side: 'LONG',
      contracts: 280,
      entry: 98900,
      exit: 99750,
      lever: 4,
      tags: ['Scalp'],
      notes: 'Scalp rápido de repique após realização do short principal.',
      riskBtc: 0.003,
    },
    {
      date: '2026-12-12',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 340,
      entry: 98400,
      exit: 97100,
      lever: 5,
      tags: ['Scalp'],
      notes: 'Continuação na Subconta 01 acompanhando hedge da Principal.',
      riskBtc: 0.0035,
    },
    {
      date: '2026-12-19',
      accountId: 'acc-sub1',
      side: 'SHORT',
      contracts: 310,
      entry: 96200,
      exit: 95150,
      lever: 5,
      tags: ['Breakout'],
      notes: 'Reentrada após pullback na LTB.',
      riskBtc: 0.0035,
    },
    {
      date: '2026-12-27',
      accountId: 'acc-sub1',
      side: 'LONG',
      contracts: 260,
      entry: 94500,
      exit: 95100,
      lever: 4,
      tags: ['Scalp'],
      notes: 'Captura curta de sobrevenda em M5.',
      riskBtc: 0.0025,
    },
  ];

  for (const t of [...decCuratedTrades, ...decExtraTrades]) {
    const closeHour = 13 + Math.floor(rand() * 8);
    const openHour = Math.max(1, closeHour - (2 + Math.floor(rand() * 6)));
    pushTrade({
      accountId: t.accountId,
      side: t.side,
      contracts: t.contracts,
      avgEntryPx: t.entry,
      avgExitPx: t.exit,
      leverage: t.lever,
      openedAt: `${t.date}T${String(openHour).padStart(2, '0')}:15:00Z`,
      closedAt: `${t.date}T${String(closeHour).padStart(2, '0')}:42:00Z`,
      tags: t.tags,
      notes: t.notes,
      initialRiskBtc: t.riskBtc,
    });
  }

  // 3) Gerar trades realistas de Jan a Nov 2026 (distribuicao variada com meses fortes e 2 meses de drawdown leve em BTC)
  const tagPool = ['Scalp', 'Swing', 'Short Hedge', 'Breakout'];
  const monthlyWinBias: Record<number, number> = {
    1: 0.64,
    2: 0.42, // Fev leve drawdown operacional
    3: 0.68,
    4: 0.62,
    5: 0.66,
    6: 0.58,
    7: 0.65,
    8: 0.44, // Ago drawdown leve
    9: 0.63,
    10: 0.70,
    11: 0.67,
  };

  for (const date of allDates) {
    if (date < '2026-01-02' || date >= '2026-12-01') continue;
    const month = Number(date.slice(5, 7));
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
    // Opera ~3-4 dias por semana na Subconta 01, e ~1-2x por mes na Principal
    const subChance = dow === 0 || dow === 6 ? 0.22 : 0.48;
    const dayPrice = prices.get(date) ?? 90000;

    if (rand() < subChance) {
      const tradesToday = rand() < 0.35 ? 2 : 1;
      for (let k = 0; k < tradesToday; k++) {
        const isWin = rand() < (monthlyWinBias[month] ?? 0.6);
        const side: 'LONG' | 'SHORT' = rand() < 0.52 ? 'LONG' : 'SHORT';
        const contracts = Math.round((220 + rand() * 380) / 10) * 10;
        const movePct = isWin ? 0.014 + rand() * 0.024 : -(0.009 + rand() * 0.015);
        const entry = Math.round(dayPrice * (1 + (rand() - 0.5) * 0.012));
        const exit =
          side === 'LONG'
            ? Math.round(entry * (1 + movePct))
            : Math.round(entry * (1 - movePct));
        const tag = tagPool[Math.floor(rand() * tagPool.length)];
        const riskBtc = Number(((contracts * 100) / entry * 0.012).toFixed(5));

        pushTrade({
          accountId: 'acc-sub1',
          side,
          contracts,
          avgEntryPx: entry,
          avgExitPx: exit,
          leverage: side === 'SHORT' ? 5 : 4,
          openedAt: `${date}T09:10:00Z`,
          closedAt: `${date}T${14 + k * 3}:25:00Z`,
          tags: [tag],
          notes: isWin
            ? `Execução disciplinada (${tag}) seguindo plano de risco na Subconta 01.`
            : `Stop acionado dentro do limite de risco 1R (${tag}).`,
          initialRiskBtc: riskBtc,
        });
      }
    }

    // Eventuais trades taticos/hedge na Principal (~2x por mes)
    if (rand() < 0.065) {
      const isWin = rand() < 0.66;
      const side: 'LONG' | 'SHORT' = rand() < 0.4 ? 'LONG' : 'SHORT';
      const contracts = Math.round((450 + rand() * 400) / 10) * 10;
      const movePct = isWin ? 0.018 + rand() * 0.025 : -(0.011 + rand() * 0.012);
      const entry = Math.round(dayPrice * (1 + (rand() - 0.5) * 0.01));
      const exit =
        side === 'LONG'
          ? Math.round(entry * (1 + movePct))
          : Math.round(entry * (1 - movePct));

      pushTrade({
        accountId: 'acc-main',
        side,
        contracts,
        avgEntryPx: entry,
        avgExitPx: exit,
        leverage: 3,
        openedAt: `${date}T08:00:00Z`,
        closedAt: `${date}T19:15:00Z`,
        tags: [side === 'SHORT' ? 'Short Hedge' : 'Swing'],
        notes:
          side === 'SHORT'
            ? 'Hedge tático sobre colateral BTC na conta Principal.'
            : 'Swing de continuação aproveitando margem ociosa na Principal.',
        initialRiskBtc: Number(((contracts * 100) / entry * 0.015).toFixed(5)),
      });
    }
  }

  // Ordenar trades por data de fechamento desc
  trades.sort((a, b) => b.closedAt.localeCompare(a.closedAt));

  // 4) Construir Daily Snapshots 100% reconciliados por conta para cada dia de 2025-12-31 ate 2026-12-29
  const snapshots: DailySnapshot[] = [];
  const cashByAccount: Record<string, number> = {
    'acc-main': accounts[0].initialBtcBalance,
    'acc-sub1': accounts[1].initialBtcBalance,
  };

  // Indexar trades por accountId + date
  const tradesByAccDate = new Map<string, Trade[]>();
  for (const tr of trades) {
    const key = `${tr.accountId}|${tr.closedDate}`;
    const arr = tradesByAccDate.get(key);
    if (arr) arr.push(tr);
    else tradesByAccDate.set(key, [tr]);
  }

  let activeMainCumFunding = 0;
  let activeSubCumFunding = 0;

  for (const date of allDates) {
    const btcClosePrice = prices.get(date)!;

    for (const acc of accounts) {
      if (date === '2025-12-31') {
        snapshots.push({
          id: `snap-${acc.id}-${date}`,
          accountId: acc.id,
          date,
          btcClosePrice,
          cashBalBtc: cashByAccount[acc.id],
          uplBtc: 0,
          totalEqBtc: cashByAccount[acc.id],
          realizedDeltaBtc: 0,
          fundingDeltaBtc: 0,
          feesDeltaBtc: 0,
        });
        continue;
      }

      // Fluxos de transferencia/aporte/saque da conta nesta data
      let flowBtc = 0;
      for (const tx of transfers) {
        if (tx.date !== date) continue;
        if (tx.toAccountId === acc.id) flowBtc += tx.amountBtc;
        if (tx.fromAccountId === acc.id) flowBtc -= tx.amountBtc;
      }

      // Trades fechados da conta nesta data
      const dayTrades = tradesByAccDate.get(`${acc.id}|${date}`) ?? [];
      const tradesNetBtc = dayTrades.reduce((s, t) => s + t.netPnlBtc, 0);
      const tradesFeesBtc = dayTrades.reduce((s, t) => s + t.feeBtc, 0);
      const tradesFundingBtc = dayTrades.reduce((s, t) => s + t.fundingBtc, 0);

      // Funding recorrente (a cada 8h) das posicoes abertas de longo prazo
      let openPosFundingBtc = 0;
      let uplBtc = 0;

      if (acc.id === 'acc-main') {
        // Posicao historica Mai-Jul (aberta antes do dia de fechamento)
        if (date >= histLongStart && date < histLongClose) {
          uplBtc += calculateInversePnlBtc('LONG', histLongContracts, histLongEntry, btcClosePrice, 100);
          openPosFundingBtc -= 0.00012; // ~0.01% x 3 liquidacoes diarias
        }
        // Posicao atual Out-Dez (ainda aberta em 2026-12-29)
        if (date >= activeMainStart) {
          uplBtc += calculateInversePnlBtc('LONG', activeMainContracts, activeMainEntry, btcClosePrice, 100);
          // Funding em dezembro fica mais neutro/levemente positivo com pullback
          const dailyFunding = date >= '2026-12-05' ? -0.00004 : -0.00014;
          openPosFundingBtc += dailyFunding;
          activeMainCumFunding += dailyFunding;
        }
      }

      if (acc.id === 'acc-sub1') {
        // Short Hedge ativo desde 26/12/2026
        if (date >= activeSubStart) {
          uplBtc += calculateInversePnlBtc('SHORT', activeSubContracts, activeSubEntry, btcClosePrice, 100);
          const dailyFunding = +0.00006; // short recebendo funding
          openPosFundingBtc += dailyFunding;
          activeSubCumFunding += dailyFunding;
        }
      }

      // Registrar bill de funding das posicoes abertas em dezembro (para auditoria limpa)
      if (openPosFundingBtc !== 0 && date >= '2026-12-01') {
        bills.push({
          id: `bill-${billSeq++}`,
          accountId: acc.id,
          okxBillId: `OKX-FUND-${date}-${acc.id}`,
          instId: 'BTC-USD-SWAP',
          type: 'FUNDING',
          amountBtc: openPosFundingBtc,
          timestamp: `${date}T16:00:00Z`,
          date,
        });
      }

      const realizedDeltaBtc = tradesNetBtc + openPosFundingBtc;
      const fundingDeltaBtc = tradesFundingBtc + openPosFundingBtc;
      const feesDeltaBtc = tradesFeesBtc;

      cashByAccount[acc.id] = cashByAccount[acc.id] + realizedDeltaBtc + flowBtc;
      const totalEqBtc = cashByAccount[acc.id] + uplBtc;

      snapshots.push({
        id: `snap-${acc.id}-${date}`,
        accountId: acc.id,
        date,
        btcClosePrice,
        cashBalBtc: cashByAccount[acc.id],
        uplBtc,
        totalEqBtc,
        realizedDeltaBtc,
        fundingDeltaBtc,
        feesDeltaBtc,
      });
    }
  }

  // 5) Posicoes Abertas atuais (em 2026-12-29 @ $94,200)
  const currentBtcMark = prices.get('2026-12-29') ?? 94200;
  const mainOpenUplBtc = calculateInversePnlBtc(
    'LONG',
    activeMainContracts,
    activeMainEntry,
    currentBtcMark,
    100
  );
  const subOpenUplBtc = calculateInversePnlBtc(
    'SHORT',
    activeSubContracts,
    activeSubEntry,
    currentBtcMark,
    100
  );

  const openPositions: OpenPosition[] = [
    {
      id: 'open-main-1',
      accountId: 'acc-main',
      okxPosId: 'OKX-LIVE-MAIN-9012',
      instId: 'BTC-USD-SWAP',
      side: 'LONG',
      contracts: activeMainContracts,
      avgPx: activeMainEntry,
      markPx: currentBtcMark,
      uplBtc: mainOpenUplBtc,
      uplUsd: mainOpenUplBtc * currentBtcMark,
      leverage: 3,
      marginBtc: (activeMainContracts * 100) / (activeMainEntry * 3),
      liqPx: 66850,
      mgnMode: 'cross',
      openedAt: '2026-10-14T15:30:00Z',
      cumFundingBtc: activeMainCumFunding,
      notes: 'Posição macro aberta há 11 semanas; parte do lucro flutuante já financiou transferências internas para Subconta 01.',
    },
    {
      id: 'open-sub-1',
      accountId: 'acc-sub1',
      okxPosId: 'OKX-LIVE-SUB-4418',
      instId: 'BTC-USD-SWAP',
      side: 'SHORT',
      contracts: activeSubContracts,
      avgPx: activeSubEntry,
      markPx: currentBtcMark,
      uplBtc: subOpenUplBtc,
      uplUsd: subOpenUplBtc * currentBtcMark,
      leverage: 5,
      marginBtc: (activeSubContracts * 100) / (activeSubEntry * 5),
      liqPx: 118400,
      mgnMode: 'isolated',
      openedAt: '2026-12-26T11:20:00Z',
      cumFundingBtc: activeSubCumFunding,
      notes: 'Short tático de proteção parcial contra correção abaixo de $95k.',
    },
  ];

  const settings: AppSettings = {
    contractValueUsd: 100,
    defaultMakerFeePct: 0.02,
    defaultTakerFeePct: 0.05,
    monthlyGoalUnit: 'PCT_BTC',
    monthlyGoalTarget: 5.0,
    referenceInitialBtc: 3.0,
    lastSyncAt: '2026-12-29T20:05:00Z',
    syncMode: 'DEMO_MOCK',
  };

  return {
    accounts,
    trades,
    bills,
    openPositions,
    snapshots,
    transfers,
    settings,
  };
}
