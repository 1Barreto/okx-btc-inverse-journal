import React, { useMemo, useState } from 'react';
import { Check, Edit3, Plus, Search, X } from 'lucide-react';
import type { AccountFilter, Trade, TradingAccount } from '../types/trading';
import { formatBtc, formatDatePt, formatPrice, formatUsd } from '../lib/format';

interface TradesLogViewProps {
  trades: Trade[];
  accounts: TradingAccount[];
  accountFilter: AccountFilter;
  onUpdateTrade: (tradeId: string, patch: Partial<Pick<Trade, 'tags' | 'notes' | 'initialRiskBtc'>>) => void;
  onOpenNewTrade: () => void;
}

const PRESET_TAGS = ['Short Hedge', 'Swing', 'Scalp', 'Breakout', 'Reversão', 'CSV OKX'];

export const TradesLogView: React.FC<TradesLogViewProps> = ({
  trades,
  accounts,
  accountFilter,
  onUpdateTrade,
  onOpenNewTrade,
}) => {
  const [sideFilter, setSideFilter] = useState<'ALL' | 'LONG' | 'SHORT'>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState('2026-01-01');
  const [dateTo, setDateTo] = useState('2026-12-31');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState('');
  const [draftRisk, setDraftRisk] = useState('');
  const [draftTags, setDraftTags] = useState<string[]>([]);

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;

  const allTags = useMemo(() => {
    const set = new Set<string>(PRESET_TAGS);
    for (const t of trades) t.tags.forEach((tg) => set.add(tg));
    return Array.from(set);
  }, [trades]);

  const filteredTrades = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trades.filter((t) => {
      if (accountFilter !== 'ALL' && t.accountId !== accountFilter) return false;
      if (sideFilter !== 'ALL' && t.side !== sideFilter) return false;
      if (tagFilter !== 'ALL' && !t.tags.includes(tagFilter)) return false;
      if (dateFrom && t.closedDate < dateFrom) return false;
      if (dateTo && t.closedDate > dateTo) return false;
      if (q) {
        const hay = `${t.notes} ${t.tags.join(' ')} ${t.okxPosId ?? ''} ${t.instId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [trades, accountFilter, sideFilter, tagFilter, dateFrom, dateTo, search]);

  const summary = useMemo(() => {
    const count = filteredTrades.length;
    const wins = filteredTrades.filter((t) => t.netPnlBtc > 0).length;
    const netBtc = filteredTrades.reduce((s, t) => s + t.netPnlBtc, 0);
    const feesBtc = filteredTrades.reduce((s, t) => s + t.feeBtc, 0);
    const fundingBtc = filteredTrades.reduce((s, t) => s + t.fundingBtc, 0);
    const rTrades = filteredTrades.filter((t) => t.initialRiskBtc && t.initialRiskBtc > 0);
    const avgR =
      rTrades.length > 0
        ? rTrades.reduce((s, t) => s + t.netPnlBtc / t.initialRiskBtc!, 0) / rTrades.length
        : null;
    return {
      count,
      winRate: count > 0 ? (wins / count) * 100 : 0,
      netBtc,
      feesBtc,
      fundingBtc,
      avgR,
    };
  }, [filteredTrades]);

  const startEdit = (t: Trade) => {
    setEditingId(t.id);
    setDraftNotes(t.notes);
    setDraftRisk(t.initialRiskBtc ? String(t.initialRiskBtc) : '');
    setDraftTags([...t.tags]);
  };

  const toggleDraftTag = (tag: string) => {
    setDraftTags((prev) =>
      prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
    );
  };

  const saveEdit = (id: string) => {
    const risk = parseFloat(draftRisk);
    onUpdateTrade(id, {
      notes: draftNotes,
      tags: draftTags,
      initialRiskBtc: Number.isFinite(risk) && risk > 0 ? risk : undefined,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">Trades Log</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Histórico detalhado de fechamentos OKX com edição de tags, risco inicial (1R) e notas.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewTrade}
          className="btn-primary inline-flex items-center gap-1.5 self-start sm:self-auto px-3.5 py-2 text-xs font-semibold cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Novo Trade Manual
        </button>
      </div>

      {/* Filters Bar */}
      <div className="surface-card p-3.5 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Buscar notas / ID</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ex: hedge, breakout..."
              className="input-field w-full pl-8 pr-3 py-1.5 text-xs placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>
        <div>
          <label className="block text-[11px] text-[var(--text-secondary)] mb-1">De</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="input-field num px-2.5 py-1.5 text-xs" />
        </div>
        <div>
          <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Até</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="input-field num px-2.5 py-1.5 text-xs" />
        </div>
        <div>
          <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Direção</label>
          <select value={sideFilter} onChange={(e) => setSideFilter(e.target.value as 'ALL' | 'LONG' | 'SHORT')} className="input-field px-3 py-1.5 text-xs">
            <option value="ALL">Todas</option>
            <option value="LONG">LONG</option>
            <option value="SHORT">SHORT</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Tag</label>
          <select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} className="input-field px-3 py-1.5 text-xs">
            <option value="ALL">Todas as tags</option>
            {allTags.map((tg) => (
              <option key={tg} value={tg}>
                {tg}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="surface-card px-4 py-3">
          <div className="text-[11px] text-[var(--text-secondary)]">Trades Filtrados</div>
          <div className="mt-1 num text-sm font-semibold text-[var(--text-primary)]">{summary.count}</div>
        </div>
        <div className="surface-card px-4 py-3">
          <div className="text-[11px] text-[var(--text-secondary)]">Win Rate</div>
          <div className="mt-1 num text-sm font-semibold text-[var(--text-primary)]">{summary.winRate.toFixed(1)}%</div>
        </div>
        <div className="surface-card px-4 py-3">
          <div className="text-[11px] text-[var(--text-secondary)]">PnL Líquido (BTC)</div>
          <div className="mt-1 num text-sm font-semibold" style={{ color: summary.netBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}>
            {formatBtc(summary.netBtc, { signed: true })}
          </div>
        </div>
        <div className="surface-card px-4 py-3">
          <div className="text-[11px] text-[var(--text-secondary)]">Taxas + Funding</div>
          <div className="mt-1 num text-sm font-semibold text-[var(--text-secondary)]">
            {formatBtc(summary.feesBtc + summary.fundingBtc, { signed: true })}
          </div>
        </div>
        <div className="surface-card px-4 py-3">
          <div className="text-[11px] text-[var(--text-secondary)]">Média R-Multiple</div>
          <div className="mt-1 num text-sm font-semibold text-[var(--text-primary)]">
            {summary.avgR !== null ? `${summary.avgR >= 0 ? '+' : ''}${summary.avgR.toFixed(2)}R` : '—'}
          </div>
        </div>
      </div>

      {/* Table */}
      <section className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-3 font-medium">Data</th>
                <th className="px-3 py-3 font-medium">Conta</th>
                <th className="px-3 py-3 font-medium">Lado</th>
                <th className="px-3 py-3 font-medium text-right">Entrada → Saída</th>
                <th className="px-3 py-3 font-medium text-right">Tam. / Alav.</th>
                <th className="px-3 py-3 font-medium text-right">Taxas &amp; Fund.</th>
                <th className="px-3 py-3 font-medium text-right">PnL Líquido</th>
                <th className="px-3 py-3 font-medium text-right">R-Mult.</th>
                <th className="px-3 py-3 font-medium">Tags &amp; Notas</th>
                <th className="px-4 py-3 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredTrades.slice(0, 80).map((t) => {
                const isEditing = editingId === t.id;
                const rMult = t.initialRiskBtc && t.initialRiskBtc > 0 ? t.netPnlBtc / t.initialRiskBtc : null;

                return (
                  <React.Fragment key={t.id}>
                    <tr className="hover:bg-[var(--bg-elevated)]/45 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="num text-[var(--text-primary)]">{formatDatePt(t.closedDate)}</div>
                        <div className="text-[10px] text-[var(--text-secondary)]">{t.source}</div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-[var(--text-primary)]">{accountName(t.accountId)}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="text-[11px] font-semibold" style={{ color: t.side === 'LONG' ? 'var(--profit)' : 'var(--loss)' }}>
                          {t.side}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right num text-[var(--text-primary)]">
                        {formatPrice(t.avgEntryPx)} → {formatPrice(t.avgExitPx)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right num">
                        <span className="text-[var(--text-primary)]">{t.contracts} cts</span>
                        <span className="ml-1.5 text-[11px] text-[var(--text-secondary)]">{t.leverage}x</span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right num text-[11px] text-[var(--text-secondary)]">
                        {formatBtc(t.feeBtc + t.fundingBtc, { signed: true, showUnit: false })}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right">
                        <div className="num font-medium" style={{ color: t.netPnlBtc >= 0 ? 'var(--profit)' : 'var(--loss)' }}>
                          {formatBtc(t.netPnlBtc, { signed: true })}
                        </div>
                        <div className="num text-[10px] text-[var(--text-secondary)]">
                          {formatUsd(t.netPnlBtc * t.exitBtcPrice, { signed: true })}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right num">
                        {rMult !== null ? (
                          <span style={{ color: rMult >= 0 ? 'var(--profit)' : 'var(--loss)' }}>
                            {rMult >= 0 ? '+' : ''}
                            {rMult.toFixed(2)}R
                          </span>
                        ) : (
                          <span className="text-[var(--text-secondary)]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 max-w-[260px]">
                        <div className="flex flex-wrap gap-1 mb-1">
                          {t.tags.map((tg) => (
                            <span
                              key={tg}
                              className="px-2 py-0.5 text-[10px] text-[var(--text-primary)]"
                              style={{ backgroundColor: 'var(--bg-elevated)', borderRadius: 'var(--radius-pill)' }}
                            >
                              {tg}
                            </span>
                          ))}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate" title={t.notes}>
                          {t.notes}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingId(null) : startEdit(t))}
                          className="btn-ghost inline-flex items-center gap-1 px-2.5 py-1 text-[11px] cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          Editar
                        </button>
                      </td>
                    </tr>

                    {isEditing && (
                      <tr style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                        <td colSpan={10} className="px-4 py-3.5 border-b border-[var(--border-strong)]">
                          <div className="grid grid-cols-1 lg:grid-cols-[1fr_160px_auto] gap-3 items-end">
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {PRESET_TAGS.map((tg) => {
                                  const active = draftTags.includes(tg);
                                  return (
                                    <button
                                      key={tg}
                                      type="button"
                                      onClick={() => toggleDraftTag(tg)}
                                      className="px-2.5 py-0.5 text-[11px] cursor-pointer"
                                      style={{
                                        borderRadius: 'var(--radius-pill)',
                                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                                        border: active ? '1px solid var(--accent)' : '1px solid var(--border-subtle)',
                                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                                      }}
                                    >
                                      {tg}
                                    </button>
                                  );
                                })}
                              </div>
                              <input
                                type="text"
                                value={draftNotes}
                                onChange={(e) => setDraftNotes(e.target.value)}
                                placeholder="Editar anotações..."
                                className="input-field w-full px-3 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Risco 1R (BTC)</label>
                              <input
                                type="number"
                                step="0.0001"
                                min="0"
                                value={draftRisk}
                                onChange={(e) => setDraftRisk(e.target.value)}
                                className="input-field num w-full px-2.5 py-1.5 text-xs"
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <button type="button" onClick={() => saveEdit(t.id)} className="btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold cursor-pointer">
                                <Check className="h-3.5 w-3.5" />
                                Salvar
                              </button>
                              <button type="button" onClick={() => setEditingId(null)} className="btn-ghost p-1.5 cursor-pointer">
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
