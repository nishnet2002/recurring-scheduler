import React from 'react';
import { getLoadVisual } from '../utils/loadGradient';

interface EffortGaugeProps {
  points: number;
  capacity: number;
  label: string;
  size?: 'sm' | 'md';
  maxSegments?: number;
  className?: string;
  interactive?: boolean;
}

/**
 * Segmented effort capacity gauge — the signature visual motif of The Quiet Almanac.
 * Renders discrete capacity pips (with overflow pips when effort exceeds capacity)
 * and exposes an accessible `role="meter"` when `interactive` is true.
 */
export const EffortGauge: React.FC<EffortGaugeProps> = ({
  points,
  capacity,
  label,
  size = 'md',
  maxSegments = 10,
  className = '',
  interactive = true,
}) => {
  const safeCap = Math.max(1, capacity);
  const safePoints = Math.max(0, points);
  const visual = getLoadVisual(safePoints, safeCap);

  // Map capacity/points cleanly onto discrete segments without crowding narrow columns
  const useDirectUnits = Math.max(safeCap, safePoints) <= maxSegments;
  const totalSlots = useDirectUnits ? Math.max(safeCap, safePoints) : maxSegments;
  const capacitySlots = useDirectUnits
    ? safeCap
    : Math.max(1, Math.min(maxSegments, Math.round((safeCap / Math.max(safeCap, safePoints)) * maxSegments)));
  const filledSlots = useDirectUnits
    ? Math.min(totalSlots, safePoints)
    : safePoints === 0
      ? 0
      : Math.max(1, Math.min(totalSlots, Math.round((safePoints / Math.max(safeCap, safePoints)) * maxSegments)));

  const heightClass = size === 'sm' ? 'h-1.5' : 'h-2';
  const gapClass = size === 'sm' ? 'gap-[3px]' : 'gap-1';

  return (
    <div
      role={interactive ? 'meter' : undefined}
      aria-hidden={interactive ? undefined : true}
      aria-label={interactive ? label : undefined}
      aria-valuemin={interactive ? 0 : undefined}
      aria-valuemax={interactive ? safeCap : undefined}
      aria-valuenow={interactive ? safePoints : undefined}
      aria-valuetext={
        interactive ? `${safePoints} of ${safeCap} points (${visual.label})` : undefined
      }
      className={`flex w-full items-center ${gapClass} ${className}`}
    >
      {Array.from({ length: totalSlots }, (_, idx) => {
        const isFilled = idx < filledSlots;
        const isOverflow = idx >= capacitySlots;
        const showCapDivider = safePoints > safeCap && idx === capacitySlots;

        return (
          <React.Fragment key={idx}>
            {showCapDivider && (
              <span
                aria-hidden="true"
                className="h-3 w-px shrink-0 bg-[var(--rs-ink-muted)]"
                title={`Target capacity: ${safeCap} pts`}
              />
            )}
            <span
              aria-hidden="true"
              data-filled={isFilled ? 'true' : 'false'}
              className={`rs-meter-segment ${heightClass} flex-1 rounded-[2px] border transition-colors duration-200 ${
                isFilled
                  ? 'border-transparent'
                  : isOverflow
                    ? 'border-[var(--rs-danger-border)] bg-transparent'
                    : 'border-transparent bg-[var(--rs-meter-track)]'
              }`}
              style={
                isFilled
                  ? {
                      backgroundColor: isOverflow
                        ? 'var(--rs-load-heavy-fill)'
                        : visual.accentColor,
                    }
                  : undefined
              }
            />
          </React.Fragment>
        );
      })}
    </div>
  );
};
