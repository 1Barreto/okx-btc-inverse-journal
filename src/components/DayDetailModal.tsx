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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col surface-card overflow-hidden shadow-2xl"
        style={{ borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4"
          style={{ backgroundColor: 'var(--bg-surface-2)' }}
        >
          <div>
            <h2 id="day-modal-title" className="text-base font-semibold text-[var(--text-primary)]">
              {formatDateLongPt(date)}
            </h2>
            {dayPoint && (
              <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                <span>
                  Fechamento BTC:{' '}
                  <strong className="num text-[var(--text-primary)]">{formatPrice(dayPoint.btcPrice)}</strong>{' '}
                  <span className="num" style={{ color: btcDayChangePct >= 0 ? 'var(--profit)' : 'var(--loss)' }}>
                    ({formatPct(btcDayChangePct)})
                  </span>
                </span>
                <span>·</span>
                <span>
                  Equity: <strong className="num text-[var(--text-primary)]">{formatBtc(dayPoint.totalEqBtc)}</strong>
                </span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => onOpenNewTrade(date)} className="btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer">
              <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
              Novo Trade
            </button>
            <button type="button" onClick={onClose} className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer" aria-label="Fechar">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {dayPoint && (
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
            <div className="px-4 py-3">
              <div className="text-[11px] text-[var(--text-secondary)]">Realizado (Dia)</div>
              <div className="mt-1 num text-xs font-semibold" style={{ color: dayPoint.deltaRealizedBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}>
                {formatBtc(dayPoint.deltaRealizedBtc, { signed: true })}
              </div>
              <div className="num text-[11px] text-[var(--text-secondary)]">{formatUsd(dayPoint.realizedUsd, { signed: true })}</div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-[var(--text-secondary)]">MTM (ΔUPL)</div>
              <div className="mt-1 num text-xs font-semibold" style={{ color: 'var(--mtm)' }}>
                {formatBtc(dayPoint.deltaUplBtc, { signed: true })}
              </div>
              <div className="num text-[11px] text-[var(--text-secondary)]">{formatUsd(dayPoint.mtmUsd, { signed: true })}</div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-[var(--text-secondary)]">Colateral (BTC)</div>
              <div className="mt-1 num text-xs font-semibold" style={{ color: 'var(--collateral)' }}>
                {formatUsd(dayPoint.collateralUsd, { signed: true })}
              </div>
              <div className="num text-[11px] text-[var(--text-secondary)]">Beta ({formatPct(btcDayChangePct)})</div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-[var(--text-secondary)]">Patrimonial Total</div>
              <div className="mt-1 num text-xs font-semibold" style={{ color: dayPoint.totalPatrimonialUsd >= 0 ? 'var(--profit)' : 'var(--loss)' }}>
                {formatUsd(dayPoint.totalPatrimonialUsd, { signed: true })}
              </div>
              <div className="num text-[11px] text-[var(--text-secondary)]">{formatPct(dayPoint.dailyUsdReturn * 100)}</div>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {trades.length === 0 ? (
            <div className="surface-sub border-dashed p-8 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">Nenhum trade fechado neste dia</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Colateral BTC e MTM de posições abertas continuam contabilizados automaticamente.
              </p>
              <button type="button" onClick={() => onOpenNewTrade(date)} className="btn-ghost mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer">
                <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
                Registrar Trade Manual neste dia
              </button>
            </div>
          ) : (
            trades.map((trade) => {
              const rMult = trade.initialRiskBtc && trade.initialRiskBtc > 0 ? trade.netPnlBtc / trade.initialRiskBtc : null;
              return (
                <div key={trade.id} className="surface-sub p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold" style={{ color: trade.side === 'LONG' ? 'var(--profit)' : 'var(--loss)' }}>
                        {trade.side}
                      </span>
                      <span className="text-xs font-semibold text-[var(--text-primary)]">{trade.instId}</span>
                      <span className="text-[11px] text-[var(--text-secondary)]">· {accountName(trade.accountId)}</span>
                      <span className="num text-xs text-[var(--text-secondary)]">{trade.contracts} cts ({trade.leverage}x)</span>
                    </div>
                    <div className="text-right">
                      <div className="num text-xs font-semibold" style={{ color: trade.netPnlBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}>
                        {formatBtc(trade.netPnlBtc, { signed: true })}
                      </div>
                      <div className="num text-[11px] text-[var(--text-secondary)]">
                        {formatUsd(trade.netPnlBtc * trade.exitBtcPrice, { signed: true })}
                        {rMult !== null && <span className="ml-2 text-[var(--text-primary)]">({rMult >= 0 ? '+' : ''}{rMult.toFixed(2)}R)</span>}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-y border-[var(--border-subtle)] py-2 text-[11px]">
                    <div>
                      <span className="text-[var(--text-secondary)] block">Entrada → Saída</span>
                      <span className="num text-[var(--text-primary)]">{formatPrice(trade.avgEntryPx)} → {formatPrice(trade.avgExitPx)}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)] block">Bruto</span>
                      <span className="num text-[var(--text-primary)]">{formatBtc(trade.grossPnlBtc, { signed: true, showUnit: false })}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)] block">Taxa OKX</span>
                      <span className="num" style={{ color: 'var(--loss)' }}>{formatBtc(trade.feeBtc, { signed: true, showUnit: false })}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)] block">Funding</span>
                      <span className="num" style={{ color: trade.fundingBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}>
                        {formatBtc(trade.fundingBtc, { signed: true, showUnit: false })}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-[var(--text-secondary)] mr-1" />
                    {PRESET_TAGS.map((tag) => {
                      const active = trade.tags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleToggleTag(trade, tag)}
                          className="px-2.5 py-0.5 text-[11px] font-medium cursor-pointer"
                          style={{
                            borderRadius: 'var(--radius-pill)',
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                            border: active ? '1px solid var(--accent)' : '1px solid var(--border-subtle)',
                            color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                          }}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Anotações</label>
                      <textarea
                        rows={2}
                        value={editingNotes[trade.id] ?? ''}
                        onChange={(e) => setEditingNotes((prev) => ({ ...prev, [trade.id]: e.target.value }))}
                        placeholder="Contexto de mercado, confluências, disciplina..."
                        className="input-field w-full px-3 py-2 text-xs placeholder:text-[var(--text-muted)]"
                      />
                    </div>
                    <div className="flex flex-col justify-between">
                      <div>
                        <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Risco 1R (BTC)</label>
                        <input
                          type="number"
                          step="0.0001"
                          min="0"
                          value={editingRisk[trade.id] ?? ''}
                          onChange={(e) => setEditingRisk((prev) => ({ ...prev, [trade.id]: e.target.value }))}
                          placeholder="0.0005"
                          className="input-field num w-full px-2.5 py-2 text-xs"
                        />
                      </div>
                      <button type="button" onClick={() => handleSaveTrade(trade.id)} className="btn-primary mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer">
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
