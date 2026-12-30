import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Database, Plus } from 'lucide-react';
import type {
  DailySeriesPoint,
  TradingAccount,
  Transfer,
  TransferType,
} from '../types/trading';
import { formatBtc, formatDatePt, formatPrice, formatUsd, MONTH_NAMES_PT } from '../lib/format';

interface TransfersSnapshotsViewProps {
  transfers: Transfer[];
  series: DailySeriesPoint[];
  accounts: TradingAccount[];
  currentBtcPrice: number;
  onAddTransfer: (tx: Omit<Transfer, 'id'>) => void;
}

export const TransfersSnapshotsView: React.FC<TransfersSnapshotsViewProps> = ({
  transfers,
  series,
  accounts,
  currentBtcPrice,
  onAddTransfer,
}) => {
  const [activeTab, setActiveTab] = useState<'transfers' | 'snapshots'>('transfers');
  const [showNewForm, setShowNewForm] = useState(false);

  // New transfer form state
  const [txType, setTxType] = useState<TransferType>('INTERNAL_TRANSFER');
  const [txDate, setTxDate] = useState('2026-12-29');
  const [txAmount, setTxAmount] = useState('0.10');
  const [fromAcc, setFromAcc] = useState(accounts[0]?.id ?? 'acc-main');
  const [toAcc, setToAcc] = useState(accounts[1]?.id ?? accounts[0]?.id ?? 'acc-sub1');
  const [txPrice, setTxPrice] = useState(String(Math.round(currentBtcPrice)));
  const [txNotes, setTxNotes] = useState('');

  // Snapshot month filter
  const [snapMonth, setSnapMonth] = useState('2026-12');

  const accountName = (id?: string) => accounts.find((a) => a.id === id)?.name ?? 'Externo';

  const handleSubmitTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const amountBtc = parseFloat(txAmount);
    const btcPriceAtTransfer = parseFloat(txPrice) || currentBtcPrice;
    if (!Number.isFinite(amountBtc) || amountBtc <= 0) return;

    onAddTransfer({
      date: txDate,
      timestamp: `${txDate}T12:00:00Z`,
      type: txType,
      amountBtc,
      fromAccountId: txType === 'DEPOSIT' ? undefined : fromAcc,
      toAccountId: txType === 'WITHDRAWAL' ? undefined : toAcc,
      btcPriceAtTransfer,
      notes:
        txNotes.trim() ||
        (txType === 'INTERNAL_TRANSFER'
          ? 'Transferência interna de margem entre contas OKX.'
          : txType === 'DEPOSIT'
          ? 'Aporte externo de colateral BTC.'
          : 'Saque externo para autocustódia.'),
    });

    setShowNewForm(false);
    setTxNotes('');
  };

  const filteredSnapshots = useMemo(() => {
    return series
      .filter((p) => p.date.startsWith(snapMonth))
      .slice()
      .reverse();
  }, [series, snapMonth]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#e6edf3]">
            Movimentações &amp; Snapshots Diários
          </h1>
          <p className="text-xs text-[#8b949e]">
            Controle de aportes externos, saques, transferências internas (neutras no Consolidado) e histórico diário de equity.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#1f2633] bg-[#131722] p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('transfers')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              activeTab === 'transfers'
                ? 'bg-[#191f2e] text-[#e6edf3] border border-[#2d3748]'
                : 'text-[#8b949e] hover:text-[#e6edf3] border border-transparent'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Movimentações ({transfers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('snapshots')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              activeTab === 'snapshots'
                ? 'bg-[#191f2e] text-[#e6edf3] border border-[#2d3748]'
                : 'text-[#8b949e] hover:text-[#e6edf3] border border-transparent'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            Snapshots Diários
          </button>
        </div>
      </div>

      {activeTab === 'transfers' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1f2633] bg-[#131722] px-4 py-3">
            <p className="text-xs text-[#8b949e]">
              <strong className="text-[#e6edf3]">Regra Contábil:</strong> movimentações marcadas como{' '}
              <span className="num text-[#3b82f6] font-medium">INTERNAL_TRANSFER</span> entre Principal e Subconta têm impacto{' '}
              <strong className="text-[#e6edf3]">zero</strong> no modo Consolidado, preservando sua rentabilidade real.
            </p>
            <button
              type="button"
              onClick={() => setShowNewForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#f7931a] px-3.5 py-1.5 text-xs font-semibold text-[#0b0e14] hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar Movimentação
            </button>
          </div>

          {showNewForm && (
            <form
              onSubmit={handleSubmitTransfer}
              className="rounded-xl border border-[#2d3748] bg-[#131722] p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] text-[#8b949e] mb-1">Tipo</label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as TransferType)}
                    className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] px-2.5 py-2 text-xs text-[#e6edf3]"
                  >
                    <option value="INTERNAL_TRANSFER">INTERNAL_TRANSFER (Entre Contas)</option>
                    <option value="DEPOSIT">DEPOSIT (Aporte Externo)</option>
                    <option value="WITHDRAWAL">WITHDRAWAL (Saque Externo)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#8b949e] mb-1">Data</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    required
                    className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-2.5 py-2 text-xs text-[#e6edf3]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#8b949e] mb-1">Quantidade (BTC)</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    required
                    className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-2.5 py-2 text-xs text-[#e6edf3]"
                  />
                </div>

                {txType !== 'DEPOSIT' && (
                  <div>
                    <label className="block text-[11px] text-[#8b949e] mb-1">Conta Origem</label>
                    <select
                      value={fromAcc}
                      onChange={(e) => setFromAcc(e.target.value)}
                      className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] px-2.5 py-2 text-xs text-[#e6edf3]"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {txType !== 'WITHDRAWAL' && (
                  <div>
                    <label className="block text-[11px] text-[#8b949e] mb-1">Conta Destino</label>
                    <select
                      value={toAcc}
                      onChange={(e) => setToAcc(e.target.value)}
                      className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] px-2.5 py-2 text-xs text-[#e6edf3]"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr_auto] gap-3 items-end">
                <div>
                  <label className="block text-[11px] text-[#8b949e] mb-1">Preço BTC (USD)</label>
                  <input
                    type="number"
                    value={txPrice}
                    onChange={(e) => setTxPrice(e.target.value)}
                    className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-2.5 py-2 text-xs text-[#e6edf3]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#8b949e] mb-1">Observação</label>
                  <input
                    type="text"
                    value={txNotes}
                    onChange={(e) => setTxNotes(e.target.value)}
                    placeholder="Motivo da transferência / aporte..."
                    className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewForm(false)}
                    className="rounded-lg border border-[#1f2633] px-3 py-2 text-xs text-[#8b949e] hover:text-[#e6edf3] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#00c896] px-4 py-2 text-xs font-semibold text-[#0b0e14] cursor-pointer"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Transfers Table */}
          <section className="rounded-xl border border-[#1f2633] bg-[#131722] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1f2633] bg-[#0e121a] text-[11px] uppercase tracking-wider text-[#8b949e]">
                    <th className="px-4 py-3 font-medium">Data</th>
                    <th className="px-3 py-3 font-medium">Tipo</th>
                    <th className="px-3 py-3 font-medium">Origem → Destino</th>
                    <th className="px-3 py-3 font-medium text-right">Volume BTC</th>
                    <th className="px-3 py-3 font-medium text-right">Preço BTC</th>
                    <th className="px-3 py-3 font-medium text-right">Equivalente USD</th>
                    <th className="px-4 py-3 font-medium">Observações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f2633]">
                  {transfers
                    .slice()
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((tx) => (
                      <tr key={tx.id} className="hover:bg-[#191f2e]/45">
                        <td className="px-4 py-3 num whitespace-nowrap text-[#e6edf3]">
                          {formatDatePt(tx.date)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {tx.type === 'INTERNAL_TRANSFER' ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#3b82f6]/15 px-2 py-0.5 text-[11px] font-semibold text-[#3b82f6]">
                              <ArrowLeftRight className="h-3 w-3" />
                              INTERNAL_TRANSFER
                            </span>
                          ) : tx.type === 'DEPOSIT' ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#00c896]/15 px-2 py-0.5 text-[11px] font-semibold text-[#00c896]">
                              <ArrowDownLeft className="h-3 w-3" />
                              DEPOSIT
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-[#ff4976]/15 px-2 py-0.5 text-[11px] font-semibold text-[#ff4976]">
                              <ArrowUpRight className="h-3 w-3" />
                              WITHDRAWAL
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[#e6edf3]">
                          {accountName(tx.fromAccountId)} → {accountName(tx.toAccountId)}
                        </td>
                        <td className="px-3 py-3 text-right num font-semibold text-[#f7931a]">
                          {formatBtc(tx.amountBtc, { decimals: 4 })}
                        </td>
                        <td className="px-3 py-3 text-right num text-[#8b949e]">
                          {formatPrice(tx.btcPriceAtTransfer)}
                        </td>
                        <td className="px-3 py-3 text-right num text-[#e6edf3]">
                          {formatUsd(tx.amountBtc * tx.btcPriceAtTransfer)}
                        </td>
                        <td className="px-4 py-3 text-[#8b949e] max-w-[300px] truncate" title={tx.notes}>
                          {tx.notes}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#8b949e]">
              Auditoria diária de fechamento BTC, saldo realizado (<code className="num text-[#e6edf3]">cash_bal_btc</code>), flutuante (<code className="num text-[#e6edf3]">upl_btc</code>) e decomposição diária.
            </span>
            <select
              value={snapMonth}
              onChange={(e) => setSnapMonth(e.target.value)}
              className="rounded-lg border border-[#1f2633] bg-[#131722] px-3 py-1.5 text-xs text-[#e6edf3]"
            >
              {MONTH_NAMES_PT.map((name, idx) => {
                const val = `2026-${String(idx + 1).padStart(2, '0')}`;
                return (
                  <option key={val} value={val}>
                    {name} 2026
                  </option>
                );
              })}
            </select>
          </div>

          <section className="rounded-xl border border-[#1f2633] bg-[#131722] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1f2633] bg-[#0e121a] text-[11px] uppercase tracking-wider text-[#8b949e]">
                    <th className="px-4 py-3 font-medium">Data</th>
                    <th className="px-3 py-3 font-medium text-right">BTC Close</th>
                    <th className="px-3 py-3 font-medium text-right">Saldo Real. (BTC)</th>
                    <th className="px-3 py-3 font-medium text-right">UPL (BTC)</th>
                    <th className="px-3 py-3 font-medium text-right">Equity (BTC)</th>
                    <th className="px-3 py-3 font-medium text-right">Equity (USD)</th>
                    <th className="px-3 py-3 font-medium text-right">Realizado (Dia)</th>
                    <th className="px-3 py-3 font-medium text-right">MTM (USD)</th>
                    <th className="px-4 py-3 font-medium text-right">Colateral (USD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f2633]">
                  {filteredSnapshots.map((s) => (
                    <tr key={s.date} className="hover:bg-[#191f2e]/45">
                      <td className="px-4 py-2.5 num text-[#e6edf3]">{formatDatePt(s.date)}</td>
                      <td className="px-3 py-2.5 text-right num text-[#e6edf3]">
                        {formatPrice(s.btcPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-right num text-[#e6edf3]">
                        {formatBtc(s.cashBalBtc, { decimals: 4, showUnit: false })}
                      </td>
                      <td className="px-3 py-2.5 text-right num text-[#3b82f6]">
                        {formatBtc(s.uplBtc, { signed: true, decimals: 4, showUnit: false })}
                      </td>
                      <td className="px-3 py-2.5 text-right num font-semibold text-[#e6edf3]">
                        {formatBtc(s.totalEqBtc, { decimals: 4, showUnit: false })}
                      </td>
                      <td className="px-3 py-2.5 text-right num text-[#e6edf3]">
                        {formatUsd(s.totalEqUsd)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right num ${
                          s.deltaRealizedBtc > 0
                            ? 'text-[#00c896]'
                            : s.deltaRealizedBtc < 0
                            ? 'text-[#ff4976]'
                            : 'text-[#8b949e]'
                        }`}
                      >
                        {s.deltaRealizedBtc !== 0
                          ? formatBtc(s.deltaRealizedBtc, { signed: true, decimals: 4, showUnit: false })
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right num text-[#3b82f6]">
                        {s.mtmUsd !== 0 ? formatUsd(s.mtmUsd, { signed: true }) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right num text-[#f7931a]">
                        {formatUsd(s.collateralUsd, { signed: true })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
