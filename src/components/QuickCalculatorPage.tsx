import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Calculator,
  Check,
  Package,
  Plus,
  RotateCcw,
  Trash2,
  Wine,
} from 'lucide-react';
import { Category, PriceItem } from '../types';
import {
  calcCounterFromMargin,
  calcProfitPercent,
  calcProfitValue,
  formatBRL,
  formatInputBR,
  formatPercent,
  parseBRNumber,
  round2,
} from '../utils/format';
import {
  calcDoseMetrics,
  DEFAULT_DOSE_ML,
  formatVolumeMl,
  getEffectiveVolumeMl,
} from '../utils/grouping';

type CalcMode = 'unit' | 'dose';

interface SavedCalculation {
  id: string;
  label: string;
  mode: CalcMode;
  cost: number;
  counter: number | null;
  profit: number | null;
  marginPercent: number | null;
  units: number;
  doseMl?: number;
}

interface QuickCalculatorPageProps {
  categories: Category[];
  items: PriceItem[];
  spiritBottles: PriceItem[];
  canEdit: boolean;
  onUpdateCatalogItem: (
    itemId: string,
    patch: Partial<Omit<PriceItem, 'id'>>
  ) => void;
  onOpenCreateItemWithValues: (prefill: {
    costPrice: number | null;
    counterPrice: number | null;
    volumeMl: number | null;
  }) => void;
  onBackToTable: () => void;
}

const PACK_UNIT_PRESETS = [1, 6, 12, 15, 18, 24, 30];
const MARGIN_PRESETS = [30, 50, 70, 100, 150, 200];
const BOTTLE_ML_PRESETS = [
  { label: '500 ml', ml: 500 },
  { label: '750 ml', ml: 750 },
  { label: '900 ml', ml: 900 },
  { label: '965 ml', ml: 965 },
  { label: '1 L', ml: 1000 },
];
const DOSE_ML_PRESETS = [50, 65, 100];

function parsePositiveInt(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 1;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 10000);
}

