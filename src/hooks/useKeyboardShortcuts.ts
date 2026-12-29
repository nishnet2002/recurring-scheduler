import React from 'react';

interface KeyboardShortcutsHandlers {
  disabled: boolean;
  onAddTask: () => void;
  onJumpToday: () => void;
  onToggleMode?: () => void;
  onPrevPeriod: () => void;
  onNextPeriod: () => void;
  onFocusSearch: () => void;
  onUndo: () => void;
  onOpenHelp: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * Registers discoverable desktop keyboard shortcuts while safely ignoring
 * keystrokes inside editable inputs, IME composition, or open modal dialogs.
 */
export function useKeyboardShortcuts(handlers: KeyboardShortcutsHandlers): void {
  const ref = React.useRef(handlers);
  React.useEffect(() => {
    ref.current = handlers;
  }, [handlers]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return;
      if (isEditableTarget(e.target)) return;

      const cur = ref.current;

      // Cmd/Ctrl + Z works even without focusing buttons
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        if (cur.disabled) return;
        e.preventDefault();
        cur.onUndo();
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (cur.disabled) return;

      const key = e.key;
      if (key === '?') {
        e.preventDefault();
        cur.onOpenHelp();
      } else if (key === '/') {
        e.preventDefault();
        cur.onFocusSearch();
      } else if (key === 'n' || key === 'N') {
        e.preventDefault();
        cur.onAddTask();
      } else if (key === 't' || key === 'T') {
        e.preventDefault();
        cur.onJumpToday();
      } else if (key === 'p' || key === 'P') {
        if (!cur.onToggleMode) return;
        e.preventDefault();
        cur.onToggleMode();
      } else if (key === '[') {
        e.preventDefault();
        cur.onPrevPeriod();
      } else if (key === ']') {
        e.preventDefault();
        cur.onNextPeriod();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
