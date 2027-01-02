import React from 'react';
import { Keyboard } from 'lucide-react';
import { ResponsiveOverlay } from './ResponsiveOverlay';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  asPage?: boolean;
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
  asPage,
}) => {
  return (
    <ResponsiveOverlay
      isOpen={isOpen}
      onClose={onClose}
      title="Keyboard Shortcuts"
      ariaLabel="Keyboard shortcuts"
      closeButtonLabel="Close keyboard shortcuts"
      headerIcon={
        <Keyboard
          className="h-5 w-5 shrink-0 text-[var(--rs-accent-text)]"
          aria-hidden="true"
        />
      }
      maxWidthClass="max-w-md"
      asPage={asPage}
    >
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
                  className="rounded-md border border-[var(--rs-border-strong)] bg-[var(--rs-surface-subtle)] px-2 py-0.5 font-mono text-[0.6875rem] font-semibold text-[var(--rs-ink)]"
                  style={{ boxShadow: '0 1px 0 var(--rs-border-strong)' }}
                >
                  {k}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </ResponsiveOverlay>
  );
};
