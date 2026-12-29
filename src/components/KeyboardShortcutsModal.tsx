import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { NativeDialog } from './NativeDialog';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string[]; description: string }> = [
  { keys: ['P'], description: 'Switch between Today and Plan modes' },
  { keys: ['N'], description: 'Add a new recurring task' },
  { keys: ['T'], description: 'Jump to Today' },
  { keys: ['['], description: 'Previous week or month' },
  { keys: [']'], description: 'Next week or month' },
  { keys: ['/'], description: 'Focus task search filter' },
  { keys: ['⌘', 'Z'], description: 'Undo last change (Ctrl+Z on Windows/Linux)' },
  { keys: ['←', '→'], description: 'Switch Plan tabs when the tab bar is focused' },
  { keys: ['?'], description: 'Open this keyboard shortcuts guide' },
];

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const titleId = React.useId();
  if (!isOpen) return null;

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass="max-w-md"
    >
      <div
        className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--rs-border)] px-5 py-3.5 backdrop-blur-xs"
        style={{ backgroundColor: 'var(--rs-header-glass)' }}
      >
        <div className="flex items-center gap-2">
          <Keyboard className="h-5 w-5 text-[var(--rs-accent-text)]" aria-hidden="true" />
          <h1 id={titleId} className="text-base font-semibold text-[var(--rs-ink)]">
            Keyboard Shortcuts
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close keyboard shortcuts"
          className="rs-btn-ghost cursor-pointer rounded-lg p-1.5"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-5">
        <ul className="divide-y divide-[var(--rs-border)]">
          {SHORTCUTS.map((item) => (
            <li
              key={item.description}
              className="flex items-center justify-between gap-3 py-2.5 text-xs"
            >
              <span className="text-[var(--rs-ink-secondary)]">{item.description}</span>
              <span className="flex shrink-0 items-center gap-1">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="rounded-md border border-[var(--rs-border-strong)] bg-[var(--rs-surface-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--rs-ink)]"
                    style={{ boxShadow: '0 1px 0 var(--rs-border-strong)' }}
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </NativeDialog>
  );
};
