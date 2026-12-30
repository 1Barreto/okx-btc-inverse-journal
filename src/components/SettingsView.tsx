import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Server,
  Upload,
} from 'lucide-react';
import type {
  AppSettings,
  GoalUnit,
  JournalState,
  Trade,
  TradingAccount,
} from '../types/trading';
import { parseOkxCsv } from '../lib/accounting';
import { formatBtc, formatTimestampPt } from '../lib/format';

interface SettingsViewProps {
  state: JournalState;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onAddAccount: (acc: Omit<TradingAccount, 'id'>) => void;
  onImportCsvTrades: (trades: Trade[]) => Promise<number> | number;
  onRestoreState: (next: JournalState) => void;
  onResetDemoData: () => void;
  onClearCloudData?: () => void;
  isBusyCloud?: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  onUpdateSettings,
  onAddAccount,
  onImportCsvTrades,
  onRestoreState,
  onResetDemoData,
  onClearCloudData,
  isBusyCloud = false,
}) => {
  const { settings, accounts } = state;

  const [newSubName, setNewSubName] = useState('');
  const [newSubBalance, setNewSubBalance] = useState('0.25');

  const [csvAccountId, setCsvAccountId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? 'acc-main');
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
  const [jsonFeedback, setJsonFeedback] = useState<string | null>(null);

  const handleCreateSubaccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim()) return;
    onAddAccount({
      name: newSubName.trim(),
      label: `OKX Sub • ${newSubName.trim()}`,
      type: 'SUB',
      exchange: 'OKX',
      initialBtcBalance: Math.max(0, parseFloat(newSubBalance) || 0),
      isActive: true,
    });
    setNewSubName('');
    setNewSubBalance('0.25');
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const { trades, warnings } = parseOkxCsv(text, csvAccountId, settings.contractValueUsd);
    if (trades.length === 0) {
      setCsvFeedback(warnings[0] ?? 'Nenhum trade válido encontrado no CSV.');
      return;
    }
    const added = await onImportCsvTrades(trades);
    setCsvFeedback(
      `${added} novo(s) trade(s) importado(s) de ${trades.length} linha(s) válidas (duplicados ignorados automaticamente).`
    );
    e.target.value = '';
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inverse-desk-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setJsonFeedback('Backup JSON baixado com sucesso.');
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as JournalState;
      if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.trades) || !parsed.settings) {
        setJsonFeedback('Arquivo JSON inválido: estrutura do jornal não reconhecida.');
        return;
      }
      onRestoreState(parsed);
      setJsonFeedback('Backup JSON restaurado com sucesso.');
    } catch {
      setJsonFeedback('Erro ao ler o arquivo JSON.');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-[#e6edf3]">Configurações</h1>
        <p className="text-xs text-[#8b949e]">
          Gerenciamento de contas OKX, parâmetros do contrato Inverse, metas mensais, importação de CSV e backup.
        </p>
      </div>

      {/* Sync Status & Architecture */}
      <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[#f7931a]" />
            <h2 className="text-sm font-semibold text-[#e6edf3]">
              Status da Sincronização OKX API v5 &amp; Supabase
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
              settings.syncMode === 'SUPABASE_LIVE'
                ? 'bg-[#00c896]/15 border-[#00c896]/30 text-[#00c896]'
                : 'bg-[#f7931a]/15 border-[#f7931a]/30 text-[#f7931a]'
            }`}
          >
            {settings.syncMode === 'SUPABASE_LIVE'
              ? 'Supabase + Edge Function sync-okx Ativos'
              : 'Aguardando .env.local (Fase 2)'}
          </span>
        </div>
        <p className="text-xs text-[#8b949e] leading-relaxed">
          {settings.syncMode === 'SUPABASE_LIVE' ? (
            <>
              Autenticação, banco <strong className="text-[#e6edf3]">PostgreSQL com RLS</strong> e a Edge Function{' '}
              <code className="num text-[#e6edf3]">sync-okx</code> estão publicados. Cadastre suas chaves Read-Only no secret{' '}
              <code className="num text-[#f7931a]">OKX_ACCOUNTS_JSON</code> do Supabase e clique em{' '}
              <strong className="text-[#e6edf3]">Sincronizar OKX</strong> no topo.
            </>
          ) : (
            <>
              Crie o projeto no Supabase e configure o arquivo <code className="num text-[#e6edf3]">.env.local</code> seguindo o passo a passo da{' '}
              <strong className="text-[#e6edf3]">Fase 2</strong> para ativar o login privado e persistência em nuvem.
            </>
          )}
        </p>
        <div className="text-[11px] text-[#8b949e]">
          Última sincronização registrada:{' '}
          <span className="num text-[#e6edf3]">{formatTimestampPt(settings.lastSyncAt)}</span>
        </div>
      </section>

      {/* Accounts Management */}
      <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#e6edf3]">Contas OKX Cadastradas</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="rounded-lg border border-[#1f2633] bg-[#0e121a] p-3.5 flex items-center justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#e6edf3]">{acc.name}</span>
                  <span className="rounded bg-[#191f2e] px-1.5 py-0.5 text-[10px] font-medium text-[#8b949e]">
                    {acc.type === 'MAIN' ? 'Principal' : 'Subconta'}
                  </span>
                </div>
                <div className="text-[11px] text-[#8b949e] mt-0.5">{acc.label}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-[#8b949e]">Saldo Inicial Ref.</div>
                <div className="num text-xs font-semibold text-[#f7931a]">
                  {formatBtc(acc.initialBtcBalance, { decimals: 4 })}
                </div>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleCreateSubaccount} className="flex flex-wrap items-end gap-3 pt-2 border-t border-[#1f2633]">
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] text-[#8b949e] mb-1">Adicionar Subconta</label>
            <input
              type="text"
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="Ex: Subconta 02 (Hedge)"
              className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
            />
          </div>
          <div className="w-36">
            <label className="block text-[11px] text-[#8b949e] mb-1">Saldo Inicial (BTC)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={newSubBalance}
              onChange={(e) => setNewSubBalance(e.target.value)}
              className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d3748] bg-[#191f2e] px-3.5 py-2 text-xs font-medium text-[#e6edf3] hover:border-[#f7931a] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[#f7931a]" />
            Adicionar
          </button>
        </form>
      </section>

      {/* OKX Parameters & Goals */}
      <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-[#e6edf3]">
            Parâmetros OKX (<code className="num text-[#f7931a]">BTC-USD-SWAP</code>) &amp; Metas
          </h2>
          <p className="text-xs text-[#8b949e] mt-0.5">
            Taxas padrão abaixo são usadas exclusivamente como estimativa em lançamentos manuais; dados vindos da API OKX sempre usam os valores reais liquidados.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[#8b949e] mb-1">Valor por Contrato (USD)</label>
            <input
              type="number"
              value={settings.contractValueUsd}
              onChange={(e) =>
                onUpdateSettings({ contractValueUsd: Math.max(1, parseFloat(e.target.value) || 100) })
              }
              className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#8b949e] mb-1">Taxa Maker Padrão (%)</label>
            <input
              type="number"
              step="0.005"
              value={settings.defaultMakerFeePct}
              onChange={(e) =>
                onUpdateSettings({ defaultMakerFeePct: Math.max(0, parseFloat(e.target.value) || 0) })
              }
              className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#8b949e] mb-1">Taxa Taker Padrão (%)</label>
            <input
              type="number"
              step="0.005"
              value={settings.defaultTakerFeePct}
              onChange={(e) =>
                onUpdateSettings({ defaultTakerFeePct: Math.max(0, parseFloat(e.target.value) || 0) })
              }
              className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#8b949e] mb-1">Saldo Inicial Ref. (Eq_BTC₀)</label>
            <input
              type="number"
              step="0.05"
              value={settings.referenceInitialBtc}
              onChange={(e) =>
                onUpdateSettings({
                  referenceInitialBtc: Math.max(0, parseFloat(e.target.value) || 0),
                })
              }
              className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#8b949e] mb-1">Unidade da Meta Mensal</label>
            <select
              value={settings.monthlyGoalUnit}
              onChange={(e) => onUpdateSettings({ monthlyGoalUnit: e.target.value as GoalUnit })}
              className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
            >
              <option value="PCT_BTC">% BTC (Rentabilidade)</option>
              <option value="BTC">BTC Absoluto</option>
              <option value="USD">USD Patrimonial</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[#8b949e] mb-1">Alvo da Meta Mensal</label>
            <input
              type="number"
              step="0.1"
              value={settings.monthlyGoalTarget}
              onChange={(e) =>
                onUpdateSettings({
                  monthlyGoalTarget: Math.max(0, parseFloat(e.target.value) || 0),
                })
              }
              className="w-full num rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
            />
          </div>
        </div>
      </section>

      {/* OKX CSV Importer + JSON Backup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#00c896]" />
            <h2 className="text-sm font-semibold text-[#e6edf3]">
              Importador de CSV da OKX
            </h2>
          </div>
          <p className="text-xs text-[#8b949e]">
            Contingência para importar relatórios de <em>Position history</em> ou <em>Order history</em> da OKX com deduplicação automática.
          </p>

          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] text-[#8b949e] mb-1">Conta de Destino</label>
              <select
                value={csvAccountId}
                onChange={(e) => setCsvAccountId(e.target.value)}
                className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] px-3 py-2 text-xs text-[#e6edf3]"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-[#2d3748] bg-[#0e121a] px-4 py-3 text-xs font-medium text-[#e6edf3] hover:border-[#00c896] cursor-pointer">
              <Upload className="h-4 w-4 text-[#00c896]" />
              Selecionar arquivo .CSV da OKX
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileUpload}
                className="hidden"
              />
            </label>

            {csvFeedback && (
              <div className="flex items-center gap-1.5 text-xs text-[#00c896]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{csvFeedback}</span>
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#1f2633] bg-[#131722] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#e6edf3]">Backup &amp; Restauração JSON</h2>
          <p className="text-xs text-[#8b949e]">
            Exporte ou restaure todo o histórico local (contas, trades, movimentações, snapshots e configurações).
          </p>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d3748] bg-[#191f2e] px-3.5 py-2 text-xs font-medium text-[#e6edf3] hover:border-[#f7931a] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#f7931a]" />
              Exportar JSON
            </button>

            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d3748] bg-[#191f2e] px-3.5 py-2 text-xs font-medium text-[#e6edf3] hover:border-[#3b82f6] cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-[#3b82f6]" />
              Restaurar JSON
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreJson}
                className="hidden"
              />
            </label>

            <button
              type="button"
              disabled={isBusyCloud}
              onClick={onResetDemoData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#f7931a]/30 bg-[#f7931a]/10 px-3.5 py-2 text-xs font-medium text-[#f7931a] hover:bg-[#f7931a]/20 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {settings.syncMode === 'SUPABASE_LIVE'
                ? 'Popular Demo 2026 no Supabase'
                : 'Resetar Dados Demo'}
            </button>

            {settings.syncMode === 'SUPABASE_LIVE' && onClearCloudData && (
              <button
                type="button"
                disabled={isBusyCloud}
                onClick={onClearCloudData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#ff4976]/30 bg-[#ff4976]/10 px-3.5 py-2 text-xs font-medium text-[#ff4976] hover:bg-[#ff4976]/20 disabled:opacity-50 cursor-pointer"
              >
                Limpar Banco (Pronto p/ OKX Real)
              </button>
            )}
          </div>

          {jsonFeedback && (
            <div className="text-xs text-[#00c896] pt-1">{jsonFeedback}</div>
          )}
        </section>
      </div>
    </div>
  );
};
