import React from 'react';

interface NativeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  ariaLabelledBy?: string;
  ariaLabel?: string;
  closedBy?: 'any' | 'closerequest' | 'none';
  maxWidthClass?: string;
  variant?: 'modal' | 'drawer';
  align?: 'center' | 'top';
  children: React.ReactNode;
}

let cachedSupportsDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (cachedSupportsDisplayTransition !== undefined) return cachedSupportsDisplayTransition;
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedSupportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedSupportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay()
  );
}

async function closeTopLayerWithFallback(dialog: HTMLDialogElement): Promise<void> {
  if (!supportsTopLayerExit() && typeof dialog.getAnimations === 'function') {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => window.setTimeout(resolve, 400)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  if (dialog.open) {
    dialog.close();
  }
}

/**
 * Accessible native <dialog> overlay wrapper using showModal(), closedby light-dismiss
 * with Safari pointerdown/pointerup fallback, and CSS top-layer entry/exit transitions.
 */
export const NativeDialog: React.FC<NativeDialogProps> = ({
  isOpen,
  onClose,
  ariaLabelledBy,
  ariaLabel,
  closedBy = 'any',
  maxWidthClass = 'max-w-lg',
  variant = 'modal',
  align = 'center',
  children,
}) => {
  const dialogRef = React.useRef<HTMLDialogElement | null>(null);
  const onCloseRef = React.useRef(onClose);
  const closingFromPropRef = React.useRef(false);

  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.removeAttribute('data-closing');
    if (!dialog.open && typeof dialog.showModal === 'function') {
      dialog.showModal();
      const primary = dialog.querySelector<HTMLElement>('[data-autofocus="true"]');
      if (primary) {
        primary.focus();
      }
    }

    const handleClose = () => {
      dialog.returnValue = '';
      dialog.removeAttribute('data-closing');
      if (!closingFromPropRef.current) {
        onCloseRef.current();
      }
      closingFromPropRef.current = false;
    };

    const handleCancel = (event: Event) => {
      if (closedBy === 'none') {
        event.preventDefault();
        return;
      }
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        void closeTopLayerWithFallback(dialog);
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);

    // Fallback light-dismiss for browsers without native closedby support (e.g. Safari)
    const needsClosedByFallback =
      closedBy === 'any' &&
      typeof HTMLDialogElement !== 'undefined' &&
      !('closedBy' in HTMLDialogElement.prototype);

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        void closeTopLayerWithFallback(dialog);
      }
      pressedOutside = false;
    };

    if (needsClosedByFallback) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      if (needsClosedByFallback) {
        dialog.removeEventListener('pointerdown', handlePointerDown);
        dialog.removeEventListener('pointerup', handlePointerUp);
      }
      if (dialog.open) {
        closingFromPropRef.current = true;
        dialog.close();
      }
    };
  }, [isOpen, closedBy]);

  if (!isOpen) return null;

  const modalMarginClass = align === 'top' ? 'mx-auto mt-3 mb-auto sm:mt-6' : 'm-auto';
  const layoutClass =
    variant === 'drawer'
      ? `ml-auto mr-0 my-0 h-dvh max-h-dvh w-full ${maxWidthClass} rounded-none border-l border-[var(--rs-border)]`
      : `${modalMarginClass} max-h-[calc(100dvh-1rem)] w-[calc(100%-1.5rem)] ${maxWidthClass} rounded-2xl border border-[var(--rs-border)] sm:max-h-[calc(100dvh-2rem)]`;

  return (
    <dialog
      ref={dialogRef}
      data-variant={variant}
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabelledBy ? undefined : ariaLabel}
      {...({ closedby: closedBy } as Record<string, string>)}
      className={`rs-modal ${layoutClass} overflow-y-auto bg-[var(--rs-surface)] p-0 text-[var(--rs-ink)] shadow-[var(--rs-shadow-lg)]`}
    >
      {children}
    </dialog>
  );
};
