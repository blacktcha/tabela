import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Lock, Undo2, X } from 'lucide-react';
import {
  BarStoreData,
  Category,
  FilterMode,
  PriceItem,
  SortDirection,
  SortField,
  UndoState,
  ViewMode,
} from './types';
import {
  cloneData,
  INITIAL_BAR_DATA,
  loadInitialData,
  ORIGINAL_CSV_URL,
  saveBarData,
} from './data/initialData';
import {
  auth,
  isOwnerUser,
  OWNER_EMAIL,
  signInWithOwnerGoogle,
  signOutUser,
} from './firebase';
import {
  ensureInitialSeed,
  fsBatchUpdateDoseCosts,
  fsCreateCategory,
  fsCreateItem,
  fsDeleteCategory,
  fsDeleteItem,
  fsRenameCategory,
  fsReplaceAllData,
  fsSaveItemModal,
  fsSyncBottlesToDoses,
  fsUpdateItemField,
  subscribeBarData,
} from './services/barFirestore';
import { exportSideBySideCSV, parseBarSpreadsheetCSV } from './utils/csv';
import {
  calcProfitPercent,
  calcProfitValue,
  createId,
  normalizeText,
  round2,
} from './utils/format';
import {
  calcDoseMetrics,
  CategoryGroupMode,
  cleanBottleNameForDose,
  DEFAULT_DOSE_ML,
  DoseBottleConfig,
  getEffectiveVolumeMl,
  isDosesCategoryName,
  isSpiritBottlesCategoryName,
  loadGroupModes,
  normalizeDrinkBaseName,
  saveDoseConfig,
  saveGroupModes,
} from './utils/grouping';
import { Sidebar } from './components/Sidebar';
import { TopBar, WorkspaceToolbar } from './components/WorkspaceHeader';
import { MobileCategoryView } from './components/MobileCategoryView';
import { PriceTable } from './components/PriceTable';
import { CounterView } from './components/CounterView';
import { QuickCalculatorPage } from './components/QuickCalculatorPage';
import { OfflineIndicator } from './components/PWAInstall';
import {
  ConfirmResetModal,
  DeleteCategoryModal,
  ItemModal,
  NewCategoryModal,
} from './components/Modals';

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.toLowerCase().includes('quota exceeded') || msg.toLowerCase().includes('resource-exhausted');
}

function isPermissionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.toLowerCase().includes('permission-denied') || msg.toLowerCase().includes('insufficient permissions');
}