export function QuickCalculatorPage({
  categories,
  items,
  spiritBottles,
  canEdit,
  onUpdateCatalogItem,
  onOpenCreateItemWithValues,
  onBackToTable,
}: QuickCalculatorPageProps) {
  const [mode, setMode] = useState<CalcMode>('unit');
  const [selectedItemId, setSelectedItemId] = useState<string>('');

  // Unit / Pack mode state
  const [packPriceText, setPackPriceText] = useState<string>('');
  const [unitsText, setUnitsText] = useState<string>('1');
  const [unitCostText, setUnitCostText] = useState<string>('');
  const [marginText, setMarginText] = useState<string>('100');
  const [counterText, setCounterText] = useState<string>('');
  const [lastTargetDriver, setLastTargetDriver] = useState<'margin' | 'counter'>('margin');

  // Dose (ml) mode state
  const [selectedBottleId, setSelectedBottleId] = useState<string>('');
  const [bottlePriceText, setBottlePriceText] = useState<string>('');
  const [bottleMlText, setBottleMlText] = useState<string>('1000');
  const [doseMlText, setDoseMlText] = useState<string>(String(DEFAULT_DOSE_ML));

  // History / scratchpad comparison list
  const [history, setHistory] = useState<SavedCalculation[]>([]);
  const [noteLabel, setNoteLabel] = useState<string>('');
  const [savedFlash, setSavedFlash] = useState<boolean>(false);

  const selectedItem = useMemo(
    () => items.find((it) => it.id === selectedItemId) ?? null,
    [items, selectedItemId]
  );

  const itemsByCategory = useMemo(() => {
    const map = new Map<string, PriceItem[]>();
    for (const cat of categories) {
      map.set(cat.id, []);
    }
    for (const it of items) {
      const list = map.get(it.categoryId);
      if (list) list.push(it);
    }
    return categories
      .map((cat) => ({ category: cat, items: map.get(cat.id) ?? [] }))
      .filter((g) => g.items.length > 0);
  }, [categories, items]);

  const unitsCount = parsePositiveInt(unitsText);

  // Sync helpers for Unit / Pack mode
  const applyNewUnitCost = (
    nextUnitCost: number | null,
    nextUnits: number,
    syncPack: boolean
  ) => {
    if (syncPack) {
      setPackPriceText(
        nextUnitCost !== null ? formatInputBR(round2(nextUnitCost * nextUnits)) : ''
      );
    }
    if (lastTargetDriver === 'margin') {
      const m = parseBRNumber(marginText);
      const nextCounter = calcCounterFromMargin(nextUnitCost, m);
      setCounterText(formatInputBR(nextCounter));
    } else {
      const c = parseBRNumber(counterText);
      const nextMargin = calcProfitPercent(nextUnitCost, c);
      setMarginText(nextMargin !== null && nextMargin >= 0 ? formatInputBR(nextMargin) : '');
    }
  };

  const handlePackPriceChange = (val: string) => {
    setPackPriceText(val);
    const total = parseBRNumber(val);
    const nextUnit = total !== null ? round2(total / unitsCount) : null;
    setUnitCostText(formatInputBR(nextUnit));
    applyNewUnitCost(nextUnit, unitsCount, false);
  };

  const handleUnitsChange = (nextUnitsVal: string | number) => {
    const str = typeof nextUnitsVal === 'number' ? String(nextUnitsVal) : nextUnitsVal;
    setUnitsText(str);
    const parsedUnits = parsePositiveInt(str);
    const total = parseBRNumber(packPriceText);
    if (total !== null) {
      const nextUnit = round2(total / parsedUnits);
      setUnitCostText(formatInputBR(nextUnit));
      applyNewUnitCost(nextUnit, parsedUnits, false);
    } else {
      const directUnit = parseBRNumber(unitCostText);
      if (directUnit !== null) {
        setPackPriceText(formatInputBR(round2(directUnit * parsedUnits)));
      }
    }
  };

  const handleUnitCostChange = (val: string) => {
    setUnitCostText(val);
    const nextUnit = parseBRNumber(val);
    applyNewUnitCost(nextUnit, unitsCount, true);
  };

  // Current active cost (depending on mode)
  const unitCost = parseBRNumber(unitCostText);
  const bottlePrice = parseBRNumber(bottlePriceText);
  const bottleMl = parseBRNumber(bottleMlText);
  const doseMl = parseBRNumber(doseMlText);

  const doseBaseMetrics = calcDoseMetrics(bottlePrice, bottleMl, doseMl, null);
  const effectiveCost = mode === 'unit' ? unitCost : doseBaseMetrics.costPerDose;

  const handleMarginChange = (val: string) => {
    setLastTargetDriver('margin');
    setMarginText(val);
    const m = parseBRNumber(val);
    const nextCounter = calcCounterFromMargin(effectiveCost, m);
    setCounterText(formatInputBR(nextCounter));
  };

  const handleCounterChange = (val: string) => {
    setLastTargetDriver('counter');
    setCounterText(val);
    const c = parseBRNumber(val);
    const nextMargin = calcProfitPercent(effectiveCost, c);
    setMarginText(nextMargin !== null && nextMargin >= 0 ? formatInputBR(nextMargin) : '');
  };

  const applyMarginPreset = (pct: number) => {
    setLastTargetDriver('margin');
    setMarginText(formatInputBR(pct));
    const nextCounter = calcCounterFromMargin(effectiveCost, pct);
    setCounterText(formatInputBR(nextCounter));
  };

  const roundCounterTo = (step: 0.5 | 1) => {
    const current = parseBRNumber(counterText);
    if (current === null || current <= 0) return;
    const rounded = step === 0.5 ? Math.ceil(current * 2) / 2 : Math.ceil(current);
    handleCounterChange(formatInputBR(rounded));
  };

  const handleModeSwitch = (nextMode: CalcMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (nextMode === 'dose') {
      const nextCost = calcDoseMetrics(
        parseBRNumber(bottlePriceText),
        parseBRNumber(bottleMlText),
        parseBRNumber(doseMlText),
        null
      ).costPerDose;
      if (lastTargetDriver === 'margin') {
        const m = parseBRNumber(marginText);
        setCounterText(formatInputBR(calcCounterFromMargin(nextCost, m)));
      } else {
        const c = parseBRNumber(counterText);
        const pct = calcProfitPercent(nextCost, c);
        setMarginText(pct !== null && pct >= 0 ? formatInputBR(pct) : '');
      }
    } else {
      const nextCost = parseBRNumber(unitCostText);
      if (lastTargetDriver === 'margin') {
        const m = parseBRNumber(marginText);
        setCounterText(formatInputBR(calcCounterFromMargin(nextCost, m)));
      } else {
        const c = parseBRNumber(counterText);
        const pct = calcProfitPercent(nextCost, c);
        setMarginText(pct !== null && pct >= 0 ? formatInputBR(pct) : '');
      }
    }
  };

  const handleDoseBottleChange = (
    nextBottlePriceText: string,
    nextBottleMlText: string,
    nextDoseMlText: string
  ) => {
    const nextCost = calcDoseMetrics(
      parseBRNumber(nextBottlePriceText),
      parseBRNumber(nextBottleMlText),
      parseBRNumber(nextDoseMlText),
      null
    ).costPerDose;
    if (lastTargetDriver === 'margin') {
      const m = parseBRNumber(marginText);
      setCounterText(formatInputBR(calcCounterFromMargin(nextCost, m)));
    } else {
      const c = parseBRNumber(counterText);
      const pct = calcProfitPercent(nextCost, c);
      setMarginText(pct !== null && pct >= 0 ? formatInputBR(pct) : '');
    }
  };

  const handleSelectCatalogItem = (itemId: string) => {
    setSelectedItemId(itemId);
    setSavedFlash(false);
    const item = items.find((it) => it.id === itemId);
    if (!item) {
      setNoteLabel('');
      return;
    }

    setNoteLabel(item.name);
    const cat = categories.find((c) => c.id === item.categoryId);
    const linkedBottle = item.sourceBottleId
      ? spiritBottles.find((b) => b.id === item.sourceBottleId) ?? null
      : null;

    if (linkedBottle) {
      setMode('dose');
      setSelectedBottleId(linkedBottle.id);
      const bPriceText = formatInputBR(linkedBottle.costPrice ?? linkedBottle.counterPrice);
      const bMlText = String(getEffectiveVolumeMl(linkedBottle) ?? 1000);
      const dMlText = String(item.volumeMl || DEFAULT_DOSE_ML);
      setBottlePriceText(bPriceText);
      setBottleMlText(bMlText);
      setDoseMlText(dMlText);
      const doseCost = calcDoseMetrics(
        parseBRNumber(bPriceText),
        parseBRNumber(bMlText),
        parseBRNumber(dMlText),
        null
      ).costPerDose;
      setCounterText(formatInputBR(item.counterPrice));
      const pct = calcProfitPercent(doseCost, item.counterPrice);
      setMarginText(pct !== null && pct >= 0 ? formatInputBR(pct) : '100');
      setLastTargetDriver(item.counterPrice !== null ? 'counter' : 'margin');
      return;
    }

    // Standard item or bottle
    const isDoseCat = cat && /\bdose/i.test(cat.name);
    if (isDoseCat && mode === 'dose') {
      setDoseMlText(String(item.volumeMl || DEFAULT_DOSE_ML));
    } else {
      setMode('unit');
    }

    setUnitsText('1');
    setUnitCostText(formatInputBR(item.costPrice));
    setPackPriceText(formatInputBR(item.costPrice));

    if (item.counterPrice !== null) {
      setLastTargetDriver('counter');
      setCounterText(formatInputBR(item.counterPrice));
      const pct = calcProfitPercent(item.costPrice, item.counterPrice);
      setMarginText(pct !== null && pct >= 0 ? formatInputBR(pct) : '');
    } else {
      setLastTargetDriver('margin');
      const m = parseBRNumber(marginText) ?? 100;
      setMarginText(formatInputBR(m));
      setCounterText(formatInputBR(calcCounterFromMargin(item.costPrice, m)));
    }
  };

  const handleSelectBottlePreset = (bottleId: string) => {
    setSelectedBottleId(bottleId);
    const bottle = spiritBottles.find((b) => b.id === bottleId);
    if (!bottle) return;
    const bPriceText = formatInputBR(bottle.costPrice ?? bottle.counterPrice);
    const bMlText = String(getEffectiveVolumeMl(bottle) ?? 1000);
    setBottlePriceText(bPriceText);
    setBottleMlText(bMlText);
    if (!noteLabel.trim()) {
      setNoteLabel(`Dose ${bottle.name}`);
    }
    handleDoseBottleChange(bPriceText, bMlText, doseMlText);
  };

  const handleClear = () => {
    setSelectedItemId('');
    setNoteLabel('');
    setPackPriceText('');
    setUnitsText('1');
    setUnitCostText('');
    setMarginText('100');
    setCounterText('');
    setLastTargetDriver('margin');
    setSelectedBottleId('');
    setBottlePriceText('');
    setBottleMlText('1000');
    setDoseMlText(String(DEFAULT_DOSE_ML));
    setSavedFlash(false);
  };

  // Derived output metrics
  const counterPrice = parseBRNumber(counterText);
  const profitValue = calcProfitValue(effectiveCost, counterPrice);
  const profitPercent = calcProfitPercent(effectiveCost, counterPrice);
  const isLoss = profitValue !== null && profitValue < 0;

  const marginOverSale =
    counterPrice !== null && counterPrice > 0 && profitValue !== null
      ? round2((profitValue / counterPrice) * 100)
      : null;

  const doseFullMetrics =
    mode === 'dose'
      ? calcDoseMetrics(bottlePrice, bottleMl, doseMl, counterPrice)
      : null;

  const packTotalCost =
    mode === 'unit' && effectiveCost !== null ? round2(effectiveCost * unitsCount) : null;
  const packTotalRevenue =
    mode === 'unit' && counterPrice !== null ? round2(counterPrice * unitsCount) : null;
  const packTotalProfit =
    packTotalRevenue !== null && packTotalCost !== null
      ? round2(packTotalRevenue - packTotalCost)
      : null;

  const handleSaveToCatalogItem = () => {
    if (!canEdit || !selectedItem) return;
    const patch: Partial<Omit<PriceItem, 'id'>> = {
      costPrice: effectiveCost,
      counterPrice,
      ...(mode === 'dose' && doseMl && doseMl > 0 ? { volumeMl: doseMl } : {}),
    };
    onUpdateCatalogItem(selectedItem.id, patch);
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 2200);
  };

  const handleAddHistoryEntry = () => {
    if (effectiveCost === null && counterPrice === null) return;
    const label =
      noteLabel.trim() ||
      selectedItem?.name ||
      (mode === 'dose'
        ? `Dose ${doseMl ?? DEFAULT_DOSE_ML} ml`
        : unitsCount > 1
          ? `Fardo (${unitsCount} un.)`
          : 'Cálculo avulso');

    const entry: SavedCalculation = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      mode,
      cost: effectiveCost ?? 0,
      counter: counterPrice,
      profit: profitValue,
      marginPercent: profitPercent,
      units: unitsCount,
      doseMl: mode === 'dose' ? doseMl ?? DEFAULT_DOSE_ML : undefined,
    };
    setHistory((prev) => [entry, ...prev].slice(0, 6));
  };

  const handleReloadHistory = (entry: SavedCalculation) => {
    setSelectedItemId('');
    setNoteLabel(entry.label);
    if (entry.mode === 'unit') {
      setMode('unit');
      setUnitsText(String(entry.units));
      setUnitCostText(formatInputBR(entry.cost));
      setPackPriceText(formatInputBR(round2(entry.cost * entry.units)));
      setCounterText(formatInputBR(entry.counter));
      setMarginText(
        entry.marginPercent !== null && entry.marginPercent >= 0
          ? formatInputBR(entry.marginPercent)
          : ''
      );
      setLastTargetDriver('counter');
    } else {
      setMode('dose');
      setDoseMlText(String(entry.doseMl ?? DEFAULT_DOSE_ML));
      setCounterText(formatInputBR(entry.counter));
      setMarginText(
        entry.marginPercent !== null && entry.marginPercent >= 0
          ? formatInputBR(entry.marginPercent)
          : ''
      );
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-7 space-y-6">
      {/* Page header & mode switch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-medium text-teal-800">
            <Calculator className="h-4 w-4 shrink-0" />
            <span>Simulador de preços</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Calculadora rápida
          </h1>
          <p className="text-base text-slate-500 max-w-2xl">
            Calcule o custo unitário da compra e defina o preço de venda no balcão com lucro na hora.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg bg-slate-100 p-1"
            role="tablist"
            aria-label="Modo da calculadora"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'unit'}
              onClick={() => handleModeSwitch('unit')}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === 'unit'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="h-4 w-4 shrink-0" />
              <span>Unidade / Fardo</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'dose'}
              onClick={() => handleModeSwitch('dose')}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === 'dose'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wine className="h-4 w-4 shrink-0" />
              <span>Dose (ml)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4 text-slate-400" />
            <span>Limpar</span>
          </button>
        </div>
      </div>

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input controls */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl lg:rounded-xl p-5 sm:p-6 space-y-6">
          {/* Optional catalog item loader */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="quick-calc-item-select"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Carregar item da tabela (opcional)
              </label>
              <select
                id="quick-calc-item-select"
                value={selectedItemId}
                onChange={(e) => handleSelectCatalogItem(e.target.value)}
                className="w-full h-11 rounded-lg border border-slate-300 bg-slate-50/70 px-3 text-base text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                <option value="">Cálculo livre (sem vincular)</option>
                {itemsByCategory.map((group) => (
                  <optgroup key={group.category.id} label={group.category.name}>
                    {group.items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                        {it.counterPrice !== null ? ` — ${formatBRL(it.counterPrice)}` : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="quick-calc-note-label"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Nome ou anotação (opcional)
              </label>
              <input
                id="quick-calc-note-label"
                type="text"
                value={noteLabel}
                onChange={(e) => setNoteLabel(e.target.value)}
                placeholder="Ex: Caixa Skol 300ml, Dose Gin..."
                className="w-full h-11 rounded-lg border border-slate-300 px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-5">
            {mode === 'unit' ? (
              <>
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      1. Custo da compra
                    </h2>
                    <span className="text-sm text-slate-400">
                      {unitsCount > 1 ? `Dividido por ${unitsCount} unidades` : 'Custo direto por unidade'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label
                        htmlFor="calc-pack-total"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        {unitsCount > 1 ? 'Valor do fardo/caixa (R$)' : 'Valor pago (R$)'}
                      </label>
                      <input
                        id="calc-pack-total"
                        type="text"
                        inputMode="decimal"
                        value={packPriceText}
                        onChange={(e) => handlePackPriceChange(e.target.value)}
                        placeholder="Ex: 48,00"
                        className="w-full h-12 rounded-lg border border-slate-300 px-3.5 text-right font-mono text-lg tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="calc-units"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Unidades
                      </label>
                      <input
                        id="calc-units"
                        type="text"
                        inputMode="numeric"
                        value={unitsText}
                        onChange={(e) => handleUnitsChange(e.target.value)}
                        placeholder="1"
                        className="w-full h-12 rounded-lg border border-slate-300 px-3.5 text-right font-mono text-lg tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="calc-unit-cost"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Custo unitário (R$)
                      </label>
                      <input
                        id="calc-unit-cost"
                        type="text"
                        inputMode="decimal"
                        value={unitCostText}
                        onChange={(e) => handleUnitCostChange(e.target.value)}
                        placeholder="Ex: 4,00"
                        className="w-full h-12 rounded-lg border border-slate-300 bg-slate-50/60 px-3.5 text-right font-mono text-lg font-semibold tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                      />
                    </div>
                  </div>

                  {/* Pack quantity presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm text-slate-400 mr-1">Qtd. rápida:</span>
                    {PACK_UNIT_PRESETS.map((qty) => (
                      <button
                        key={qty}
                        type="button"
                        onClick={() => handleUnitsChange(qty)}
                        className={`min-h-[36px] px-3 py-1 rounded-md text-sm font-mono transition-colors whitespace-nowrap shrink-0 ${
                          unitsCount === qty
                            ? 'bg-teal-700 text-white font-medium'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {qty} un.
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    1. Custo da garrafa e dose
                  </h2>
                  <span className="text-sm text-slate-400">
                    {doseFullMetrics?.fullDoses !== null
                      ? `${doseFullMetrics?.fullDoses} doses por garrafa`
                      : 'Fracionamento por ml'}
                  </span>
                </div>

                {spiritBottles.length > 0 && (
                  <div>
                    <label
                      htmlFor="calc-bottle-preset"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Garrafa de Destilados (opcional)
                    </label>
                    <select
                      id="calc-bottle-preset"
                      value={selectedBottleId}
                      onChange={(e) => handleSelectBottlePreset(e.target.value)}
                      className="w-full h-11 rounded-lg border border-slate-300 bg-slate-50/70 px-3 text-base text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    >
                      <option value="">Informar garrafa manualmente...</option>
                      {spiritBottles.map((b) => {
                        const bMl = getEffectiveVolumeMl(b);
                        const priceLabel =
                          b.costPrice !== null
                            ? `Custo ${formatBRL(b.costPrice)}`
                            : b.counterPrice !== null
                              ? `Balcão ${formatBRL(b.counterPrice)}`
                              : 'Sem preço';
                        const volLabel = bMl ? ` · ${formatVolumeMl(bMl)}` : '';
                        return (
                          <option key={b.id} value={b.id}>
                            {b.name} ({priceLabel}
                            {volLabel})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label
                      htmlFor="calc-bottle-price"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Preço da garrafa (R$)
                    </label>
                    <input
                      id="calc-bottle-price"
                      type="text"
                      inputMode="decimal"
                      value={bottlePriceText}
                      onChange={(e) => {
                        const next = e.target.value;
                        setBottlePriceText(next);
                        handleDoseBottleChange(next, bottleMlText, doseMlText);
                      }}
                      placeholder="Ex: 45,00"
                      className="w-full h-12 rounded-lg border border-slate-300 px-3.5 text-right font-mono text-lg tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="calc-bottle-ml"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Volume garrafa (ml)
                    </label>
                    <input
                      id="calc-bottle-ml"
                      type="text"
                      inputMode="decimal"
                      value={bottleMlText}
                      onChange={(e) => {
                        const next = e.target.value;
                        setBottleMlText(next);
                        handleDoseBottleChange(bottlePriceText, next, doseMlText);
                      }}
                      placeholder="1000"
                      className="w-full h-12 rounded-lg border border-slate-300 px-3.5 text-right font-mono text-lg tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="calc-dose-ml"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Dose (ml)
                    </label>
                    <input
                      id="calc-dose-ml"
                      type="text"
                      inputMode="decimal"
                      value={doseMlText}
                      onChange={(e) => {
                        const next = e.target.value;
                        setDoseMlText(next);
                        handleDoseBottleChange(bottlePriceText, bottleMlText, next);
                      }}
                      placeholder="65"
                      className="w-full h-12 rounded-lg border border-slate-300 px-3.5 text-right font-mono text-lg tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm text-slate-400 mr-1">Garrafa:</span>
                    {BOTTLE_ML_PRESETS.map((preset) => (
                      <button
                        key={preset.ml}
                        type="button"
                        onClick={() => {
                          const next = String(preset.ml);
                          setBottleMlText(next);
                          handleDoseBottleChange(bottlePriceText, next, doseMlText);
                        }}
                        className={`min-h-[36px] px-2.5 py-1 rounded-md text-sm font-mono transition-colors whitespace-nowrap shrink-0 ${
                          bottleMl === preset.ml
                            ? 'bg-teal-700 text-white font-medium'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm text-slate-400 mr-1">Dose:</span>
                    {DOSE_ML_PRESETS.map((ml) => (
                      <button
                        key={ml}
                        type="button"
                        onClick={() => {
                          const next = String(ml);
                          setDoseMlText(next);
                          handleDoseBottleChange(bottlePriceText, bottleMlText, next);
                        }}
                        className={`min-h-[36px] px-2.5 py-1 rounded-md text-sm font-mono transition-colors whitespace-nowrap shrink-0 ${
                          doseMl === ml
                            ? 'bg-teal-700 text-white font-medium'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {ml} ml
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Counter sale price & margin */}
          <div className="border-t border-slate-200 pt-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900">
                2. Venda do balcão e lucro
              </h2>
              <span className="text-sm text-slate-400">
                Edite a porcentagem ou o preço final
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="calc-margin-pct"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Lucro sobre custo (%)
                </label>
                <div className="relative">
                  <input
                    id="calc-margin-pct"
                    type="text"
                    inputMode="decimal"
                    value={marginText}
                    onChange={(e) => handleMarginChange(e.target.value)}
                    placeholder="Ex: 100"
                    className="w-full h-12 rounded-lg border border-slate-300 pl-3.5 pr-9 text-right font-mono text-lg tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-base text-slate-400">
                    %
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="calc-counter-price"
                  className="block text-sm font-medium text-teal-800 mb-1.5"
                >
                  {mode === 'dose' ? 'Preço da dose no balcão (R$)' : 'Preço de venda no balcão (R$)'}
                </label>
                <input
                  id="calc-counter-price"
                  type="text"
                  inputMode="decimal"
                  value={counterText}
                  onChange={(e) => handleCounterChange(e.target.value)}
                  placeholder="Ex: 8,00"
                  className="w-full h-12 rounded-lg border border-teal-600/60 bg-teal-50/40 px-3.5 text-right font-mono text-lg font-bold tabular-nums text-teal-950 placeholder:text-slate-300 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
            </div>

            {/* Markup presets + Bar rounding helpers */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm text-slate-400 mr-1">Lucro rápido:</span>
                {MARGIN_PRESETS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => applyMarginPreset(pct)}
                    className={`min-h-[36px] px-2.5 py-1 rounded-md text-sm font-mono transition-colors whitespace-nowrap shrink-0 ${
                      profitPercent !== null && Math.abs(profitPercent - pct) < 0.05
                        ? 'bg-teal-700 text-white font-medium'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    +{pct}%
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-sm text-slate-400">Arredondar:</span>
                <button
                  type="button"
                  disabled={!counterPrice || counterPrice <= 0}
                  onClick={() => roundCounterTo(0.5)}
                  className="min-h-[36px] px-2.5 py-1 rounded-md border border-slate-200 bg-white text-sm font-mono text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  ,50
                </button>
                <button
                  type="button"
                  disabled={!counterPrice || counterPrice <= 0}
                  onClick={() => roundCounterTo(1)}
                  className="min-h-[36px] px-2.5 py-1 rounded-md border border-slate-200 bg-white text-sm font-mono text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  ,00
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Live Result Summary & Actions */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl lg:rounded-xl p-5 sm:p-6 space-y-5">
            {/* Dominant focal anchor */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-sm text-slate-500">
                <span>
                  {mode === 'dose' ? 'Preço da dose no balcão' : 'Preço de venda no balcão'}
                </span>
                {selectedItem && (
                  <span className="truncate max-w-[180px] font-medium text-slate-700">
                    {selectedItem.name}
                  </span>
                )}
              </div>
              <div className="font-mono text-3xl sm:text-4xl font-bold tracking-tight text-teal-900 tabular-nums">
                {formatBRL(counterPrice)}
              </div>
              {effectiveCost !== null && counterPrice !== null && (
                <p className="text-sm text-slate-500">
                  Custo {formatBRL(effectiveCost)}
                  <span className="mx-1.5 text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className={isLoss ? 'text-red-700 font-medium' : 'text-emerald-700 font-medium'}>
                    {isLoss ? 'Prejuízo' : 'Lucro'} de {formatBRL(profitValue)} ({formatPercent(profitPercent)})
                  </span>
                </p>
              )}
            </div>

            {/* Tabular metrics grid */}
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200">
              <div>
                <span className="block text-xs font-medium text-slate-500">
                  {mode === 'dose' ? 'Custo por dose' : 'Custo por unidade'}
                </span>
                <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {formatBRL(effectiveCost)}
                </span>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-500">
                  {mode === 'dose' ? 'Lucro por dose' : 'Lucro por unidade'}
                </span>
                <span
                  className={`font-mono text-xl font-semibold tabular-nums ${
                    profitValue === null
                      ? 'text-slate-400'
                      : isLoss
                        ? 'text-red-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {formatBRL(profitValue)}
                </span>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-500">
                  Lucro sobre custo
                </span>
                <span
                  className={`font-mono text-lg font-semibold tabular-nums ${
                    profitPercent === null
                      ? 'text-slate-400'
                      : isLoss
                        ? 'text-red-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {formatPercent(profitPercent)}
                </span>
              </div>

              {mode === 'dose' ? (
                <div>
                  <span className="block text-xs font-medium text-slate-500">
                    Rendimento da garrafa
                  </span>
                  <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {doseFullMetrics?.fullDoses !== null
                      ? `${doseFullMetrics?.fullDoses} doses`
                      : '—'}
                  </span>
                </div>
              ) : unitsCount > 1 ? (
                <div>
                  <span className="block text-xs font-medium text-slate-500">
                    Lucro total ({unitsCount} un.)
                  </span>
                  <span
                    className={`font-mono text-lg font-semibold tabular-nums ${
                      packTotalProfit === null
                        ? 'text-slate-400'
                        : packTotalProfit < 0
                          ? 'text-red-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {formatBRL(packTotalProfit)}
                  </span>
                </div>
              ) : (
                <div>
                  <span className="block text-xs font-medium text-slate-500">
                    Margem sobre venda
                  </span>
                  <span className="font-mono text-lg font-semibold text-slate-700 tabular-nums">
                    {formatPercent(marginOverSale)}
                  </span>
                </div>
              )}
            </div>

            {/* Extra pack / bottle totals when relevant */}
            {(mode === 'dose' && doseFullMetrics?.revenuePerBottle !== null) ||
            (mode === 'unit' && unitsCount > 1 && packTotalRevenue !== null) ? (
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4 text-sm">
                <div>
                  <span className="text-slate-500">
                    {mode === 'dose' ? 'Faturamento garrafa: ' : `Venda ${unitsCount} un.: `}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {mode === 'dose'
                      ? formatBRL(doseFullMetrics?.revenuePerBottle ?? null)
                      : formatBRL(packTotalRevenue)}
                  </span>
                </div>
                {mode === 'dose' && doseFullMetrics?.profitPerBottle !== null && (
                  <div>
                    <span className="text-slate-500">Lucro garrafa: </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        (doseFullMetrics?.profitPerBottle ?? 0) < 0
                          ? 'text-red-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatBRL(doseFullMetrics?.profitPerBottle ?? null)}
                    </span>
                  </div>
                )}
              </div>
            ) : null}

            {/* Actions */}
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              {canEdit && selectedItem && (
                <button
                  type="button"
                  disabled={effectiveCost === null && counterPrice === null}
                  onClick={handleSaveToCatalogItem}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-base font-semibold text-white hover:bg-teal-800 active:bg-teal-900 disabled:opacity-40 transition-colors"
                >
                  {savedFlash ? (
                    <>
                      <Check className="h-4 w-4 shrink-0" />
                      <span>Atualizado em {selectedItem.name}</span>
                    </>
                  ) : (
                    <span>Atualizar na tabela ({selectedItem.name})</span>
                  )}
                </button>
              )}

              {canEdit && (
                <button
                  type="button"
                  disabled={effectiveCost === null && counterPrice === null}
                  onClick={() =>
                    onOpenCreateItemWithValues({
                      costPrice: effectiveCost,
                      counterPrice,
                      volumeMl: mode === 'dose' ? doseMl : null,
                    })
                  }
                  className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-base font-medium transition-colors disabled:opacity-40 ${
                    selectedItem
                      ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      : 'bg-teal-700 text-white font-semibold hover:bg-teal-800'
                  }`}
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>Criar novo item na tabela</span>
                </button>
              )}

              <button
                type="button"
                disabled={effectiveCost === null && counterPrice === null}
                onClick={handleAddHistoryEntry}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
              >
                <BookmarkPlus className="h-4 w-4 shrink-0 text-slate-500" />
                <span>Guardar cálculo na lista abaixo</span>
              </button>

              {!canEdit && (
                <p className="text-xs text-slate-400 text-center pt-1">
                  Modo visualização: você pode simular livremente. Apenas o proprietário salva alterações na tabela.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToTable}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <span>Voltar para a tabela de preços</span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </button>
        </aside>
      </div>

      {/* Scratchpad comparison list */}
      {history.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl lg:rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Cálculos guardados nesta sessão ({history.length})
            </h2>
            <button
              type="button"
              onClick={() => setHistory([])}
              className="text-sm font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              Limpar lista
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-5">Item / Descrição</th>
                  <th className="py-2.5 px-4 text-right">Custo</th>
                  <th className="py-2.5 px-4 text-right">Balcão</th>
                  <th className="py-2.5 px-4 text-right">Lucro (R$)</th>
                  <th className="py-2.5 px-4 text-right">Lucro (%)</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {history.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5">
                      <button
                        type="button"
                        onClick={() => handleReloadHistory(entry)}
                        className="text-left font-medium text-slate-900 hover:text-teal-800 transition-colors"
                      >
                        {entry.label}
                      </button>
                      <span className="block text-xs text-slate-400">
                        {entry.mode === 'dose'
                          ? `Dose ${entry.doseMl ?? DEFAULT_DOSE_ML} ml`
                          : entry.units > 1
                            ? `Fardo ${entry.units} un.`
                            : 'Unidade'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatBRL(entry.cost)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-teal-900">
                      {formatBRL(entry.counter)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                        entry.profit !== null && entry.profit < 0
                          ? 'text-red-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatBRL(entry.profit)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                        entry.marginPercent !== null && entry.marginPercent < 0
                          ? 'text-red-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatPercent(entry.marginPercent)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setHistory((prev) => prev.filter((item) => item.id !== entry.id))
                        }
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                        aria-label={`Remover ${entry.label}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
