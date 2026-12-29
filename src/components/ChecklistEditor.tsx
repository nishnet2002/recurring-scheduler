import React from 'react';
import { ListChecks, Plus, Trash2 } from 'lucide-react';
import type { ChecklistItem } from '../types/schedule';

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
    const text = draftText.trim();
    if (!text || items.length >= maxItems) return;
    const id = `step-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    onChange([...items, { id, text }]);
    setDraftText('');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label
          htmlFor={inputId}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
        >
          <ListChecks className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
          Mini-checklist <span className="font-normal text-slate-600">(optional, {items.length}/{maxItems})</span>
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
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base text-slate-900 focus:border-indigo-500 focus:outline-none sm:min-h-8 sm:text-xs"
          />
          <button
            type="button"
            disabled={!draftText.trim()}
            onClick={addItem}
            className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-8"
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
                className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base text-slate-900 focus:border-indigo-500 focus:outline-none sm:min-h-8 sm:text-xs"
              />
              <button
                type="button"
                onClick={() => onChange(items.filter((i) => i.id !== item.id))}
                aria-label={`Remove checklist step ${idx + 1}`}
                className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-700 sm:min-h-8 sm:min-w-8"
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
