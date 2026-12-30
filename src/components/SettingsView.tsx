import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Palette,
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
import { THEMES, type ThemeId } from '../lib/themes';
import { parseOkxCsv } from '../lib/accounting';
import { formatBtc, formatTimestampPt } from '../lib/format';

interface SettingsViewProps {
  theme: ThemeId;
  onChangeTheme: (next: ThemeId) => void;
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
  theme,
  onChangeTheme,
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
        <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">Configurações</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Aparência (5 temas dark), contas OKX, parâmetros do contrato Inverse, metas, CSV e backup.
        </p>
      </div>

      {/* 5 Dark Themes Picker */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Aparência &amp; Layout (5 Versões Dark)
            </h2>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)]">
            Também alternável pelo menu no topo
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {THEMES.map((t) => {
            const active = t.id === theme;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTheme(t.id)}
                className="text-left p-3.5 transition-all cursor-pointer"
                style={{
                  borderRadius: 'var(--radius-control)',
                  backgroundColor: active ? 'var(--bg-elevated)' : 'var(--bg-surface-2)',
                  border: active ? '1px solid var(--accent)' : '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">{t.name}</span>
                  {active && <Check className="h-3.5 w-3.5 text-[var(--accent)]" />}
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)] leading-snug">
                  {t.subtitle}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    {[t.swatches.bg, t.swatches.surface, t.swatches.accent, t.swatches.profit, t.swatches.loss, t.swatches.collateral].map(
                      (hex, idx) => (
                        <span
                          key={idx}
                          className="h-3 w-3 rounded-full border border-white/20"
                          style={{ backgroundColor: hex }}
                        />
                      )
                    )}
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)]">{t.fontsLabel}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Sync Status */}
      <section className="surface-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Status da Sincronização OKX API v5 &amp; Supabase
            </h2>
          </div>
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium"
            style={{
              borderRadius: 'var(--radius-pill)',
              backgroundColor: settings.syncMode === 'SUPABASE_LIVE' ? 'var(--profit-soft)' : 'var(--collateral-soft)',
              color: settings.syncMode === 'SUPABASE_LIVE' ? 'var(--profit)' : 'var(--collateral)',
            }}
          >
            {settings.syncMode === 'SUPABASE_LIVE'
              ? 'Supabase + Edge Function sync-okx Ativos'
              : 'Aguardando .env.local'}
          </span>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          {settings.syncMode === 'SUPABASE_LIVE' ? (
            <>
              Autenticação, banco <strong className="text-[var(--text-primary)]">PostgreSQL com RLS</strong> e a Edge Function{' '}
              <code className="num text-[var(--text-primary)]">sync-okx</code> estão publicados. Para adicionar subcontas, cadastre{' '}
              <code className="num text-[var(--text-primary)]">OKX_SUB1_API_KEY</code>,{' '}
              <code className="num text-[var(--text-primary)]">OKX_SUB1_SECRET_KEY</code> e{' '}
              <code className="num text-[var(--text-primary)]">OKX_SUB1_PASSPHRASE</code> nos Secrets do Supabase.
            </>
          ) : (
            <>Configure <code className="num">.env.local</code> com as chaves públicas do Supabase para ativar Login + RLS.</>
          )}
        </p>
        <div className="text-[11px] text-[var(--text-secondary)]">
          Última sincronização:{' '}
          <span className="num text-[var(--text-primary)]">{formatTimestampPt(settings.lastSyncAt)}</span>
        </div>
      </section>

      {/* Accounts Management */}
      <section className="surface-card p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Contas OKX Cadastradas</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {accounts.map((acc) => (
            <div key={acc.id} className="surface-sub p-3.5 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">{acc.name}</span>
                  <span
                    className="px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderRadius: '4px' }}
                  >
                    {acc.type === 'MAIN' ? 'Principal' : 'Subconta'}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{acc.label}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-[var(--text-secondary)]">Saldo Inicial Ref.</div>
                <div className="num text-xs font-medium" style={{ color: 'var(--collateral)' }}>
                  {formatBtc(acc.initialBtcBalance)}
                </div>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleCreateSubaccount} className="flex flex-wrap items-end gap-3 pt-3 border-t border-[var(--border-subtle)]">
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Adicionar Subconta</label>
            <input
              type="text"
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="Ex: Subconta 01"
              className="input-field w-full px-3 py-2 text-xs"
            />
          </div>
          <div className="w-36">
            <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Saldo Inicial (BTC)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={newSubBalance}
              onChange={(e) => setNewSubBalance(e.target.value)}
              className="input-field num w-full px-3 py-2 text-xs"
            />
          </div>
          <button type="submit" className="btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer">
            <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
            Adicionar
          </button>
        </form>
      </section>

      {/* OKX Parameters & Goals */}
      <section className="surface-card p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Parâmetros OKX (<code className="num" style={{ color: 'var(--collateral)' }}>BTC-USD-SWAP</code>) &amp; Metas
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Taxas padrão usadas apenas em lançamentos manuais; dados sincronizados da API OKX usam sempre os valores reais liquidados.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Valor por Contrato (USD)</label>
            <input
              type="number"
              value={settings.contractValueUsd}
              onChange={(e) =>
                onUpdateSettings({ contractValueUsd: Math.max(1, parseFloat(e.target.value) || 100) })
              }
              className="input-field num w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Taxa Maker Padrão (%)</label>
            <input
              type="number"
              step="0.005"
              value={settings.defaultMakerFeePct}
              onChange={(e) =>
                onUpdateSettings({ defaultMakerFeePct: Math.max(0, parseFloat(e.target.value) || 0) })
              }
              className="input-field num w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Taxa Taker Padrão (%)</label>
            <input
              type="number"
              step="0.005"
              value={settings.defaultTakerFeePct}
              onChange={(e) =>
                onUpdateSettings({ defaultTakerFeePct: Math.max(0, parseFloat(e.target.value) || 0) })
              }
              className="input-field num w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Saldo Inicial Ref. (Eq_BTC₀)</label>
            <input
              type="number"
              step="0.001"
              value={settings.referenceInitialBtc}
              onChange={(e) =>
                onUpdateSettings({ referenceInitialBtc: Math.max(0, parseFloat(e.target.value) || 0) })
              }
              className="input-field num w-full px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Unidade da Meta Mensal</label>
            <select
              value={settings.monthlyGoalUnit}
              onChange={(e) => onUpdateSettings({ monthlyGoalUnit: e.target.value as GoalUnit })}
              className="input-field w-full px-3 py-2 text-xs"
            >
              <option value="PCT_BTC">% BTC (Rentabilidade)</option>
              <option value="BTC">BTC Absoluto</option>
              <option value="USD">USD Patrimonial</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Alvo da Meta Mensal</label>
            <input
              type="number"
              step="0.1"
              value={settings.monthlyGoalTarget}
              onChange={(e) =>
                onUpdateSettings({ monthlyGoalTarget: Math.max(0, parseFloat(e.target.value) || 0) })
              }
              className="input-field num w-full px-3 py-2 text-xs"
            />
          </div>
        </div>
      </section>

      {/* CSV & JSON */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="surface-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4" style={{ color: 'var(--profit)' }} />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Importador de CSV da OKX</h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Importe relatórios de <em>Position history</em> ou <em>Order history</em> com deduplicação automática.
          </p>
          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Conta de Destino</label>
              <select
                value={csvAccountId}
                onChange={(e) => setCsvAccountId(e.target.value)}
                className="input-field w-full px-3 py-2 text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <label className="btn-ghost flex items-center justify-center gap-2 border-dashed px-4 py-3 text-xs font-medium cursor-pointer">
              <Upload className="h-4 w-4" style={{ color: 'var(--profit)' }} />
              Selecionar arquivo .CSV da OKX
              <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} className="hidden" />
            </label>
            {csvFeedback && (
              <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--profit)' }}>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{csvFeedback}</span>
              </div>
            )}
          </div>
        </section>

        <section className="surface-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Backup &amp; Restauração JSON</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Exporte ou restaure todo o histórico (contas, trades, movimentações, snapshots e configurações).
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button type="button" onClick={handleExportJson} className="btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer">
              <Download className="h-3.5 w-3.5" style={{ color: 'var(--collateral)' }} />
              Exportar JSON
            </button>
            <label className="btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer">
              <Upload className="h-3.5 w-3.5" style={{ color: 'var(--mtm)' }} />
              Restaurar JSON
              <input type="file" accept=".json,application/json" onChange={handleRestoreJson} className="hidden" />
            </label>
            <button
              type="button"
              disabled={isBusyCloud}
              onClick={onResetDemoData}
              className="btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {settings.syncMode === 'SUPABASE_LIVE' ? 'Popular Demo 2026' : 'Resetar Demo'}
            </button>
            {settings.syncMode === 'SUPABASE_LIVE' && onClearCloudData && (
              <button
                type="button"
                disabled={isBusyCloud}
                onClick={onClearCloudData}
                className="px-3.5 py-2 text-xs font-medium disabled:opacity-50 cursor-pointer"
                style={{
                  borderRadius: 'var(--radius-control)',
                  backgroundColor: 'var(--loss-soft)',
                  border: '1px solid var(--loss-border)',
                  color: 'var(--loss)',
                }}
              >
                Limpar Banco
              </button>
            )}
          </div>
          {jsonFeedback && <div className="text-xs pt-1" style={{ color: 'var(--profit)' }}>{jsonFeedback}</div>}
        </section>
      </div>
    </div>
  );
};
