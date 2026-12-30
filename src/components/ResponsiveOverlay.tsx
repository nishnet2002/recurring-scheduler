import React from 'react';
import { X } from 'lucide-react';
import { useIsMobile } from '../hooks/useIsMobile';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';

interface ResponsiveOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  mobileTitle?: string;
  mobileSubtitle?: string;
  ariaLabel: string;
  closeButtonLabel: string;
  headerIcon?: React.ReactNode;
  maxWidthClass?: string;
  footer?: React.ReactNode;
  mobileFooter?: React.ReactNode;
  asPage?: boolean;
  children: React.ReactNode;
}

/**
 * Shared responsive overlay primitive: renders a full-page `MobilePageShell`
 * on mobile and a centered `NativeDialog` with sticky header and optional
 * sticky footer on desktop.
 */
export const ResponsiveOverlay: React.FC<ResponsiveOverlayProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  mobileTitle,
  mobileSubtitle,
  ariaLabel,
  closeButtonLabel,
  headerIcon,
  maxWidthClass = 'max-w-lg',
  footer,
  mobileFooter,
  asPage,
  children,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();

  if (!isOpen) return null;

  if (isPageMode) {
    return (
      <MobilePageShell
        title={mobileTitle ?? title}
        subtitle={mobileSubtitle ?? subtitle}
        ariaLabel={ariaLabel}
        onBack={onClose}
        footer={mobileFooter ?? footer}
      >
        <div className="rs-panel rounded-xl p-4">{children}</div>
      </MobilePageShell>
    );
  }

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass={maxWidthClass}
    >
      <div
        className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[var(--rs-border)] px-4 py-3.5 backdrop-blur-xs sm:px-5"
        style={{ backgroundColor: 'var(--rs-header-glass)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          {headerIcon}
          <div className="min-w-0">
            <h1
              id={titleId}
              className="truncate text-base font-semibold text-[var(--rs-ink)]"
            >
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-xs text-[var(--rs-ink-muted)]">{subtitle}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={closeButtonLabel}
          className="rs-btn-ghost shrink-0 cursor-pointer rounded-lg p-1.5"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-4 sm:p-5">{children}</div>

      {footer && (
        <div
          className="sticky bottom-0 z-10 flex items-center justify-between gap-2 border-t border-[var(--rs-border)] px-4 py-3 backdrop-blur-xs sm:px-5"
          style={{ backgroundColor: 'var(--rs-header-glass)' }}
        >
          {footer}
        </div>
      )}
    </NativeDialog>
  );
};
