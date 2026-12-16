import { PriceItem } from '../types';
import { normalizeText, round2 } from './format';

export type CategoryGroupMode = 'none' | 'brand' | 'volume';

export interface ItemSubGroup {
  key: string;
  label: string;
  items: PriceItem[];
}

export const GROUP_MODES_STORAGE_KEY = 'tabela_do_bar_group_modes_v1';
export const DOSE_CONFIG_STORAGE_KEY = 'tabela_do_bar_dose_configs_v1';
export const DEFAULT_DOSE_ML = 65;

export interface DoseBottleConfig {
  bottlePrice: number | null;
  bottleVolumeMl: number;
  doseVolumeMl: number;
}

export function isSpiritBottlesCategoryName(name: string): boolean {
  const n = normalizeText(name);
  if (n.includes('garrafa')) return true;
  return n.includes('destilad') && !n.includes('dose');
}

export function isDosesCategoryName(name: string): boolean {
  const n = normalizeText(name);
  if (n.includes('garrafa')) return false;
  return /\bdoses?\b/.test(n) || n.includes('dose');
}

const NON_DRINK_KEYWORDS = [
  'comida',
  'porc',
  'salgad',
  'lanch',
  'petisc',
  'cigarro',
  'tabac',
  'doce',
  'bombon',
  'bala',
  'chocol',
  'snack',
  'gelo',
  'carvao',
  'acessor',
  'espet',
  'prato',
  'refeic',
];

export function isDrinkCategoryName(name: string): boolean {
  const n = normalizeText(name);
  if (!n) return false;
  return !NON_DRINK_KEYWORDS.some((kw) => n.includes(kw));
}

export function formatVolumeMl(ml: number | null | undefined): string {
  if (ml === null || ml === undefined || !Number.isFinite(ml) || ml <= 0) return '';
  if (ml >= 1000 && ml % 50 === 0) {
    const liters = ml / 1000;
    const clean = Number.isInteger(liters)
      ? String(liters)
      : String(round2(liters)).replace('.', ',');
    return `${clean} L`;
  }
  const cleanMl = Number.isInteger(ml) ? String(ml) : String(round2(ml)).replace('.', ',');
  return `${cleanMl} ml`;
}

/**
 * Parses user input such as "300", "300ml", "473 ml", "1L", "1,5 l", "2 litros" into ml.
 */
export function parseVolumeToMl(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const lMatch = trimmed.match(/^(\d+(?:[.,]\d+)?)\s*(?:litros?|lts?|l)$/i);
  if (lMatch) {
    const val = Number(lMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val <= 100) {
      return Math.round(val * 1000);
    }
    return null;
  }

  const mlMatch = trimmed.match(/^(\d+(?:[.,]\d+)?)\s*(?:ml)?$/i);
  if (mlMatch) {
    const val = Number(mlMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val <= 100000) {
      return Math.round(val * 10) / 10;
    }
  }
  return null;
}

export function nameContainsVolume(name: string): boolean {
  return (
    /(\d+(?:[.,]\d+)?)\s*ml\b/i.test(name) ||
    /(\d+(?:[.,]\d+)?)\s*(?:litros?|lts?|l)\b/i.test(name)
  );
}

/**
 * Strips volume/container tokens so "Ypióca Ouro 965ml" matches "Dose Ypióca Ouro".
 */
