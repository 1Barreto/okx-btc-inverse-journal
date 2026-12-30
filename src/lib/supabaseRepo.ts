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
import { supabase } from './supabase';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase não configurado (.env.local ausente).');
  }
  return supabase;
}

const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Carrega todo o estado do jornal autenticado (filtrado automaticamente pelo RLS via auth.uid()).
 * Se for o primeiro login do usuario, garante a criacao da linha padrao em `settings` e conta Principal.
 */
export async function fetchJournalStateFromSupabase(userId: string): Promise<JournalState> {
  const sb = requireClient();

  const [
    accountsRes,
    tradesRes,
    billsRes,
    openPosRes,
    snapshotsRes,
    transfersRes,
    settingsRes,
  ] = await Promise.all([
    sb.from('accounts').select('*').order('created_at', { ascending: true }),
    sb.from('trades').select('*').order('closed_at', { ascending: false }),
    sb.from('bills').select('*').order('timestamp', { ascending: false }),
    sb.from('open_positions').select('*').order('opened_at', { ascending: false }),
    sb.from('daily_snapshots').select('*').order('date', { ascending: true }),
    sb.from('transfers').select('*').order('date', { ascending: false }),
    sb.from('settings').select('*').maybeSingle(),
  ]);

  const firstError =
    accountsRes.error ||
    tradesRes.error ||
    billsRes.error ||
    openPosRes.error ||
    snapshotsRes.error ||
    transfersRes.error ||
    settingsRes.error;

  if (firstError) {
    throw new Error(`Erro ao carregar dados do Supabase: ${firstError.message}`);
  }

  let settingsRow = settingsRes.data;
  if (!settingsRow) {
    const inserted = await sb
      .from('settings')
      .insert({
        user_id: userId,
        contract_value_usd: 100,
        default_maker_fee_pct: 0.02,
        default_taker_fee_pct: 0.05,
        monthly_goal_unit: 'PCT_BTC',
        monthly_goal_target: 5.0,
        reference_initial_btc: 1.0,
      })
      .select('*')
      .single();
    if (!inserted.error) {
      settingsRow = inserted.data;
    }
  }

  let accountRows = accountsRes.data ?? [];
  if (accountRows.length === 0) {
    const insertedAcc = await sb
      .from('accounts')
      .insert({
        user_id: userId,
        okx_account_key: 'main',
        name: 'Principal',
        label: 'OKX Main • Colateral & Swing',
        type: 'MAIN',
        exchange: 'OKX',
        initial_btc_balance: 0,
        is_active: true,
      })
      .select('*');
    if (!insertedAcc.error && insertedAcc.data) {
      accountRows = insertedAcc.data;
    }
  }

  const accounts: TradingAccount[] = accountRows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    label: String(r.label ?? ''),
    type: r.type === 'SUB' ? 'SUB' : 'MAIN',
    exchange: 'OKX',
    initialBtcBalance: num(r.initial_btc_balance),
    isActive: Boolean(r.is_active),
    lastSyncedAt: r.last_synced_at ? String(r.last_synced_at) : undefined,
  }));

  const trades: Trade[] = (tradesRes.data ?? []).map((r) => ({
    id: String(r.id),
    accountId: String(r.account_id),
    okxPosId: r.okx_pos_id ? String(r.okx_pos_id) : undefined,
    instId: String(r.inst_id),
    side: r.side === 'SHORT' ? 'SHORT' : 'LONG',
    contracts: num(r.contracts),
    avgEntryPx: num(r.avg_entry_px),
    avgExitPx: num(r.avg_exit_px),
    leverage: num(r.leverage, 1),
    grossPnlBtc: num(r.gross_pnl_btc),
    feeBtc: num(r.fee_btc),
    fundingBtc: num(r.funding_btc),
    netPnlBtc: num(r.net_pnl_btc),
    exitBtcPrice: num(r.exit_btc_price),
    openedAt: String(r.opened_at),
    closedAt: String(r.closed_at),
    closedDate: String(r.closed_date),
    tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
    notes: String(r.notes ?? ''),
    initialRiskBtc:
      r.initial_risk_btc !== null && r.initial_risk_btc !== undefined
        ? num(r.initial_risk_btc)
        : undefined,
    source:
      r.source === 'CSV_IMPORT' || r.source === 'MANUAL' ? r.source : 'OKX_API',
  }));

  const bills: Bill[] = (billsRes.data ?? []).map((r) => ({
    id: String(r.id),
    accountId: String(r.account_id),
    okxBillId: r.okx_bill_id ? String(r.okx_bill_id) : undefined,
    instId: String(r.inst_id),
    type:
      r.type === 'TRADE_FEE' || r.type === 'LIQUIDATION_FEE'
        ? r.type
        : 'FUNDING',
    amountBtc: num(r.amount_btc),
    timestamp: String(r.timestamp),
    date: String(r.date),
    posId: r.pos_id ? String(r.pos_id) : undefined,
  }));

  const openPositions: OpenPosition[] = (openPosRes.data ?? []).map((r) => ({
    id: String(r.id),
    accountId: String(r.account_id),
    okxPosId: String(r.okx_pos_id),
    instId: String(r.inst_id),
    side: r.side === 'SHORT' ? 'SHORT' : 'LONG',
    contracts: num(r.contracts),
    avgPx: num(r.avg_px),
    markPx: num(r.mark_px),
    uplBtc: num(r.upl_btc),
    uplUsd: num(r.upl_usd),
    leverage: num(r.leverage, 1),
    marginBtc: num(r.margin_btc),
    liqPx: num(r.liq_px),
    mgnMode: r.mgn_mode === 'isolated' ? 'isolated' : 'cross',
    openedAt: String(r.opened_at),
    cumFundingBtc: num(r.cum_funding_btc),
    notes: r.notes ? String(r.notes) : undefined,
  }));

  const snapshots: DailySnapshot[] = (snapshotsRes.data ?? []).map((r) => ({
    id: String(r.id),
    accountId: String(r.account_id),
    date: String(r.date),
    btcClosePrice: num(r.btc_close_price),
    cashBalBtc: num(r.cash_bal_btc),
    uplBtc: num(r.upl_btc),
    totalEqBtc: num(r.total_eq_btc),
    realizedDeltaBtc: num(r.realized_delta_btc),
    fundingDeltaBtc: num(r.funding_delta_btc),
    feesDeltaBtc: num(r.fees_delta_btc),
  }));

  const transfers: Transfer[] = (transfersRes.data ?? []).map((r) => ({
    id: String(r.id),
    date: String(r.date),
    timestamp: String(r.timestamp),
    type:
      r.type === 'DEPOSIT' || r.type === 'WITHDRAWAL'
        ? r.type
        : 'INTERNAL_TRANSFER',
    amountBtc: num(r.amount_btc),
    fromAccountId: r.from_account_id ? String(r.from_account_id) : undefined,
    toAccountId: r.to_account_id ? String(r.to_account_id) : undefined,
    btcPriceAtTransfer: num(r.btc_price_at_transfer),
    notes: String(r.notes ?? ''),
  }));

  const settings: AppSettings = {
    contractValueUsd: num(settingsRow?.contract_value_usd, 100),
    defaultMakerFeePct: num(settingsRow?.default_maker_fee_pct, 0.02),
    defaultTakerFeePct: num(settingsRow?.default_taker_fee_pct, 0.05),
    monthlyGoalUnit:
      settingsRow?.monthly_goal_unit === 'BTC' || settingsRow?.monthly_goal_unit === 'USD'
        ? settingsRow.monthly_goal_unit
        : 'PCT_BTC',
    monthlyGoalTarget: num(settingsRow?.monthly_goal_target, 5.0),
    referenceInitialBtc: num(settingsRow?.reference_initial_btc, 1.0),
    lastSyncAt: settingsRow?.last_sync_at
      ? String(settingsRow.last_sync_at)
      : new Date().toISOString(),
    syncMode: 'SUPABASE_LIVE',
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

export async function updateTradeMetaInSupabase(
  tradeId: string,
  patch: Partial<Pick<Trade, 'tags' | 'notes' | 'initialRiskBtc'>>
): Promise<void> {
  const sb = requireClient();
  const payload: Record<string, unknown> = {};
  if (patch.tags !== undefined) payload.tags = patch.tags;
  if (patch.notes !== undefined) payload.notes = patch.notes;
  if ('initialRiskBtc' in patch) payload.initial_risk_btc = patch.initialRiskBtc ?? null;

  const { error } = await sb.from('trades').update(payload).eq('id', tradeId);
  if (error) throw new Error(error.message);
}

export async function insertManualTradeInSupabase(
  userId: string,
  trade: Omit<Trade, 'id'>
): Promise<Trade> {
  const sb = requireClient();
  const { data, error } = await sb
    .from('trades')
    .insert({
      user_id: userId,
      account_id: trade.accountId,
      okx_pos_id: trade.okxPosId ?? null,
      inst_id: trade.instId,
      side: trade.side,
      contracts: trade.contracts,
      avg_entry_px: trade.avgEntryPx,
      avg_exit_px: trade.avgExitPx,
      leverage: trade.leverage,
      gross_pnl_btc: trade.grossPnlBtc,
      fee_btc: trade.feeBtc,
      funding_btc: trade.fundingBtc,
      net_pnl_btc: trade.netPnlBtc,
      exit_btc_price: trade.exitBtcPrice,
      opened_at: trade.openedAt,
      closed_at: trade.closedAt,
      closed_date: trade.closedDate,
      tags: trade.tags,
      notes: trade.notes,
      initial_risk_btc: trade.initialRiskBtc ?? null,
      source: trade.source,
    })
    .select('id')
    .single();

  if (error) throw new Error(error.message);
  return { ...trade, id: String(data.id) };
}

export async function upsertSnapshotsInSupabase(
  userId: string,
  snapshots: DailySnapshot[]
): Promise<void> {
  if (snapshots.length === 0) return;
  const sb = requireClient();
  const rows = snapshots.map((s) => ({
    user_id: userId,
    account_id: s.accountId,
    date: s.date,
    btc_close_price: s.btcClosePrice,
    cash_bal_btc: s.cashBalBtc,
    upl_btc: s.uplBtc,
    total_eq_btc: s.totalEqBtc,
    realized_delta_btc: s.realizedDeltaBtc,
    funding_delta_btc: s.fundingDeltaBtc,
    fees_delta_btc: s.feesDeltaBtc,
  }));

  // Upsert em lotes de 200 linhas por conta+data
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const { error } = await sb
      .from('daily_snapshots')
      .upsert(chunk, { onConflict: 'account_id,date' });
    if (error) throw new Error(error.message);
  }
}

