import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { BarStoreData, Category, PriceItem } from '../types';

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const MAX_CATEGORY_NAME = 80;
export const MAX_ITEM_NAME = 120;
export const MAX_PRICE = 1000000;
export const MAX_VOLUME_ML = 100000;
export const MAX_PHOTO_LENGTH = 200000;
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const PHOTO_DATA_URL_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const COL_CATEGORIES = 'bar_categories';
const COL_ITEMS = 'bar_items';
const COL_PHOTOS = 'bar_item_photos';
const COL_META = 'bar_meta';

// In-memory cache so re-opening the same item does not repeat Firestore photo reads
const photoMemoryCache = new Map<string, string | null>();

function sanitizeCategoryName(raw: string): string {
  const trimmed = raw.trim().slice(0, MAX_CATEGORY_NAME);
  return trimmed || 'Sem categoria';
}

function sanitizeItemName(raw: string): string {
  const trimmed = raw.trim().slice(0, MAX_ITEM_NAME);
  return trimmed || 'Item';
}

function sanitizePrice(val: number | null | undefined): number | null {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  const clamped = Math.max(0, Math.min(MAX_PRICE, Math.round(val * 100) / 100));
  return clamped;
}

function sanitizeVolumeMl(val: number | null | undefined): number | null {
  if (val === null || val === undefined || !Number.isFinite(val) || val <= 0) return null;
  const clamped = Math.min(MAX_VOLUME_ML, Math.round(val * 10) / 10);
  return clamped > 0 ? clamped : null;
}

function sanitizeBottleId(val: string | null | undefined): string | null {
  if (typeof val !== 'string' || val.length === 0 || val.length > 128) return null;
  return ID_PATTERN.test(val) ? val : null;
}

function isValidPhotoUrl(url: string | null | undefined): url is string {
  return (
    typeof url === 'string' &&
    url.length >= 20 &&
    url.length <= MAX_PHOTO_LENGTH &&
    PHOTO_DATA_URL_PATTERN.test(url)
  );
}

/**
 * Checks sentinel doc bar_meta/main once; if database is empty/unseeded, writes the initial
 * spreadsheet dataset atomically so every user with the link starts from the exact bar sheet.
 */
