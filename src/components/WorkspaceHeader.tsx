import React from 'react';
import { ArrowLeft, Calculator, Lock, LogIn, Menu, Plus, Search, X } from 'lucide-react';
import { Category, FilterMode, ViewMode } from '../types';
import { formatPercent } from '../utils/format';

interface TopBarProps {
  activeCategoryName: string;
  onOpenMobileMenu: () => void;
  onOpenNewItem: () => void;
  canEdit: boolean;
  authReady: boolean;
  userEmail: string | null;
  authBusy: boolean;
  onSignIn: () => void;
  activePage: 'prices' | 'calculator';
  onChangePage: (page: 'prices' | 'calculator') => void;
}

export function TopBar({
  activeCategoryName,
  onOpenMobileMenu,
  onOpenNewItem,
  canEdit,
  authReady,
  userEmail,
  authBusy,
  onSignIn,
  activePage,
  onChangePage,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 lg:gap-4 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-3 lg:px-8">
      <div className="flex items-center gap-2 lg:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 active:bg-slate-200 transition-colors"
          aria-label="Abrir menu de categorias"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Mobile brand logo + name */}
        <div className="lg:hidden flex items-center gap-2 min-w-0">
          <img
            src="/assets/aistudio/tes.fw_c910a1e0.png"
            alt="Bar do Leonardo"
            className="h-9 w-9 object-contain shrink-0"
          />
          <span className="font-display text-base font-bold tracking-tight text-slate-900 truncate">
            Bar do Leonardo
          </span>
        </div>

        {/* Desktop breadcrumb */}
        <div className="hidden lg:flex items-center gap-2 text-base min-w-0">
          <span className="text-slate-400 whitespace-nowrap shrink-0">Bar do Leonardo</span>
          <span className="text-slate-300 select-none" aria-hidden="true">
            /
          </span>
          <h1 className="font-display text-lg font-semibold text-slate-900 truncate">
            {activePage === 'calculator' ? 'Calculadora rápida' : activeCategoryName}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {activePage === 'calculator' ? (
          <button
            type="button"
            onClick={() => onChangePage('prices')}
            className="inline-flex items-center gap-1.5 min-h-[40px] lg:min-h-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2"
          >
            <ArrowLeft className="h-4 w-4 shrink-0 text-slate-500" />
            <span>Tabela</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onChangePage('calculator')}
            className="inline-flex items-center gap-1.5 min-h-[40px] lg:min-h-0 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2"
            title="Calculadora rápida de custo e balcão"
            aria-label="Abrir calculadora rápida"
          >
            <Calculator className="h-4 w-4 shrink-0 text-teal-700" />
            <span className="hidden sm:inline">Calculadora</span>
          </button>
        )}

        {canEdit ? (
          <button
            type="button"
            onClick={onOpenNewItem}
            className="inline-flex items-center gap-1.5 min-h-[40px] lg:min-h-0 rounded-lg bg-teal-700 px-3 lg:px-4 py-2 text-sm sm:text-base font-medium text-white hover:bg-teal-800 active:bg-teal-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Novo item</span>
            <span className="sm:hidden">Novo</span>
          </button>
        ) : authReady ? (
          <button
            type="button"
            onClick={onSignIn}
            disabled={authBusy}
            className="inline-flex items-center gap-1.5 min-h-[40px] lg:min-h-0 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2"
          >
            {userEmail ? (
              <>
                <LogIn className="h-4 w-4 shrink-0 text-slate-500" />
                <span className="hidden sm:inline">Trocar conta</span>
                <span className="sm:hidden">Trocar</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4 shrink-0 text-slate-500" />
                <span className="hidden sm:inline">Entrar para editar</span>
                <span className="sm:hidden">Entrar</span>
              </>
            )}
          </button>
        ) : null}
      </div>
    </header>
  );
}

interface MobileCategoryBarProps {
  categories: Category[];
  selectedCategoryId: string | 'all';
  onSelectCategory: (id: string | 'all') => void;
  onOpenNewCategory: () => void;
}

