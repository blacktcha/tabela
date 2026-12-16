/**
 * Parse Brazilian or US currency/decimal strings into a number or null.
 * Examples: "R$ 3,25" -> 3.25, "2,5" -> 2.5, "10" -> 10, "1.250,50" -> 1250.5, "" -> null
 */
export function parseBRNumber(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? round2(raw) : null;

  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Strip currency symbols, spaces, percent signs
  let cleaned = trimmed.replace(/[R$\s%]/gi, '');
  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Whichever appears last is the decimal separator
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    cleaned = cleaned.replace(',', '.');
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return round2(parsed);
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatBRL(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return brlFormatter.format(value);
}

export function formatInputBR(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '';
  return value.toFixed(2).replace('.', ',');
}

export function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${percentFormatter.format(value)}%`;
}

/**
 * Unit profit in BRL (counter - cost)
 */
export function calcProfitValue(cost: number | null, counter: number | null): number | null {
  if (cost === null || counter === null) return null;
  return round2(counter - cost);
}

/**
 * Markup percentage over cost — matches the exact formula in the user's spreadsheet:
 * (counter - cost) / cost * 100
 */
export function calcProfitPercent(cost: number | null, counter: number | null): number | null {
  if (cost === null || counter === null || cost <= 0) return null;
  return round2(((counter - cost) / cost) * 100);
}

/**
 * Suggested counter price given cost and target markup %
 */
export function calcCounterFromMargin(cost: number | null, marginPercent: number | null): number | null {
  if (cost === null || marginPercent === null || cost <= 0) return null;
  return round2(cost * (1 + marginPercent / 100));
}

/**
 * Normalize text for fast accent- and case-insensitive search (e.g. "pacoca" -> "paçoca")
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Convert ALL CAPS category headers from spreadsheet into clean title case while preserving user-typed mixed case
 */
export function formatCategoryTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Sem categoria';
  if (trimmed === trimmed.toUpperCase() && trimmed.length > 2) {
    return trimmed
      .toLowerCase()
      .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
  }
  return trimmed;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}
