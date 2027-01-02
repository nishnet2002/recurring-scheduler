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
  headerRight?: React.ReactNode;
  variant?: 'modal' | 'drawer';
  align?: 'center' | 'top';
  maxWidthClass?: string;
  noMobileCard?: boolean;
  noPadding?: boolean;
  contentClassName?: string;
  footer?: React.ReactNode;
  mobileFooter?: React.ReactNode;
  asPage?: boolean;
  children: React.ReactNode;
}

/**
 * Shared responsive overlay primitive: renders a full-page `MobilePageShell`
 * on mobile and a centered `NativeDialog` modal or slide-over drawer with
 * sticky header and optional sticky footer on desktop.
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
  headerRight,
  variant = 'modal',
  align = 'center',
  maxWidthClass = 'max-w-lg',
  noMobileCard = false,
  noPadding = false,
  contentClassName,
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
        headerRight={headerRight}
        footer={mobileFooter ?? footer}
      >
        {noMobileCard ? (
          children
        ) : (
          <div className="rs-panel rounded-xl p-4">{children}</div>
        )}
      </MobilePageShell>
    );
  }

  const headerContent = (
    <div className="flex min-w-0 items-center gap-2">
      {headerIcon}
      <div className="min-w-0">
        <h1
          id={titleId}
          className={`truncate font-semibold text-[var(--rs-ink)] ${
            variant === 'drawer' ? 'text-lg' : 'text-base'
          }`}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="truncate text-xs text-[var(--rs-ink-muted)]">{subtitle}</p>
        )}
      </div>
    </div>
  );

  const headerActions = (
    <div className="flex shrink-0 items-center gap-1.5">
      {headerRight}
      <button
        type="button"
        onClick={onClose}
        aria-label={closeButtonLabel}
        className="rs-btn-ghost inline-flex min-h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg p-1.5"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );

  if (variant === 'drawer') {
    return (
      <NativeDialog
        isOpen={isOpen}
        onClose={onClose}
        ariaLabelledBy={titleId}
        variant="drawer"
        maxWidthClass={maxWidthClass}
      >
        <div className="flex h-dvh flex-col bg-[var(--rs-surface)]">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--rs-border)] bg-[var(--rs-surface)] px-5 py-4">
            {headerContent}
            {headerActions}
          </div>

          <div
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${
              noPadding ? '' : 'p-5'
            } ${contentClassName ?? ''}`}
          >
            {children}
          </div>

          {footer && (
            <div className="shrink-0 border-t border-[var(--rs-border)] bg-[var(--rs-surface)] px-5 py-3">
              {footer}
            </div>
          )}
        </div>
      </NativeDialog>
    );
  }

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass={maxWidthClass}
      align={align}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 py-3 sm:px-5 sm:py-4">
        {headerContent}
        {headerActions}
      </div>

      <div className={`${noPadding ? '' : 'p-4 sm:p-5'} ${contentClassName ?? ''}`}>
        {children}
      </div>

      {footer && (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 py-3 sm:px-5">
          {footer}
        </div>
      )}
    </NativeDialog>
  );
};
