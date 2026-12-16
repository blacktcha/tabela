import React, { useEffect, useState } from 'react';
import { Calculator, Check, X } from 'lucide-react';
import { PriceItem } from '../types';
import {
  formatBRL,
  formatInputBR,
  formatPercent,
  parseBRNumber,
} from '../utils/format';
import {
  calcDoseMetrics,
  DEFAULT_DOSE_ML,
  formatVolumeMl,
  getEffectiveVolumeMl,
  loadDoseConfigs,
  saveDoseConfig,
} from '../utils/grouping';

const BOTTLE_PRESETS = [
  { label: '500 ml', ml: 500 },
  { label: '750 ml', ml: 750 },
  { label: '900 ml', ml: 900 },
  { label: '965 ml', ml: 965 },
  { label: '1 L', ml: 1000 },
];

interface DoseCalculatorPanelProps {
  items: PriceItem[];
  spiritBottles?: PriceItem[];
  onApplyToItem: (
    itemId: string,
    costPerDose: number,
    counterPrice: number | null,
    meta?: { doseVolumeMl?: number; sourceBottleId?: string | null }
  ) => void;
  onClose: () => void;
}

/**
 * Interactive 65 ml fractional dose calculator for the "Doses" category.
 * Calculates cost per dose, profit per dose (R$ and %), full doses per bottle,
 * and total profit per bottle, with 1-click apply to any dose item.
 */
