import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  Calculator,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { Category, PriceItem } from '../types';
import { formatBRL } from '../utils/format';
import {
  CategoryGroupMode,
  formatVolumeMl,
  groupCategoryItems,
  isDosesCategoryName,
  isSpiritBottlesCategoryName,
  nameContainsVolume,
} from '../utils/grouping';
import { GroupModeToggle } from './GroupModeToggle';
import { DoseCalculatorPanel } from './DoseCalculatorPanel';
import { PWAInstallButton } from './PWAInstall';

interface MobileCategoryViewProps {
  categories: Category[];
  items: PriceItem[];
  spiritBottles: PriceItem[];
  selectedCategoryId: string | 'all';
  onSelectCategory: (id: string | 'all') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenItem: (item: PriceItem) => void;
  onOpenNewItem: (categoryId?: string) => void;
  onOpenNewCategory: () => void;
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

export function MobileCategoryView({
  categories,
  items,
  spiritBottles,
  selectedCategoryId,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onOpenItem,
  onOpenNewItem,
  onOpenNewCategory,
  groupModes,
  onChangeGroupMode,
  onApplyDoseCost,
  onSyncBottlesToDoses,
  canEdit,
}: MobileCategoryViewProps) {
  const [openDoseCalcCatId, setOpenDoseCalcCatId] = useState<string | null>(null);

  useEffect(() => {
    if (!canEdit) {
      setOpenDoseCalcCatId(null);
    }
  }, [canEdit]);
  // Ordered swipeable sequence: ['all', cat1, cat2, ...]
  const navOrder = useMemo<(string | 'all')[]>(
    () => ['all', ...categories.map((c) => c.id)],
    [categories]
  );

  const currentIndex = Math.max(0, navOrder.indexOf(selectedCategoryId));
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < navOrder.length - 1;

  const activeCategory =
    selectedCategoryId === 'all'
      ? null
      : categories.find((c) => c.id === selectedCategoryId) ?? null;

  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const touchStartRef = useRef<{
    x: number;
    y: number;
    locked: 'horizontal' | 'vertical' | null;
    ignore: boolean;
  } | null>(null);

  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [slideAnim, setSlideAnim] = useState<'none' | 'left' | 'right'>('none');

  // Keep the active category tab centered in the horizontal strip
  useEffect(() => {
    const btn = tabRefs.current.get(selectedCategoryId);
    if (btn) {
      btn.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedCategoryId]);

  const navigateToIndex = (nextIdx: number, direction: 'left' | 'right') => {
    if (nextIdx < 0 || nextIdx >= navOrder.length) return;
    setSlideAnim(direction);
    onSelectCategory(navOrder[nextIdx]);
    window.setTimeout(() => setSlideAnim('none'), 180);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    const ignore = Boolean(target?.closest('[data-no-swipe="true"]'));
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null,
      ignore,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    if (!start || start.ignore || e.touches.length !== 1) return;

    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      start.locked = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'horizontal' : 'vertical';
    }

    if (start.locked === 'horizontal') {
      const atEdge = (dx > 0 && !hasPrev) || (dx < 0 && !hasNext);
      const damped = atEdge ? dx * 0.18 : dx * 0.35;
      const clamped = Math.max(-52, Math.min(52, damped));
      setDragOffsetX(clamped);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    setDragOffsetX(0);

    if (!start || start.ignore || start.locked !== 'horizontal') return;
    const touch = e.changedTouches[0];
    if (!touch) return;

    const dx = touch.clientX - start.x;
    const threshold = 50;

    if (dx <= -threshold && hasNext) {
      navigateToIndex(currentIndex + 1, 'left');
    } else if (dx >= threshold && hasPrev) {
      navigateToIndex(currentIndex - 1, 'right');
    }
  };

  const visibleGroups = useMemo(() => {
    const targetCats =
      selectedCategoryId === 'all'
        ? categories
        : categories.filter((c) => c.id === selectedCategoryId);

    const mapped = targetCats.map((cat) => ({
      category: cat,
      items: items.filter((it) => it.categoryId === cat.id),
    }));

    if (selectedCategoryId === 'all' && searchQuery.trim().length > 0) {
      return mapped.filter((g) => g.items.length > 0);
    }
    return mapped;
  }, [categories, items, selectedCategoryId, searchQuery]);

  const missingPriceCount = useMemo(
    () => items.filter((it) => it.counterPrice === null).length,
    [items]
  );

  const transformStyle: React.CSSProperties =
    dragOffsetX !== 0
      ? { transform: `translateX(${dragOffsetX}px)`, transition: 'none' }
      : slideAnim === 'left'
      ? { transform: 'translateX(0)', transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)' }
      : slideAnim === 'right'
      ? { transform: 'translateX(0)', transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)' }
      : { transform: 'translateX(0)', transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)' };

  return (
    <div
      className="lg:hidden flex-1 flex flex-col px-4 pt-5 pb-10 space-y-5 touch-pan-y select-none sm:select-auto"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Large prominent category hero header */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={() => navigateToIndex(currentIndex - 1, 'right')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:scale-95 disabled:opacity-30 disabled:active:scale-100 transition-all"
            aria-label="Categoria anterior"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="flex-1 min-w-0 text-center px-1">
            <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 truncate leading-tight">
              {activeCategory ? activeCategory.name : 'Todas'}
            </h1>
            <p className="mt-1 text-sm text-slate-500 tabular-nums">
              <span>
                {items.length} {items.length === 1 ? 'item' : 'itens'}
              </span>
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
              <span className="mx-1.5 text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-slate-400">
                {currentIndex + 1}/{navOrder.length}
              </span>
            </p>
          </div>

          <button
            type="button"
            disabled={!hasNext}
            onClick={() => navigateToIndex(currentIndex + 1, 'left')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:scale-95 disabled:opacity-30 disabled:active:scale-100 transition-all"
            aria-label="Próxima categoria"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable quick category tabs (excluded from swipe gesture) */}
        <div
          data-no-swipe="true"
          className="-mx-4 px-4 overflow-x-auto"
          aria-label="Navegar categorias"
        >
          <div className="flex items-center gap-1.5 w-max py-0.5">
            <button
              ref={(el) => {
                if (el) tabRefs.current.set('all', el);
                else tabRefs.current.delete('all');
              }}
              type="button"
              onClick={() => onSelectCategory('all')}
              className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedCategoryId === 'all'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 active:bg-slate-100'
              }`}
            >
              Todas
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                ref={(el) => {
                  if (el) tabRefs.current.set(cat.id, el);
                  else tabRefs.current.delete(cat.id);
                }}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategoryId === cat.id
                    ? 'bg-teal-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 active:bg-slate-100'
                }`}
              >
                {cat.name}
              </button>
            ))}
            {canEdit && (
              <button
                type="button"
                onClick={onOpenNewCategory}
                className="inline-flex items-center gap-1 min-h-[42px] px-3.5 py-2 rounded-lg text-sm font-semibold text-teal-800 bg-teal-50 active:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Categoria</span>
              </button>
            )}
          </div>
        </div>

        {/* Search input */}
        <div className="relative" data-no-swipe="true">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              activeCategory ? `Buscar em ${activeCategory.name}...` : 'Buscar item...'
            }
            className="w-full h-12 rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
            aria-label="Buscar item"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 active:bg-slate-100"
              aria-label="Limpar busca"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Swipeable list container — ONLY highlighted Counter Price */}
      <div style={transformStyle} className="space-y-6 flex-1">
        {visibleGroups.length === 0 || (items.length === 0 && searchQuery.trim().length > 0) ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-14 px-6 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              Nenhum item encontrado
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Tente outro termo ou deslize para outra categoria.
            </p>
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="mt-4 inline-flex items-center min-h-[44px] rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 active:bg-slate-100"
              >
                Limpar busca
              </button>
            )}
          </div>
        ) : (
          visibleGroups.map(({ category, items: groupItems }) => {
            const groupMode: CategoryGroupMode = groupModes[category.id] ?? 'none';
            const subGroups = groupCategoryItems(groupItems, groupMode);
            const isDoses = isDosesCategoryName(category.name);
            const isSpiritBottles = isSpiritBottlesCategoryName(category.name);
            const doseCalcOpen = openDoseCalcCatId === category.id;

            return (
              <section key={category.id} className="space-y-2.5">
                {/* Category header / grouping controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  {selectedCategoryId === 'all' ? (
                    <div className="flex items-baseline gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectCategory(category.id)}
                        className="font-display text-xl font-bold text-slate-900 active:text-teal-700 transition-colors truncate"
                      >
                        {category.name}
                      </button>
                      <span className="font-mono text-sm tabular-nums text-slate-400 shrink-0">
                        {groupItems.length}
                      </span>
                    </div>
                  ) : (
                    <span className="text-sm font-medium text-slate-500">
                      {isDoses ? 'Dose padrão: 65 ml' : 'Agrupar por'}
                    </span>
                  )}

                  <div className="flex items-center gap-2 shrink-0" data-no-swipe="true">
                    {groupItems.length > 1 && (
                      <GroupModeToggle
                        value={groupMode}
                        onChange={(m) => onChangeGroupMode(category.id, m)}
                        size={selectedCategoryId === 'all' ? 'sm' : 'md'}
                        categoryName={category.name}
                      />
                    )}
                  </div>
                </div>

                {/* Send closed bottles to Doses button on Garrafas Destilados (owner only) */}
                {canEdit && isSpiritBottles && groupItems.length > 0 && (
                  <div data-no-swipe="true">
                    <button
                      type="button"
                      onClick={() => onSyncBottlesToDoses(undefined, category.id)}
                      className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50/80 px-4 text-sm font-semibold text-teal-900 active:bg-teal-100 transition-colors"
                    >
                      <span>Enviar garrafas para Doses (65 ml)</span>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </button>
                  </div>
                )}

                {/* Pull bottles + 65 ml Dose calculator buttons on Doses (owner only) */}
                {canEdit && isDoses && (
                  <div data-no-swipe="true" className="space-y-2">
                    {spiritBottles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onSyncBottlesToDoses(category.id)}
                        className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white active:bg-teal-800 transition-colors"
                      >
                        <ArrowDownToLine className="h-4 w-4 shrink-0" />
                        <span>Puxar garrafas fechadas ({spiritBottles.length})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setOpenDoseCalcCatId(doseCalcOpen ? null : category.id)
                      }
                      className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                        doseCalcOpen
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 active:bg-slate-100'
                      }`}
                    >
                      <Calculator className="h-4 w-4 shrink-0" />
                      <span>
                        {doseCalcOpen
                          ? 'Fechar calculadora de doses'
                          : 'Calcular ganho por dose (65 ml)'}
                      </span>
                    </button>

                    {doseCalcOpen && (
                      <DoseCalculatorPanel
                        items={groupItems}
                        spiritBottles={spiritBottles}
                        onApplyToItem={onApplyDoseCost}
                        onClose={() => setOpenDoseCalcCatId(null)}
                      />
                    )}
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  {groupItems.length === 0 ? (
                    <div className="py-10 px-5 text-center space-y-3">
                      <p className="text-sm text-slate-500">
                        Nenhum item cadastrado em {category.name}.
                      </p>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onOpenNewItem(category.id)}
                          className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-teal-700 px-4 text-sm font-medium text-white active:bg-teal-800"
                        >
                          <Plus className="h-4 w-4" />
                          <span>Adicionar item</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div>
                      {subGroups.map((subGroup) => (
                        <div key={subGroup.key}>
                          {groupMode !== 'none' && (
                            <div className="px-4 py-2.5 bg-slate-50 border-y border-slate-100 first:border-t-0 flex items-baseline gap-2 text-sm">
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
                          )}

                          <ul className="divide-y divide-slate-100">
                            {subGroup.items.map((item) => (
                              <li key={item.id}>
                                <button
                                  type="button"
                                  onClick={() => onOpenItem(item)}
                                  className="w-full min-h-[68px] flex items-center justify-between gap-3 px-4 py-3.5 text-left active:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700"
                                >
                                  <div className="flex items-center gap-3 min-w-0 flex-1">
                                    {item.imageUrl ? (
                                      <MobileItemThumb src={item.imageUrl} alt={item.name} />
                                    ) : item.hasPhoto ? (
                                      <div
                                        className="h-10 w-10 shrink-0 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400"
                                        aria-label="Possui foto"
                                      >
                                        <ImageIcon className="h-4 w-4" />
                                      </div>
                                    ) : null}
                                    <span className="text-lg font-medium text-slate-900 leading-snug break-words">
                                      {item.name}
                                      {item.volumeMl && !nameContainsVolume(item.name) && (
                                        <span className="ml-1.5 font-mono text-sm font-normal text-slate-400 tabular-nums">
                                          · {formatVolumeMl(item.volumeMl)}
                                        </span>
                                      )}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    {item.counterPrice !== null ? (
                                      <span className="font-mono text-xl font-bold tabular-nums text-teal-900 bg-teal-50 px-3.5 py-2 rounded-xl whitespace-nowrap">
                                        {formatBRL(item.counterPrice)}
                                      </span>
                                    ) : (
                                      <span className="text-sm font-semibold text-amber-800 bg-amber-50 px-3.5 py-2 rounded-xl whitespace-nowrap">
                                        Sem preço
                                      </span>
                                    )}
                                    <ChevronRight
                                      className="h-5 w-5 text-slate-300 shrink-0"
                                      aria-hidden="true"
                                    />
                                  </div>
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}

                  {canEdit && groupItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenNewItem(category.id)}
                      className="w-full min-h-[50px] flex items-center justify-center gap-1.5 border-t border-slate-100 bg-slate-50/60 text-sm font-semibold text-teal-800 active:bg-slate-100 transition-colors"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Adicionar item em {category.name}</span>
                    </button>
                  )}
                </div>
              </section>
            );
          })
        )}

        <div className="pt-2 space-y-3" data-no-swipe="true">
          <PWAInstallButton variant="banner" />
          <p className="text-center text-sm text-slate-400">
            {canEdit
              ? 'Toque em um item para ver custo, lucro e foto · Deslize para trocar de categoria'
              : 'Toque em um item para ver detalhes · Deslize para trocar de categoria'}
          </p>
        </div>
      </div>
    </div>
  );
}

function MobileItemThumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="h-11 w-11 shrink-0 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400">
        <ImageIcon className="h-4 w-4" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-11 w-11 shrink-0 rounded-lg object-cover border border-slate-200 bg-slate-50"
    />
  );
}
