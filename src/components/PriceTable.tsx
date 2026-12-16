import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Calculator,
  Check,
  ImageIcon,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  Category,
  PriceItem,
  SortDirection,
  SortField,
} from '../types';
import {
  calcCounterFromMargin,
  calcProfitPercent,
  calcProfitValue,
  formatBRL,
  formatInputBR,
  formatPercent,
  parseBRNumber,
} from '../utils/format';
import {
  calcDoseMetrics,
  CategoryGroupMode,
  DEFAULT_DOSE_ML,
  extractVolumeMlFromName,
  formatVolumeMl,
  getEffectiveVolumeMl,
  groupCategoryItems,
  isDosesCategoryName,
  isDrinkCategoryName,
  isSpiritBottlesCategoryName,
  parseVolumeToMl,
} from '../utils/grouping';
import { GroupModeToggle } from './GroupModeToggle';
import { DoseCalculatorPanel } from './DoseCalculatorPanel';

type EditableField = 'name' | 'volumeMl' | 'costPrice' | 'counterPrice' | 'profitPercent';

interface ActiveCell {
  itemId: string;
  field: EditableField;
}

interface PriceTableProps {
  categories: Category[];
  items: PriceItem[];
  spiritBottles: PriceItem[];
  selectedCategoryId: string | 'all';
  sortField: SortField;
  sortDirection: SortDirection;
  onToggleSort: (field: SortField) => void;
  onUpdateItem: (id: string, patch: Partial<Omit<PriceItem, 'id'>>) => void;
  onQuickAddItem: (
    categoryId: string,
    name: string,
    costPrice: number | null,
    counterPrice: number | null,
    volumeMl?: number | null
  ) => void;
  onEditItemModal: (item: PriceItem) => void;
  onDeleteItem: (item: PriceItem) => void;
  onOpenNewItem: (categoryId?: string) => void;
  hasActiveFilter: boolean;
  onClearFilters: () => void;
  groupModes: Record<string, CategoryGroupMode>;
  onChangeGroupMode: (categoryId: string, mode: CategoryGroupMode) => void;
  onApplyDoseCost: (
    itemId: string,
    costPerDose: number,
    counterPrice: number | null,
    meta?: { doseVolumeMl?: number; sourceBottleId?: string | null }
  ) => void;
  onSyncBottlesToDoses: (targetDosesCatId?: string, sourceCatId?: string) => void;
  canEdit: boolean;
}

