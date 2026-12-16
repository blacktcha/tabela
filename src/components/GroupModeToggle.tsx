import React from 'react';
import { CategoryGroupMode } from '../utils/grouping';

interface GroupModeToggleProps {
  value: CategoryGroupMode;
  onChange: (mode: CategoryGroupMode) => void;
  size?: 'sm' | 'md';
  categoryName: string;
}

const OPTIONS: { id: CategoryGroupMode; label: string }[] = [
  { id: 'none', label: 'Padrão' },
  { id: 'brand', label: 'Marca' },
  { id: 'volume', label: 'Litragem' },
];

export function GroupModeToggle({
  value,
  onChange,
  size = 'sm',
  categoryName,
}: GroupModeToggleProps) {
  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 shrink-0"
      role="group"
      aria-label={`Agrupar ${categoryName}`}
      data-no-swipe="true"
    >
      {OPTIONS.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
              size === 'md' ? 'min-h-[38px] px-3.5 py-1.5 text-sm' : 'px-3 py-1.5 text-xs'
            } ${
              active
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
