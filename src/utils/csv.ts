import { BarStoreData, Category, PriceItem } from '../types';
import {
  calcProfitPercent,
  createId,
  formatBRL,
  formatCategoryTitle,
  formatPercent,
  normalizeText,
  parseBRNumber,
} from './format';

/**
 * RFC-4180 compliant CSV parser supporting comma or semicolon delimiters.
 */
function parseCSVRows(text: string): string[][] {
  const cleanText = text.replace(/^\uFEFF/, '');
  const firstLine = cleanText.split(/\r?\n/, 1)[0] ?? '';
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function isCostHeader(cell: string): boolean {
  const n = normalizeText(cell);
  return n.includes('custo');
}

function isCounterHeader(cell: string): boolean {
  const n = normalizeText(cell);
  return n.includes('balcao') || n.includes('venda') || n === 'preco';
}

/**
 * Parses either:
 * 1. Side-by-side multi-category spreadsheet CSV (like Pre_os_bar_fc501a1c), where each block has:
 *    [CategoryName, Preço custo, Preço Balcao, Porcentagem de lucro] separated by empty columns.
 * 2. Standard vertical CSV with columns [Categoria, Item, Preço custo, Preço Balcão].
 */
export function parseBarSpreadsheetCSV(csvText: string): BarStoreData {
  const rows = parseCSVRows(csvText);
  if (rows.length === 0) {
    return { categories: [], items: [] };
  }

  const header = rows[0];

  // Check for standard vertical table format first
  const normHeaders = header.map((h) => normalizeText(h));
  const catCol = normHeaders.findIndex((h) => h === 'categoria' || h === 'grupo' || h === 'secao');
  const itemCol = normHeaders.findIndex(
    (h) => h === 'item' || h === 'produto' || h === 'nome' || h === 'descricao'
  );

  if (catCol !== -1 && itemCol !== -1) {
    const costCol = normHeaders.findIndex((h) => isCostHeader(h));
    const counterCol = normHeaders.findIndex((h) => isCounterHeader(h));
    const catMap = new Map<string, Category>();
    const items: PriceItem[] = [];

    for (let r = 1; r < rows.length; r++) {
      const line = rows[r];
      const rawName = (line[itemCol] ?? '').trim();
      if (!rawName) continue;
      const rawCat = formatCategoryTitle(line[catCol] ?? 'Geral');
      const key = normalizeText(rawCat);
      let category = catMap.get(key);
      if (!category) {
        category = { id: createId('cat'), name: rawCat };
        catMap.set(key, category);
      }
      items.push({
        id: createId('item'),
        categoryId: category.id,
        name: rawName,
        costPrice: costCol !== -1 ? parseBRNumber(line[costCol]) : null,
        counterPrice: counterCol !== -1 ? parseBRNumber(line[counterCol]) : null,
      });
    }

    return { categories: Array.from(catMap.values()), items };
  }

  // Side-by-side multi-table format (detect each block where next cols contain custo / balcao)
  interface BlockDef {
    category: Category;
    nameCol: number;
    costCol: number;
    counterCol: number;
  }

  const blocks: BlockDef[] = [];
  let c = 0;
  while (c < header.length) {
    const title = (header[c] ?? '').trim();
    if (!title) {
      c++;
      continue;
    }

    const next1 = header[c + 1] ?? '';
    const next2 = header[c + 2] ?? '';
    if (isCostHeader(next1) || isCounterHeader(next2) || isCounterHeader(next1)) {
      const costCol = isCostHeader(next1) ? c + 1 : -1;
      const counterCol = isCounterHeader(next2) ? c + 2 : isCounterHeader(next1) ? c + 1 : c + 2;
      blocks.push({
        category: { id: createId('cat'), name: formatCategoryTitle(title) },
        nameCol: c,
        costCol,
        counterCol,
      });
      // Advance past this 4-column block (name, cost, counter, profit%)
      c += 4;
      continue;
    }
    c++;
  }

  const items: PriceItem[] = [];
  for (const block of blocks) {
    for (let r = 1; r < rows.length; r++) {
      const line = rows[r];
      const rawName = (line[block.nameCol] ?? '').trim();
      if (!rawName) continue;
      const costPrice = block.costCol !== -1 ? parseBRNumber(line[block.costCol]) : null;
      const counterPrice = block.counterCol !== -1 ? parseBRNumber(line[block.counterCol]) : null;
      items.push({
        id: createId('item'),
        categoryId: block.category.id,
        name: rawName,
        costPrice,
        counterPrice,
      });
    }
  }

  return {
    categories: blocks.map((b) => b.category),
    items,
  };
}

function escapeCSV(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes(';')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Exports back to the exact side-by-side multi-table CSV format of the user's original spreadsheet.
 * Uses UTF-8 BOM so Microsoft Excel and Google Sheets preserve Portuguese accents properly.
 */
export function exportSideBySideCSV(data: BarStoreData): string {
  if (data.categories.length === 0) return '';

  const grouped = data.categories.map((cat) => ({
    cat,
    items: data.items.filter((it) => it.categoryId === cat.id),
  }));

  const maxRows = grouped.reduce((max, g) => Math.max(max, g.items.length), 0);
  const lines: string[] = [];

  // Header row
  const headerCells: string[] = [];
  grouped.forEach(({ cat }, idx) => {
    if (idx > 0) headerCells.push('');
    headerCells.push(
      escapeCSV(cat.name),
      escapeCSV('Preço custo'),
      escapeCSV('Preço Balcão'),
      escapeCSV('Porcentagem de lucro')
    );
  });
  lines.push(headerCells.join(','));

  // Data rows
  for (let r = 0; r < maxRows; r++) {
    const rowCells: string[] = [];
    grouped.forEach(({ items }, idx) => {
      if (idx > 0) rowCells.push('');
      const item = items[r];
      if (!item) {
        rowCells.push('', '', '', '');
      } else {
        const profitPct = calcProfitPercent(item.costPrice, item.counterPrice);
        rowCells.push(
          escapeCSV(item.name),
          item.costPrice !== null ? escapeCSV(formatBRL(item.costPrice)) : '',
          item.counterPrice !== null ? escapeCSV(formatBRL(item.counterPrice)) : '',
          profitPct !== null ? escapeCSV(formatPercent(profitPct)) : ''
        );
      }
    });
    lines.push(rowCells.join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