export async function insertTransferInSupabase(
  userId: string,
  tx: Omit<Transfer, 'id'>
): Promise<Transfer> {
  const sb = requireClient();
  const { data, error } = await sb
    .from('transfers')
    .insert({
      user_id: userId,
      date: tx.date,
      timestamp: tx.timestamp,
      type: tx.type,
      amount_btc: tx.amountBtc,
      from_account_id: tx.fromAccountId ?? null,
      to_account_id: tx.toAccountId ?? null,
      btc_price_at_transfer: tx.btcPriceAtTransfer,
      notes: tx.notes,
    })
    .select('id')
    .single();

  if (error) throw new Error(error.message);
  return { ...tx, id: String(data.id) };
}

export async function insertAccountInSupabase(
  userId: string,
  acc: Omit<TradingAccount, 'id'>
): Promise<TradingAccount> {
  const sb = requireClient();
  const slug = acc.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const { data, error } = await sb
    .from('accounts')
    .insert({
      user_id: userId,
      okx_account_key: `${slug || 'sub'}_${Date.now().toString(36)}`,
      name: acc.name,
      label: acc.label,
      type: acc.type,
      exchange: acc.exchange,
      initial_btc_balance: acc.initialBtcBalance,
      is_active: acc.isActive,
    })
    .select('id')
    .single();

  if (error) throw new Error(error.message);
  return { ...acc, id: String(data.id) };
}