export function normalizeDrinkBaseName(name: string): string {
  return normalizeText(name)
    .replace(/\b(dose|doses|garrafa|garrafas|gf|litro|litros|lts?)\b/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:ml|l)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function cleanBottleNameForDose(name: string): string {
  const cleaned = name
    .replace(/\b(garrafas?|gf)\b/gi, '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:ml|litros?|lts?|l)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || name.trim();
}

export function calcDoseMetrics(
  bottlePrice: number | null,
  bottleVolumeMl: number | null,
  doseVolumeMl: number | null,
  doseCounterPrice: number | null
) {
  const validBottleMl = bottleVolumeMl !== null && bottleVolumeMl > 0 ? bottleVolumeMl : null;
  const validDoseMl = doseVolumeMl !== null && doseVolumeMl > 0 ? doseVolumeMl : null;

  const exactDoses =
    validBottleMl !== null && validDoseMl !== null ? validBottleMl / validDoseMl : null;
  const fullDoses = exactDoses !== null ? Math.floor(exactDoses) : null;
  const costPerDose =
    bottlePrice !== null && exactDoses !== null && exactDoses > 0
      ? round2(bottlePrice / exactDoses)
      : null;

  const profitPerDose =
    costPerDose !== null && doseCounterPrice !== null
      ? round2(doseCounterPrice - costPerDose)
      : null;

  const profitPercent =
    costPerDose !== null && doseCounterPrice !== null && costPerDose > 0
      ? round2(((doseCounterPrice - costPerDose) / costPerDose) * 100)
      : null;

  const revenuePerBottle =
    fullDoses !== null && doseCounterPrice !== null ? round2(fullDoses * doseCounterPrice) : null;

  const profitPerBottle =
    revenuePerBottle !== null && bottlePrice !== null
      ? round2(revenuePerBottle - bottlePrice)
      : null;

  return {
    exactDoses: exactDoses !== null ? round2(exactDoses) : null,
    fullDoses,
    costPerDose,
    profitPerDose,
    profitPercent,
    revenuePerBottle,
    profitPerBottle,
  };
}

export function loadGroupModes(): Record<string, CategoryGroupMode> {
  try {
    const raw = localStorage.getItem(GROUP_MODES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, CategoryGroupMode> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === 'none' || v === 'brand' || v === 'volume') {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveGroupModes(modes: Record<string, CategoryGroupMode>): void {
  try {
    localStorage.setItem(GROUP_MODES_STORAGE_KEY, JSON.stringify(modes));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadDoseConfigs(): Record<string, DoseBottleConfig> {
  try {
    const raw = localStorage.getItem(DOSE_CONFIG_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, DoseBottleConfig>;
  } catch {
    return {};
  }
}

export function saveDoseConfig(itemId: string, config: DoseBottleConfig): void {
  try {
    const all = loadDoseConfigs();
    all[itemId] = config;
    localStorage.setItem(DOSE_CONFIG_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Extracts normalized volume (in ml for sorting + clean label like "300 ml" or "2 L").
 */
function extractVolume(name: string): { key: string; label: string; sortMl: number } {
  const normalized = name.trim();

  // Match milliliters (e.g. "300ml", "300 ml", "473ml", "200 ml")
  const mlMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*ml\b/i);
  if (mlMatch) {
    const val = Number(mlMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0) {
      const cleanNum = Number.isInteger(val) ? String(val) : String(val).replace('.', ',');
      return {
        key: `ml_${Math.round(val * 10)}`,
        label: `${cleanNum} ml`,
        sortMl: val,
      };
    }
  }

  // Match liters (e.g. "1L", "1 L", "2 Litros", "1,5L", "2,5 litros", "1 litro")
  const lMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(?:litros?|lts?|l)\b/i);
  if (lMatch) {
    const val = Number(lMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0) {
      const cleanNum = Number.isInteger(val) ? String(val) : String(val).replace('.', ',');
      return {
        key: `ml_${Math.round(val * 10000)}`,
        label: `${cleanNum} L`,
        sortMl: val * 1000,
      };
    }
  }

  // Common bar container fallback without explicit ml
  const low = normalizeText(normalized);
  if (/\blatao\b/.test(low)) {
    return { key: 'ml_4730', label: '473 ml', sortMl: 473 };
  }
  if (/\blitrao\b/.test(low)) {
    return { key: 'ml_10000', label: '1 L', sortMl: 1000 };
  }
  if (/\bpiriguete\b|\bbarrigudinha\b|\bmini\b/.test(low)) {
    return { key: 'ml_3000', label: '300 ml', sortMl: 300 };
  }

  return {
    key: 'no_volume',
    label: 'Sem litragem',
    sortMl: Number.POSITIVE_INFINITY,
  };
}
export function extractVolumeMlFromName(name: string): number | null {
  const vol = extractVolume(name);
  return Number.isFinite(vol.sortMl) ? vol.sortMl : null;
}

export function getEffectiveVolumeMl(item: Pick<PriceItem, 'name' | 'volumeMl'>): number | null {
  if (item.volumeMl !== null && item.volumeMl !== undefined && item.volumeMl > 0) {
    return item.volumeMl;
  }
  return extractVolumeMlFromName(item.name);
}

function getVolumeBucket(item: PriceItem): { key: string; label: string; sortMl: number } {
  if (item.volumeMl !== null && item.volumeMl !== undefined && item.volumeMl > 0) {
    return {
      key: `ml_${Math.round(item.volumeMl * 10)}`,
      label: formatVolumeMl(item.volumeMl),
      sortMl: item.volumeMl,
    };
  }
  return extractVolume(item.name);
}
// Known multi-word or accented bar brands for cleaner automatic grouping
const KNOWN_BRANDS: { pattern: RegExp; label: string }[] = [
  { pattern: /\bcoca[\s-]*cola\b|\bcoca\b/, label: 'Coca-Cola' },
  { pattern: /\bguarana\s+antar(?:c)?tica\b/, label: 'Guaraná Antarctica' },
  { pattern: /\bstella\s+artois\b/, label: 'Stella Artois' },
  { pattern: /\bred\s+bull\b/, label: 'Red Bull' },
  { pattern: /\bdel\s+valle\b/, label: 'Del Valle' },
  { pattern: /\bjack\s+daniel/, label: "Jack Daniel's" },
  { pattern: /\bjohnnie\s+walker\b|\bred\s+label\b|\bblack\s+label\b/, label: 'Johnnie Walker' },
  { pattern: /\bwhite\s+horse\b/, label: 'White Horse' },
  { pattern: /\bold\s+parr\b/, label: 'Old Parr' },
  { pattern: /\bantar(?:c)?tica\b/, label: 'Antarctica' },
  { pattern: /\bbrahma\b/, label: 'Brahma' },
  { pattern: /\bskol\b/, label: 'Skol' },
  { pattern: /\bbavaria\b/, label: 'Bavária' },
  { pattern: /\bamstel\b/, label: 'Amstel' },
  { pattern: /\bheineken\b/, label: 'Heineken' },
  { pattern: /\boriginal\b/, label: 'Original' },
  { pattern: /\bitaipava\b/, label: 'Itaipava' },
  { pattern: /\bcorona\b/, label: 'Corona' },
  { pattern: /\bbudweiser\b/, label: 'Budweiser' },
  { pattern: /\beisenbahn\b/, label: 'Eisenbahn' },
  { pattern: /\bspaten\b/, label: 'Spaten' },
  { pattern: /\bbohemia\b/, label: 'Bohemia' },
  { pattern: /\bkaiser\b/, label: 'Kaiser' },
  { pattern: /\bpetra\b/, label: 'Petra' },
  { pattern: /\bimperio\b/, label: 'Império' },
  { pattern: /\bdevassa\b/, label: 'Devassa' },
  { pattern: /\bsprite\b/, label: 'Sprite' },
  { pattern: /\bfanta\b/, label: 'Fanta' },
  { pattern: /\bpepsi\b/, label: 'Pepsi' },
  { pattern: /\btubaina\b/, label: 'Tubaína' },
  { pattern: /\bsodinha\b/, label: 'Sodinha' },
  { pattern: /\bcorote\b/, label: 'Corote' },
  { pattern: /\bypioca\b/, label: 'Ypióca' },
  { pattern: /\bvelho\s+barreiro\b/, label: 'Velho Barreiro' },
  { pattern: /\b51\b|\bpirassununga\b/, label: '51' },
  { pattern: /\bmonster\b/, label: 'Monster' },
  { pattern: /\bbaly\b/, label: 'Baly' },
  { pattern: /\bpacoca\b/, label: 'Paçoca' },
  { pattern: /\bchicl(?:e)?te\b/, label: 'Chiclete' },
  { pattern: /\bprestigio\b/, label: 'Prestígio' },
  { pattern: /\bbic\b/, label: 'BIC' },
];

function extractBrand(name: string): { key: string; label: string } {
  const norm = normalizeText(name);
  for (const brand of KNOWN_BRANDS) {
    if (brand.pattern.test(norm)) {
      return { key: normalizeText(brand.label), label: brand.label };
    }
  }

  // Fallback: first meaningful word (accent-insensitive key, clean capitalized label)
  const firstWordRaw = name.trim().split(/\s+/)[0] ?? 'Outros';
  const key = normalizeText(firstWordRaw) || 'outros';
  const label =
    firstWordRaw.charAt(0).toUpperCase() + firstWordRaw.slice(1).toLowerCase();
  return { key, label };
}

/**
 * Groups items inside a category by brand or by volume (litragem).
 */
export function groupCategoryItems(
  items: PriceItem[],
  mode: CategoryGroupMode
): ItemSubGroup[] {
  if (mode === 'none') {
    return [{ key: 'all', label: '', items }];
  }

  if (mode === 'volume') {
    const map = new Map<string, { label: string; sortMl: number; items: PriceItem[] }>();
    for (const item of items) {
      const vol = getVolumeBucket(item);
      const existing = map.get(vol.key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(vol.key, { label: vol.label, sortMl: vol.sortMl, items: [item] });
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1].sortMl - b[1].sortMl)
      .map(([key, g]) => ({ key, label: g.label, items: g.items }));
  }

  // Group by brand (alphabetical)
  const map = new Map<string, { label: string; items: PriceItem[] }>();
  for (const item of items) {
    const brand = extractBrand(item.name);
    const existing = map.get(brand.key);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(brand.key, { label: brand.label, items: [item] });
    }
  }

  return Array.from(map.entries())
    .sort((a, b) => a[1].label.localeCompare(b[1].label, 'pt-BR', { sensitivity: 'base' }))
    .map(([key, g]) => ({ key, label: g.label, items: g.items }));
}
