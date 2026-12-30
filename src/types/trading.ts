export type AccountType = 'MAIN' | 'SUB';

export interface TradingAccount {
  id: string;
  name: string;
  label: string;
  type: AccountType;
  exchange: 'OKX';
  initialBtcBalance: number;
  isActive: boolean;
  lastSyncedAt?: string;
}

export type TradeSide = 'LONG' | 'SHORT';
export type TradeSource = 'OKX_API' | 'CSV_IMPORT' | 'MANUAL';

export interface Trade {
  id: string;
  accountId: string;
  okxPosId?: string;
  instId: string; // e.g. 'BTC-USD-SWAP'
  side: TradeSide;
  contracts: number; // 1 contract = $100 notional in BTC-USD-SWAP
  avgEntryPx: number;
  avgExitPx: number;
  leverage: number;
  grossPnlBtc: number;
  feeBtc: number; // negative for paid fee, positive for rebate
  fundingBtc: number; // negative for paid funding, positive for received
  netPnlBtc: number; // grossPnlBtc + feeBtc + fundingBtc
  exitBtcPrice: number;
  openedAt: string; // ISO string
  closedAt: string; // ISO string
  closedDate: string; // YYYY-MM-DD (UTC)
  tags: string[];
  notes: string;
  initialRiskBtc?: number; // 1R in BTC for R-multiple tracking
  source: TradeSource;
}

export type BillType = 'FUNDING' | 'TRADE_FEE' | 'LIQUIDATION_FEE';

export interface Bill {
  id: string;
  accountId: string;
  okxBillId?: string;
  instId: string;
  type: BillType;
  amountBtc: number; // signed: negative = paid, positive = received
  timestamp: string; // ISO string (funding settles 00:00, 08:00, 16:00 UTC)
  date: string; // YYYY-MM-DD
  posId?: string;
}

export interface OpenPosition {
  id: string;
  accountId: string;
  okxPosId?: string;
  instId: string;
  side: TradeSide;
  contracts: number;
  avgPx: number;
  markPx: number;
  uplBtc: number;
  uplUsd: number;
  leverage: number;
  marginBtc: number;
  liqPx: number;
  mgnMode: 'cross' | 'isolated';
  openedAt: string;
  cumFundingBtc: number;
  notes?: string;
}

export type TransferType = 'DEPOSIT' | 'WITHDRAWAL' | 'INTERNAL_TRANSFER';

export interface Transfer {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO string
  type: TransferType;
  amountBtc: number; // always positive magnitude
  fromAccountId?: string; // set for WITHDRAWAL and INTERNAL_TRANSFER
  toAccountId?: string; // set for DEPOSIT and INTERNAL_TRANSFER
  btcPriceAtTransfer: number;
  notes: string;
}

export interface DailySnapshot {
  id: string;
  accountId: string;
  date: string; // YYYY-MM-DD
  btcClosePrice: number;
  cashBalBtc: number; // realized wallet balance in BTC
  uplBtc: number; // floating unrealized PnL in BTC
  totalEqBtc: number; // cashBalBtc + uplBtc
  realizedDeltaBtc: number; // trades + fees + funding settled on this date
  fundingDeltaBtc: number; // funding component settled on this date
  feesDeltaBtc: number; // trading fees component settled on this date
}

export type GoalUnit = 'PCT_BTC' | 'BTC' | 'USD';

export interface AppSettings {
  contractValueUsd: number; // Default 100 for BTC-USD-SWAP
  defaultMakerFeePct: number; // Default 0.02 (% for manual entries only)
  defaultTakerFeePct: number; // Default 0.05 (% for manual entries only)
  monthlyGoalUnit: GoalUnit;
  monthlyGoalTarget: number;
  referenceInitialBtc: number; // Consolidated Eq_BTC0 reference
  lastSyncAt: string;
  syncMode: 'DEMO_MOCK' | 'SUPABASE_LIVE';
}

export type CalendarDisplayMode = 'BTC_TRADES' | 'USD_TRADES' | 'USD_EQUITY';

export type NavSection =
  | 'calendar'
  | 'analytics'
  | 'trades'
  | 'transfers'
  | 'settings';

export type AccountFilter = 'ALL' | string;

export interface ThreeLayerDecomposition {
  startDate: string;
  endDate: string;
  eqBtc0: number;
  eqBtc1: number;
  eqUsd0: number;
  eqUsd1: number;
  p0: number;
  p1: number;
  btcPriceChangePct: number;
  uplBtc0: number;
  uplBtc1: number;
  deltaRealizedBtc: number;
  deltaUplBtc: number;
  totalBtcDelta: number; // deltaRealizedBtc + deltaUplBtc
  netExternalFlowBtc: number;
  netExternalFlowUsd: number;

  // 3-layer USD decomposition:
  collateralUsd: number; // Eq_BTC0 * (P1 - P0) (flow-adjusted)
  realizedUsd: number; // deltaRealizedBtc * P1
  mtmUsd: number; // deltaUplBtc * P1
  totalPatrimonialUsd: number; // collateralUsd + realizedUsd + mtmUsd

  // Returns (%)
  realizedBtcPct: number; // (deltaRealizedBtc / Eq_BTC0) * 100
  totalMtmBtcPct: number; // ((deltaRealizedBtc + deltaUplBtc) / Eq_BTC0) * 100
  usdReturnPct: number; // Time-weighted or flow-adjusted % on equity
}

export interface DailySeriesPoint {
  date: string;
  btcPrice: number;
  prevBtcPrice: number;
  cashBalBtc: number;
  uplBtc: number;
  totalEqBtc: number;
  totalEqUsd: number;
  deltaRealizedBtc: number;
  deltaUplBtc: number;
  fundingDeltaBtc: number;
  feesDeltaBtc: number;
  externalFlowBtc: number;
  collateralUsd: number;
  realizedUsd: number;
  mtmUsd: number;
  totalPatrimonialUsd: number;
  dailyUsdReturn: number; // decimal e.g. 0.012
  dailyBtcReturn: number; // decimal
  buyHoldBtc: number;
  buyHoldUsd: number;
  tradeCount: number;
  tradesRealizedBtc: number;
  tradesRealizedUsd: number;
}

export interface QuickStats {
  dailyAvgBtc: number;
  dailyAvgUsd: number;
  highestProfitBtc: number;
  highestProfitUsd: number;
  highestProfitDate?: string;
  highestLossBtc: number;
  highestLossUsd: number;
  highestLossDate?: string;
  tradingDays: number;
  winningDays: number;
  dailyWinRatePct: number;
  totalTrades: number;
  winningTrades: number;
  tradeWinRatePct: number;
  netFundingBtc: number;
  netFundingUsd: number;
  totalFeesBtc: number;
  profitFactor: number | null;
  avgRMultiple: number | null;
}

export interface JournalState {
  accounts: TradingAccount[];
  trades: Trade[];
  bills: Bill[];
  openPositions: OpenPosition[];
  snapshots: DailySnapshot[];
  transfers: Transfer[];
  settings: AppSettings;
}
