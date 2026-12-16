export interface PriceItem {
  id: string;
  categoryId: string;
  name: string;
  costPrice: number | null;
  counterPrice: number | null;
  volumeMl?: number | null;
  sourceBottleId?: string | null;
  hasPhoto?: boolean;
  imageUrl?: string | null;
}

export interface Category {
  id: string;
  name: string;
}

export interface BarStoreData {
  categories: Category[];
  items: PriceItem[];
}

export type ViewMode = 'table' | 'counter';
export type FilterMode = 'all' | 'missing_price' | 'missing_cost' | 'complete';
export type SortField =
  | 'default'
  | 'name'
  | 'volumeMl'
  | 'costPrice'
  | 'counterPrice'
  | 'profitValue'
  | 'profitPercent';
export type SortDirection = 'asc' | 'desc';

export interface UndoState {
  message: string;
  snapshot: BarStoreData;
}
