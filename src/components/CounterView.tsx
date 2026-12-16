import React from 'react';
import { Category, PriceItem } from '../types';
import { formatBRL } from '../utils/format';
import {
  CategoryGroupMode,
  formatVolumeMl,
  groupCategoryItems,
  nameContainsVolume,
} from '../utils/grouping';
import { GroupModeToggle } from './GroupModeToggle';

interface CounterViewProps {
  categories: Category[];
  items: PriceItem[];
  selectedCategoryId: string | 'all';
  onEditItem: (item: PriceItem) => void;
  hasActiveFilter: boolean;
  onClearFilters: () => void;
  groupModes: Record<string, CategoryGroupMode>;
  onChangeGroupMode: (categoryId: string, mode: CategoryGroupMode) => void;
  canEdit: boolean;
}

/**
 * Modo Balcão: hides cost and profit margin for ultra-fast counter price lookup
 * without exposing supplier costs to customers nearby.
 */
export function CounterView({
  categories,
  items,
  selectedCategoryId,
  onEditItem,
  hasActiveFilter,
  onClearFilters,
  groupModes,
  onChangeGroupMode,
  canEdit,
}: CounterViewProps) {
  const groups = React.useMemo(() => {
    const target =
      selectedCategoryId === 'all'
        ? categories
        : categories.filter((c) => c.id === selectedCategoryId);

    const mapped = target.map((cat) => ({
      category: cat,
      items: items.filter((it) => it.categoryId === cat.id),
    }));

    return hasActiveFilter ? mapped.filter((g) => g.items.length > 0) : mapped;
  }, [categories, items, selectedCategoryId, hasActiveFilter]);

  if (groups.length === 0 || (items.length === 0 && hasActiveFilter)) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
        <p className="font-display text-base font-semibold text-slate-900">
          Nenhum item encontrado
        </p>
        <p className="mt-1 text-sm text-slate-500">
          Tente buscar por outro nome ou limpe a busca.
        </p>
        <button
          type="button"
          onClick={onClearFilters}
          className="mt-4 inline-flex items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
        >
          Limpar busca
        </button>
      </div>
    );
  }

  return (
    <div
      className={`grid gap-6 ${
        selectedCategoryId === 'all'
          ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3 items-start'
          : 'grid-cols-1 max-w-2xl'
      }`}
    >
      {groups.map(({ category, items: groupItems }) => {
        const mode: CategoryGroupMode = groupModes[category.id] ?? 'none';
        const subGroups = groupCategoryItems(groupItems, mode);

        return (
          <section
            key={category.id}
            className="rounded-xl border border-slate-200 bg-white overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
              <div className="flex items-baseline gap-2 min-w-0">
                <h2 className="font-display text-xl font-bold text-slate-900 truncate">
                  {category.name}
                </h2>
                <span className="font-mono text-sm tabular-nums text-slate-400 shrink-0">
                  {groupItems.length}
                </span>
              </div>
              {groupItems.length > 1 && (
                <GroupModeToggle
                  value={mode}
                  onChange={(m) => onChangeGroupMode(category.id, m)}
                  categoryName={category.name}
                />
              )}
            </div>

            {groupItems.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-400">Nenhum item cadastrado.</p>
            ) : (
              <div>
                {subGroups.map((subGroup) => (
                  <div key={subGroup.key}>
                    {mode !== 'none' && (
                      <div className="px-5 py-2 bg-slate-50 border-y border-slate-100 flex items-baseline gap-2 text-sm">
                        <span className="font-display font-semibold text-slate-700">
                          {subGroup.label}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs tabular-nums text-slate-400">
                          {subGroup.items.length}
                        </span>
                      </div>
                    )}
                    <ul className="divide-y divide-slate-100">
                      {subGroup.items.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            className="w-full flex items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700"
                            title={canEdit ? 'Clique para editar preço' : 'Clique para ver detalhes'}
                          >
                            <span className="text-lg font-medium text-slate-900 leading-snug">
                              {item.name}
                              {item.volumeMl && !nameContainsVolume(item.name) && (
                                <span className="ml-1.5 font-mono text-sm font-normal text-slate-400 tabular-nums">
                                  · {formatVolumeMl(item.volumeMl)}
                                </span>
                              )}
                            </span>
                            <span
                              className={`font-mono text-xl font-bold tabular-nums whitespace-nowrap shrink-0 ${
                                item.counterPrice !== null
                                  ? 'text-teal-800'
                                  : 'font-sans text-sm font-semibold text-amber-700'
                              }`}
                            >
                              {item.counterPrice !== null
                                ? formatBRL(item.counterPrice)
                                : 'Sem preço'}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