export function MobileCategoryBar({
  categories,
  selectedCategoryId,
  onSelectCategory,
  onOpenNewCategory,
}: MobileCategoryBarProps) {
  return (
    <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 overflow-x-auto">
      <div className="flex items-center gap-1.5 w-max">
        <button
          type="button"
          onClick={() => onSelectCategory('all')}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            selectedCategoryId === 'all'
              ? 'bg-teal-700 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Todas
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategoryId === cat.id
                ? 'bg-teal-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {cat.name}
          </button>
        ))}
        <button
          type="button"
          onClick={onOpenNewCategory}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Categoria</span>
        </button>
      </div>
    </div>
  );
}

interface ToolbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  filterMode: FilterMode;
  onFilterModeChange: (mode: FilterMode) => void;
  stats: {
    total: number;
    missingPrice: number;
    missingCost: number;
    avgMargin: number | null;
  };
}

export function WorkspaceToolbar({
  searchQuery,
  onSearchChange,
  searchInputRef,
  viewMode,
  onViewModeChange,
  filterMode,
  onFilterModeChange,
  stats,
}: ToolbarProps) {
  return (
    <div className="space-y-4">
      {/* Unboxed hairline summary strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pb-4 border-b border-slate-200 text-base">
        <div className="flex items-baseline gap-2">
          <span className="text-slate-500 text-sm">Itens</span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {stats.total}
          </span>
        </div>

        <span className="text-slate-200 select-none" aria-hidden="true">
          |
        </span>

        <button
          type="button"
          onClick={() => {
            if (viewMode === 'counter') onViewModeChange('table');
            onFilterModeChange(filterMode === 'missing_price' ? 'all' : 'missing_price');
          }}
          className={`flex items-baseline gap-2 text-left transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded ${
            filterMode === 'missing_price' ? 'underline underline-offset-4 decoration-amber-600' : ''
          }`}
        >
          <span className="text-slate-500 text-sm">Sem preço</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              stats.missingPrice > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {stats.missingPrice}
          </span>
        </button>

        {viewMode === 'table' && (
          <>
            <span className="text-slate-200 select-none" aria-hidden="true">
              |
            </span>

            <button
              type="button"
              onClick={() =>
                onFilterModeChange(filterMode === 'missing_cost' ? 'all' : 'missing_cost')
              }
              className={`flex items-baseline gap-2 text-left transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded ${
                filterMode === 'missing_cost' ? 'underline underline-offset-4 decoration-slate-500' : ''
              }`}
            >
              <span className="text-slate-500 text-sm">Sem custo</span>
              <span className="font-mono font-semibold text-slate-700 tabular-nums">
                {stats.missingCost}
              </span>
            </button>

            <span className="text-slate-200 select-none" aria-hidden="true">
              |
            </span>

            <div className="flex items-baseline gap-2">
              <span className="text-slate-500 text-sm">Lucro médio</span>
              <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                {formatPercent(stats.avgMargin)}
              </span>
            </div>
          </>
        )}
      </div>

      {/* Controls row: search + mode switch + filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Instant search */}
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar item... (pressione /)"
            className="w-full h-11 rounded-lg border border-slate-200 bg-white pl-10 pr-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15 transition-colors"
            aria-label="Buscar item"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                searchInputRef.current?.focus();
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Limpar busca"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-2.5 overflow-x-auto pb-0.5 sm:pb-0">
          {viewMode === 'table' && (
            <div
              className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-1 shrink-0"
              role="group"
              aria-label="Filtrar itens"
            >
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'missing_price', label: 'Sem preço' },
                  { id: 'missing_cost', label: 'Sem custo' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onFilterModeChange(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filterMode === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* View mode segmented switch: Tabela (edição) vs Balcão (consulta rápida) */}
          <div
            className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-1 shrink-0"
            role="group"
            aria-label="Modo de visualização"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('table')}
              className={`px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tabela
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('counter')}
              className={`px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'counter'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Esconde custo e lucro para consulta rápida no balcão"
            >
              Balcão
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
