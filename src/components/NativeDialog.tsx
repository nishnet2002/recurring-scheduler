import React from 'react';

interface NativeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  ariaLabelledBy: string;
  closedBy?: 'any' | 'closerequest' | 'none';
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Accessible native <dialog> modal wrapper using showModal(), closedby light-dismiss
 * with Safari pointerdown/pointerup fallback, and CSS overscroll containment.
 */
export const NativeDialog: React.FC<NativeDialogProps> = ({
  isOpen,
  onClose,
  ariaLabelledBy,
  closedBy = 'any',
  maxWidthClass = 'max-w-lg',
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

    if (!dialog.open && typeof dialog.showModal === 'function') {
      dialog.showModal();
      const primary = dialog.querySelector<HTMLElement>('[data-autofocus="true"]');
      if (primary) {
        primary.focus();
      }
    }

    const handleClose = () => {
      dialog.returnValue = '';
      if (!closingFromPropRef.current) {
        onCloseRef.current();
      }
      closingFromPropRef.current = false;
    };

    dialog.addEventListener('close', handleClose);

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
        dialog.close();
      }
      pressedOutside = false;
    };

    if (needsClosedByFallback) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={ariaLabelledBy}
      {...({ closedby: closedBy } as Record<string, string>)}
      className={`rs-modal m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] ${maxWidthClass} overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl sm:max-h-[calc(100dvh-2rem)]`}
    >
      {children}
    </dialog>
  );
};
