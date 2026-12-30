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
  const [closedDate, setClosedDate] = useState(defaultDate || '2026-12-29');
  const [contracts, setContracts] = useState('400');
  const [avgEntryPx, setAvgEntryPx] = useState(String(Math.round(defaultBtcPrice)));
  const [avgExitPx, setAvgExitPx] = useState(String(Math.round(defaultBtcPrice * 0.985)));
  const [leverage, setLeverage] = useState('5');
  const [feeTier, setFeeTier] = useState<'TAKER' | 'MAKER' | 'CUSTOM'>('TAKER');
  const [customFeeBtc, setCustomFeeBtc] = useState('0');
  const [fundingBtc, setFundingBtc] = useState('0');
  const [initialRiskBtc, setInitialRiskBtc] = useState('0.005');
  const [selectedTags, setSelectedTags] = useState<string[]>(['Short Hedge']);
  const [notes, setNotes] = useState('');

  const preview = useMemo(() => {
    const cts = Math.max(0, parseFloat(contracts) || 0);
    const entry = Math.max(0, parseFloat(avgEntryPx) || 0);
    const exit = Math.max(0, parseFloat(avgExitPx) || 0);
    const grossBtc = calculateInversePnlBtc(side, cts, entry, exit, settings.contractValueUsd);
    const feeRate =
      feeTier === 'MAKER' ? settings.defaultMakerFeePct : settings.defaultTakerFeePct;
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
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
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
      notes: notes.trim() || 'Trade registrado manualmente (contingência).',
      initialRiskBtc: Number.isFinite(risk) && risk > 0 ? risk : undefined,
      source: 'MANUAL',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[#2d3748] bg-[#131722] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1f2633] bg-[#0e121a] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#e6edf3]">
              Registrar Trade Manual (Inverse)
            </h2>
            <p className="text-xs text-[#8b949e]">
              Contrato BTC-USD-SWAP • ${settings.contractValueUsd} por contrato
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8b949e] hover:bg-[#191f2e] hover:text-[#e6edf3] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#8b949e] mb-1">Conta</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#8b949e] mb-1">Direção</label>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0b0e14] p-1 border border-[#1f2633]">
                {(['LONG', 'SHORT'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSide(s)}
                    className={`rounded-md py-1 text-xs font-semibold cursor-pointer ${
                      side === s
                        ? s === 'LONG'
                          ? 'bg-[#00c896]/20 text-[#00c896]'
                          : 'bg-[#ff4976]/20 text-[#ff4976]'
                        : 'text-[#8b949e]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#8b949e] mb-1">Data Fechamento</label>
              <input
                type="date"
                value={closedDate}
                onChange={(e) => setClosedDate(e.target.value)}
                required
                className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[#8b949e] mb-1">Contratos</label>
              <input
                type="number"
                min="1"
                step="1"
                value={contracts}
                onChange={(e) => setContracts(e.target.value)}
                required
                className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8b949e] mb-1">Entrada (USD)</label>
              <input
                type="number"
                min="1"
                step="0.5"
                value={avgEntryPx}
                onChange={(e) => setAvgEntryPx(e.target.value)}
                required
                className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8b949e] mb-1">Saída (USD)</label>
              <input
                type="number"
                min="1"
                step="0.5"
                value={avgExitPx}
                onChange={(e) => setAvgExitPx(e.target.value)}
                required
                className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8b949e] mb-1">Alavancagem</label>
              <input
                type="number"
                min="1"
                max="125"
                value={leverage}
                onChange={(e) => setLeverage(e.target.value)}
                className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#8b949e] mb-1">Estimativa de Taxa</label>
              <select
                value={feeTier}
                onChange={(e) => setFeeTier(e.target.value as 'TAKER' | 'MAKER' | 'CUSTOM')}
                className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
              >
                <option value="TAKER">Taker ({settings.defaultTakerFeePct}%)</option>
                <option value="MAKER">Maker ({settings.defaultMakerFeePct}%)</option>
                <option value="CUSTOM">Informar em BTC</option>
              </select>
            </div>
            {feeTier === 'CUSTOM' ? (
              <div>
                <label className="block text-xs text-[#8b949e] mb-1">Taxa Paga (BTC)</label>
                <input
                  type="number"
                  step="0.00001"
                  value={customFeeBtc}
                  onChange={(e) => setCustomFeeBtc(e.target.value)}
                  className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs text-[#8b949e] mb-1">Funding (BTC, +/-)</label>
                <input
                  type="number"
                  step="0.00001"
                  value={fundingBtc}
                  onChange={(e) => setFundingBtc(e.target.value)}
                  className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
                />
              </div>
            )}
            <div>
              <label className="block text-xs text-[#8b949e] mb-1">Risco 1R (BTC)</label>
              <input
                type="number"
                step="0.0005"
                value={initialRiskBtc}
                onChange={(e) => setInitialRiskBtc(e.target.value)}
                className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
              />
            </div>
          </div>

          {/* Live Inverse Formula Preview */}
          <div className="rounded-xl border border-[#1f2633] bg-[#0e121a] p-3.5 grid grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[#8b949e] block text-[11px]">Notional</span>
              <span className="num font-medium text-[#e6edf3]">
                {formatUsd(preview.notionalUsd)}
              </span>
            </div>
            <div>
              <span className="text-[#8b949e] block text-[11px]">Bruto / Taxa</span>
              <span className="num text-[#e6edf3]">
                {formatBtc(preview.grossBtc, { signed: true, decimals: 5, showUnit: false })}
              </span>
              <span className="num text-[#ff4976] ml-1 text-[11px]">
                ({formatBtc(preview.feeBtc, { signed: true, decimals: 5, showUnit: false })})
              </span>
            </div>
            <div className="text-right">
              <span className="text-[#8b949e] block text-[11px]">PnL Líquido</span>
              <span
                className={`num font-semibold ${
                  preview.netBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                }`}
              >
                {formatBtc(preview.netBtc, { signed: true, decimals: 5 })}
              </span>
              <span className="block num text-[11px] text-[#8b949e]">
                {formatUsd(preview.netUsd, { signed: true })}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#8b949e] mb-1.5">Tags de Estratégia</label>
            <div className="flex flex-wrap gap-1.5">
              {TAG_OPTIONS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      active
                        ? 'bg-[#f7931a]/20 text-[#f7931a] border border-[#f7931a]/40'
                        : 'bg-[#0b0e14] text-[#8b949e] border border-[#1f2633]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#8b949e] mb-1">Anotações</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Setup, contexto macro, execução..."
              className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1f2633]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#1f2633] px-4 py-2 text-xs font-medium text-[#8b949e] hover:text-[#e6edf3] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#00c896] px-4 py-2 text-xs font-semibold text-[#0b0e14] hover:opacity-90 cursor-pointer"
            >
              Salvar Trade
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
