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
 * Smooth multi-stop color interpolation for heatmaps and compatibility helpers.
 */
export function interpolateHeatColor(ratio: number): string {
  if (ratio <= 0) return '#E5EAE8';

  const stops: Array<{ at: number; c: [number, number, number] }> = [
    { at: 0.0, c: [189, 234, 217] },
    { at: 0.35, c: [114, 207, 167] },
    { at: 0.68, c: [61, 168, 200] },
    { at: 0.95, c: [227, 168, 53] },
    { at: 1.3, c: [214, 81, 105] },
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
      accentColor: 'var(--rs-border-strong)',
      badgeBg: 'bg-[var(--rs-surface-subtle)]',
      badgeText: 'text-[var(--rs-ink-muted)]',
      badgeBorder: 'border-[var(--rs-border)]',
      headerGradient: 'var(--rs-load-free-tint)',
      barGradient: 'var(--rs-border-strong)',
      heatCellBg: 'var(--rs-heat-0)',
      heatCellText: 'var(--rs-ink-secondary)',
    };
  }

  if (ratio <= 0.45) {
    return {
      label: 'Light',
      ratio,
      accentColor: 'var(--rs-load-light-fill)',
      badgeBg: 'bg-[var(--rs-success-bg)]',
      badgeText: 'text-[var(--rs-success-ink)]',
      badgeBorder: 'border-[var(--rs-success-border)]',
      headerGradient: 'var(--rs-load-light-tint)',
      barGradient: 'var(--rs-load-light-fill)',
      heatCellBg: interpolateHeatColor(ratio),
      heatCellText: '#09463D',
    };
  }

  if (ratio <= 0.8) {
    return {
      label: 'Balanced',
      ratio,
      accentColor: 'var(--rs-load-balanced-fill)',
      badgeBg: 'bg-[var(--rs-info-bg)]',
      badgeText: 'text-[var(--rs-info-ink)]',
      badgeBorder: 'border-[var(--rs-info-border)]',
      headerGradient: 'var(--rs-load-balanced-tint)',
      barGradient: 'var(--rs-load-balanced-fill)',
      heatCellBg: interpolateHeatColor(ratio),
      heatCellText: '#124F78',
    };
  }

  if (ratio <= 1.08) {
    return {
      label: 'Elevated',
      ratio,
      accentColor: 'var(--rs-load-elevated-fill)',
      badgeBg: 'bg-[var(--rs-warning-bg)]',
      badgeText: 'text-[var(--rs-warning-ink)]',
      badgeBorder: 'border-[var(--rs-warning-border)]',
      headerGradient: 'var(--rs-load-elevated-tint)',
      barGradient: 'var(--rs-load-elevated-fill)',
      heatCellBg: interpolateHeatColor(ratio),
      heatCellText: '#7C3F08',
    };
  }

  return {
    label: 'Heavy',
    ratio,
    accentColor: 'var(--rs-load-heavy-fill)',
    badgeBg: 'bg-[var(--rs-danger-bg)]',
    badgeText: 'text-[var(--rs-danger-ink)]',
    badgeBorder: 'border-[var(--rs-danger-border)]',
    headerGradient: 'var(--rs-load-heavy-tint)',
    barGradient: 'var(--rs-load-heavy-fill)',
    heatCellBg: interpolateHeatColor(ratio),
    heatCellText: '#9C1736',
  };
}
