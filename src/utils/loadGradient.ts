export interface LoadVisual {
  label: 'Free' | 'Light' | 'Balanced' | 'Elevated' | 'Heavy';
  ratio: number; // 0..1+ relative to capacity
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  headerGradient: string;
  barGradient: string;
  heatCellBg: string;
  heatCellText: string;
}

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function rgb(r: number, g: number, b: number): string {
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Smooth multi-stop color interpolation across:
 * 0.0 -> Slate (#F1F5F9)
 * 0.3 -> Emerald (#10B981)
 * 0.65 -> Sky/Blue (#0EA5E9)
 * 0.9 -> Amber (#F59E0B)
 * 1.2+ -> Rose/Coral (#E11D48)
 */
export function interpolateHeatColor(ratio: number): string {
  if (ratio <= 0) return '#F1F5F9';

  const stops: Array<{ at: number; c: [number, number, number] }> = [
    { at: 0.0, c: [209, 250, 229] }, // soft emerald
    { at: 0.35, c: [52, 211, 153] }, // emerald-400
    { at: 0.68, c: [56, 189, 248] }, // sky-400
    { at: 0.95, c: [251, 191, 36] }, // amber-400
    { at: 1.3, c: [244, 63, 94] },   // rose-500
  ];

  const clamped = Math.min(Math.max(ratio, 0), 1.35);
  for (let i = 0; i < stops.length - 1; i++) {
    const cur = stops[i];
    const next = stops[i + 1];
    if (clamped <= next.at) {
      const t = (clamped - cur.at) / Math.max(0.0001, next.at - cur.at);
      return rgb(
        lerp(cur.c[0], next.c[0], t),
        lerp(cur.c[1], next.c[1], t),
        lerp(cur.c[2], next.c[2], t),
      );
    }
  }
  const last = stops[stops.length - 1].c;
  return rgb(last[0], last[1], last[2]);
}

export function getLoadVisual(points: number, capacity: number): LoadVisual {
  const safeCap = Math.max(1, capacity);
  const ratio = points / safeCap;

  if (points <= 0) {
    return {
      label: 'Free',
      ratio: 0,
      accentColor: '#94A3B8',
      badgeBg: 'bg-slate-100',
      badgeText: 'text-slate-600',
      badgeBorder: 'border-slate-200',
      headerGradient:
        'var(--rs-load-free-grad, linear-gradient(135deg, #F8FAFC 0%, #F1F5F9 100%))',
      barGradient: 'linear-gradient(90deg, #E2E8F0 0%, #CBD5E1 100%)',
      heatCellBg: '#F1F5F9',
      heatCellText: '#475569',
    };
  }

  if (ratio <= 0.45) {
    return {
      label: 'Light',
      ratio,
      accentColor: '#10B981',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-800',
      badgeBorder: 'border-emerald-200',
      headerGradient:
        'var(--rs-load-light-grad, linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%))',
      barGradient: 'linear-gradient(90deg, #34D399 0%, #10B981 100%)',
      heatCellBg: interpolateHeatColor(ratio),
      heatCellText: '#064E3B',
    };
  }

  if (ratio <= 0.8) {
    return {
      label: 'Balanced',
      ratio,
      accentColor: '#0EA5E9',
      badgeBg: 'bg-sky-50',
      badgeText: 'text-sky-800',
      badgeBorder: 'border-sky-200',
      headerGradient:
        'var(--rs-load-balanced-grad, linear-gradient(135deg, #F0F9FF 0%, #DBEAFE 100%))',
      barGradient: 'linear-gradient(90deg, #34D399 0%, #0EA5E9 100%)',
      heatCellBg: interpolateHeatColor(ratio),
      heatCellText: '#0C4A6E',
    };
  }

  if (ratio <= 1.08) {
    return {
      label: 'Elevated',
      ratio,
      accentColor: '#F59E0B',
      badgeBg: 'bg-amber-50',
      badgeText: 'text-amber-900',
      badgeBorder: 'border-amber-200',
      headerGradient:
        'var(--rs-load-elevated-grad, linear-gradient(135deg, #FFFBEB 0%, #FDE68A 100%))',
      barGradient: 'linear-gradient(90deg, #38BDF8 0%, #F59E0B 100%)',
      heatCellBg: interpolateHeatColor(ratio),
      heatCellText: '#78350F',
    };
  }

  return {
    label: 'Heavy',
    ratio,
    accentColor: '#E11D48',
    badgeBg: 'bg-rose-50',
    badgeText: 'text-rose-900',
    badgeBorder: 'border-rose-200',
    headerGradient:
      'var(--rs-load-heavy-grad, linear-gradient(135deg, #FFF1F2 0%, #FECDD3 100%))',
    barGradient: 'linear-gradient(90deg, #F59E0B 0%, #E11D48 100%)',
    heatCellBg: interpolateHeatColor(ratio),
    heatCellText: '#881337',
  };
}
