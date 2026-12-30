import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { AppSettings, Trade, TradeSide, TradingAccount } from '../types/trading';
import { calculateInversePnlBtc, estimateManualFeeBtc } from '../lib/accounting';
import { formatBtc, formatUsd } from '../lib/format';

interface ManualTradeModalProps {
  accounts: TradingAccount[];
  settings: AppSettings;
  defaultDate?: string;
  defaultBtcPrice: number;
  onClose: () => void;
  onAddTrade: (trade: Omit<Trade, 'id'>) => void;
}

const TAG_OPTIONS = ['Short Hedge', 'Swing', 'Scalp', 'Breakout', 'Reversão'];

export const ManualTradeModal: React.FC<ManualTradeModalProps> = ({
  accounts,
  settings,
  defaultDate,
  defaultBtcPrice,
  onClose,
  onAddTrade,
}) => {
  const [accountId, setAccountId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? 'acc-main');
  const [side, setSide] = useState<TradeSide>('SHORT');
  const [closedDate, setClosedDate] = useState(defaultDate || '2026-12-30');
  const [contracts, setContracts] = useState('10');
  const [avgEntryPx, setAvgEntryPx] = useState(String(Math.round(defaultBtcPrice)));
  const [avgExitPx, setAvgExitPx] = useState(String(Math.round(defaultBtcPrice * 0.985)));
  const [leverage, setLeverage] = useState('3');
  const [feeTier, setFeeTier] = useState<'TAKER' | 'MAKER' | 'CUSTOM'>('TAKER');
  const [customFeeBtc, setCustomFeeBtc] = useState('0');
  const [fundingBtc, setFundingBtc] = useState('0');
  const [initialRiskBtc, setInitialRiskBtc] = useState('0.0005');
  const [selectedTags, setSelectedTags] = useState<string[]>(['Short Hedge']);
  const [notes, setNotes] = useState('');

  const preview = useMemo(() => {
    const cts = Math.max(0, parseFloat(contracts) || 0);
    const entry = Math.max(0, parseFloat(avgEntryPx) || 0);
    const exit = Math.max(0, parseFloat(avgExitPx) || 0);
    const grossBtc = calculateInversePnlBtc(side, cts, entry, exit, settings.contractValueUsd);
    const feeRate = feeTier === 'MAKER' ? settings.defaultMakerFeePct : settings.defaultTakerFeePct;
    const feeBtc =
      feeTier === 'CUSTOM'
        ? -Math.abs(parseFloat(customFeeBtc) || 0)
        : estimateManualFeeBtc(cts, entry, exit, feeRate, settings.contractValueUsd);
    const funding = parseFloat(fundingBtc) || 0;
    const netBtc = grossBtc + feeBtc + funding;
    return {
      grossBtc,
      feeBtc,
      funding,
      netBtc,
      netUsd: netBtc * (exit || defaultBtcPrice),
      notionalUsd: cts * settings.contractValueUsd,
    };
  }, [contracts, avgEntryPx, avgExitPx, side, feeTier, customFeeBtc, fundingBtc, settings, defaultBtcPrice]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cts = parseFloat(contracts);
    const entry = parseFloat(avgEntryPx);
    const exit = parseFloat(avgExitPx);
    const lev = Math.max(1, parseFloat(leverage) || 1);
    if (!cts || !entry || !exit) return;

    const risk = parseFloat(initialRiskBtc);
    onAddTrade({
      accountId,
      instId: 'BTC-USD-SWAP',
      side,
      contracts: cts,
      avgEntryPx: entry,
      avgExitPx: exit,
      leverage: lev,
      grossPnlBtc: preview.grossBtc,
      feeBtc: preview.feeBtc,
      fundingBtc: preview.funding,
      netPnlBtc: preview.netBtc,
      exitBtcPrice: exit,
      openedAt: `${closedDate}T10:00:00Z`,
      closedAt: `${closedDate}T16:30:00Z`,
      closedDate,
      tags: selectedTags,
      notes: notes.trim() || 'Trade registrado manualmente.',
      initialRiskBtc: Number.isFinite(risk) && risk > 0 ? risk : undefined,
      source: 'MANUAL',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl surface-card overflow-hidden shadow-2xl"
        style={{ borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4"
          style={{ backgroundColor: 'var(--bg-surface-2)' }}
        >
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Registrar Trade Manual</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              BTC-USD-SWAP · ${settings.contractValueUsd} por contrato
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Conta</label>
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="input-field w-full px-3 py-2 text-xs">
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Direção</label>
              <div className="grid grid-cols-2 gap-1 p-1 input-field">
                {(['LONG', 'SHORT'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSide(s)}
                    className="py-1 text-xs font-semibold cursor-pointer"
                    style={{
                      borderRadius: 'calc(var(--radius-control) - 2px)',
                      backgroundColor: side === s ? (s === 'LONG' ? 'var(--profit-soft)' : 'var(--loss-soft)') : 'transparent',
                      color: side === s ? (s === 'LONG' ? 'var(--profit)' : 'var(--loss)') : 'var(--text-secondary)',
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Data</label>
              <input type="date" value={closedDate} onChange={(e) => setClosedDate(e.target.value)} required className="input-field num w-full px-3 py-2 text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Contratos</label>
              <input type="number" min="0.1" step="0.1" value={contracts} onChange={(e) => setContracts(e.target.value)} required className="input-field num w-full px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Entrada (USD)</label>
              <input type="number" min="1" step="0.5" value={avgEntryPx} onChange={(e) => setAvgEntryPx(e.target.value)} required className="input-field num w-full px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Saída (USD)</label>
              <input type="number" min="1" step="0.5" value={avgExitPx} onChange={(e) => setAvgExitPx(e.target.value)} required className="input-field num w-full px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Alavancagem</label>
              <input type="number" min="1" max="125" value={leverage} onChange={(e) => setLeverage(e.target.value)} className="input-field num w-full px-3 py-2 text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Taxa</label>
              <select value={feeTier} onChange={(e) => setFeeTier(e.target.value as 'TAKER' | 'MAKER' | 'CUSTOM')} className="input-field w-full px-3 py-2 text-xs">
                <option value="TAKER">Taker ({settings.defaultTakerFeePct}%)</option>
                <option value="MAKER">Maker ({settings.defaultMakerFeePct}%)</option>
                <option value="CUSTOM">Informar em BTC</option>
              </select>
            </div>
            {feeTier === 'CUSTOM' ? (
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Taxa Paga (BTC)</label>
                <input type="number" step="0.000001" value={customFeeBtc} onChange={(e) => setCustomFeeBtc(e.target.value)} className="input-field num w-full px-3 py-2 text-xs" />
              </div>
            ) : (
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Funding (BTC)</label>
                <input type="number" step="0.000001" value={fundingBtc} onChange={(e) => setFundingBtc(e.target.value)} className="input-field num w-full px-3 py-2 text-xs" />
              </div>
            )}
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Risco 1R (BTC)</label>
              <input type="number" step="0.0001" value={initialRiskBtc} onChange={(e) => setInitialRiskBtc(e.target.value)} className="input-field num w-full px-3 py-2 text-xs" />
            </div>
          </div>

          <div className="surface-sub p-3.5 grid grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[var(--text-secondary)] block text-[11px]">Notional</span>
              <span className="num font-medium text-[var(--text-primary)]">{formatUsd(preview.notionalUsd)}</span>
            </div>
            <div>
              <span className="text-[var(--text-secondary)] block text-[11px]">Bruto</span>
              <span className="num text-[var(--text-primary)]">{formatBtc(preview.grossBtc, { signed: true, showUnit: false })}</span>
            </div>
            <div className="text-right">
              <span className="text-[var(--text-secondary)] block text-[11px]">PnL Líquido</span>
              <span className="num font-semibold" style={{ color: preview.netBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}>
                {formatBtc(preview.netBtc, { signed: true })}
              </span>
              <span className="block num text-[11px] text-[var(--text-secondary)]">{formatUsd(preview.netUsd, { signed: true })}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Tags</label>
            <div className="flex flex-wrap gap-1.5">
              {TAG_OPTIONS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className="px-2.5 py-1 text-xs font-medium cursor-pointer"
                    style={{
                      borderRadius: 'var(--radius-pill)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-base)',
                      border: active ? '1px solid var(--accent)' : '1px solid var(--border-subtle)',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Anotações</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Setup, contexto macro..." className="input-field w-full px-3 py-2 text-xs" />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button type="button" onClick={onClose} className="btn-ghost px-4 py-2 text-xs font-medium cursor-pointer">Cancelar</button>
            <button type="submit" className="btn-primary px-4 py-2 text-xs font-semibold cursor-pointer">Salvar Trade</button>
          </div>
        </form>
      </div>
    </div>
  );
};