export async function updateSettingsInSupabase(
  userId: string,
  patch: Partial<AppSettings>
): Promise<void> {
  const sb = requireClient();
  const payload: Record<string, unknown> = { user_id: userId };
  if (patch.contractValueUsd !== undefined) payload.contract_value_usd = patch.contractValueUsd;
  if (patch.defaultMakerFeePct !== undefined) payload.default_maker_fee_pct = patch.defaultMakerFeePct;
  if (patch.defaultTakerFeePct !== undefined) payload.default_taker_fee_pct = patch.defaultTakerFeePct;
  if (patch.monthlyGoalUnit !== undefined) payload.monthly_goal_unit = patch.monthlyGoalUnit;
  if (patch.monthlyGoalTarget !== undefined) payload.monthly_goal_target = patch.monthlyGoalTarget;
  if (patch.referenceInitialBtc !== undefined) payload.reference_initial_btc = patch.referenceInitialBtc;
  if (patch.lastSyncAt !== undefined) payload.last_sync_at = patch.lastSyncAt;

  const { error } = await sb
    .from('settings')
    .upsert(payload, { onConflict: 'user_id' });
  if (error) throw new Error(error.message);
}

export async function importCsvTradesToSupabase(
  userId: string,
  trades: Trade[]
): Promise<number> {
  if (trades.length === 0) return 0;
  const sb = requireClient();
  const rows = trades.map((t) => ({
    user_id: userId,
    account_id: t.accountId,
    okx_pos_id: t.okxPosId ?? null,
    inst_id: t.instId,
    side: t.side,
    contracts: t.contracts,
    avg_entry_px: t.avgEntryPx,
    avg_exit_px: t.avgExitPx,
    leverage: t.leverage,
    gross_pnl_btc: t.grossPnlBtc,
    fee_btc: t.feeBtc,
    funding_btc: t.fundingBtc,
    net_pnl_btc: t.netPnlBtc,
    exit_btc_price: t.exitBtcPrice,
    opened_at: t.openedAt,
    closed_at: t.closedAt,
    closed_date: t.closedDate,
    tags: t.tags,
    notes: t.notes,
    initial_risk_btc: t.initialRiskBtc ?? null,
    source: t.source,
  }));

  const { data, error } = await sb
    .from('trades')
    .upsert(rows, { onConflict: 'account_id,okx_pos_id', ignoreDuplicates: true })
    .select('id');

  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

/**
 * Opcional (para testar persistencia em nuvem na Fase 2 antes de conectar a OKX na Fase 3):
 * Popula o banco Supabase do usuario com os dados demo ou limpa tudo antes da sincronizacao real.
 */
export async function clearAllUserDataInSupabase(): Promise<void> {
  const sb = requireClient();
  // Deletar accounts cascateia trades, bills, open_positions, daily_snapshots; limpar transfers tambem
  const { error: txErr } = await sb.from('transfers').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (txErr) throw new Error(txErr.message);
  const { error: accErr } = await sb.from('accounts').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (accErr) throw new Error(accErr.message);
}

export async function seedStateToSupabase(userId: string, state: JournalState): Promise<JournalState> {
  const sb = requireClient();
  await clearAllUserDataInSupabase();

  const accIdMap = new Map<string, string>();
  for (const acc of state.accounts) {
    const key = acc.type === 'MAIN' ? 'main' : acc.id.replace('acc-', '');
    const { data, error } = await sb
      .from('accounts')
      .insert({
        user_id: userId,
        okx_account_key: key,
        name: acc.name,
        label: acc.label,
        type: acc.type,
        exchange: acc.exchange,
        initial_btc_balance: acc.initialBtcBalance,
        is_active: acc.isActive,
        last_synced_at: acc.lastSyncedAt ?? null,
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    accIdMap.set(acc.id, String(data.id));
  }

  // Trades em lotes
  const tradeRows = state.trades.map((t) => ({
    user_id: userId,
    account_id: accIdMap.get(t.accountId)!,
    okx_pos_id: t.okxPosId ?? null,
    inst_id: t.instId,
    side: t.side,
    contracts: t.contracts,
    avg_entry_px: t.avgEntryPx,
    avg_exit_px: t.avgExitPx,
    leverage: t.leverage,
    gross_pnl_btc: t.grossPnlBtc,
    fee_btc: t.feeBtc,
    funding_btc: t.fundingBtc,
    net_pnl_btc: t.netPnlBtc,
    exit_btc_price: t.exitBtcPrice,
    opened_at: t.openedAt,
    closed_at: t.closedAt,
    closed_date: t.closedDate,
    tags: t.tags,
    notes: t.notes,
    initial_risk_btc: t.initialRiskBtc ?? null,
    source: t.source,
  }));
  for (let i = 0; i < tradeRows.length; i += 150) {
    const { error } = await sb.from('trades').insert(tradeRows.slice(i, i + 150));
    if (error) throw new Error(error.message);
  }

  // Open positions
  if (state.openPositions.length > 0) {
    const posRows = state.openPositions.map((p) => ({
      user_id: userId,
      account_id: accIdMap.get(p.accountId)!,
      okx_pos_id: p.okxPosId ?? p.id,
      inst_id: p.instId,
      side: p.side,
      contracts: p.contracts,
      avg_px: p.avgPx,
      mark_px: p.markPx,
      upl_btc: p.uplBtc,
      upl_usd: p.uplUsd,
      leverage: p.leverage,
      margin_btc: p.marginBtc,
      liq_px: p.liqPx,
      mgn_mode: p.mgnMode,
      opened_at: p.openedAt,
      cum_funding_btc: p.cumFundingBtc,
      notes: p.notes ?? '',
    }));
    const { error } = await sb.from('open_positions').insert(posRows);
    if (error) throw new Error(error.message);
  }

  // Transfers
  if (state.transfers.length > 0) {
    const txRows = state.transfers.map((tx) => ({
      user_id: userId,
      date: tx.date,
      timestamp: tx.timestamp,
      type: tx.type,
      amount_btc: tx.amountBtc,
      from_account_id: tx.fromAccountId ? accIdMap.get(tx.fromAccountId) ?? null : null,
      to_account_id: tx.toAccountId ? accIdMap.get(tx.toAccountId) ?? null : null,
      btc_price_at_transfer: tx.btcPriceAtTransfer,
      notes: tx.notes,
    }));
    const { error } = await sb.from('transfers').insert(txRows);
    if (error) throw new Error(error.message);
  }

  // Snapshots em lotes
  const mappedSnaps: DailySnapshot[] = state.snapshots.map((s) => ({
    ...s,
    accountId: accIdMap.get(s.accountId)!,
  }));
  await upsertSnapshotsInSupabase(userId, mappedSnaps);

  await updateSettingsInSupabase(userId, state.settings);
  return fetchJournalStateFromSupabase(userId);
}
