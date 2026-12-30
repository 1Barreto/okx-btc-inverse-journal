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
          <h1 className="text-lg font-semibold tracking-tight text-[#e6edf3]">Trades Log</h1>
          <p className="text-xs text-[#8b949e]">
            Histórico detalhado de posições fechadas na OKX com edição de estratégia, risco inicial (1R) e notas.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewTrade}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg bg-[#f7931a] px-3.5 py-2 text-xs font-semibold text-[#0b0e14] hover:opacity-90 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Novo Trade Manual
        </button>
      </div>

      {/* Filters Bar */}
      <div className="rounded-xl border border-[#1f2633] bg-[#131722] p-3.5 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-[11px] text-[#8b949e] mb-1">Buscar notas / ID</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#8b949e]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ex: hedge, breakout, OKX-POS..."
              className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] pl-8 pr-3 py-1.5 text-xs text-[#e6edf3] placeholder-[#8b949e]/60"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-[#8b949e] mb-1">De</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-2.5 py-1.5 text-xs text-[#e6edf3]"
          />
        </div>

        <div>
          <label className="block text-[11px] text-[#8b949e] mb-1">Até</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-2.5 py-1.5 text-xs text-[#e6edf3]"
          />
        </div>

        <div>
          <label className="block text-[11px] text-[#8b949e] mb-1">Direção</label>
          <select
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value as 'ALL' | 'LONG' | 'SHORT')}
            className="rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-1.5 text-xs text-[#e6edf3]"
          >
            <option value="ALL">Todas</option>
            <option value="LONG">LONG</option>
            <option value="SHORT">SHORT</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-[#8b949e] mb-1">Tag</label>
          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-1.5 text-xs text-[#e6edf3]"
          >
            <option value="ALL">Todas as tags</option>
            {allTags.map((tg) => (
              <option key={tg} value={tg}>
                {tg}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-xl border border-[#1f2633] bg-[#131722] px-4 py-3">
          <div className="text-[11px] text-[#8b949e]">Trades Filtrados</div>
          <div className="mt-1 num text-sm font-semibold text-[#e6edf3]">{summary.count}</div>
        </div>
        <div className="rounded-xl border border-[#1f2633] bg-[#131722] px-4 py-3">
          <div className="text-[11px] text-[#8b949e]">Win Rate</div>
          <div className="mt-1 num text-sm font-semibold text-[#e6edf3]">
            {summary.winRate.toFixed(1)}%
          </div>
        </div>
        <div className="rounded-xl border border-[#1f2633] bg-[#131722] px-4 py-3">
          <div className="text-[11px] text-[#8b949e]">PnL Líquido (BTC)</div>
          <div
            className={`mt-1 num text-sm font-semibold ${
              summary.netBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
            }`}
          >
            {formatBtc(summary.netBtc, { signed: true, decimals: 4 })}
          </div>
        </div>
        <div className="rounded-xl border border-[#1f2633] bg-[#131722] px-4 py-3">
          <div className="text-[11px] text-[#8b949e]">Taxas + Funding</div>
          <div className="mt-1 num text-sm font-semibold text-[#8b949e]">
            {formatBtc(summary.feesBtc + summary.fundingBtc, { signed: true, decimals: 5 })}
          </div>
        </div>
        <div className="rounded-xl border border-[#1f2633] bg-[#131722] px-4 py-3">
          <div className="text-[11px] text-[#8b949e]">Média R-Multiple</div>
          <div className="mt-1 num text-sm font-semibold text-[#e6edf3]">
            {summary.avgR !== null ? `${summary.avgR >= 0 ? '+' : ''}${summary.avgR.toFixed(2)}R` : '—'}
          </div>
        </div>
      </div>

      {/* Trades Table */}
      <section className="rounded-xl border border-[#1f2633] bg-[#131722] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1f2633] bg-[#0e121a] text-[11px] uppercase tracking-wider text-[#8b949e]">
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
            <tbody className="divide-y divide-[#1f2633]">
              {filteredTrades.slice(0, 80).map((t) => {
                const isEditing = editingId === t.id;
                const rMult =
                  t.initialRiskBtc && t.initialRiskBtc > 0
                    ? t.netPnlBtc / t.initialRiskBtc
                    : null;

                return (
                  <React.Fragment key={t.id}>
                    <tr className="hover:bg-[#191f2e]/45 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="num text-[#e6edf3]">{formatDatePt(t.closedDate)}</div>
                        <div className="text-[10px] text-[#8b949e]">{t.source}</div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-[#e6edf3]">
                        {accountName(t.accountId)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            t.side === 'LONG'
                              ? 'bg-[#00c896]/15 text-[#00c896]'
                              : 'bg-[#ff4976]/15 text-[#ff4976]'
                          }`}
                        >
                          {t.side}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right num text-[#e6edf3]">
                        {formatPrice(t.avgEntryPx)} → {formatPrice(t.avgExitPx)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right">
                        <span className="num text-[#e6edf3]">{t.contracts} cts</span>
                        <span className="ml-1.5 num text-[11px] text-[#8b949e]">{t.leverage}x</span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right num text-[11px] text-[#8b949e]">
                        {formatBtc(t.feeBtc + t.fundingBtc, { signed: true, decimals: 5, showUnit: false })}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right">
                        <div
                          className={`num font-semibold ${
                            t.netPnlBtc >= 0 ? 'text-[#00c896]' : 'text-[#ff4976]'
                          }`}
                        >
                          {formatBtc(t.netPnlBtc, { signed: true, decimals: 5 })}
                        </div>
                        <div className="num text-[10px] text-[#8b949e]">
                          {formatUsd(t.netPnlBtc * t.exitBtcPrice, { signed: true })}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right num">
                        {rMult !== null ? (
                          <span
                            className={
                              rMult >= 0 ? 'text-[#00c896] font-medium' : 'text-[#ff4976] font-medium'
                            }
                          >
                            {rMult >= 0 ? '+' : ''}
                            {rMult.toFixed(2)}R
                          </span>
                        ) : (
                          <span className="text-[#8b949e]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 max-w-[260px]">
                        <div className="flex flex-wrap gap-1 mb-1">
                          {t.tags.map((tg) => (
                            <span
                              key={tg}
                              className="rounded-full bg-[#191f2e] border border-[#2d3748] px-2 py-0.5 text-[10px] text-[#e6edf3]"
                            >
                              {tg}
                            </span>
                          ))}
                        </div>
                        <p className="text-[11px] text-[#8b949e] truncate" title={t.notes}>
                          {t.notes}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingId(null) : startEdit(t))}
                          className="inline-flex items-center gap-1 rounded-md border border-[#1f2633] bg-[#0e121a] px-2.5 py-1 text-[11px] text-[#8b949e] hover:text-[#e6edf3] hover:border-[#2d3748] cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          Editar
                        </button>
                      </td>
                    </tr>

                    {isEditing && (
                      <tr className="bg-[#0e121a]">
                        <td colSpan={10} className="px-4 py-3.5 border-b border-[#2d3748]">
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
                                      className={`rounded-full px-2.5 py-0.5 text-[11px] cursor-pointer ${
                                        active
                                          ? 'bg-[#f7931a]/20 text-[#f7931a] border border-[#f7931a]/40'
                                          : 'bg-[#131722] text-[#8b949e] border border-[#1f2633]'
                                      }`}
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
                                placeholder="Editar anotações da operação..."
                                className="w-full rounded-lg border border-[#2d3748] bg-[#131722] px-3 py-1.5 text-xs text-[#e6edf3]"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] text-[#8b949e] mb-1">
                                Risco Inicial 1R (BTC)
                              </label>
                              <input
                                type="number"
                                step="0.0005"
                                min="0"
                                value={draftRisk}
                                onChange={(e) => setDraftRisk(e.target.value)}
                                className="w-full num rounded-lg border border-[#2d3748] bg-[#131722] px-2.5 py-1.5 text-xs text-[#e6edf3]"
                              />
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => saveEdit(t.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#00c896] px-3 py-1.5 text-xs font-semibold text-[#0b0e14] cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Salvar
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="rounded-lg border border-[#1f2633] p-1.5 text-[#8b949e] hover:text-[#e6edf3] cursor-pointer"
                              >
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
        {filteredTrades.length > 80 && (
          <div className="border-t border-[#1f2633] px-4 py-2.5 text-center text-[11px] text-[#8b949e]">
            Exibindo os 80 trades mais recentes de {filteredTrades.length} filtrados. Ajuste o intervalo de datas para refinar.
          </div>
        )}
      </section>
    </div>
  );
};
