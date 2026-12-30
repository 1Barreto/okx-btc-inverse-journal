import React, { useState } from 'react';
import { Plus, Save, Tag, X } from 'lucide-react';
import type { DailySeriesPoint, Trade, TradingAccount } from '../types/trading';
import { formatBtc, formatDateLongPt, formatPct, formatPrice, formatUsd } from '../lib/format';

interface DayDetailModalProps {
  date: string;
  dayPoint?: DailySeriesPoint;
  trades: Trade[];
  accounts: TradingAccount[];
  onClose: () => void;
  onUpdateTrade: (tradeId: string, patch: Partial<Pick<Trade, 'tags' | 'notes' | 'initialRiskBtc'>>) => void;
  onOpenNewTrade: (date: string) => void;
}

const PRESET_TAGS = ['Short Hedge', 'Swing', 'Scalp', 'Breakout', 'Reversão', 'Hedge Macro'];

export const DayDetailModal: React.FC<DayDetailModalProps> = ({
  date,
  dayPoint,
  trades,
  accounts,
  onClose,
  onUpdateTrade,
  onOpenNewTrade,
}) => {
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>(() =>
    Object.fromEntries(trades.map((t) => [t.id, t.notes]))
  );
  const [editingRisk, setEditingRisk] = useState<Record<string, string>>(() =>
    Object.fromEntries(trades.map((t) => [t.id, t.initialRiskBtc ? String(t.initialRiskBtc) : '']))
  );
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;

  const btcDayChangePct =
    dayPoint && dayPoint.prevBtcPrice > 0
      ? ((dayPoint.btcPrice - dayPoint.prevBtcPrice) / dayPoint.prevBtcPrice) * 100
      : 0;

  const handleToggleTag = (trade: Trade, tag: string) => {
    const exists = trade.tags.includes(tag);
    const nextTags = exists ? trade.tags.filter((t) => t !== tag) : [...trade.tags, tag];
    onUpdateTrade(trade.id, { tags: nextTags });
  };

  const handleSaveTrade = (tradeId: string) => {
    const parsedRisk = parseFloat(editingRisk[tradeId] ?? '');
    onUpdateTrade(tradeId, {
      notes: editingNotes[tradeId] ?? '',
      initialRiskBtc: Number.isFinite(parsedRisk) && parsedRisk > 0 ? parsedRisk : undefined,
    });
    setSavedBanner(tradeId);
    setTimeout(() => setSavedBanner(null), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl bg-[#131722] border border-[#2d3748] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1f2633] px-5 py-4 bg-[#0e121a]">
          <div>
            <h2 id="day-modal-title" className="text-base font-semibold text-[#e6edf3]">
              {formatDateLongPt(date)}
            </h2>
            {dayPoint && (
              <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-[#8b949e]">
                <span>
                  Fechamento BTC:{' '}
                  <strong className="num text-[#e6edf3]">{formatPrice(dayPoint.btcPrice)}</strong>{' '}
                  <span
                    className={`num ${
                      btcDayChangePct >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                    }`}
                  >
                    ({formatPct(btcDayChangePct)})
                  </span>
                </span>
                <span>•</span>
                <span>
                  Equity Dia: <strong className="num text-[#e6edf3]">{formatBtc(dayPoint.totalEqBtc)}</strong>
                </span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenNewTrade(date)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d3748] bg-[#191f2e] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:border-[#f7931a]/60 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-[#f7931a]" />
              Novo Trade
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#8b949e] hover:bg-[#191f2e] hover:text-[#e6edf3] cursor-pointer"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 3-Layer Day Breakdown */}
        {dayPoint && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#1f2633] border-b border-[#1f2633]">
            <div className="bg-[#131722] px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[#8b949e]">
                <span className="h-2 w-2 rounded-full bg-[#00c896]" />
                Realizado (Dia)
              </div>
              <div
                className={`mt-1 num text-sm font-semibold ${
                  dayPoint.deltaRealizedBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                }`}
              >
                {formatBtc(dayPoint.deltaRealizedBtc, { signed: true, decimals: 4 })}
              </div>
              <div className="num text-[11px] text-[#8b949e]">
                {formatUsd(dayPoint.realizedUsd, { signed: true })}
              </div>
            </div>

            <div className="bg-[#131722] px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[#8b949e]">
                <span className="h-2 w-2 rounded-full bg-[#3b82f6]" />
                MTM (ΔUPL)
              </div>
              <div className="mt-1 num text-sm font-semibold text-[#3b82f6]">
                {formatBtc(dayPoint.deltaUplBtc, { signed: true, decimals: 4 })}
              </div>
              <div className="num text-[11px] text-[#8b949e]">
                {formatUsd(dayPoint.mtmUsd, { signed: true })}
              </div>
            </div>

            <div className="bg-[#131722] px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[#8b949e]">
                <span className="h-2 w-2 rounded-full bg-[#f7931a]" />
                Colateral (BTC)
              </div>
              <div className="mt-1 num text-sm font-semibold text-[#f7931a]">
                {formatUsd(dayPoint.collateralUsd, { signed: true })}
              </div>
              <div className="num text-[11px] text-[#8b949e]">
                Beta ({formatPct(btcDayChangePct)})
              </div>
            </div>

            <div className="bg-[#131722] px-4 py-3">
              <div className="text-[11px] text-[#8b949e]">Patrimonial Total</div>
              <div
                className={`mt-1 num text-sm font-semibold ${
                  dayPoint.totalPatrimonialUsd >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                }`}
              >
                {formatUsd(dayPoint.totalPatrimonialUsd, { signed: true })}
              </div>
              <div className="num text-[11px] text-[#8b949e]">
                {formatPct(dayPoint.dailyUsdReturn * 100)}
              </div>
            </div>
          </div>
        )}

        {/* Trades List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {trades.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2d3748] bg-[#0e121a] p-8 text-center">
              <p className="text-sm font-medium text-[#e6edf3]">
                Nenhum trade fechado neste dia
              </p>
              <p className="mt-1 text-xs text-[#8b949e]">
                Mesmo em dias sem fechamento, o colateral BTC e o MTM das posições abertas são contabilizados automaticamente.
              </p>
              <button
                type="button"
                onClick={() => onOpenNewTrade(date)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#191f2e] border border-[#2d3748] px-3.5 py-2 text-xs font-medium text-[#e6edf3] hover:border-[#f7931a]"
              >
                <Plus className="h-3.5 w-3.5 text-[#f7931a]" />
                Registrar Trade Manual neste dia
              </button>
            </div>
          ) : (
            trades.map((trade) => {
              const rMult =
                trade.initialRiskBtc && trade.initialRiskBtc > 0
                  ? trade.netPnlBtc / trade.initialRiskBtc
                  : null;
              return (
                <div
                  key={trade.id}
                  className="rounded-xl border border-[#1f2633] bg-[#0e121a] p-4 space-y-3"
                >
                  {/* Trade Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                          trade.side === 'LONG'
                            ? 'bg-[#00c896]/15 text-[#00c896]'
                            : 'bg-[#ff4976]/15 text-[#ff4976]'
                        }`}
                      >
                        {trade.side}
                      </span>
                      <span className="text-xs font-semibold text-[#e6edf3]">
                        {trade.instId}
                      </span>
                      <span className="rounded bg-[#191f2e] px-2 py-0.5 text-[11px] text-[#8b949e]">
                        {accountName(trade.accountId)}
                      </span>
                      <span className="num text-xs text-[#8b949e]">
                        {trade.contracts} cts ({trade.leverage}x)
                      </span>
                    </div>
                    <div className="text-right">
                      <div
                        className={`num text-sm font-semibold ${
                          trade.netPnlBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                        }`}
                      >
                        {formatBtc(trade.netPnlBtc, { signed: true, decimals: 5 })}
                      </div>
                      <div className="num text-[11px] text-[#8b949e]">
                        {formatUsd(trade.netPnlBtc * trade.exitBtcPrice, { signed: true })}
                        {rMult !== null && (
                          <span className="ml-2 text-[#e6edf3]">
                            ({rMult >= 0 ? '+' : ''}
                            {rMult.toFixed(2)}R)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Execution Details */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg bg-[#131722] border border-[#1f2633] px-3 py-2 text-[11px]">
                    <div>
                      <span className="text-[#8b949e] block">Entrada → Saída</span>
                      <span className="num text-[#e6edf3]">
                        {formatPrice(trade.avgEntryPx)} → {formatPrice(trade.avgExitPx)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#8b949e] block">Bruto (BTC)</span>
                      <span className="num text-[#e6edf3]">
                        {formatBtc(trade.grossPnlBtc, { signed: true, decimals: 5 })}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#8b949e] block">Taxa OKX</span>
                      <span className="num text-[#ff4976]">
                        {formatBtc(trade.feeBtc, { signed: true, decimals: 5 })}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#8b949e] block">Funding</span>
                      <span
                        className={`num ${
                          trade.fundingBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                        }`}
                      >
                        {formatBtc(trade.fundingBtc, { signed: true, decimals: 5 })}
                      </span>
                    </div>
                  </div>

                  {/* Editable Tags */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-[#8b949e] mr-1" />
                    {PRESET_TAGS.map((tag) => {
                      const active = trade.tags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleToggleTag(trade, tag)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#f7931a]/20 text-[#f7931a] border border-[#f7931a]/40'
                              : 'bg-[#131722] text-[#8b949e] border border-[#1f2633] hover:text-[#e6edf3]'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>

                  {/* Notes & Initial Risk 1R */}
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[#8b949e] mb-1">
                        Anotações do Trade
                      </label>
                      <textarea
                        rows={2}
                        value={editingNotes[trade.id] ?? ''}
                        onChange={(e) =>
                          setEditingNotes((prev) => ({ ...prev, [trade.id]: e.target.value }))
                        }
                        placeholder="Contexto de mercado, confluências, disciplina..."
                        className="w-full rounded-lg border border-[#1f2633] bg-[#131722] px-3 py-2 text-xs text-[#e6edf3] placeholder-[#8b949e]/60 focus:border-[#f7931a] focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col justify-between">
                      <div>
                        <label className="block text-[11px] text-[#8b949e] mb-1">
                          Risco 1R (BTC)
                        </label>
                        <input
                          type="number"
                          step="0.0005"
                          min="0"
                          value={editingRisk[trade.id] ?? ''}
                          onChange={(e) =>
                            setEditingRisk((prev) => ({ ...prev, [trade.id]: e.target.value }))
                          }
                          placeholder="0.0050"
                          className="w-full num rounded-lg border border-[#1f2633] bg-[#131722] px-2.5 py-2 text-xs text-[#e6edf3] focus:border-[#f7931a] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveTrade(trade.id)}
                        className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#191f2e] border border-[#2d3748] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:border-[#00c896] hover:text-[#00c896] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savedBanner === trade.id ? 'Salvo!' : 'Salvar'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
