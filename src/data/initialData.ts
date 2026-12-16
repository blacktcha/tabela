import { BarStoreData } from '../types';

export const STORAGE_KEY = 'tabela_do_bar_v1';
export const ORIGINAL_CSV_URL = '/assets/aistudio/Pre_os_bar_fc501a1c';

/**
 * Exact dataset from the user's attached spreadsheet (Pre_os_bar_fc501a1c),
 * embedded for zero-latency first render and offline resilience.
 */
export const INITIAL_BAR_DATA: BarStoreData = {
  categories: [
    { id: 'cat_cerveja', name: 'Cerveja' },
    { id: 'cat_refrigerante', name: 'Refrigerante' },
    { id: 'cat_doses', name: 'Doses' },
    { id: 'cat_comida', name: 'Comida' },
    { id: 'cat_cigarro', name: 'Cigarro' },
    { id: 'cat_doces', name: 'Doces' },
  ],
  items: [
    // Cerveja
    { id: 'it_1', categoryId: 'cat_cerveja', name: 'Antartica Lata 300ml', costPrice: 3.25, counterPrice: 6.0 },
    { id: 'it_2', categoryId: 'cat_cerveja', name: 'Brahma Lata 300ml', costPrice: 3.25, counterPrice: 6.0 },
    { id: 'it_3', categoryId: 'cat_cerveja', name: 'Skol Lata 300ml', costPrice: 3.19, counterPrice: 6.0 },
    { id: 'it_4', categoryId: 'cat_cerveja', name: 'Bavária Lata 300ml', costPrice: 2.59, counterPrice: 5.0 },
    { id: 'it_5', categoryId: 'cat_cerveja', name: 'Bavária Latão 473ml', costPrice: 3.29, counterPrice: 6.0 },
    { id: 'it_6', categoryId: 'cat_cerveja', name: 'Amstel Lata 300ml', costPrice: 2.99, counterPrice: 6.0 },
    { id: 'it_7', categoryId: 'cat_cerveja', name: 'Brahma Zero Lata 300ml', costPrice: 3.62, counterPrice: 6.0 },
    { id: 'it_8', categoryId: 'cat_cerveja', name: 'Coca Lata 300ml', costPrice: 3.28, counterPrice: 5.0 },
    { id: 'it_9', categoryId: 'cat_cerveja', name: 'Corote', costPrice: null, counterPrice: 8.0 },

    // Refrigerante
    { id: 'it_10', categoryId: 'cat_refrigerante', name: 'Coca 200ml', costPrice: null, counterPrice: 3.0 },
    { id: 'it_11', categoryId: 'cat_refrigerante', name: 'Coca Lata 300ml', costPrice: 3.28, counterPrice: 5.0 },
    { id: 'it_12', categoryId: 'cat_refrigerante', name: 'Coca Zero Lata 300ml', costPrice: null, counterPrice: 5.0 },
    { id: 'it_13', categoryId: 'cat_refrigerante', name: 'Sprite Lata 300ml', costPrice: null, counterPrice: 5.0 },
    { id: 'it_14', categoryId: 'cat_refrigerante', name: 'Fanta Lata 300ml', costPrice: null, counterPrice: 5.0 },
    { id: 'it_15', categoryId: 'cat_refrigerante', name: 'Tubaina 600ml', costPrice: 1.49, counterPrice: 5.0 },
    { id: 'it_16', categoryId: 'cat_refrigerante', name: 'Coca 1L', costPrice: null, counterPrice: 10.0 },
    { id: 'it_17', categoryId: 'cat_refrigerante', name: 'Sodinha 200 ml', costPrice: null, counterPrice: 2.5 },
    { id: 'it_18', categoryId: 'cat_refrigerante', name: 'Coca Café', costPrice: null, counterPrice: 5.0 },
    { id: 'it_19', categoryId: 'cat_refrigerante', name: 'Coca 2 Litros', costPrice: null, counterPrice: 15.0 },

    // Doses
    { id: 'it_20', categoryId: 'cat_doses', name: 'pinga', costPrice: null, counterPrice: 2.5 },
    { id: 'it_21', categoryId: 'cat_doses', name: 'Conhaque', costPrice: null, counterPrice: 4.0 },
    { id: 'it_22', categoryId: 'cat_doses', name: 'ypioca', costPrice: null, counterPrice: 4.0 },
    { id: 'it_23', categoryId: 'cat_doses', name: 'Vermute tinto', costPrice: null, counterPrice: 4.0 },
    { id: 'it_24', categoryId: 'cat_doses', name: 'Vermute branco', costPrice: null, counterPrice: 4.0 },
    { id: 'it_25', categoryId: 'cat_doses', name: 'Pracura', costPrice: null, counterPrice: 4.0 },
    { id: 'it_26', categoryId: 'cat_doses', name: 'Whisky', costPrice: null, counterPrice: 6.0 },
    { id: 'it_27', categoryId: 'cat_doses', name: 'Corote', costPrice: null, counterPrice: 8.0 },

    // Comida
    { id: 'it_28', categoryId: 'cat_comida', name: 'Salgado Estufa', costPrice: null, counterPrice: 10.0 },
    { id: 'it_29', categoryId: 'cat_comida', name: 'Salsicha', costPrice: null, counterPrice: 3.0 },
    { id: 'it_30', categoryId: 'cat_comida', name: 'Amendoim', costPrice: null, counterPrice: 3.0 },
    { id: 'it_31', categoryId: 'cat_comida', name: 'Chips', costPrice: null, counterPrice: 4.0 },
    { id: 'it_32', categoryId: 'cat_comida', name: 'Torcida', costPrice: null, counterPrice: 2.5 },

    // Cigarro
    { id: 'it_33', categoryId: 'cat_cigarro', name: 'Cigarro', costPrice: null, counterPrice: 7.0 },
    { id: 'it_34', categoryId: 'cat_cigarro', name: 'Fumo', costPrice: null, counterPrice: 8.0 },
    { id: 'it_35', categoryId: 'cat_cigarro', name: 'Isqueiro normal', costPrice: null, counterPrice: 8.0 },
    { id: 'it_36', categoryId: 'cat_cigarro', name: 'Isqueiro BIC', costPrice: null, counterPrice: 8.0 },

    // Doces
    { id: 'it_37', categoryId: 'cat_doces', name: 'Pacoça de espeto', costPrice: null, counterPrice: 2.5 },
    { id: 'it_38', categoryId: 'cat_doces', name: 'Paçoca', costPrice: null, counterPrice: 1.0 },
    { id: 'it_39', categoryId: 'cat_doces', name: 'Trident', costPrice: null, counterPrice: null },
    { id: 'it_40', categoryId: 'cat_doces', name: 'Halls', costPrice: null, counterPrice: null },
    { id: 'it_41', categoryId: 'cat_doces', name: 'Trento', costPrice: null, counterPrice: 4.0 },
    { id: 'it_42', categoryId: 'cat_doces', name: 'Chiclte', costPrice: null, counterPrice: 5.0 },
    { id: 'it_43', categoryId: 'cat_doces', name: 'Bala', costPrice: null, counterPrice: null },
    { id: 'it_44', categoryId: 'cat_doces', name: 'Bubbaloo', costPrice: null, counterPrice: null },
    { id: 'it_45', categoryId: 'cat_doces', name: 'Prestigio', costPrice: null, counterPrice: 5.0 },
    { id: 'it_46', categoryId: 'cat_doces', name: 'Charge', costPrice: null, counterPrice: 5.0 },
    { id: 'it_47', categoryId: 'cat_doces', name: 'Chokito', costPrice: null, counterPrice: 5.0 },
    { id: 'it_48', categoryId: 'cat_doces', name: 'Pirulito Pequeno', costPrice: null, counterPrice: 0.5 },
    { id: 'it_49', categoryId: 'cat_doces', name: 'Pirulito Grande', costPrice: null, counterPrice: 1.0 },
  ],
};

export function loadInitialData(): BarStoreData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneData(INITIAL_BAR_DATA);
    const parsed = JSON.parse(raw) as BarStoreData;
    if (Array.isArray(parsed.categories) && Array.isArray(parsed.items)) {
      return parsed;
    }
    return cloneData(INITIAL_BAR_DATA);
  } catch {
    return cloneData(INITIAL_BAR_DATA);
  }
}

export function saveBarData(data: BarStoreData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function cloneData(data: BarStoreData): BarStoreData {
  return {
    categories: data.categories.map((c) => ({ ...c })),
    items: data.items.map((i) => ({ ...i })),
  };
}
