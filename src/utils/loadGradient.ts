export interface LoadVisual {
  label: 'Free' | 'Light' | 'Balanced' | 'Elevated' | 'Heavy';
  ratio: number; // 0..1+ relative to capacity
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  headerGradient: string;
  barGradient: string;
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
  };
}
