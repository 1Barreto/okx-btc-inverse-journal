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
      setErrorMsg('Não foi possível conectar ao Supabase Auth. Verifique sua rede e o .env.local.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0e14] text-[#e6edf3] flex items-center justify-center p-4">
      <div className="w-full max-w-[400px] space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f7931a]/15 border border-[#f7931a]/35">
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6 text-[#f7931a]"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path d="M4 17L10 11L14 15L20 7" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M15 7H20V12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-[#e6edf3]">
            Inverse Desk
          </h1>
          <p className="mt-1 text-xs text-[#8b949e]">
            OKX BTC-USD-SWAP • Jornal de Trading &amp; Portfólio Privado
          </p>
        </div>

        {/* Login Card */}
        <div className="rounded-xl border border-[#1f2633] bg-[#131722] p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#e6edf3]">Entrar na sua conta</h2>
            <p className="text-xs text-[#8b949e]">
              Acesso restrito ao titular. Novos cadastros públicos estão desabilitados.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#ff4976]/35 bg-[#ff4976]/10 p-3 text-xs text-[#e6edf3]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-[#ff4976] mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#8b949e] mb-1.5">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8b949e]" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] pl-9 pr-3 py-2 text-sm text-[#e6edf3] placeholder-[#8b949e]/50 focus:border-[#f7931a] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-[#8b949e] mb-1.5">
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8b949e]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-lg border border-[#1f2633] bg-[#0b0e14] pl-9 pr-10 py-2 text-sm text-[#e6edf3] placeholder-[#8b949e]/50 focus:border-[#f7931a] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2.5 top-2 rounded p-1 text-[#8b949e] hover:text-[#e6edf3] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#f7931a] px-4 py-2.5 text-sm font-semibold text-[#0b0e14] transition-opacity duration-150 hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Autenticando...' : 'Entrar no Dashboard'}
            </button>
          </form>

          {previewMode && onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="w-full rounded-lg border border-[#1f2633] bg-[#0e121a] px-3 py-2 text-xs font-medium text-[#8b949e] hover:text-[#e6edf3] cursor-pointer"
            >
              Voltar ao preview local (Fase 1)
            </button>
          )}
        </div>

        {/* Security Footer */}
        <div className="flex items-center justify-center gap-2 text-[11px] text-[#8b949e]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#00c896]" />
          <span>Protegido por Supabase Auth + Row Level Security (RLS)</span>
        </div>
      </div>
    </div>
  );
};