export default function App() {
  // Instant initial state from local cache (replaced immediately by live Firestore snapshot)
  const [data, setData] = useState<BarStoreData>(() => loadInitialData());
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | 'all'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('default');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [groupModes, setGroupModes] = useState<Record<string, CategoryGroupMode>>(() =>
    loadGroupModes()
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activePage, setActivePage] = useState<'prices' | 'calculator'>('prices');
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PriceItem | null>(null);
  const [modalDefaultCatId, setModalDefaultCatId] = useState<string>('');
  const [modalPrefill, setModalPrefill] = useState<{
    costPrice: number | null;
    counterPrice: number | null;
    volumeMl: number | null;
  } | null>(null);
  const [newCatModalOpen, setNewCatModalOpen] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [toast, setToast] = useState<{ text: string; undo?: UndoState } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dataRef = useRef<BarStoreData>(data);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const showToast = useCallback((text: string, snapshot?: BarStoreData) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({
      text,
      undo: snapshot ? { message: text, snapshot } : undefined,
    });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 5000);
  }, []);

  const canEdit = Boolean(authReady && isOwnerUser(authUser));
  const isWrongAccount = Boolean(authReady && authUser && !canEdit);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!canEdit) {
      setNewCatModalOpen(false);
      setDeletingCategory(null);
      setResetModalOpen(false);
      if (itemModalOpen && !editingItem) {
        setItemModalOpen(false);
      }
    }
  }, [canEdit, itemModalOpen, editingItem]);

  const reportWriteError = useCallback(
    (err: unknown) => {
      if (isPermissionError(err)) {
        showToast('Apenas a conta proprietária pode editar esta tabela.');
      } else if (isQuotaError(err)) {
        showToast('Limite diário do banco atingido. A cota reinicia amanhã.');
      } else {
        showToast('Não foi possível salvar na nuvem. Verifique sua conexão.');
      }
    },
    [showToast]
  );

  // Connect live shared Firestore catalog on mount (public read)
  useEffect(() => {
    let active = true;

    const unsubscribe = subscribeBarData(
      (cloudData) => {
        if (!active) return;
        // Avoid wiping the screen with empty data while first-time seeding is committing
        if (cloudData.categories.length === 0 && cloudData.items.length === 0) {
          return;
        }
        setData(cloudData);
        // Mirror compact list (without raw base64 blobs) to localStorage for offline support
        saveBarData({
          categories: cloudData.categories,
          items: cloudData.items.map((it) => ({
            ...it,
            imageUrl: null,
          })),
        });
      },
      (err) => {
        if (!active) return;
        if (isQuotaError(err)) {
          showToast('Limite diário do banco atingido. Exibindo cópia local.');
        }
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [showToast]);

  // Seed initial data only when authenticated as owner
  useEffect(() => {
    if (!authReady) return;
    let active = true;

    const boot = async () => {
      try {
        await ensureInitialSeed(loadInitialData(), canEdit);
      } catch (err) {
        if (active && isQuotaError(err)) {
          showToast('Limite diário do banco atingido. Exibindo cópia local.');
        }
      }
    };

    void boot();
    return () => {
      active = false;
    };
  }, [authReady, canEdit, showToast]);

  // Global "/" shortcut to focus search instantly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    try {
      const user = await signInWithOwnerGoogle();
      if (isOwnerUser(user)) {
        showToast('Modo edição ativado.');
      } else {
        showToast(
          `Conectado como ${user.email ?? 'outra conta'}. Apenas ${OWNER_EMAIL} pode editar.`
        );
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // User dismissed sign-in popup
      } else if (code === 'auth/popup-blocked') {
        showToast('Permita pop-ups no navegador para entrar com o Google.');
      } else {
        showToast('Não foi possível entrar com o Google.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutUser();
      showToast('Saiu do modo edição.');
    } catch {
      showToast('Não foi possível sair da conta.');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const handleUndo = () => {
    if (!canEdit || !toast?.undo) return;
    const prevSnapshot = toast.undo.snapshot;
    const currentSnapshot = cloneData(dataRef.current);
    setData(prevSnapshot);
    setToast(null);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);

    void fsReplaceAllData(prevSnapshot, currentSnapshot).catch(reportWriteError);
  };

  const handleCopyShareLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('Link copiado! Qualquer pessoa pode visualizar a tabela.');
    } catch {
      showToast('Copie o endereço da barra do navegador para compartilhar.');
    }
  }, [showToast]);

  // --- Category CRUD ---
  const handleAddCategory = useCallback(
    (name: string) => {
      if (!canEdit) return;
      const id = createId('cat');
      const newCat: Category = { id, name };
      const sortOrder = dataRef.current.categories.length;
      setData((prev) => ({
        ...prev,
        categories: [...prev.categories, newCat],
      }));
      setSelectedCategoryId(id);
      showToast(`Categoria “${name}” criada.`);

      void fsCreateCategory(id, name, sortOrder).catch(reportWriteError);
    },
    [canEdit, showToast, reportWriteError]
  );

  const handleRenameCategory = useCallback(
    (id: string, newName: string) => {
      if (!canEdit) return;
      setData((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === id ? { ...c, name: newName } : c)),
      }));
      void fsRenameCategory(id, newName).catch(reportWriteError);
    },
    [canEdit, reportWriteError]
  );

  const handleConfirmDeleteCategory = useCallback(
    (categoryId: string, moveToCategoryId: string | null) => {
      if (!canEdit) return;
      const current = dataRef.current;
      const target = current.categories.find((c) => c.id === categoryId);
      if (!target) return;
      const snapshot = cloneData(current);
      const affectedItems = current.items.filter((it) => it.categoryId === categoryId);

      setData((prev) => ({
        categories: prev.categories.filter((c) => c.id !== categoryId),
        items: moveToCategoryId
          ? prev.items.map((it) =>
              it.categoryId === categoryId ? { ...it, categoryId: moveToCategoryId } : it
            )
          : prev.items.filter((it) => it.categoryId !== categoryId),
      }));

      if (selectedCategoryId === categoryId) {
        setSelectedCategoryId('all');
      }

      showToast(`Categoria “${target.name}” excluída.`, snapshot);
      void fsDeleteCategory(categoryId, affectedItems, moveToCategoryId).catch(reportWriteError);
    },
    [canEdit, selectedCategoryId, showToast, reportWriteError]
  );

  // --- Item CRUD ---
  const computeLinkedDoseUpdates = useCallback(
    (bottle: PriceItem, allItems: PriceItem[]) => {
      const linked = allItems.filter((it) => it.sourceBottleId === bottle.id);
      if (linked.length === 0) return [];
      const bottleMl = getEffectiveVolumeMl(bottle) ?? 1000;
      const updates: Array<{ id: string; costPrice: number | null }> = [];
      for (const dose of linked) {
        const doseMl = dose.volumeMl && dose.volumeMl > 0 ? dose.volumeMl : DEFAULT_DOSE_ML;
        const nextCost =
          bottle.costPrice !== null
            ? calcDoseMetrics(bottle.costPrice, bottleMl, doseMl, dose.counterPrice).costPerDose
            : null;
        if (nextCost !== dose.costPrice) {
          updates.push({ id: dose.id, costPrice: nextCost });
        }
      }
      return updates;
    },
    []
  );

  const handleUpdateItem = useCallback(
    (id: string, patch: Partial<Omit<PriceItem, 'id'>>) => {
      if (!canEdit) return;
      const current = dataRef.current;
      const target = current.items.find((it) => it.id === id);
      const updatedTarget: PriceItem | null = target ? { ...target, ...patch } : null;
      const doseUpdates =
        updatedTarget && (patch.costPrice !== undefined || patch.volumeMl !== undefined)
          ? computeLinkedDoseUpdates(updatedTarget, current.items)
          : [];
      const doseUpdateMap = new Map(doseUpdates.map((u) => [u.id, u.costPrice]));

      setData((prev) => ({
        ...prev,
        items: prev.items.map((it) => {
          if (it.id === id) return { ...it, ...patch };
          if (doseUpdateMap.has(it.id)) {
            return { ...it, costPrice: doseUpdateMap.get(it.id) ?? null };
          }
          return it;
        }),
      }));

      void fsUpdateItemField(id, {
        name: patch.name,
        costPrice: patch.costPrice,
        counterPrice: patch.counterPrice,
        categoryId: patch.categoryId,
        volumeMl: patch.volumeMl,
        sourceBottleId: patch.sourceBottleId,
      }).catch(reportWriteError);

      if (doseUpdates.length > 0) {
        void fsBatchUpdateDoseCosts(doseUpdates).catch(reportWriteError);
        showToast(
          doseUpdates.length === 1
            ? 'Custo da dose vinculada recalculado automaticamente.'
            : `${doseUpdates.length} doses vinculadas recalculadas automaticamente.`
        );
      }
    },
    [canEdit, computeLinkedDoseUpdates, reportWriteError, showToast]
  );

  const handleChangeGroupMode = useCallback((categoryId: string, mode: CategoryGroupMode) => {
    setGroupModes((prev) => {
      const next = { ...prev, [categoryId]: mode };
      saveGroupModes(next);
      return next;
    });
  }, []);

  const handleApplyDoseCost = useCallback(
    (
      itemId: string,
      costPerDose: number,
      counterPrice: number | null,
      meta?: { doseVolumeMl?: number; sourceBottleId?: string | null }
    ) => {
      if (!canEdit) return;
      const patch: Partial<Omit<PriceItem, 'id'>> = {
        costPrice: costPerDose,
        ...(counterPrice !== null ? { counterPrice } : {}),
        ...(meta?.doseVolumeMl ? { volumeMl: meta.doseVolumeMl } : {}),
        ...(meta?.sourceBottleId !== undefined ? { sourceBottleId: meta.sourceBottleId } : {}),
      };
      setData((prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
      }));
      showToast('Custo da dose atualizado.');
      void fsUpdateItemField(itemId, {
        costPrice: costPerDose,
        ...(counterPrice !== null ? { counterPrice } : {}),
        ...(meta?.doseVolumeMl ? { volumeMl: meta.doseVolumeMl } : {}),
        ...(meta?.sourceBottleId !== undefined ? { sourceBottleId: meta.sourceBottleId } : {}),
      }).catch(reportWriteError);
    },
    [canEdit, showToast, reportWriteError]
  );

  const handleSyncBottlesToDoses = useCallback(
    async (targetDosesCatId?: string, sourceCatId?: string) => {
      if (!canEdit) return;
      const current = dataRef.current;
      const snapshot = cloneData(current);

      const sourceCatIds = new Set(
        sourceCatId
          ? [sourceCatId]
          : current.categories
              .filter((c) => isSpiritBottlesCategoryName(c.name))
              .map((c) => c.id)
      );
      const bottles = current.items.filter((it) => sourceCatIds.has(it.categoryId));

      if (bottles.length === 0) {
        showToast('Nenhuma garrafa encontrada em Garrafas Destilados.');
        return;
      }

      let dosesCat = targetDosesCatId
        ? current.categories.find((c) => c.id === targetDosesCatId)
        : current.categories.find((c) => isDosesCategoryName(c.name));

      let createdDosesCat: Category | null = null;
      if (!dosesCat) {
        const newCatId = createId('cat');
        dosesCat = { id: newCatId, name: 'Doses' };
        createdDosesCat = dosesCat;
      }

      const existingDoses = current.items.filter((it) => it.categoryId === dosesCat!.id);
      const nextSortBase = current.items.length;

      const toCreate: Array<{
        id: string;
        categoryId: string;
        name: string;
        costPrice: number | null;
        counterPrice: number | null;
        volumeMl: number;
        sourceBottleId: string;
        sortOrder: number;
      }> = [];
      const toUpdate: Array<{
        id: string;
        costPrice: number | null;
        volumeMl: number;
        sourceBottleId: string;
      }> = [];

      const matchedDoseIds = new Set<string>();
      let defaultedVolumeCount = 0;
      let missingCostCount = 0;

      for (const bottle of bottles) {
        const effectiveMl = getEffectiveVolumeMl(bottle);
        const bottleMl = effectiveMl ?? 1000;
        if (effectiveMl === null) defaultedVolumeCount++;
        if (bottle.costPrice === null) missingCostCount++;

        const bottleBase = normalizeDrinkBaseName(bottle.name);

        let match = existingDoses.find(
          (d) => !matchedDoseIds.has(d.id) && d.sourceBottleId === bottle.id
        );
        if (!match && bottleBase) {
          match = existingDoses.find(
            (d) => !matchedDoseIds.has(d.id) && normalizeDrinkBaseName(d.name) === bottleBase
          );
        }

        const doseMl =
          match?.volumeMl && match.volumeMl > 0 ? match.volumeMl : DEFAULT_DOSE_ML;
        const costPerDose =
          bottle.costPrice !== null
            ? calcDoseMetrics(bottle.costPrice, bottleMl, doseMl, match?.counterPrice ?? null)
                .costPerDose
            : null;

        if (match) {
          matchedDoseIds.add(match.id);
          toUpdate.push({
            id: match.id,
            costPrice: costPerDose,
            volumeMl: doseMl,
            sourceBottleId: bottle.id,
          });
          saveDoseConfig(match.id, {
            bottlePrice: bottle.costPrice,
            bottleVolumeMl: bottleMl,
            doseVolumeMl: doseMl,
          });
        } else {
          const newId = createId('item');
          toCreate.push({
            id: newId,
            categoryId: dosesCat.id,
            name: cleanBottleNameForDose(bottle.name),
            costPrice: costPerDose,
            counterPrice: null,
            volumeMl: DEFAULT_DOSE_ML,
            sourceBottleId: bottle.id,
            sortOrder: nextSortBase + toCreate.length,
          });
          saveDoseConfig(newId, {
            bottlePrice: bottle.costPrice,
            bottleVolumeMl: bottleMl,
            doseVolumeMl: DEFAULT_DOSE_ML,
          });
        }
      }

      const updateMap = new Map(toUpdate.map((u) => [u.id, u]));

      setData((prev) => ({
        categories: createdDosesCat ? [...prev.categories, createdDosesCat] : prev.categories,
        items: [
          ...prev.items.map((it) => {
            const patch = updateMap.get(it.id);
            return patch
              ? {
                  ...it,
                  costPrice: patch.costPrice,
                  volumeMl: patch.volumeMl,
                  sourceBottleId: patch.sourceBottleId,
                }
              : it;
          }),
          ...toCreate.map((c) => ({
            id: c.id,
            categoryId: c.categoryId,
            name: c.name,
            costPrice: c.costPrice,
            counterPrice: c.counterPrice,
            volumeMl: c.volumeMl,
            sourceBottleId: c.sourceBottleId,
            hasPhoto: false,
            imageUrl: null,
          })),
        ],
      }));

      if (sourceCatId) {
        setSelectedCategoryId(dosesCat.id);
      }

      const parts: string[] = [];
      if (toCreate.length > 0) {
        parts.push(`${toCreate.length} ${toCreate.length === 1 ? 'adicionada' : 'adicionadas'}`);
      }
      if (toUpdate.length > 0) {
        parts.push(`${toUpdate.length} ${toUpdate.length === 1 ? 'atualizada' : 'atualizadas'}`);
      }
      const notes: string[] = [];
      if (defaultedVolumeCount > 0) notes.push(`${defaultedVolumeCount} usando 1 L padrão`);
      if (missingCostCount > 0) notes.push(`${missingCostCount} sem custo`);
      const suffix = notes.length > 0 ? ` (${notes.join(', ')})` : '';
      showToast(`Doses (65 ml): ${parts.join(' · ')}${suffix}.`, snapshot);

      try {
        if (createdDosesCat) {
          await fsCreateCategory(
            createdDosesCat.id,
            createdDosesCat.name,
            current.categories.length
          );
        }
        await fsSyncBottlesToDoses(toCreate, toUpdate);
      } catch (err) {
        reportWriteError(err);
      }
    },
    [canEdit, showToast, reportWriteError]
  );

  const handleQuickAddItem = useCallback(
    (
      categoryId: string,
      name: string,
      costPrice: number | null,
      counterPrice: number | null,
      volumeMl: number | null = null
    ) => {
      if (!canEdit) return;
      const id = createId('item');
      const sortOrder = dataRef.current.items.length;
      const newItem: PriceItem = {
        id,
        categoryId,
        name,
        costPrice,
        counterPrice,
        volumeMl,
        sourceBottleId: null,
        hasPhoto: false,
        imageUrl: null,
      };
      setData((prev) => ({
        ...prev,
        items: [...prev.items, newItem],
      }));
      showToast(`“${name}” adicionado.`);
      void fsCreateItem(
        { id, categoryId, name, costPrice, counterPrice, volumeMl, sourceBottleId: null },
        sortOrder,
        null
      ).catch(reportWriteError);
    },
    [canEdit, showToast, reportWriteError]
  );

  const handleSaveItemModal = useCallback(
    (payload: {
      id?: string;
      categoryId: string;
      name: string;
      costPrice: number | null;
      counterPrice: number | null;
      volumeMl: number | null;
      sourceBottleId: string | null;
      imageUrl: string | null;
      photoDirty: boolean;
      hadPhotoBefore: boolean;
      doseConfig?: DoseBottleConfig | null;
    }) => {
      if (!canEdit) return;
      if (payload.id) {
        const itemId = payload.id;
        if (payload.doseConfig) {
          saveDoseConfig(itemId, payload.doseConfig);
        }
        const nextHasPhoto = payload.photoDirty
          ? Boolean(payload.imageUrl)
          : payload.hadPhotoBefore;

        const current = dataRef.current;
        const existingItem = current.items.find((it) => it.id === itemId);
        const updatedBottle: PriceItem | null = existingItem
          ? {
              ...existingItem,
              categoryId: payload.categoryId,
              name: payload.name,
              costPrice: payload.costPrice,
              counterPrice: payload.counterPrice,
              volumeMl: payload.volumeMl,
              sourceBottleId: payload.sourceBottleId,
            }
          : null;
        const doseUpdates = updatedBottle
          ? computeLinkedDoseUpdates(updatedBottle, current.items)
          : [];
        const doseUpdateMap = new Map(doseUpdates.map((u) => [u.id, u.costPrice]));

        setData((prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            if (it.id === itemId) {
              return {
                ...it,
                categoryId: payload.categoryId,
                name: payload.name,
                costPrice: payload.costPrice,
                counterPrice: payload.counterPrice,
                volumeMl: payload.volumeMl,
                sourceBottleId: payload.sourceBottleId,
                hasPhoto: nextHasPhoto,
                imageUrl: payload.photoDirty ? payload.imageUrl : it.imageUrl,
              };
            }
            if (doseUpdateMap.has(it.id)) {
              return { ...it, costPrice: doseUpdateMap.get(it.id) ?? null };
            }
            return it;
          }),
        }));

        void fsSaveItemModal(
          {
            id: itemId,
            categoryId: payload.categoryId,
            name: payload.name,
            costPrice: payload.costPrice,
            counterPrice: payload.counterPrice,
            volumeMl: payload.volumeMl,
            sourceBottleId: payload.sourceBottleId,
          },
          payload.imageUrl,
          payload.hadPhotoBefore,
          payload.photoDirty
        ).catch(reportWriteError);

        if (doseUpdates.length > 0) {
          void fsBatchUpdateDoseCosts(doseUpdates).catch(reportWriteError);
          showToast(
            doseUpdates.length === 1
              ? 'Custo da dose vinculada recalculado automaticamente.'
              : `${doseUpdates.length} doses vinculadas recalculadas automaticamente.`
          );
        }
      } else {
        const id = createId('item');
        if (payload.doseConfig) {
          saveDoseConfig(id, payload.doseConfig);
        }
        const sortOrder = dataRef.current.items.length;
        const newItem: PriceItem = {
          id,
          categoryId: payload.categoryId,
          name: payload.name,
          costPrice: payload.costPrice,
          counterPrice: payload.counterPrice,
          volumeMl: payload.volumeMl,
          sourceBottleId: payload.sourceBottleId,
          hasPhoto: Boolean(payload.imageUrl),
          imageUrl: payload.imageUrl,
        };
        setData((prev) => ({
          ...prev,
          items: [...prev.items, newItem],
        }));
        showToast(`“${payload.name}” adicionado.`);

        void fsCreateItem(
          {
            id,
            categoryId: payload.categoryId,
            name: payload.name,
            costPrice: payload.costPrice,
            counterPrice: payload.counterPrice,
            volumeMl: payload.volumeMl,
            sourceBottleId: payload.sourceBottleId,
          },
          sortOrder,
          payload.imageUrl
        ).catch(reportWriteError);
      }
    },
    [canEdit, computeLinkedDoseUpdates, showToast, reportWriteError]
  );

  const handleDeleteItem = useCallback(
    (item: PriceItem) => {
      if (!canEdit) return;
      const snapshot = cloneData(dataRef.current);
      setData((prev) => ({
        ...prev,
        items: prev.items.filter((it) => it.id !== item.id),
      }));
      showToast(`“${item.name}” excluído.`, snapshot);
      void fsDeleteItem(item.id, Boolean(item.hasPhoto || item.imageUrl)).catch(reportWriteError);
    },
    [canEdit, showToast, reportWriteError]
  );

  const openNewItemModal = useCallback(
    (
      categoryId?: string,
      prefill?: {
        costPrice: number | null;
        counterPrice: number | null;
        volumeMl: number | null;
      } | null
    ) => {
      if (!canEdit) return;
      setEditingItem(null);
      setModalPrefill(prefill ?? null);
      setModalDefaultCatId(
        categoryId ??
          (selectedCategoryId !== 'all' ? selectedCategoryId : data.categories[0]?.id ?? '')
      );
      setItemModalOpen(true);
    },
    [canEdit, selectedCategoryId, data.categories]
  );

  const openEditItemModal = useCallback((item: PriceItem) => {
    setEditingItem(item);
    setModalPrefill(null);
    setModalDefaultCatId(item.categoryId);
    setItemModalOpen(true);
  }, []);

  const handleUpdateFromCalculator = useCallback(
    (itemId: string, patch: Partial<Omit<PriceItem, 'id'>>) => {
      if (!canEdit) return;
      handleUpdateItem(itemId, patch);
      showToast('Preços atualizados na tabela.');
    },
    [canEdit, handleUpdateItem, showToast]
  );

  // --- CSV Export / Import / Reset ---
  const handleExportCSV = useCallback(() => {
    const csv = exportSideBySideCSV(data);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.download = `precos-bar-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Planilha exportada em CSV.');
  }, [data, showToast]);

  const handleImportFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!canEdit || !file) return;

      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseBarSpreadsheetCSV(text);
        if (parsed.categories.length === 0 || parsed.items.length === 0) {
          showToast('Não foi possível ler itens deste CSV. Verifique as colunas.');
          return;
        }
        const snapshot = cloneData(dataRef.current);
        setData(parsed);
        setSelectedCategoryId('all');
        setSearchQuery('');
        setFilterMode('all');
        showToast(
          `Importados ${parsed.items.length} itens em ${parsed.categories.length} categorias.`,
          snapshot
        );
        void fsReplaceAllData(parsed, snapshot).catch(reportWriteError);
      };
      reader.readAsText(file, 'utf-8');
    },
    [canEdit, showToast, reportWriteError]
  );

  const handleResetOriginal = useCallback(async () => {
    if (!canEdit) return;
    const snapshot = cloneData(dataRef.current);
    let restored: BarStoreData = cloneData(INITIAL_BAR_DATA);
    try {
      const res = await fetch(ORIGINAL_CSV_URL);
      if (res.ok) {
        const text = await res.text();
        const parsed = parseBarSpreadsheetCSV(text);
        if (parsed.categories.length > 0 && parsed.items.length > 0) {
          restored = parsed;
        }
      }
    } catch {
      // Fallback to embedded initial dataset
    }
    setData(restored);
    setSelectedCategoryId('all');
    setSearchQuery('');
    setFilterMode('all');
    showToast('Planilha original restaurada.', snapshot);
    void fsReplaceAllData(restored, snapshot).catch(reportWriteError);
  }, [canEdit, showToast, reportWriteError]);

  // --- Sorting ---
  const handleToggleSort = useCallback(
    (field: SortField) => {
      if (sortField !== field) {
        setSortField(field);
        setSortDirection('asc');
      } else if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else {
        setSortField('default');
        setSortDirection('asc');
      }
    },
    [sortField, sortDirection]
  );

  // --- Derived scoped items & stats ---
  const spiritBottles = useMemo(() => {
    const bottleCatIds = new Set(
      data.categories
        .filter((c) => isSpiritBottlesCategoryName(c.name))
        .map((c) => c.id)
    );
    return data.items.filter((it) => bottleCatIds.has(it.categoryId));
  }, [data.categories, data.items]);

  const scopedItems = useMemo(() => {
    if (selectedCategoryId === 'all') return data.items;
    return data.items.filter((i) => i.categoryId === selectedCategoryId);
  }, [data.items, selectedCategoryId]);

  const stats = useMemo(() => {
    let missingPrice = 0;
    let missingCost = 0;
    let marginSum = 0;
    let marginCount = 0;

    for (const item of scopedItems) {
      if (item.counterPrice === null) missingPrice++;
      if (item.costPrice === null) missingCost++;
      const pct = calcProfitPercent(item.costPrice, item.counterPrice);
      if (pct !== null) {
        marginSum += pct;
        marginCount++;
      }
    }

    return {
      total: scopedItems.length,
      missingPrice,
      missingCost,
      avgMargin: marginCount > 0 ? round2(marginSum / marginCount) : null,
    };
  }, [scopedItems]);

  const filteredAndSortedItems = useMemo(() => {
    const q = normalizeText(searchQuery);
    const activeFilter = viewMode === 'counter' ? 'all' : filterMode;

    const filtered = scopedItems.filter((item) => {
      if (q && !normalizeText(item.name).includes(q)) {
        return false;
      }
      if (activeFilter === 'missing_price' && item.counterPrice !== null) {
        return false;
      }
      if (activeFilter === 'missing_cost' && item.costPrice !== null) {
        return false;
      }
      return true;
    });

    if (sortField === 'default' || viewMode === 'counter') {
      return filtered;
    }

    const dir = sortDirection === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortField === 'name') {
        return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }) * dir;
      }
      const getNum = (it: PriceItem): number | null => {
        if (sortField === 'volumeMl') return getEffectiveVolumeMl(it);
        if (sortField === 'costPrice') return it.costPrice;
        if (sortField === 'counterPrice') return it.counterPrice;
        if (sortField === 'profitValue') return calcProfitValue(it.costPrice, it.counterPrice);
        if (sortField === 'profitPercent') return calcProfitPercent(it.costPrice, it.counterPrice);
        return null;
      };
      const na = getNum(a);
      const nb = getNum(b);
      if (na === null && nb === null) return 0;
      if (na === null) return 1;
      if (nb === null) return -1;
      return (na - nb) * dir;
    });
  }, [scopedItems, searchQuery, filterMode, viewMode, sortField, sortDirection]);

  const activeCategoryName = useMemo(() => {
    if (selectedCategoryId === 'all') return 'Todas as categorias';
    return data.categories.find((c) => c.id === selectedCategoryId)?.name ?? 'Todas as categorias';
  }, [data.categories, selectedCategoryId]);

  const hasActiveFilter =
    searchQuery.trim().length > 0 || (viewMode === 'table' && filterMode !== 'all');

  const deletingCategoryItemCount = deletingCategory
    ? data.items.filter((i) => i.categoryId === deletingCategory.id).length
    : 0;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Hidden CSV file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleImportFile}
        className="hidden"
        aria-hidden="true"
      />

      {/* Category Sidebar */}
      <Sidebar
        categories={data.categories}
        items={data.items}
        selectedCategoryId={selectedCategoryId}
        onSelectCategory={setSelectedCategoryId}
        onAddCategory={handleAddCategory}
        onRenameCategory={handleRenameCategory}
        onRequestDeleteCategory={(cat) => {
          if (canEdit) setDeletingCategory(cat);
        }}
        onExportCSV={handleExportCSV}
        onTriggerImportCSV={() => {
          if (canEdit) fileInputRef.current?.click();
        }}
        onRequestReset={() => {
          if (canEdit) setResetModalOpen(true);
        }}
        onCopyShareLink={handleCopyShareLink}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        canEdit={canEdit}
        authReady={authReady}
        userEmail={authUser?.email ?? null}
        authBusy={authBusy}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        activePage={activePage}
        onSelectPage={setActivePage}
      />

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeCategoryName={activeCategoryName}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenNewItem={() => openNewItemModal()}
          canEdit={canEdit}
          authReady={authReady}
          userEmail={authUser?.email ?? null}
          authBusy={authBusy}
          onSignIn={handleSignIn}
          activePage={activePage}
          onChangePage={setActivePage}
        />

        <OfflineIndicator />

        {isWrongAccount && (
          <div className="bg-amber-50 border-b border-amber-200 px-3 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm text-amber-900">
            <div className="flex items-center gap-2 min-w-0">
              <Lock className="h-4 w-4 text-amber-700 shrink-0" />
              <span className="truncate">
                Conectado como <strong className="font-semibold">{authUser?.email}</strong>. Apenas{' '}
                <strong className="font-semibold">{OWNER_EMAIL}</strong> pode editar.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60 transition-colors"
              >
                Trocar conta
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60 transition-colors"
              >
                Sair
              </button>
            </div>
          </div>
        )}

        {activePage === 'calculator' ? (
          <main className="flex-1">
            <QuickCalculatorPage
              categories={data.categories}
              items={data.items}
              spiritBottles={spiritBottles}
              canEdit={canEdit}
              onUpdateCatalogItem={handleUpdateFromCalculator}
              onOpenCreateItemWithValues={(prefill) => openNewItemModal(undefined, prefill)}
              onBackToTable={() => setActivePage('prices')}
            />
          </main>
        ) : (
          <>
            {/* Mobile swipeable view: big category header + highlighted counter price only */}
            <MobileCategoryView
              categories={data.categories}
              items={scopedItems.filter((item) => {
                const q = normalizeText(searchQuery);
                return !q || normalizeText(item.name).includes(q);
              })}
              spiritBottles={spiritBottles}
              selectedCategoryId={selectedCategoryId}
              onSelectCategory={setSelectedCategoryId}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onOpenItem={openEditItemModal}
              onOpenNewItem={openNewItemModal}
              onOpenNewCategory={() => {
                if (canEdit) setNewCatModalOpen(true);
              }}
              groupModes={groupModes}
              onChangeGroupMode={handleChangeGroupMode}
              onApplyDoseCost={handleApplyDoseCost}
              onSyncBottlesToDoses={handleSyncBottlesToDoses}
              canEdit={canEdit}
            />

            {/* Desktop full ledger workspace */}
            <main className="hidden lg:block flex-1 w-full max-w-6xl mx-auto px-8 py-6 space-y-6">
              <WorkspaceToolbar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                searchInputRef={searchInputRef}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                filterMode={filterMode}
                onFilterModeChange={setFilterMode}
                stats={stats}
              />

              {viewMode === 'table' ? (
                <div className="space-y-2">
                  <p className="text-sm text-slate-400 px-1">
                    {canEdit
                      ? 'Clique em qualquer nome, volume ou preço para editar na hora. Alterações sincronizam automaticamente para quem tem o link.'
                      : 'Modo visualização: qualquer pessoa com o link pode consultar os preços. Apenas o proprietário pode editar.'}
                  </p>
                  <PriceTable
                    categories={data.categories}
                    items={filteredAndSortedItems}
                    spiritBottles={spiritBottles}
                    selectedCategoryId={selectedCategoryId}
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onToggleSort={handleToggleSort}
                    onUpdateItem={handleUpdateItem}
                    onQuickAddItem={handleQuickAddItem}
                    onEditItemModal={openEditItemModal}
                    onDeleteItem={handleDeleteItem}
                    onOpenNewItem={openNewItemModal}
                    hasActiveFilter={hasActiveFilter}
                    onClearFilters={() => {
                      setSearchQuery('');
                      setFilterMode('all');
                    }}
                    groupModes={groupModes}
                    onChangeGroupMode={handleChangeGroupMode}
                    onApplyDoseCost={handleApplyDoseCost}
                    onSyncBottlesToDoses={handleSyncBottlesToDoses}
                    canEdit={canEdit}
                  />
                </div>
              ) : (
                <CounterView
                  categories={data.categories}
                  items={filteredAndSortedItems}
                  selectedCategoryId={selectedCategoryId}
                  onEditItem={openEditItemModal}
                  hasActiveFilter={hasActiveFilter}
                  onClearFilters={() => setSearchQuery('')}
                  groupModes={groupModes}
                  onChangeGroupMode={handleChangeGroupMode}
                  canEdit={canEdit}
                />
              )}
            </main>
          </>
        )}
      </div>

      {/* Modals */}
      <ItemModal
        open={itemModalOpen}
        categories={data.categories}
        spiritBottles={spiritBottles}
        editingItem={editingItem}
        defaultCategoryId={modalDefaultCatId}
        onClose={() => {
          setItemModalOpen(false);
          setModalPrefill(null);
        }}
        onSave={handleSaveItemModal}
        onDelete={handleDeleteItem}
        readOnly={!canEdit}
        prefillValues={modalPrefill}
      />

      <NewCategoryModal
        open={canEdit && newCatModalOpen}
        onClose={() => setNewCatModalOpen(false)}
        onCreate={handleAddCategory}
      />

      <DeleteCategoryModal
        category={canEdit ? deletingCategory : null}
        itemCount={deletingCategoryItemCount}
        otherCategories={data.categories.filter((c) => c.id !== deletingCategory?.id)}
        onClose={() => setDeletingCategory(null)}
        onConfirm={handleConfirmDeleteCategory}
      />

      <ConfirmResetModal
        open={canEdit && resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        onConfirm={handleResetOriginal}
      />

      {/* Quiet Undo Toast */}
      {toast && (
        <div
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg bg-slate-900 px-4 py-3 text-base text-white shadow-lg max-w-[calc(100vw-2.5rem)]"
          role="status"
          aria-live="polite"
        >
          <span className="leading-snug">{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 font-medium text-teal-300 hover:text-teal-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Desfazer</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-white transition-colors shrink-0"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
