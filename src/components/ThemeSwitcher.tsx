import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Palette } from 'lucide-react';
import { getThemeMeta, THEMES, type ThemeId } from '../lib/themes';

interface ThemeSwitcherProps {
  theme: ThemeId;
  onChangeTheme: (next: ThemeId) => void;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ theme, onChangeTheme }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const current = getThemeMeta(theme);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Alternar tema e layout (5 versões dark)"
        className="btn-ghost inline-flex h-8 items-center gap-2 px-2.5 text-xs font-medium cursor-pointer"
      >
        <span
          className="h-2.5 w-2.5 rounded-full border border-white/25 shrink-0"
          style={{ backgroundColor: current.swatches.accent }}
        />
        <Palette className="h-3.5 w-3.5 text-[var(--text-secondary)] hidden sm:block" />
        <span className="hidden md:inline text-[var(--text-primary)]">{current.shortName}</span>
        <ChevronDown className="h-3 w-3 text-[var(--text-secondary)]" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Selecionar tema"
          className="fixed sm:absolute right-3 sm:right-0 mt-2 w-[300px] z-50 p-1.5 shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div className="px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Estilo &amp; Layout (5 Versões Dark)
          </div>
          <div className="space-y-0.5">
            {THEMES.map((t) => {
              const active = t.id === theme;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChangeTheme(t.id);
                    setOpen(false);
                  }}
                  className="w-full flex items-start justify-between gap-2.5 px-2.5 py-2 text-left transition-colors cursor-pointer"
                  style={{
                    borderRadius: 'var(--radius-control)',
                    backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center -space-x-1">
                        <span
                          className="h-3 w-3 rounded-full border border-white/20"
                          style={{ backgroundColor: t.swatches.bg }}
                        />
                        <span
                          className="h-3 w-3 rounded-full border border-white/20"
                          style={{ backgroundColor: t.swatches.accent }}
                        />
                        <span
                          className="h-3 w-3 rounded-full border border-white/20"
                          style={{ backgroundColor: t.swatches.profit }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {t.name}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)] leading-snug">
                      {t.subtitle}
                    </p>
                  </div>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--accent)]" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
