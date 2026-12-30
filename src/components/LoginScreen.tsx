import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface LoginScreenProps {
  onSuccess?: () => void;
  previewMode?: boolean;
  onExitPreview?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onSuccess,
  previewMode = false,
  onExitPreview,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (previewMode || !supabase) {
      setErrorMsg(
        'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.local para autenticar.'
      );
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        if (error.message.toLowerCase().includes('invalid login credentials')) {
          setErrorMsg('E-mail ou senha incorretos. Verifique suas credenciais.');
        } else {
          setErrorMsg(error.message);
        }
        return;
      }

      onSuccess?.();
    } catch {
      setErrorMsg('Não foi possível conectar ao Supabase Auth.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)' }}
    >
      <div className="w-full max-w-[380px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <div
            className="flex h-10 w-10 items-center justify-center text-sm font-bold"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            I
          </div>
          <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Inverse Desk
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            OKX BTC-USD-SWAP · Portfólio Privado
          </p>
        </div>

        <div className="surface-card p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Entrar na sua conta</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Acesso restrito ao titular. Novos cadastros públicos desabilitados.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 text-xs text-[var(--text-primary)]"
              style={{
                backgroundColor: 'var(--loss-soft)',
                border: '1px solid var(--loss-border)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--loss)' }} />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  className="input-field w-full pl-9 pr-3 py-2 text-sm placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="input-field w-full pl-9 pr-10 py-2 text-sm placeholder:text-[var(--text-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2.5 top-2 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full px-4 py-2.5 text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Autenticando...' : 'Entrar no Dashboard'}
            </button>
          </form>

          {previewMode && onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="btn-ghost w-full px-3 py-2 text-xs font-medium cursor-pointer"
            >
              Voltar ao preview local
            </button>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--text-secondary)]">
          <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--profit)' }} />
          <span>Supabase Auth · Row Level Security (RLS)</span>
        </div>
      </div>
    </div>
  );
};
