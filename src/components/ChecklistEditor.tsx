import React from 'react';
import { ListChecks, Plus, Trash2 } from 'lucide-react';
import type { ChecklistItem } from '../types/schedule';
import { createUniqueItemId, sanitizeDisplayText } from '../utils/textSafety';

interface ChecklistEditorProps {
  items: ChecklistItem[];
  onChange: (next: ChecklistItem[]) => void;
  maxItems?: number;
}

export const ChecklistEditor: React.FC<ChecklistEditorProps> = ({
  items,
  onChange,
  maxItems = 8,
}) => {
  const [draftText, setDraftText] = React.useState('');
  const inputId = React.useId();

  const addItem = () => {
    const text = sanitizeDisplayText(draftText);
    if (!text || items.length >= maxItems) return;
    const id = createUniqueItemId('step');
    onChange([...items, { id, text }]);
    setDraftText('');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label
          htmlFor={inputId}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--rs-ink-secondary)]"
        >
          <ListChecks className="h-3.5 w-3.5 text-[var(--rs-accent-text)]" aria-hidden="true" />
          Mini-checklist{' '}
          <span className="font-normal text-[var(--rs-ink-muted)]">
            (optional, {items.length}/{maxItems})
          </span>
        </label>
      </div>

      {items.length < maxItems && (
        <div className="flex items-center gap-2">
          <input
            id={inputId}
            type="text"
            value={draftText}
            enterKeyHint="done"
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                addItem();
              }
            }}
            placeholder="e.g., Check NAS health"
            className="rs-input min-h-10 min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-base sm:min-h-8 sm:text-xs"
          />
          <button
            type="button"
            disabled={!draftText.trim()}
            onClick={addItem}
            className="rs-btn-secondary inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-8"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add step
          </button>
        </div>
      )}

      {items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((item, idx) => (
            <li key={item.id} className="flex items-center gap-2">
              <input
                type="text"
                aria-label={`Checklist step ${idx + 1}`}
                value={item.text}
                onChange={(e) => {
                  const next = items.with(idx, { ...item, text: e.target.value });
                  onChange(next);
                }}
                className="rs-input min-h-10 min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-base sm:min-h-8 sm:text-xs"
              />
              <button
                type="button"
                onClick={() => onChange(items.filter((i) => i.id !== item.id))}
                aria-label={`Remove checklist step ${idx + 1}`}
                className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg border border-[var(--rs-border)] bg-[var(--rs-surface)] text-[var(--rs-ink-muted)] hover:border-[var(--rs-danger-border)] hover:bg-[var(--rs-danger-bg)] hover:text-[var(--rs-danger-ink)] sm:min-h-8 sm:min-w-8"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
