import React, { useEffect, useRef, useState } from 'react';
import {
  Calculator,
  Check,
  Download,
  Lock,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Category, PriceItem } from '../types';
import { PWAInstallButton } from './PWAInstall';

interface SidebarProps {
  categories: Category[];
  items: PriceItem[];
  selectedCategoryId: string | 'all';
  onSelectCategory: (id: string | 'all') => void;
  onAddCategory: (name: string) => void;
  onRenameCategory: (id: string, newName: string) => void;
  onRequestDeleteCategory: (category: Category) => void;
  onExportCSV: () => void;
  onTriggerImportCSV: () => void;
  onRequestReset: () => void;
  onCopyShareLink: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  canEdit: boolean;
  authReady: boolean;
  userEmail: string | null;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  activePage: 'prices' | 'calculator';
  onSelectPage: (page: 'prices' | 'calculator') => void;
}

export function Sidebar({
  categories,
  items,
  selectedCategoryId,
  onSelectCategory,
  onAddCategory,
  onRenameCategory,
  onRequestDeleteCategory,
  onExportCSV,
  onTriggerImportCSV,
  onRequestReset,
  onCopyShareLink,
  mobileOpen,
  onCloseMobile,
  canEdit,
  authReady,
  userEmail,
  authBusy,
  onSignIn,
  onSignOut,
  activePage,
  onSelectPage,
}: SidebarProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const addInputRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isAdding) {
      addInputRef.current?.focus();
    }
  }, [isAdding]);

  useEffect(() => {
    if (editingId) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editingId]);

  const countByCategory = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.categoryId, (map.get(item.categoryId) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const handleSubmitNew = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setIsAdding(false);
      return;
    }
    onAddCategory(trimmed);
    setNewCatName('');
    setIsAdding(false);
  };

  const handleStartEdit = (cat: Category, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(cat.id);
    setEditingName(cat.name);
  };

  const handleCommitEdit = () => {
    if (!editingId) return;
    const trimmed = editingName.trim();
    if (trimmed) {
      onRenameCategory(editingId, trimmed);
    }
    setEditingId(null);
    setEditingName('');
  };

  const handleSelect = (id: string | 'all') => {
    onSelectPage('prices');
    onSelectCategory(id);
    onCloseMobile();
  };

  const handleOpenCalculator = () => {
    onSelectPage('calculator');
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('all')}
          className="flex items-center gap-3 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded-lg"
        >
          <img
            src="/assets/aistudio/tes.fw_c910a1e0.png"
            alt="Logotipo Bar do Leonardo"
            className="h-12 w-12 object-contain shrink-0"
          />
          <div className="min-w-0">
            <span className="block font-display text-base font-bold tracking-tight text-slate-900 truncate">
              Bar do Leonardo
            </span>
            <span className="block text-xs font-medium text-slate-500 truncate">
              Tabela de preços
            </span>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          aria-label="Fechar menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Category navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Navegação principal">
        <div className="mb-3 pb-3 border-b border-slate-100">
          <button
            type="button"
            onClick={handleOpenCalculator}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-base transition-colors whitespace-nowrap ${
              activePage === 'calculator'
                ? 'bg-teal-50 text-teal-900 font-semibold'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 font-medium'
            }`}
          >
            <Calculator
              className={`h-4 w-4 shrink-0 ${
                activePage === 'calculator' ? 'text-teal-700' : 'text-slate-400'
              }`}
            />
            <span className="truncate">Calculadora rápida</span>
          </button>
        </div>

        <div className="mb-1">
          <button
            type="button"
            onClick={() => handleSelect('all')}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-base transition-colors whitespace-nowrap ${
              activePage === 'prices' && selectedCategoryId === 'all'
                ? 'bg-teal-50 text-teal-900 font-semibold'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 font-medium'
            }`}
          >
            <span className="truncate">Todas as categorias</span>
            <span
              className={`font-mono text-sm tabular-nums ml-2 shrink-0 ${
                activePage === 'prices' && selectedCategoryId === 'all'
                  ? 'text-teal-700'
                  : 'text-slate-400'
              }`}
            >
              {items.length}
            </span>
          </button>
        </div>

        <div className="mt-5 mb-2 px-3 flex items-center justify-between">
          <span className="text-sm font-medium text-slate-500">Categorias</span>
          <span className="font-mono text-sm tabular-nums text-slate-400">
            {categories.length}
          </span>
        </div>

        <ul className="space-y-0.5">
          {categories.map((cat) => {
            const count = countByCategory.get(cat.id) ?? 0;
            const isActive = activePage === 'prices' && selectedCategoryId === cat.id;
            const isEditing = editingId === cat.id;

            if (isEditing) {
              return (
                <li key={cat.id} className="px-1 py-0.5">
                  <div className="flex items-center gap-1 rounded-lg border border-teal-600 bg-white px-2 py-1">
                    <input
                      ref={editInputRef}
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCommitEdit();
                        if (e.key === 'Escape') {
                          setEditingId(null);
                          setEditingName('');
                        }
                      }}
                      onBlur={handleCommitEdit}
                      className="w-full min-w-0 text-base text-slate-900 bg-transparent focus:outline-none"
                      aria-label="Renomear categoria"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleCommitEdit();
                      }}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-teal-700 hover:bg-teal-50"
                      aria-label="Salvar nome"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            }

            return (
              <li key={cat.id} className="group relative">
                <div
                  className={`flex items-center justify-between rounded-lg transition-colors ${
                    isActive
                      ? 'bg-teal-50 text-teal-900'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelect(cat.id)}
                    className={`flex-1 min-w-0 flex items-center justify-between px-3 py-2.5 text-left text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700 rounded-lg ${
                      isActive ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    <span
                      className={`font-mono text-sm tabular-nums ml-2 shrink-0 ${
                        canEdit ? 'group-hover:hidden ' : ''
                      }${isActive ? 'text-teal-700' : 'text-slate-400'}`}
                    >
                      {count}
                    </span>
                  </button>

                  {canEdit && (
                    <div className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 pr-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleStartEdit(cat, e)}
                        className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-white hover:text-slate-900 transition-colors"
                        title="Renomear categoria"
                        aria-label={`Renomear ${cat.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRequestDeleteCategory(cat);
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-white hover:text-red-600 transition-colors"
                        title="Excluir categoria"
                        aria-label={`Excluir ${cat.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {/* Inline add category (owner only) */}
        {canEdit && (
          <div className="mt-3">
            {isAdding ? (
              <form
                onSubmit={handleSubmitNew}
                className="rounded-lg border border-teal-600 bg-white p-2 space-y-2"
              >
                <input
                  ref={addInputRef}
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setIsAdding(false);
                      setNewCatName('');
                    }
                  }}
                  placeholder="Nome da categoria..."
                  className="w-full text-base text-slate-900 placeholder:text-slate-400 focus:outline-none px-1 py-0.5"
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdding(false);
                      setNewCatName('');
                    }}
                    className="px-2.5 py-1 text-sm font-medium text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100 whitespace-nowrap"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-2.5 py-1 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded whitespace-nowrap"
                  >
                    Criar
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setIsAdding(true)}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-base font-medium text-slate-600 hover:text-teal-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>Nova categoria</span>
              </button>
            )}
          </div>
        )}
      </nav>

      {/* App install, share link, spreadsheets & owner auth footer */}
      <div className="border-t border-slate-200 px-3 py-3 space-y-1 shrink-0">
        <PWAInstallButton variant="sidebar" onAfterClick={onCloseMobile} />
        <button
          type="button"
          onClick={() => {
            onCopyShareLink();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
        >
          <Share2 className="h-4 w-4 shrink-0 text-slate-400" />
          <span>Copiar link da tabela</span>
        </button>
        <div className="my-1 border-t border-slate-100" />
        <button
          type="button"
          onClick={() => {
            onExportCSV();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
        >
          <Download className="h-4 w-4 shrink-0 text-slate-400" />
          <span>Exportar planilha (CSV)</span>
        </button>
        {canEdit && (
          <>
            <button
              type="button"
              onClick={() => {
                onTriggerImportCSV();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <Upload className="h-4 w-4 shrink-0 text-slate-400" />
              <span>Importar CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRequestReset();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4 shrink-0 text-slate-400" />
              <span>Restaurar original</span>
            </button>
          </>
        )}

        {authReady && (
          <div className="pt-2 mt-1 border-t border-slate-100">
            {canEdit ? (
              <div className="px-3 py-2 rounded-lg bg-teal-50/70 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-teal-800">Modo edição ativo</span>
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      onCloseMobile();
                    }}
                    disabled={authBusy}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sair</span>
                  </button>
                </div>
                {userEmail && (
                  <p className="text-xs text-slate-500 truncate" title={userEmail}>
                    {userEmail}
                  </p>
                )}
              </div>
            ) : userEmail ? (
              <div className="px-3 py-2 rounded-lg bg-amber-50/80 space-y-2">
                <div>
                  <p className="text-xs font-semibold text-amber-900">Somente leitura</p>
                  <p className="text-xs text-amber-800 truncate" title={userEmail}>
                    {userEmail}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSignIn();
                      onCloseMobile();
                    }}
                    disabled={authBusy}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-white border border-amber-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Trocar conta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      onCloseMobile();
                    }}
                    disabled={authBusy}
                    className="inline-flex items-center justify-center rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-white/70 whitespace-nowrap"
                  >
                    Sair
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onSignIn();
                  onCloseMobile();
                }}
                disabled={authBusy}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:text-teal-800 hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                <span>Entrar para editar</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