export function PriceTable({
  categories,
  items,
  spiritBottles,
  selectedCategoryId,
  sortField,
  sortDirection,
  onToggleSort,
  onUpdateItem,
  onQuickAddItem,
  onEditItemModal,
  onDeleteItem,
  onOpenNewItem,
  hasActiveFilter,
  onClearFilters,
  groupModes,
  onChangeGroupMode,
  onApplyDoseCost,
  onSyncBottlesToDoses,
  canEdit,
}: PriceTableProps) {
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [quickAddCatId, setQuickAddCatId] = useState<string | null>(null);
  const [openDoseCalcCatId, setOpenDoseCalcCatId] = useState<string | null>(null);

  const cellInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!canEdit) {
      setActiveCell(null);
      setQuickAddCatId(null);
      setOpenDoseCalcCatId(null);
    }
  }, [canEdit]);

  useEffect(() => {
    if (activeCell) {
      cellInputRef.current?.focus();
      cellInputRef.current?.select();
    }
  }, [activeCell]);

  const startEditing = (item: PriceItem, field: EditableField) => {
    if (!canEdit) return;
    if (field === 'profitPercent' && (item.costPrice === null || item.costPrice <= 0)) {
      setActiveCell({ itemId: item.id, field: 'costPrice' });
      setDraftValue(formatInputBR(item.costPrice));
      return;
    }
    setActiveCell({ itemId: item.id, field });
    if (field === 'name') {
      setDraftValue(item.name);
    } else if (field === 'volumeMl') {
      setDraftValue(
        item.volumeMl !== null && item.volumeMl !== undefined && item.volumeMl > 0
          ? String(item.volumeMl)
          : ''
      );
    } else if (field === 'costPrice') {
      setDraftValue(formatInputBR(item.costPrice));
    } else if (field === 'counterPrice') {
      setDraftValue(formatInputBR(item.counterPrice));
    } else {
      const pct = calcProfitPercent(item.costPrice, item.counterPrice);
      setDraftValue(pct !== null && pct >= 0 ? formatInputBR(pct) : '');
    }
  };

  const commitEditing = (item: PriceItem, field: EditableField, moveNext?: EditableField | null) => {
    let nextCounterPrice = item.counterPrice;
    let nextVolumeMl = item.volumeMl ?? null;

    if (field === 'name') {
      const trimmed = draftValue.trim();
      if (trimmed && trimmed !== item.name) {
        onUpdateItem(item.id, { name: trimmed });
      }
    } else if (field === 'volumeMl') {
      const parsed = parseVolumeToMl(draftValue);
      nextVolumeMl = parsed;
      if (parsed !== (item.volumeMl ?? null)) {
        onUpdateItem(item.id, { volumeMl: parsed });
      }
    } else if (field === 'costPrice') {
      const parsed = parseBRNumber(draftValue);
      if (parsed !== item.costPrice) {
        onUpdateItem(item.id, { costPrice: parsed });
      }
    } else if (field === 'counterPrice') {
      const parsed = parseBRNumber(draftValue);
      nextCounterPrice = parsed;
      if (parsed !== item.counterPrice) {
        onUpdateItem(item.id, { counterPrice: parsed });
      }
    } else if (field === 'profitPercent') {
      const parsedPct = parseBRNumber(draftValue);
      if (parsedPct !== null && item.costPrice !== null && item.costPrice > 0) {
        const computed = calcCounterFromMargin(item.costPrice, parsedPct);
        if (computed !== null) {
          nextCounterPrice = computed;
          if (computed !== item.counterPrice) {
            onUpdateItem(item.id, { counterPrice: computed });
          }
        }
      }
    }

    if (moveNext) {
      const updatedItem: PriceItem = {
        ...item,
        name: field === 'name' && draftValue.trim() ? draftValue.trim() : item.name,
        volumeMl: nextVolumeMl,
        costPrice: field === 'costPrice' ? parseBRNumber(draftValue) : item.costPrice,
        counterPrice: nextCounterPrice,
      };
      startEditing(updatedItem, moveNext);
    } else {
      setActiveCell(null);
    }
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    item: PriceItem,
    field: EditableField,
    isDrink: boolean
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEditing(item, field, null);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setActiveCell(null);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const hasCost =
        field === 'costPrice'
          ? (parseBRNumber(draftValue) ?? 0) > 0
          : item.costPrice !== null && item.costPrice > 0;
      const base: EditableField[] = isDrink
        ? ['name', 'volumeMl', 'costPrice', 'counterPrice']
        : ['name', 'costPrice', 'counterPrice'];
      const order: EditableField[] = hasCost ? [...base, 'profitPercent'] : base;
      const idx = order.indexOf(field);
      const nextIdx = e.shiftKey ? idx - 1 : idx + 1;
      if (nextIdx >= 0 && nextIdx < order.length) {
        commitEditing(item, field, order[nextIdx]);
      } else {
        commitEditing(item, field, null);
      }
    }
  };

  const bottleMap = React.useMemo(
    () => new Map(spiritBottles.map((b) => [b.id, b])),
    [spiritBottles]
  );

  // Group visible items by category
  const visibleGroups = React.useMemo(() => {
    const targetCategories =
      selectedCategoryId === 'all'
        ? categories
        : categories.filter((c) => c.id === selectedCategoryId);

    const groups = targetCategories.map((cat) => ({
      category: cat,
      items: items.filter((it) => it.categoryId === cat.id),
    }));

    if (selectedCategoryId === 'all' && hasActiveFilter) {
      return groups.filter((g) => g.items.length > 0);
    }

    return groups;
  }, [categories, items, selectedCategoryId, hasActiveFilter]);

  if (categories.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
        <p className="font-display text-lg font-semibold text-slate-900">
          Nenhuma categoria cadastrada
        </p>
        <p className="mt-1 text-base text-slate-500">
          Crie uma categoria na barra lateral ou importe uma planilha CSV para começar.
        </p>
      </div>
    );
  }

  if (visibleGroups.length === 0 || (items.length === 0 && hasActiveFilter)) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white py-16 px-6 text-center">
        <p className="font-display text-lg font-semibold text-slate-900">
          Nenhum item encontrado
        </p>
        <p className="mt-1 text-base text-slate-500">
          Tente buscar por outro nome ou limpe os filtros ativos.
        </p>
        <button
          type="button"
          onClick={onClearFilters}
          className="mt-4 inline-flex items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-base font-medium text-slate-700 hover:bg-slate-50 transition-colors"
        >
          Limpar filtros
        </button>
      </div>
    );
  }

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-500" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-teal-700" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-teal-700" />
    );
  };

  return (
    <div className="space-y-8">
      {visibleGroups.map(({ category, items: groupItems }) => {
        const missingPriceCount = groupItems.filter((i) => i.counterPrice === null).length;
        const groupMode: CategoryGroupMode = groupModes[category.id] ?? 'none';
        const subGroups = groupCategoryItems(groupItems, groupMode);
        const isDoses = isDosesCategoryName(category.name);
        const isSpiritBottles = isSpiritBottlesCategoryName(category.name);
        const isDrink = isDrinkCategoryName(category.name);
        const colSpan = (isDrink ? 6 : 5) + (canEdit ? 1 : 0);
        const doseCalcOpen = canEdit && openDoseCalcCatId === category.id;

        return (
          <section key={category.id} aria-labelledby={`cat-heading-${category.id}`} className="space-y-2.5">
            {/* Category section header (clean unboxed metadata + grouping toggle) */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h2
                  id={`cat-heading-${category.id}`}
                  className="font-display text-xl font-bold text-slate-900 truncate"
                >
                  {category.name}
                </h2>
                <span className="text-sm text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                  {groupItems.length} {groupItems.length === 1 ? 'item' : 'itens'}
                  {isDoses && (
                    <>
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span>65 ml/dose</span>
                    </>
                  )}
                  {missingPriceCount > 0 && (
                    <>
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-amber-700 font-medium">
                        {missingPriceCount} sem preço
                      </span>
                    </>
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canEdit && isSpiritBottles && groupItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSyncBottlesToDoses(undefined, category.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/80 px-3 py-1.5 text-sm font-medium text-teal-800 hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
                    title="Copia e atualiza o custo da dose de 65 ml na categoria Doses"
                  >
                    <span>Enviar p/ Doses (65 ml)</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>
                )}

                {canEdit && isDoses && spiritBottles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSyncBottlesToDoses(category.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
                    title="Importa os itens de Garrafas Destilados e calcula o custo de 65 ml"
                  >
                    <ArrowDownToLine className="h-4 w-4 shrink-0" />
                    <span>Puxar garrafas ({spiritBottles.length})</span>
                  </button>
                )}

                {canEdit && isDoses && (
                  <button
                    type="button"
                    onClick={() =>
                      setOpenDoseCalcCatId(doseCalcOpen ? null : category.id)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      doseCalcOpen
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Calculator className="h-4 w-4 shrink-0" />
                    <span>Calcular dose</span>
                  </button>
                )}

                {groupItems.length > 1 && (
                  <GroupModeToggle
                    value={groupMode}
                    onChange={(mode) => onChangeGroupMode(category.id, mode)}
                    categoryName={category.name}
                  />
                )}

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setQuickAddCatId(category.id)}
                    className="text-sm font-semibold text-teal-700 hover:text-teal-900 transition-colors whitespace-nowrap shrink-0"
                  >
                    + Adicionar
                  </button>
                )}
              </div>
            </div>

            {/* Optional 65 ml Dose Calculator panel for Doses */}
            {canEdit && isDoses && doseCalcOpen && (
              <DoseCalculatorPanel
                items={groupItems}
                spiritBottles={spiritBottles}
                onApplyToItem={onApplyDoseCost}
                onClose={() => setOpenDoseCalcCatId(null)}
              />
            )}

            {/* Single-elevation table surface */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-sm font-medium text-slate-600">
                      <th className="py-3 pl-4 pr-3 min-w-[180px]">
                        <button
                          type="button"
                          onClick={() => onToggleSort('name')}
                          className="group inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap"
                        >
                          <span>Item</span>
                          {renderSortIcon('name')}
                        </button>
                      </th>
                      {isDrink && (
                        <th className="py-3 px-2 text-right w-28">
                          <button
                            type="button"
                            onClick={() => onToggleSort('volumeMl')}
                            className="group inline-flex items-center justify-end gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap ml-auto"
                          >
                            <span>Volume</span>
                            {renderSortIcon('volumeMl')}
                          </button>
                        </th>
                      )}
                      <th className="py-3 px-3 text-right w-36">
                        <button
                          type="button"
                          onClick={() => onToggleSort('costPrice')}
                          className="group inline-flex items-center justify-end gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap ml-auto"
                        >
                          <span>Preço custo</span>
                          {renderSortIcon('costPrice')}
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right w-36">
                        <button
                          type="button"
                          onClick={() => onToggleSort('counterPrice')}
                          className="group inline-flex items-center justify-end gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap ml-auto"
                        >
                          <span>Preço balcão</span>
                          {renderSortIcon('counterPrice')}
                        </button>
                      </th>
                      <th className="hidden md:table-cell py-3 px-3 text-right w-28">
                        <button
                          type="button"
                          onClick={() => onToggleSort('profitValue')}
                          className="group inline-flex items-center justify-end gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap ml-auto"
                        >
                          <span>Lucro</span>
                          {renderSortIcon('profitValue')}
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right w-32">
                        <button
                          type="button"
                          onClick={() => onToggleSort('profitPercent')}
                          className="group inline-flex items-center justify-end gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap ml-auto"
                        >
                          <span>Lucro %</span>
                          {renderSortIcon('profitPercent')}
                        </button>
                      </th>
                      {canEdit && (
                        <th className="py-3 pl-2 pr-3 w-20 text-right">
                          <span className="sr-only">Ações</span>
                        </th>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 text-base">
                    {groupItems.length === 0 && quickAddCatId !== category.id && (
                      <tr>
                        <td colSpan={colSpan} className="py-8 px-4 text-center text-base text-slate-500">
                          Nenhum item em {category.name}.
                          {canEdit && (
                            <>
                              {' '}
                              <button
                                type="button"
                                onClick={() => onOpenNewItem(category.id)}
                                className="font-medium text-teal-700 hover:text-teal-900 underline underline-offset-2"
                              >
                                Adicionar o primeiro
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    )}

                    {subGroups.map((subGroup) => (
                      <React.Fragment key={subGroup.key}>
                        {groupMode !== 'none' && (
                          <tr className="bg-slate-50/95 border-t border-slate-200/80">
                            <td colSpan={colSpan} className="py-2 px-4">
                              <div className="flex items-baseline gap-2 text-sm">
                                <span className="font-display font-semibold text-slate-700">
                                  {subGroup.label}
                                </span>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-mono text-xs tabular-nums text-slate-400">
                                  {subGroup.items.length}{' '}
                                  {subGroup.items.length === 1 ? 'item' : 'itens'}
                                </span>
                              </div>
                            </td>
                          </tr>
                        )}
                        {subGroup.items.map((item) => {
                      const profitVal = calcProfitValue(item.costPrice, item.counterPrice);
                      const profitPct = calcProfitPercent(item.costPrice, item.counterPrice);
                      const isLoss = profitVal !== null && profitVal < 0;
                      const isLowMargin = profitPct !== null && profitPct >= 0 && profitPct < 30;

                      const editingName =
                        activeCell?.itemId === item.id && activeCell.field === 'name';
                      const editingVolume =
                        activeCell?.itemId === item.id && activeCell.field === 'volumeMl';
                      const editingCost =
                        activeCell?.itemId === item.id && activeCell.field === 'costPrice';
                      const editingCounter =
                        activeCell?.itemId === item.id && activeCell.field === 'counterPrice';
                      const editingProfitPct =
                        activeCell?.itemId === item.id && activeCell.field === 'profitPercent';

                      const linkedBottle =
                        isDoses && item.sourceBottleId
                          ? bottleMap.get(item.sourceBottleId) ?? null
                          : null;
                      const linkedBottleMl = linkedBottle
                        ? getEffectiveVolumeMl(linkedBottle) ?? 1000
                        : null;
                      const linkedMetrics = linkedBottle
                        ? calcDoseMetrics(
                            linkedBottle.costPrice,
                            linkedBottleMl,
                            item.volumeMl || DEFAULT_DOSE_ML,
                            item.counterPrice
                          )
                        : null;
                      const detectedNameMl = isDrink ? extractVolumeMlFromName(item.name) : null;

                      const livePreviewCounter =
                        editingProfitPct && item.costPrice !== null && item.costPrice > 0
                          ? calcCounterFromMargin(item.costPrice, parseBRNumber(draftValue))
                          : null;
                      const displayedCounter = livePreviewCounter ?? item.counterPrice;
                      const displayedProfitVal =
                        livePreviewCounter !== null
                          ? calcProfitValue(item.costPrice, livePreviewCounter)
                          : profitVal;

                      return (
                        <tr
                          key={item.id}
                          className="group hover:bg-slate-50/70 transition-colors"
                        >
                          {/* Name cell */}
                          <td className="py-2 pl-4 pr-2">
                            {editingName ? (
                              <input
                                ref={cellInputRef}
                                type="text"
                                value={draftValue}
                                onChange={(e) => setDraftValue(e.target.value)}
                                onBlur={() => commitEditing(item, 'name')}
                                onKeyDown={(e) => handleCellKeyDown(e, item, 'name', isDrink)}
                                className="w-full h-9 rounded-md border border-teal-600 bg-white px-2.5 text-base font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                                aria-label="Editar nome do item"
                              />
                            ) : (
                              <div className="flex items-center gap-2.5 min-w-0">
                                {item.imageUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => onEditItemModal(item)}
                                    className="h-8 w-8 shrink-0 rounded overflow-hidden border border-slate-200 bg-slate-50 hover:opacity-85 transition-opacity"
                                    title="Ver foto e detalhes"
                                  >
                                    <img
                                      src={item.imageUrl}
                                      alt={item.name}
                                      referrerPolicy="no-referrer"
                                      className="h-full w-full object-cover"
                                    />
                                  </button>
                                ) : item.hasPhoto ? (
                                  <button
                                    type="button"
                                    onClick={() => onEditItemModal(item)}
                                    className="h-8 w-8 shrink-0 rounded border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400 hover:text-teal-700 hover:border-teal-300 transition-colors"
                                    title="Ver foto do item"
                                    aria-label={`Ver foto de ${item.name}`}
                                  >
                                    <ImageIcon className="h-4 w-4" />
                                  </button>
                                ) : null}
                                <div className="min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      canEdit ? startEditing(item, 'name') : onEditItemModal(item)
                                    }
                                    className={`w-full min-h-[32px] px-2 -mx-2 rounded-md text-left text-base font-medium text-slate-900 hover:bg-slate-100/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                                      canEdit ? 'cursor-text' : 'cursor-pointer'
                                    }`}
                                    title={
                                      canEdit
                                        ? 'Clique para editar o nome'
                                        : 'Clique para ver detalhes'
                                    }
                                  >
                                    {item.name}
                                  </button>
                                  {linkedBottle && (
                                    <p className="text-xs text-slate-400 font-mono tabular-nums truncate">
                                      Garrafa{' '}
                                      {linkedBottle.costPrice !== null
                                        ? formatBRL(linkedBottle.costPrice)
                                        : 'sem custo'}
                                      {linkedBottleMl ? ` · ${formatVolumeMl(linkedBottleMl)}` : ''}
                                      {linkedMetrics?.fullDoses
                                        ? ` · ${linkedMetrics.fullDoses} doses`
                                        : ''}
                                      {linkedMetrics?.profitPerBottle !== null &&
                                      linkedMetrics?.profitPerBottle !== undefined
                                        ? ` · Lucro gf: ${formatBRL(linkedMetrics.profitPerBottle)}`
                                        : ''}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}
                          </td>

                          {/* Volume (ml) cell for drink categories */}
                          {isDrink && (
                            <td className="py-2 px-1.5 text-right">
                              {canEdit && editingVolume ? (
                                <input
                                  ref={cellInputRef}
                                  type="text"
                                  inputMode="decimal"
                                  value={draftValue}
                                  onChange={(e) => setDraftValue(e.target.value)}
                                  onBlur={() => commitEditing(item, 'volumeMl')}
                                  onKeyDown={(e) => handleCellKeyDown(e, item, 'volumeMl', isDrink)}
                                  placeholder={isDoses ? '65' : 'Ex: 300'}
                                  className="w-24 ml-auto block h-9 rounded-md border border-teal-600 bg-white px-2 text-right font-mono text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                                  aria-label={`Editar volume em ml de ${item.name}`}
                                />
                              ) : canEdit ? (
                                <button
                                  type="button"
                                  onClick={() => startEditing(item, 'volumeMl')}
                                  className={`inline-flex items-center justify-end min-w-[72px] h-9 px-2 rounded-md font-mono text-sm tabular-nums hover:bg-slate-100/90 transition-colors cursor-text whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                                    item.volumeMl
                                      ? 'text-slate-700 font-medium'
                                      : detectedNameMl
                                      ? 'text-slate-400'
                                      : 'text-slate-300 hover:text-slate-500'
                                  }`}
                                  title="Clique para informar o volume (ex: 300, 600, 1L)"
                                >
                                  {item.volumeMl
                                    ? formatVolumeMl(item.volumeMl)
                                    : detectedNameMl
                                    ? formatVolumeMl(detectedNameMl)
                                    : isDoses
                                    ? `${DEFAULT_DOSE_ML} ml`
                                    : 'ml'}
                                </button>
                              ) : (
                                <span
                                  className={`inline-flex items-center justify-end min-w-[72px] h-9 px-2 font-mono text-sm tabular-nums whitespace-nowrap ${
                                    item.volumeMl
                                      ? 'text-slate-700 font-medium'
                                      : detectedNameMl
                                      ? 'text-slate-400'
                                      : 'text-slate-300'
                                  }`}
                                >
                                  {item.volumeMl
                                    ? formatVolumeMl(item.volumeMl)
                                    : detectedNameMl
                                    ? formatVolumeMl(detectedNameMl)
                                    : isDoses
                                    ? `${DEFAULT_DOSE_ML} ml`
                                    : '—'}
                                </span>
                              )}
                            </td>
                          )}

                          {/* Cost price cell */}
                          <td className="py-2 px-2 text-right">
                            {canEdit && editingCost ? (
                              <input
                                ref={cellInputRef}
                                type="text"
                                inputMode="decimal"
                                value={draftValue}
                                onChange={(e) => setDraftValue(e.target.value)}
                                onBlur={() => commitEditing(item, 'costPrice')}
                                onKeyDown={(e) => handleCellKeyDown(e, item, 'costPrice', isDrink)}
                                placeholder="0,00"
                                className="w-32 ml-auto block h-9 rounded-md border border-teal-600 bg-white px-2.5 text-right font-mono text-base tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                                aria-label={`Editar preço de custo de ${item.name}`}
                              />
                            ) : canEdit ? (
                              <button
                                type="button"
                                onClick={() => startEditing(item, 'costPrice')}
                                className={`inline-flex items-center justify-end min-w-[96px] h-9 px-2 rounded-md font-mono text-base tabular-nums hover:bg-slate-100/90 transition-colors cursor-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                                  item.costPrice !== null ? 'text-slate-600' : 'text-slate-300 hover:text-slate-500'
                                }`}
                                title="Clique para editar preço de custo"
                              >
                                {item.costPrice !== null ? formatBRL(item.costPrice) : '—'}
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center justify-end min-w-[96px] h-9 px-2 font-mono text-base tabular-nums ${
                                  item.costPrice !== null ? 'text-slate-600' : 'text-slate-300'
                                }`}
                              >
                                {item.costPrice !== null ? formatBRL(item.costPrice) : '—'}
                              </span>
                            )}
                          </td>

                          {/* Counter price cell */}
                          <td className="py-2 px-2 text-right">
                            {canEdit && editingCounter ? (
                              <input
                                ref={cellInputRef}
                                type="text"
                                inputMode="decimal"
                                value={draftValue}
                                onChange={(e) => setDraftValue(e.target.value)}
                                onBlur={() => commitEditing(item, 'counterPrice')}
                                onKeyDown={(e) => handleCellKeyDown(e, item, 'counterPrice', isDrink)}
                                placeholder="0,00"
                                className="w-32 ml-auto block h-9 rounded-md border border-teal-600 bg-white px-2.5 text-right font-mono text-base font-semibold tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                                aria-label={`Editar preço de balcão de ${item.name}`}
                              />
                            ) : canEdit ? (
                              <button
                                type="button"
                                onClick={() => startEditing(item, 'counterPrice')}
                                className={`inline-flex items-center justify-end min-w-[96px] h-9 px-2 rounded-md font-mono text-base tabular-nums hover:bg-slate-100/90 transition-colors cursor-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                                  livePreviewCounter !== null
                                    ? 'font-semibold text-teal-800 bg-teal-50'
                                    : displayedCounter !== null
                                    ? 'font-bold text-slate-900'
                                    : 'font-sans text-sm font-medium text-amber-700 hover:bg-amber-50'
                                }`}
                                title="Clique para editar preço de balcão"
                              >
                                {displayedCounter !== null
                                  ? formatBRL(displayedCounter)
                                  : 'Definir'}
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center justify-end min-w-[96px] h-9 px-2 font-mono text-base tabular-nums ${
                                  displayedCounter !== null
                                    ? 'font-bold text-slate-900'
                                    : 'text-slate-300'
                                }`}
                              >
                                {displayedCounter !== null ? formatBRL(displayedCounter) : '—'}
                              </span>
                            )}
                          </td>

                          {/* Unit profit (BRL) */}
                          <td className="hidden md:table-cell py-2 px-3 text-right font-mono text-base tabular-nums whitespace-nowrap">
                            {displayedProfitVal === null ? (
                              <span className="text-slate-300">—</span>
                            ) : (
                              <span
                                className={
                                  livePreviewCounter !== null
                                    ? 'text-teal-700 font-medium'
                                    : isLoss
                                    ? 'text-red-700 font-medium'
                                    : isLowMargin
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                                }
                              >
                                {formatBRL(displayedProfitVal)}
                              </span>
                            )}
                          </td>

                          {/* Profit markup % (click to edit and auto-calculate counter price) */}
                          <td className="py-2 px-2 text-right font-mono text-base tabular-nums whitespace-nowrap">
                            {canEdit && editingProfitPct ? (
                              <div className="inline-flex items-center justify-end w-28 ml-auto h-9 rounded-md border border-teal-600 bg-white px-2 focus-within:ring-2 focus-within:ring-teal-600/20">
                                <input
                                  ref={cellInputRef}
                                  type="text"
                                  inputMode="decimal"
                                  value={draftValue}
                                  onChange={(e) => setDraftValue(e.target.value)}
                                  onBlur={() => commitEditing(item, 'profitPercent')}
                                  onKeyDown={(e) => handleCellKeyDown(e, item, 'profitPercent', isDrink)}
                                  placeholder="0,00"
                                  className="w-full min-w-0 bg-transparent text-right font-mono text-base font-medium tabular-nums text-slate-900 focus:outline-none"
                                  aria-label={`Editar porcentagem de lucro de ${item.name}`}
                                />
                                <span className="ml-0.5 text-sm text-slate-400 select-none">%</span>
                              </div>
                            ) : canEdit ? (
                              <button
                                type="button"
                                onClick={() => startEditing(item, 'profitPercent')}
                                className={`inline-flex items-center justify-end min-w-[88px] h-9 px-2 rounded-md font-mono text-base tabular-nums hover:bg-slate-100/90 transition-colors cursor-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                                  profitPct === null
                                    ? item.costPrice !== null && item.costPrice > 0
                                      ? 'font-sans text-sm font-medium text-teal-700 hover:bg-teal-50'
                                      : 'text-slate-300 hover:text-slate-500'
                                    : isLoss
                                    ? 'text-red-700 font-medium'
                                    : isLowMargin
                                    ? 'text-amber-700 font-medium'
                                    : 'text-emerald-700 font-medium'
                                }`}
                                title={
                                  item.costPrice !== null && item.costPrice > 0
                                    ? 'Clique para editar o lucro % e calcular o preço de balcão'
                                    : 'Informe o preço de custo primeiro para calcular pelo lucro %'
                                }
                              >
                                {profitPct === null ? (
                                  item.costPrice !== null && item.costPrice > 0 ? (
                                    'Definir %'
                                  ) : (
                                    '—'
                                  )
                                ) : isLoss ? (
                                  <>
                                    {formatPercent(profitPct)}{' '}
                                    <span className="ml-1 font-sans text-xs">(prejuízo)</span>
                                  </>
                                ) : (
                                  formatPercent(profitPct)
                                )}
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center justify-end min-w-[88px] h-9 px-2 font-mono text-base tabular-nums ${
                                  profitPct === null
                                    ? 'text-slate-300'
                                    : isLoss
                                    ? 'text-red-700 font-medium'
                                    : isLowMargin
                                    ? 'text-amber-700 font-medium'
                                    : 'text-emerald-700 font-medium'
                                }`}
                              >
                                {profitPct === null ? (
                                  '—'
                                ) : isLoss ? (
                                  <>
                                    {formatPercent(profitPct)}{' '}
                                    <span className="ml-1 font-sans text-xs">(prejuízo)</span>
                                  </>
                                ) : (
                                  formatPercent(profitPct)
                                )}
                              </span>
                            )}
                          </td>

                          {/* Row actions (owner only) */}
                          {canEdit && (
                            <td className="py-2 pl-1 pr-3 text-right">
                              <div className="inline-flex items-center justify-end gap-0.5 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={() => onEditItemModal(item)}
                                  className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
                                  title="Mais opções de edição"
                                  aria-label={`Editar ${item.name}`}
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteItem(item)}
                                  className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                                  title="Excluir item"
                                  aria-label={`Excluir ${item.name}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                        })}
                      </React.Fragment>
                    ))}

                    {/* Inline Quick Add Row (owner only) */}
                    {canEdit &&
                      (quickAddCatId === category.id ? (
                        <QuickAddRow
                          categoryName={category.name}
                          isDrink={isDrink}
                          isDoses={isDoses}
                          onAdd={(name, cost, counter, volumeMl) => {
                            onQuickAddItem(category.id, name, cost, counter, volumeMl);
                          }}
                          onClose={() => setQuickAddCatId(null)}
                        />
                      ) : (
                        <tr className="border-t border-slate-100 bg-slate-50/40">
                          <td colSpan={colSpan} className="p-0">
                            <button
                              type="button"
                              onClick={() => setQuickAddCatId(category.id)}
                              className="w-full flex items-center gap-2 py-3 px-4 text-sm font-medium text-slate-500 hover:text-teal-800 hover:bg-slate-100/70 transition-colors text-left"
                            >
                              <Plus className="h-4 w-4 shrink-0" />
                              <span>Adicionar item em {category.name}...</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

interface QuickAddRowProps {
  categoryName: string;
  isDrink: boolean;
  isDoses: boolean;
  onAdd: (name: string, cost: number | null, counter: number | null, volumeMl: number | null) => void;
  onClose: () => void;
}

function QuickAddRow({ categoryName, isDrink, isDoses, onAdd, onClose }: QuickAddRowProps) {
  const [name, setName] = useState('');
  const [volume, setVolume] = useState(isDoses ? String(DEFAULT_DOSE_ML) : '');
  const [cost, setCost] = useState('');
  const [counter, setCounter] = useState('');
  const [margin, setMargin] = useState('');
  const [lastEdited, setLastEdited] = useState<'counter' | 'margin'>('counter');
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  const parsedVolume = isDrink ? parseVolumeToMl(volume) : null;
  const parsedCost = parseBRNumber(cost);
  const parsedCounter = parseBRNumber(counter);
  const previewVal = calcProfitValue(parsedCost, parsedCounter);

  const handleCostChange = (val: string) => {
    setCost(val);
    const nextCost = parseBRNumber(val);
    if (nextCost !== null && nextCost > 0) {
      if (lastEdited === 'margin') {
        const parsedMargin = parseBRNumber(margin);
        if (parsedMargin !== null) {
          const suggested = calcCounterFromMargin(nextCost, parsedMargin);
          setCounter(suggested !== null ? formatInputBR(suggested) : '');
        }
      } else {
        const curCounter = parseBRNumber(counter);
        const pct = calcProfitPercent(nextCost, curCounter);
        setMargin(pct !== null && pct >= 0 ? formatInputBR(pct) : '');
      }
    }
  };

  const handleCounterChange = (val: string) => {
    setCounter(val);
    setLastEdited('counter');
    const nextCounter = parseBRNumber(val);
    const pct = calcProfitPercent(parsedCost, nextCounter);
    setMargin(pct !== null && pct >= 0 ? formatInputBR(pct) : '');
  };

  const handleMarginChange = (val: string) => {
    setMargin(val);
    setLastEdited('margin');
    const nextMargin = parseBRNumber(val);
    if (parsedCost !== null && parsedCost > 0 && nextMargin !== null) {
      const suggested = calcCounterFromMargin(parsedCost, nextMargin);
      if (suggested !== null) {
        setCounter(formatInputBR(suggested));
      }
    }
  };

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      nameRef.current?.focus();
      return;
    }
    onAdd(trimmed, parsedCost, parsedCounter, parsedVolume);
    setName('');
    setVolume(isDoses ? String(DEFAULT_DOSE_ML) : '');
    setCost('');
    setCounter('');
    setMargin('');
    setLastEdited('counter');
    nameRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <tr className="bg-teal-50/40 border-t border-teal-200/70">
      <td className="py-2 pl-4 pr-2">
        <input
          ref={nameRef}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Novo item em ${categoryName}...`}
          className="w-full h-9 rounded-md border border-teal-600/60 bg-white px-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          aria-label="Nome do novo item"
        />
      </td>
      {isDrink && (
        <td className="py-2 px-1.5 text-right">
          <input
            type="text"
            inputMode="decimal"
            value={volume}
            onChange={(e) => setVolume(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isDoses ? '65 ml' : 'ml / L'}
            className="w-24 ml-auto block h-9 rounded-md border border-slate-300 bg-white px-2 text-right font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            aria-label="Volume em ml do novo item"
          />
        </td>
      )}
      <td className="py-2 px-2 text-right">
        <input
          type="text"
          inputMode="decimal"
          value={cost}
          onChange={(e) => handleCostChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="0,00"
          className="w-32 ml-auto block h-9 rounded-md border border-slate-300 bg-white px-2.5 text-right font-mono text-base tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          aria-label="Preço de custo do novo item"
        />
      </td>
      <td className="py-2 px-2 text-right">
        <input
          type="text"
          inputMode="decimal"
          value={counter}
          onChange={(e) => handleCounterChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="0,00"
          className="w-32 ml-auto block h-9 rounded-md border border-slate-300 bg-white px-2.5 text-right font-mono text-base tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          aria-label="Preço de balcão do novo item"
        />
      </td>
      <td className="hidden md:table-cell py-2 px-3 text-right font-mono text-sm tabular-nums text-slate-500">
        {previewVal !== null ? formatBRL(previewVal) : '—'}
      </td>
      <td className="py-2 px-2 text-right">
        <div
          className={`inline-flex items-center justify-end w-28 ml-auto h-9 rounded-md border px-2 ${
            parsedCost !== null && parsedCost > 0
              ? 'border-slate-300 bg-white focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20'
              : 'border-slate-200 bg-slate-100/70'
          }`}
        >
          <input
            type="text"
            inputMode="decimal"
            disabled={parsedCost === null || parsedCost <= 0}
            value={margin}
            onChange={(e) => handleMarginChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="0,00"
            className="w-full min-w-0 bg-transparent text-right font-mono text-base tabular-nums text-emerald-800 placeholder:text-slate-300 focus:outline-none disabled:cursor-not-allowed"
            aria-label="Porcentagem de lucro do novo item"
          />
          <span className="ml-0.5 text-sm text-slate-400 select-none">%</span>
        </div>
      </td>
      <td className="py-2 pl-1 pr-3 text-right">
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={submit}
            disabled={!name.trim()}
            className="flex h-8 w-8 items-center justify-center rounded-md bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-40 transition-colors"
            title="Adicionar item (Enter)"
            aria-label="Salvar novo item"
          >
            <Check className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
            title="Fechar (Esc)"
            aria-label="Cancelar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </td>
    </tr>
  );
}
