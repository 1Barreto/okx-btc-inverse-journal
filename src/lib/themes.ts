export type ThemeId = 'obsidian' | 'graphite' | 'slate' | 'forest' | 'oled';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortName: string;
  subtitle: string;
  shell: 'topnav' | 'rail' | 'sidebar' | 'editorial' | 'oledbar';
  fontsLabel: string;
  swatches: {
    bg: string;
    surface: string;
    accent: string;
    profit: string;
    loss: string;
    collateral: string;
    mtm: string;
  };
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'obsidian',
    name: 'Obsidian Quiet',
    shortName: 'Obsidian',
    subtitle: 'Fey + Linear · Topbar limpa, grade 1px e botão monocromático',
    shell: 'topnav',
    fontsLabel: 'Geist + Geist Mono',
    swatches: {
      bg: '#09090B',
      surface: '#111114',
      accent: '#FAFAFA',
      profit: '#34D399',
      loss: '#F87171',
      collateral: '#D4A373',
      mtm: '#93C5FD',
    },
  },
  {
    id: 'graphite',
    name: 'Warm Graphite',
    shortName: 'Graphite',
    subtitle: 'Pedra escura quente · Rail lateral 62px, ouro fosco e barra proporcional',
    shell: 'rail',
    fontsLabel: 'Manrope + IBM Plex Sans',
    swatches: {
      bg: '#121210',
      surface: '#191816',
      accent: '#E0B872',
      profit: '#5CB88A',
      loss: '#E06C75',
      collateral: '#E0B872',
      mtm: '#7AA2F7',
    },
  },
  {
    id: 'slate',
    name: 'Midnight Slate',
    shortName: 'Slate',
    subtitle: 'Stripe + Mercury Dark · Sidebar 204px, bento 4 KPIs e índigo suave',
    shell: 'sidebar',
    fontsLabel: 'Plus Jakarta Sans + IBM Plex Mono',
    swatches: {
      bg: '#0C0E12',
      surface: '#14171F',
      accent: '#818CF8',
      profit: '#2DD4BF',
      loss: '#FB7185',
      collateral: '#FBBF24',
      mtm: '#818CF8',
    },
  },
  {
    id: 'forest',
    name: 'Forest Quant',
    shortName: 'Forest',
    subtitle: 'Editorial Quant · Pinho escuro, serifa nos totais e extrato contínuo',
    shell: 'editorial',
    fontsLabel: 'Instrument Serif + Plus Jakarta Sans',
    swatches: {
      bg: '#0A0D0C',
      surface: '#111614',
      accent: '#E8ECE9',
      profit: '#4ADE80',
      loss: '#F47272',
      collateral: '#D9A760',
      mtm: '#7DD3FC',
    },
  },
  {
    id: 'oled',
    name: 'Pure OLED',
    shortName: 'OLED',
    subtitle: 'Preto absoluto #000 · Cantos retos 4px, barra 6 métricas e calendário full',
    shell: 'oledbar',
    fontsLabel: 'Space Grotesk + JetBrains Mono',
    swatches: {
      bg: '#000000',
      surface: '#080808',
      accent: '#E4E4E7',
      profit: '#22C55E',
      loss: '#EF4444',
      collateral: '#F59E0B',
      mtm: '#60A5FA',
    },
  },
];

export const THEME_STORAGE_KEY = 'inverse_desk_theme_v1';

export function getSavedTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw && THEMES.some((t) => t.id === raw)) {
      return raw as ThemeId;
    }
  } catch {
    // ignore
  }
  return 'obsidian';
}

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