export async function ensureInitialSeed(
  seedData: BarStoreData,
  allowWrite = false
): Promise<boolean> {
  const metaRef = doc(db, COL_META, 'main');
  try {
    const snap = await getDoc(metaRef);
    if ((snap.exists() && snap.data()?.seeded === true) || !allowWrite) {
      return false;
    }

    const batch = writeBatch(db);
    seedData.categories.forEach((cat, idx) => {
      batch.set(doc(db, COL_CATEGORIES, cat.id), {
        name: sanitizeCategoryName(cat.name),
        sortOrder: idx,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    seedData.items.forEach((item, idx) => {
      const validPhoto = isValidPhotoUrl(item.imageUrl);
      batch.set(doc(db, COL_ITEMS, item.id), {
        categoryId: item.categoryId,
        name: sanitizeItemName(item.name),
        costPrice: sanitizePrice(item.costPrice),
        counterPrice: sanitizePrice(item.counterPrice),
        hasPhoto: validPhoto,
        sortOrder: idx,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (validPhoto && item.imageUrl) {
        photoMemoryCache.set(item.id, item.imageUrl);
        batch.set(doc(db, COL_PHOTOS, item.id), {
          itemId: item.id,
          dataUrl: item.imageUrl,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      }
    });

    batch.set(metaRef, {
      seeded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COL_META}/main`);
  }
}

/**
 * Live real-time subscriptions for shared categories and items.
 * Queries are explicitly scoped with where('isPublic', '==', true) and bounded with limit().
 */
export function subscribeBarData(
  onData: (data: BarStoreData) => void,
  onError: (err: Error) => void
): () => void {
  let latestCats: (Category & { sortOrder: number })[] | null = null;
  let latestItems: (PriceItem & { sortOrder: number })[] | null = null;

  const emitIfReady = () => {
    if (latestCats === null || latestItems === null) return;
    const sortedCats = [...latestCats]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ id, name }) => ({ id, name }));
    const sortedItems = [...latestItems]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ id, categoryId, name, costPrice, counterPrice, volumeMl, sourceBottleId, hasPhoto }) => ({
        id,
        categoryId,
        name,
        costPrice,
        counterPrice,
        volumeMl: volumeMl ?? null,
        sourceBottleId: sourceBottleId ?? null,
        hasPhoto: Boolean(hasPhoto),
        imageUrl: hasPhoto ? photoMemoryCache.get(id) ?? null : null,
      }));
    onData({ categories: sortedCats, items: sortedItems });
  };

  const catQuery = query(
    collection(db, COL_CATEGORIES),
    where('isPublic', '==', true),
    limit(100)
  );
  const itemQuery = query(
    collection(db, COL_ITEMS),
    where('isPublic', '==', true),
    limit(500)
  );

  const unsubCats = onSnapshot(
    catQuery,
    (snapshot) => {
      latestCats = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: typeof data.name === 'string' ? data.name : 'Sem categoria',
          sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
        };
      });
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COL_CATEGORIES);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubItems = onSnapshot(
    itemQuery,
    (snapshot) => {
      latestItems = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          categoryId: typeof data.categoryId === 'string' ? data.categoryId : '',
          name: typeof data.name === 'string' ? data.name : '',
          costPrice: typeof data.costPrice === 'number' ? data.costPrice : null,
          counterPrice: typeof data.counterPrice === 'number' ? data.counterPrice : null,
          volumeMl: typeof data.volumeMl === 'number' && data.volumeMl > 0 ? data.volumeMl : null,
          sourceBottleId: typeof data.sourceBottleId === 'string' ? data.sourceBottleId : null,
          hasPhoto: Boolean(data.hasPhoto),
          sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
        };
      });
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COL_ITEMS);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubCats();
    unsubItems();
  };
}

export async function fsCreateCategory(id: string, name: string, sortOrder: number): Promise<void> {
  const path = `${COL_CATEGORIES}/${id}`;
  try {
    await setDoc(doc(db, COL_CATEGORIES, id), {
      name: sanitizeCategoryName(name),
      sortOrder: Math.max(0, Math.min(10000, sortOrder)),
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsRenameCategory(id: string, newName: string): Promise<void> {
  const path = `${COL_CATEGORIES}/${id}`;
  try {
    await updateDoc(doc(db, COL_CATEGORIES, id), {
      name: sanitizeCategoryName(newName),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsDeleteCategory(
  categoryId: string,
  affectedItems: PriceItem[],
  moveToCategoryId: string | null
): Promise<void> {
  const path = `${COL_CATEGORIES}/${categoryId}`;
  try {
    const batch = writeBatch(db);
    if (moveToCategoryId) {
      for (const it of affectedItems) {
        batch.update(doc(db, COL_ITEMS, it.id), {
          categoryId: moveToCategoryId,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      for (const it of affectedItems) {
        batch.delete(doc(db, COL_ITEMS, it.id));
        if (it.hasPhoto) {
          batch.delete(doc(db, COL_PHOTOS, it.id));
          photoMemoryCache.delete(it.id);
        }
      }
    }
    batch.delete(doc(db, COL_CATEGORIES, categoryId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsCreateItem(
  item: {
    id: string;
    categoryId: string;
    name: string;
    costPrice: number | null;
    counterPrice: number | null;
    volumeMl?: number | null;
    sourceBottleId?: string | null;
  },
  sortOrder: number,
  photoDataUrl: string | null
): Promise<void> {
  const path = `${COL_ITEMS}/${item.id}`;
  try {
    const validPhoto = isValidPhotoUrl(photoDataUrl);
    const batch = writeBatch(db);
    batch.set(doc(db, COL_ITEMS, item.id), {
      categoryId: item.categoryId,
      name: sanitizeItemName(item.name),
      costPrice: sanitizePrice(item.costPrice),
      counterPrice: sanitizePrice(item.counterPrice),
      volumeMl: sanitizeVolumeMl(item.volumeMl),
      sourceBottleId: sanitizeBottleId(item.sourceBottleId),
      hasPhoto: validPhoto,
      sortOrder: Math.max(0, Math.min(100000, sortOrder)),
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (validPhoto && photoDataUrl) {
      photoMemoryCache.set(item.id, photoDataUrl);
      batch.set(doc(db, COL_PHOTOS, item.id), {
        itemId: item.id,
        dataUrl: photoDataUrl,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateItemField(
  id: string,
  patch: Partial<
    Pick<PriceItem, 'name' | 'costPrice' | 'counterPrice' | 'categoryId' | 'volumeMl' | 'sourceBottleId'>
  >
): Promise<void> {
  const path = `${COL_ITEMS}/${id}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) payload.name = sanitizeItemName(patch.name);
  if (patch.costPrice !== undefined) payload.costPrice = sanitizePrice(patch.costPrice);
  if (patch.counterPrice !== undefined) payload.counterPrice = sanitizePrice(patch.counterPrice);
  if (patch.categoryId !== undefined) payload.categoryId = patch.categoryId;
  if (patch.volumeMl !== undefined) payload.volumeMl = sanitizeVolumeMl(patch.volumeMl);
  if (patch.sourceBottleId !== undefined) {
    payload.sourceBottleId = sanitizeBottleId(patch.sourceBottleId);
  }

  try {
    await updateDoc(doc(db, COL_ITEMS, id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsSaveItemModal(
  item: {
    id: string;
    categoryId: string;
    name: string;
    costPrice: number | null;
    counterPrice: number | null;
    volumeMl?: number | null;
    sourceBottleId?: string | null;
  },
  photoDataUrl: string | null,
  hadPhotoBefore: boolean,
  photoDirty: boolean
): Promise<void> {
  const path = `${COL_ITEMS}/${item.id}`;
  try {
    const validPhoto = isValidPhotoUrl(photoDataUrl);
    const nextHasPhoto = photoDirty ? validPhoto : hadPhotoBefore;
    const batch = writeBatch(db);

    batch.update(doc(db, COL_ITEMS, item.id), {
      categoryId: item.categoryId,
      name: sanitizeItemName(item.name),
      costPrice: sanitizePrice(item.costPrice),
      counterPrice: sanitizePrice(item.counterPrice),
      volumeMl: sanitizeVolumeMl(item.volumeMl),
      sourceBottleId: sanitizeBottleId(item.sourceBottleId),
      hasPhoto: nextHasPhoto,
      updatedAt: serverTimestamp(),
    });

    if (photoDirty) {
      if (validPhoto && photoDataUrl) {
        photoMemoryCache.set(item.id, photoDataUrl);
        batch.set(doc(db, COL_PHOTOS, item.id), {
          itemId: item.id,
          dataUrl: photoDataUrl,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      } else if (hadPhotoBefore) {
        photoMemoryCache.delete(item.id);
        batch.delete(doc(db, COL_PHOTOS, item.id));
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsDeleteItem(id: string, hasPhoto?: boolean): Promise<void> {
  const path = `${COL_ITEMS}/${id}`;
  try {
    if (hasPhoto) {
      const batch = writeBatch(db);
      batch.delete(doc(db, COL_ITEMS, id));
      batch.delete(doc(db, COL_PHOTOS, id));
      photoMemoryCache.delete(id);
      await batch.commit();
    } else {
      await deleteDoc(doc(db, COL_ITEMS, id));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsFetchItemPhoto(itemId: string): Promise<string | null> {
  if (photoMemoryCache.has(itemId)) {
    return photoMemoryCache.get(itemId) ?? null;
  }
  const path = `${COL_PHOTOS}/${itemId}`;
  try {
    const snap = await getDoc(doc(db, COL_PHOTOS, itemId));
    if (!snap.exists()) {
      photoMemoryCache.set(itemId, null);
      return null;
    }
    const url = snap.data()?.dataUrl;
    const valid = isValidPhotoUrl(url) ? url : null;
    photoMemoryCache.set(itemId, valid);
    return valid;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function getCachedItemPhoto(itemId: string): string | null {
  return photoMemoryCache.get(itemId) ?? null;
}

/**
 * Replaces the full shared catalog (used for CSV import, Restore Original, or Undo).
 */
export async function fsReplaceAllData(
  nextData: BarStoreData,
  prevData: BarStoreData
): Promise<void> {
  try {
    const batch = writeBatch(db);

    const nextCatIds = new Set(nextData.categories.map((c) => c.id));
    const nextItemIds = new Set(nextData.items.map((i) => i.id));

    for (const oldItem of prevData.items) {
      if (!nextItemIds.has(oldItem.id)) {
        batch.delete(doc(db, COL_ITEMS, oldItem.id));
        if (oldItem.hasPhoto) {
          batch.delete(doc(db, COL_PHOTOS, oldItem.id));
          photoMemoryCache.delete(oldItem.id);
        }
      }
    }

    for (const oldCat of prevData.categories) {
      if (!nextCatIds.has(oldCat.id)) {
        batch.delete(doc(db, COL_CATEGORIES, oldCat.id));
      }
    }

    const prevCatIds = new Set(prevData.categories.map((c) => c.id));
    const prevItemIds = new Set(prevData.items.map((i) => i.id));

    nextData.categories.forEach((cat, idx) => {
      const ref = doc(db, COL_CATEGORIES, cat.id);
      if (prevCatIds.has(cat.id)) {
        batch.update(ref, {
          name: sanitizeCategoryName(cat.name),
          sortOrder: idx,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          name: sanitizeCategoryName(cat.name),
          sortOrder: idx,
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    nextData.items.forEach((item, idx) => {
      const cachedUrl = item.imageUrl ?? photoMemoryCache.get(item.id) ?? null;
      const validPhoto = isValidPhotoUrl(cachedUrl);
      const ref = doc(db, COL_ITEMS, item.id);
      if (prevItemIds.has(item.id)) {
        batch.update(ref, {
          categoryId: item.categoryId,
          name: sanitizeItemName(item.name),
          costPrice: sanitizePrice(item.costPrice),
          counterPrice: sanitizePrice(item.counterPrice),
          volumeMl: sanitizeVolumeMl(item.volumeMl),
          sourceBottleId: sanitizeBottleId(item.sourceBottleId),
          hasPhoto: validPhoto || Boolean(item.hasPhoto),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          categoryId: item.categoryId,
          name: sanitizeItemName(item.name),
          costPrice: sanitizePrice(item.costPrice),
          counterPrice: sanitizePrice(item.counterPrice),
          volumeMl: sanitizeVolumeMl(item.volumeMl),
          sourceBottleId: sanitizeBottleId(item.sourceBottleId),
          hasPhoto: validPhoto || Boolean(item.hasPhoto),
          sortOrder: idx,
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (validPhoto && cachedUrl) {
        photoMemoryCache.set(item.id, cachedUrl);
        batch.set(doc(db, COL_PHOTOS, item.id), {
          itemId: item.id,
          dataUrl: cachedUrl,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      }
    });

    batch.set(doc(db, COL_META, 'main'), {
      seeded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COL_ITEMS);
  }
}

/**
 * Atomically creates/updates Doses items generated from closed bottles in Garrafas Destilados.
 */
export async function fsSyncBottlesToDoses(
  toCreate: Array<{
    id: string;
    categoryId: string;
    name: string;
    costPrice: number | null;
    counterPrice: number | null;
    volumeMl: number;
    sourceBottleId: string;
    sortOrder: number;
  }>,
  toUpdate: Array<{
    id: string;
    costPrice: number | null;
    volumeMl: number;
    sourceBottleId: string;
  }>
): Promise<void> {
  if (toCreate.length === 0 && toUpdate.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const item of toCreate) {
      batch.set(doc(db, COL_ITEMS, item.id), {
        categoryId: item.categoryId,
        name: sanitizeItemName(item.name),
        costPrice: sanitizePrice(item.costPrice),
        counterPrice: sanitizePrice(item.counterPrice),
        volumeMl: sanitizeVolumeMl(item.volumeMl),
        sourceBottleId: sanitizeBottleId(item.sourceBottleId),
        hasPhoto: false,
        sortOrder: Math.max(0, Math.min(100000, item.sortOrder)),
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const patch of toUpdate) {
      batch.update(doc(db, COL_ITEMS, patch.id), {
        costPrice: sanitizePrice(patch.costPrice),
        volumeMl: sanitizeVolumeMl(patch.volumeMl),
        sourceBottleId: sanitizeBottleId(patch.sourceBottleId),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COL_ITEMS);
  }
}

/**
 * Updates linked dose items' costPrice when their source bottle price or volume changes.
 */
export async function fsBatchUpdateDoseCosts(
  updates: Array<{ id: string; costPrice: number | null }>
): Promise<void> {
  if (updates.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const u of updates) {
      batch.update(doc(db, COL_ITEMS, u.id), {
        costPrice: sanitizePrice(u.costPrice),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, COL_ITEMS);
  }
}