export function DoseCalculatorPanel({
  items,
  spiritBottles = [],
  onApplyToItem,
  onClose,
}: DoseCalculatorPanelProps) {
  const [selectedItemId, setSelectedItemId] = useState<string>(items[0]?.id ?? '');
  const [selectedBottleId, setSelectedBottleId] = useState<string>('');
  const [bottlePriceText, setBottlePriceText] = useState('');
  const [bottleMlText, setBottleMlText] = useState('1000');
  const [doseMlText, setDoseMlText] = useState(String(DEFAULT_DOSE_ML));
  const [salePriceText, setSalePriceText] = useState('');
  const [appliedFlash, setAppliedFlash] = useState(false);

  const selectedItem = items.find((i) => i.id === selectedItemId) ?? null;

  useEffect(() => {
    if (!selectedItem) return;
    const linkedBottle = selectedItem.sourceBottleId
      ? spiritBottles.find((b) => b.id === selectedItem.sourceBottleId) ?? null
      : null;

    if (linkedBottle) {
      setSelectedBottleId(linkedBottle.id);
      const bPrice = linkedBottle.costPrice ?? linkedBottle.counterPrice;
      const bMl = getEffectiveVolumeMl(linkedBottle) ?? 1000;
      setBottlePriceText(formatInputBR(bPrice));
      setBottleMlText(String(bMl));
      setDoseMlText(String(selectedItem.volumeMl || DEFAULT_DOSE_ML));
    } else {
      setSelectedBottleId('');
      const saved = loadDoseConfigs()[selectedItem.id];
      if (saved) {
        setBottlePriceText(formatInputBR(saved.bottlePrice));
        setBottleMlText(String(saved.bottleVolumeMl));
        setDoseMlText(String(saved.doseVolumeMl));
      } else {
        setBottlePriceText('');
        setBottleMlText('1000');
        setDoseMlText(String(selectedItem.volumeMl || DEFAULT_DOSE_ML));
      }
    }
    setSalePriceText(formatInputBR(selectedItem.counterPrice));
    setAppliedFlash(false);
  }, [selectedItemId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectBottle = (bottleId: string) => {
    setSelectedBottleId(bottleId);
    const bottle = spiritBottles.find((b) => b.id === bottleId);
    if (!bottle) return;
    const bPrice = bottle.costPrice ?? bottle.counterPrice;
    const bMl = getEffectiveVolumeMl(bottle) ?? 1000;
    setBottlePriceText(formatInputBR(bPrice));
    setBottleMlText(String(bMl));
  };

  const bottlePrice = parseBRNumber(bottlePriceText);
  const bottleMl = parseBRNumber(bottleMlText);
  const doseMl = parseBRNumber(doseMlText);
  const salePrice = parseBRNumber(salePriceText);

  const metrics = calcDoseMetrics(bottlePrice, bottleMl, doseMl, salePrice);
  const isLoss = metrics.profitPerDose !== null && metrics.profitPerDose < 0;

  const handleApply = () => {
    if (!selectedItem || metrics.costPerDose === null) return;
    const validDoseMl = doseMl && doseMl > 0 ? doseMl : DEFAULT_DOSE_ML;
    saveDoseConfig(selectedItem.id, {
      bottlePrice,
      bottleVolumeMl: bottleMl && bottleMl > 0 ? bottleMl : 1000,
      doseVolumeMl: validDoseMl,
    });
    onApplyToItem(
      selectedItem.id,
      metrics.costPerDose,
      salePrice !== null ? salePrice : selectedItem.counterPrice,
      {
        doseVolumeMl: validDoseMl,
        sourceBottleId: selectedBottleId || selectedItem.sourceBottleId || null,
      }
    );
    setAppliedFlash(true);
    window.setTimeout(() => setAppliedFlash(false), 2000);
  };

  return (
    <div className="rounded-2xl lg:rounded-xl border border-teal-200 bg-white p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <Calculator className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Calculadora de doses ({doseMl ?? DEFAULT_DOSE_ML} ml)
            </h3>
            <p className="text-sm text-slate-500">
              Informe o valor da garrafa para saber o custo e o lucro de cada dose.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          aria-label="Fechar calculadora"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Optional source bottle selector from Garrafas Destilados */}
      {spiritBottles.length > 0 && (
        <div>
          <label
            htmlFor="dose-calc-source-bottle"
            className="block text-sm font-medium text-slate-600 mb-1"
          >
            Garrafa fechada de origem (preenche custo e ml automaticamente)
          </label>
          <select
            id="dose-calc-source-bottle"
            value={selectedBottleId}
            onChange={(e) => handleSelectBottle(e.target.value)}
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

      {/* Inputs grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {items.length > 0 && (
          <div className="sm:col-span-2 lg:col-span-1">
            <label
              htmlFor="dose-calc-item"
              className="block text-sm font-medium text-slate-600 mb-1"
            >
              Destilado
            </label>
            <select
              id="dose-calc-item"
              value={selectedItemId}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="w-full h-11 rounded-lg border border-slate-300 bg-white px-2.5 text-base text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            >
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label
            htmlFor="dose-calc-bottle-price"
            className="block text-sm font-medium text-slate-600 mb-1"
          >
            Preço da garrafa (R$)
          </label>
          <input
            id="dose-calc-bottle-price"
            type="text"
            inputMode="decimal"
            value={bottlePriceText}
            onChange={(e) => setBottlePriceText(e.target.value)}
            placeholder="Ex: 35,00"
            className="w-full h-11 rounded-lg border border-slate-300 px-3 text-right font-mono text-base tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="dose-calc-bottle-ml"
              className="block text-sm font-medium text-slate-600 mb-1"
            >
              Garrafa (ml)
            </label>
            <input
              id="dose-calc-bottle-ml"
              type="text"
              inputMode="decimal"
              value={bottleMlText}
              onChange={(e) => setBottleMlText(e.target.value)}
              placeholder="1000"
              className="w-full h-11 rounded-lg border border-slate-300 px-2.5 text-right font-mono text-base tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
          <div>
            <label
              htmlFor="dose-calc-dose-ml"
              className="block text-sm font-medium text-slate-600 mb-1"
            >
              Dose (ml)
            </label>
            <input
              id="dose-calc-dose-ml"
              type="text"
              inputMode="decimal"
              value={doseMlText}
              onChange={(e) => setDoseMlText(e.target.value)}
              placeholder="65"
              className="w-full h-11 rounded-lg border border-slate-300 px-2.5 text-right font-mono text-base tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="dose-calc-sale"
            className="block text-sm font-medium text-teal-800 mb-1"
          >
            Preço da dose (R$)
          </label>
          <input
            id="dose-calc-sale"
            type="text"
            inputMode="decimal"
            value={salePriceText}
            onChange={(e) => setSalePriceText(e.target.value)}
            placeholder="Ex: 4,00"
            className="w-full h-11 rounded-lg border border-teal-600/50 bg-teal-50/40 px-3 text-right font-mono text-base font-semibold tabular-nums text-teal-950 placeholder:text-slate-300 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>
      </div>

      {/* Quick bottle volume buttons */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm text-slate-400 mr-1">Garrafa:</span>
        {BOTTLE_PRESETS.map((preset) => (
          <button
            key={preset.ml}
            type="button"
            onClick={() => setBottleMlText(String(preset.ml))}
            className={`px-3 py-1.5 rounded-md text-sm font-mono transition-colors whitespace-nowrap shrink-0 ${
              bottleMl === preset.ml
                ? 'bg-teal-700 text-white font-medium'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Clean unboxed calculated results strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-200">
        <div>
          <span className="block text-xs text-slate-500">Rendimento</span>
          <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {metrics.fullDoses !== null ? `${metrics.fullDoses} doses` : '—'}
          </span>
          {metrics.exactDoses !== null && (
            <span className="block text-xs text-slate-400 font-mono tabular-nums">
              ({String(metrics.exactDoses).replace('.', ',')} exatas)
            </span>
          )}
        </div>

        <div>
          <span className="block text-xs text-slate-500">Custo por dose</span>
          <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatBRL(metrics.costPerDose)}
          </span>
        </div>

        <div>
          <span className="block text-xs text-slate-500">Lucro por dose</span>
          <span
            className={`font-mono text-lg font-semibold tabular-nums ${
              metrics.profitPerDose === null
                ? 'text-slate-400'
                : isLoss
                ? 'text-red-700'
                : 'text-emerald-700'
            }`}
          >
            {metrics.profitPerDose !== null ? formatBRL(metrics.profitPerDose) : '—'}
          </span>
          {metrics.profitPercent !== null && (
            <span
              className={`block text-xs font-mono tabular-nums ${
                isLoss ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {formatPercent(metrics.profitPercent)}
              {isLoss ? ' (prejuízo)' : ''}
            </span>
          )}
        </div>

        <div>
          <span className="block text-xs text-slate-500">Lucro da garrafa</span>
          <span
            className={`font-mono text-lg font-semibold tabular-nums ${
              metrics.profitPerBottle === null
                ? 'text-slate-400'
                : metrics.profitPerBottle < 0
                ? 'text-red-700'
                : 'text-emerald-700'
            }`}
          >
            {metrics.profitPerBottle !== null ? formatBRL(metrics.profitPerBottle) : '—'}
          </span>
          {metrics.revenuePerBottle !== null && (
            <span className="block text-xs text-slate-400 font-mono tabular-nums">
              Fat.: {formatBRL(metrics.revenuePerBottle)}
            </span>
          )}
        </div>
      </div>

      {/* Apply button */}
      {selectedItem && (
        <div className="flex items-center justify-end pt-1">
          <button
            type="button"
            disabled={metrics.costPerDose === null}
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 min-h-[44px] rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 active:bg-teal-900 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {appliedFlash ? (
              <>
                <Check className="h-4 w-4" />
                <span>Salvo em {selectedItem.name}</span>
              </>
            ) : (
              <span>Salvar custo da dose em {selectedItem.name}</span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
