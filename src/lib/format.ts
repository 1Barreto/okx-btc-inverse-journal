export function formatBtc(
  value: number,
  options?: { signed?: boolean; decimals?: number; showUnit?: boolean; compactSats?: boolean }
): string {
  const { signed = false, decimals = 4, showUnit = true, compactSats = false } = options ?? {};
  const abs = Math.abs(value);

  if (compactSats && abs > 0 && abs < 0.001) {
    const sats = Math.round(value * 100_000_000);
    const sign = signed && sats > 0 ? '+' : '';
    const absSats = Math.abs(sats);
    const formattedSats =
      absSats >= 10_000
        ? `${sign}${sats < 0 ? '-' : ''}${(absSats / 1_000).toFixed(1)}k`
        : `${sign}${sats.toLocaleString('pt-BR')}`;
    return showUnit ? `${formattedSats} sats` : formattedSats;
  }

  const effectiveDecimals = abs > 0 && abs < 0.001 && decimals < 5 ? 5 : decimals;
  const sign = signed && value > 0.00000001 ? '+' : value < -0.00000001 ? '-' : '';
  const formatted = abs.toFixed(effectiveDecimals);
  return showUnit ? `${sign}${formatted} BTC` : `${sign}${formatted}`;
}

export function formatUsd(
  value: number,
  options?: { signed?: boolean; compact?: boolean; decimals?: number }
): string {
  const { signed = false, compact = false, decimals = 0 } = options ?? {};
  const abs = Math.abs(value);
  const sign = signed && value > 0.005 ? '+' : value < -0.005 ? '-' : '';

  if (compact) {
    if (abs >= 1_000_000) {
      return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    }
    if (abs >= 10_000) {
      return `${sign}$${(abs / 1_000).toFixed(1)}k`;
    }
    if (abs >= 1_000) {
      return `${sign}$${(abs / 1_000).toFixed(2)}k`;
    }
  }

  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}$${formatted}`;
}

export function formatPrice(value: number): string {
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function formatPct(value: number, options?: { signed?: boolean; decimals?: number }): string {
  const { signed = true, decimals = 2 } = options ?? {};
  const sign = signed && value > 0.0005 ? '+' : value < -0.0005 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(decimals)}%`;
}

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export const WEEKDAYS_PT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

export function formatDatePt(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

export function formatDateLongPt(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${d} de ${MONTH_NAMES_PT[m - 1]} de ${y}`;
}

export function formatTimestampPt(isoStr: string): string {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getDistanceToLiqPct(side: 'LONG' | 'SHORT', markPx: number, liqPx: number): number {
  if (!markPx || !liqPx) return 0;
  if (side === 'LONG') {
    return ((markPx - liqPx) / markPx) * 100;
  }
  return ((liqPx - markPx) / markPx) * 100;
}
