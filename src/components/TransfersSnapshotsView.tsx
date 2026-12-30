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

  const [txType, setTxType] = useState<TransferType>('INTERNAL_TRANSFER');
  const [txDate, setTxDate] = useState('2026-12-30');
  const [txAmount, setTxAmount] = useState('0.10');
  const [fromAcc, setFromAcc] = useState(accounts[0]?.id ?? 'acc-main');
  const [toAcc, setToAcc] = useState(accounts[1]?.id ?? accounts[0]?.id ?? 'acc-sub1');
  const [txPrice, setTxPrice] = useState(String(Math.round(currentBtcPrice)));
  const [txNotes, setTxNotes] = useState('');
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

  const filteredSnapshots = useMemo(
    () => series.filter((p) => p.date.startsWith(snapMonth)).slice().reverse(),
    [series, snapMonth]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            Movimentações &amp; Snapshots Diários
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Aportes externos, saques, transferências internas (neutras no Consolidado) e auditoria diária.
          </p>
        </div>

        <div
          className="inline-flex p-0.5 self-start"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-control)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('transfers')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: activeTab === 'transfers' ? 'var(--bg-elevated)' : 'transparent',
              color: activeTab === 'transfers' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Movimentações ({transfers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('snapshots')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: activeTab === 'snapshots' ? 'var(--bg-elevated)' : 'transparent',
              color: activeTab === 'snapshots' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            <Database className="h-3.5 w-3.5" />
            Snapshots Diários
          </button>
        </div>
      </div>

      {activeTab === 'transfers' ? (
        <div className="space-y-4">
          <div className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="text-xs text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Regra Contábil:</strong> movimentações{' '}
              <span className="num font-medium" style={{ color: 'var(--mtm)' }}>INTERNAL_TRANSFER</span> entre Principal e Subconta têm impacto{' '}
              <strong className="text-[var(--text-primary)]">zero</strong> no Consolidado.
            </p>
            <button
              type="button"
              onClick={() => setShowNewForm((v) => !v)}
              className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar Movimentação
            </button>
          </div>

          {showNewForm && (
            <form onSubmit={handleSubmitTransfer} className="surface-card p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Tipo</label>
                  <select value={txType} onChange={(e) => setTxType(e.target.value as TransferType)} className="input-field w-full px-2.5 py-2 text-xs">
                    <option value="INTERNAL_TRANSFER">INTERNAL_TRANSFER</option>
                    <option value="DEPOSIT">DEPOSIT (Aporte)</option>
                    <option value="WITHDRAWAL">WITHDRAWAL (Saque)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Data</label>
                  <input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} required className="input-field num w-full px-2.5 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Quantidade (BTC)</label>
                  <input type="number" step="0.0001" min="0.0001" value={txAmount} onChange={(e) => setTxAmount(e.target.value)} required className="input-field num w-full px-2.5 py-2 text-xs" />
                </div>
                {txType !== 'DEPOSIT' && (
                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Origem</label>
                    <select value={fromAcc} onChange={(e) => setFromAcc(e.target.value)} className="input-field w-full px-2.5 py-2 text-xs">
                      {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                  </div>
                )}
                {txType !== 'WITHDRAWAL' && (
                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Destino</label>
                    <select value={toAcc} onChange={(e) => setToAcc(e.target.value)} className="input-field w-full px-2.5 py-2 text-xs">
                      {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr_auto] gap-3 items-end">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Preço BTC (USD)</label>
                  <input type="number" value={txPrice} onChange={(e) => setTxPrice(e.target.value)} className="input-field num w-full px-2.5 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Observação</label>
                  <input type="text" value={txNotes} onChange={(e) => setTxNotes(e.target.value)} placeholder="Motivo..." className="input-field w-full px-3 py-2 text-xs" />
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setShowNewForm(false)} className="btn-ghost px-3 py-2 text-xs cursor-pointer">Cancelar</button>
                  <button type="submit" className="btn-primary px-4 py-2 text-xs font-semibold cursor-pointer">Salvar</button>
                </div>
              </div>
            </form>
          )}

          <section className="surface-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                    <th className="px-4 py-3 font-medium">Data</th>
                    <th className="px-3 py-3 font-medium">Tipo</th>
                    <th className="px-3 py-3 font-medium">Origem → Destino</th>
                    <th className="px-3 py-3 font-medium text-right">Volume BTC</th>
                    <th className="px-3 py-3 font-medium text-right">Preço BTC</th>
                    <th className="px-3 py-3 font-medium text-right">Equivalente USD</th>
                    <th className="px-4 py-3 font-medium">Observações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {transfers
                    .slice()
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((tx) => (
                      <tr key={tx.id} className="hover:bg-[var(--bg-elevated)]/45">
                        <td className="px-4 py-3 num whitespace-nowrap text-[var(--text-primary)]">{formatDatePt(tx.date)}</td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {tx.type === 'INTERNAL_TRANSFER' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--mtm)' }}>
                              <ArrowLeftRight className="h-3 w-3" /> INTERNAL_TRANSFER
                            </span>
                          ) : tx.type === 'DEPOSIT' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--profit)' }}>
                              <ArrowDownLeft className="h-3 w-3" /> DEPOSIT
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--loss)' }}>
                              <ArrowUpRight className="h-3 w-3" /> WITHDRAWAL
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[var(--text-primary)]">
                          {accountName(tx.fromAccountId)} → {accountName(tx.toAccountId)}
                        </td>
                        <td className="px-3 py-3 text-right num font-medium" style={{ color: 'var(--collateral)' }}>
                          {formatBtc(tx.amountBtc)}
                        </td>
                        <td className="px-3 py-3 text-right num text-[var(--text-secondary)]">{formatPrice(tx.btcPriceAtTransfer)}</td>
                        <td className="px-3 py-3 text-right num text-[var(--text-primary)]">{formatUsd(tx.amountBtc * tx.btcPriceAtTransfer)}</td>
                        <td className="px-4 py-3 text-[var(--text-secondary)] max-w-[300px] truncate" title={tx.notes}>{tx.notes}</td>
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
            <span className="text-xs text-[var(--text-secondary)]">
              Auditoria diária de fechamento BTC, saldo realizado, UPL e decomposição diária.
            </span>
            <select value={snapMonth} onChange={(e) => setSnapMonth(e.target.value)} className="input-field px-3 py-1.5 text-xs">
              {MONTH_NAMES_PT.map((name, idx) => {
                const val = `2026-${String(idx + 1).padStart(2, '0')}`;
                return <option key={val} value={val}>{name} 2026</option>;
              })}
            </select>
          </div>

          <section className="surface-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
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
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredSnapshots.map((s) => (
                    <tr key={s.date} className="hover:bg-[var(--bg-elevated)]/45">
                      <td className="px-4 py-2.5 num text-[var(--text-primary)]">{formatDatePt(s.date)}</td>
                      <td className="px-3 py-2.5 text-right num text-[var(--text-primary)]">{formatPrice(s.btcPrice)}</td>
                      <td className="px-3 py-2.5 text-right num text-[var(--text-primary)]">{formatBtc(s.cashBalBtc, { showUnit: false })}</td>
                      <td className="px-3 py-2.5 text-right num" style={{ color: 'var(--mtm)' }}>{formatBtc(s.uplBtc, { signed: true, showUnit: false })}</td>
                      <td className="px-3 py-2.5 text-right num font-medium text-[var(--text-primary)]">{formatBtc(s.totalEqBtc, { showUnit: false })}</td>
                      <td className="px-3 py-2.5 text-right num text-[var(--text-primary)]">{formatUsd(s.totalEqUsd)}</td>
                      <td
                        className="px-3 py-2.5 text-right num"
                        style={{
                          color: s.deltaRealizedBtc > 0 ? 'var(--profit)' : s.deltaRealizedBtc < 0 ? 'var(--loss)' : 'var(--text-secondary)',
                        }}
                      >
                        {s.deltaRealizedBtc !== 0 ? formatBtc(s.deltaRealizedBtc, { signed: true, showUnit: false }) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right num" style={{ color: 'var(--mtm)' }}>
                        {s.mtmUsd !== 0 ? formatUsd(s.mtmUsd, { signed: true }) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right num" style={{ color: 'var(--collateral)' }}>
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
