import React, { useEffect, useRef, useState } from 'react';
import { Calculator, Camera, ChevronDown, ChevronUp, ImageIcon, Trash2, X } from 'lucide-react';
import { Category, PriceItem } from '../types';
import {
  calcCounterFromMargin,
  calcProfitPercent,
  calcProfitValue,
  formatBRL,
  formatInputBR,
  formatPercent,
  parseBRNumber,
} from '../utils/format';
import {
  calcDoseMetrics,
  DEFAULT_DOSE_ML,
  DoseBottleConfig,
  extractVolumeMlFromName,
  formatVolumeMl,
  getEffectiveVolumeMl,
  isDosesCategoryName,
  isDrinkCategoryName,
  isSpiritBottlesCategoryName,
  loadDoseConfigs,
  parseVolumeToMl,
} from '../utils/grouping';
import { compressImageToDataURL } from '../utils/image';
import {
  fsFetchItemPhoto,
  MAX_CATEGORY_NAME,
  MAX_ITEM_NAME,
} from '../services/barFirestore';

const BOTTLE_PRESETS = [
  { label: '500 ml', ml: 500 },
  { label: '750 ml', ml: 750 },
  { label: '900 ml', ml: 900 },
  { label: '965 ml', ml: 965 },
  { label: '1 L', ml: 1000 },
];

const GENERAL_DRINK_PRESETS = [
  { label: '200 ml', ml: 200 },
  { label: '269 ml', ml: 269 },
  { label: '300 ml', ml: 300 },
  { label: '350 ml', ml: 350 },
  { label: '473 ml', ml: 473 },
  { label: '600 ml', ml: 600 },
  { label: '1 L', ml: 1000 },
  { label: '2 L', ml: 2000 },
];

const DOSE_VOLUME_PRESETS = [
  { label: '50 ml', ml: 50 },
  { label: '65 ml', ml: 65 },
  { label: '100 ml', ml: 100 },
];

interface ItemModalProps {
  open: boolean;
  categories: Category[];
  spiritBottles?: PriceItem[];
  editingItem: PriceItem | null;
  defaultCategoryId: string;
  onClose: () => void;
  onSave: (payload: {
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
  }) => void;
  onDelete?: (item: PriceItem) => void;
  readOnly?: boolean;
  prefillValues?: {
    costPrice: number | null;
    counterPrice: number | null;
    volumeMl: number | null;
  } | null;
}

export function ItemModal({
  open,
  categories,
  spiritBottles = [],
  editingItem,
  defaultCategoryId,
  onClose,
  onSave,
  onDelete,
  readOnly = false,
  prefillValues = null,
}: ItemModalProps) {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [volumeText, setVolumeText] = useState('');
  const [sourceBottleId, setSourceBottleId] = useState<string>('');
  const [costText, setCostText] = useState('');
  const [counterText, setCounterText] = useState('');
  const [marginText, setMarginText] = useState('');
  const [lastPriceSource, setLastPriceSource] = useState<'counter' | 'margin'>('counter');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [photoDirty, setPhotoDirty] = useState(false);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [showDoseCalc, setShowDoseCalc] = useState(false);
  const [bottlePriceText, setBottlePriceText] = useState('');
  const [bottleMlText, setBottleMlText] = useState('1000');
  const [doseMlText, setDoseMlText] = useState(String(DEFAULT_DOSE_ML));

  const nameRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPhotoDirty(false);
    setImageError(null);
    setUploadingImage(false);
    setLastPriceSource('counter');

    if (editingItem) {
      setName(editingItem.name);
      setCategoryId(editingItem.categoryId);
      setVolumeText(
        editingItem.volumeMl !== null && editingItem.volumeMl !== undefined && editingItem.volumeMl > 0
          ? String(editingItem.volumeMl)
          : ''
      );
      setSourceBottleId(editingItem.sourceBottleId ?? '');
      setCostText(formatInputBR(editingItem.costPrice));
      setCounterText(formatInputBR(editingItem.counterPrice));
      const initialPct = calcProfitPercent(editingItem.costPrice, editingItem.counterPrice);
      setMarginText(initialPct !== null && initialPct >= 0 ? formatInputBR(initialPct) : '');

      const linkedBottle = editingItem.sourceBottleId
        ? spiritBottles.find((b) => b.id === editingItem.sourceBottleId) ?? null
        : null;

      if (linkedBottle) {
        const bPrice = linkedBottle.costPrice ?? linkedBottle.counterPrice;
        const bMl = getEffectiveVolumeMl(linkedBottle) ?? 1000;
        setBottlePriceText(formatInputBR(bPrice));
        setBottleMlText(String(bMl));
        setDoseMlText(String(editingItem.volumeMl || DEFAULT_DOSE_ML));
        setShowDoseCalc(true);
      } else {
        const savedDose = loadDoseConfigs()[editingItem.id];
        if (savedDose) {
          setBottlePriceText(formatInputBR(savedDose.bottlePrice));
          setBottleMlText(String(savedDose.bottleVolumeMl || 1000));
          setDoseMlText(String(savedDose.doseVolumeMl || editingItem.volumeMl || DEFAULT_DOSE_ML));
          setShowDoseCalc(savedDose.bottlePrice !== null);
        } else {
          setBottlePriceText('');
          setBottleMlText('1000');
          setDoseMlText(String(editingItem.volumeMl || DEFAULT_DOSE_ML));
          setShowDoseCalc(false);
        }
      }

      if (editingItem.imageUrl) {
        setImageUrl(editingItem.imageUrl);
        setLoadingPhoto(false);
      } else if (editingItem.hasPhoto) {
        setImageUrl(null);
        setLoadingPhoto(true);
        fsFetchItemPhoto(editingItem.id)
          .then((fetched) => {
            if (!cancelled) {
              setImageUrl(fetched);
              setLoadingPhoto(false);
            }
          })
          .catch(() => {
            if (!cancelled) {
              setLoadingPhoto(false);
            }
          });
      } else {
        setImageUrl(null);
        setLoadingPhoto(false);
      }
    } else {
      const initCatId = defaultCategoryId || categories[0]?.id || '';
      const initCatName = categories.find((c) => c.id === initCatId)?.name ?? '';
      const preCost = prefillValues?.costPrice ?? null;
      const preCounter = prefillValues?.counterPrice ?? null;
      const preVol = prefillValues?.volumeMl ?? null;
      const prePct = calcProfitPercent(preCost, preCounter);
      setName('');
      setCategoryId(initCatId);
      setVolumeText(
        preVol && preVol > 0
          ? String(preVol)
          : isDosesCategoryName(initCatName)
            ? String(DEFAULT_DOSE_ML)
            : ''
      );
      setSourceBottleId('');
      setCostText(formatInputBR(preCost));
      setCounterText(formatInputBR(preCounter));
      setMarginText(prePct !== null && prePct >= 0 ? formatInputBR(prePct) : '');
      setBottlePriceText('');
      setBottleMlText('1000');
      setDoseMlText(String(DEFAULT_DOSE_ML));
      setShowDoseCalc(false);
      setImageUrl(null);
      setLoadingPhoto(false);
      setTimeout(() => nameRef.current?.focus(), 40);
    }

    return () => {
      cancelled = true;
    };
  }, [open, editingItem, defaultCategoryId, categories, prefillValues]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const cost = parseBRNumber(costText);
  const counter = parseBRNumber(counterText);
  const profitVal = calcProfitValue(cost, counter);
  const profitPct = calcProfitPercent(cost, counter);
  const isLoss = profitVal !== null && profitVal < 0;
  const hasValidCost = cost !== null && cost > 0;
  const selectedCategoryName = categories.find((c) => c.id === categoryId)?.name ?? '';
  const isDosesCategory = isDosesCategoryName(selectedCategoryName);
  const isSpiritBottlesCategory = isSpiritBottlesCategoryName(selectedCategoryName);
  const isDrinkCategory =
    isDrinkCategoryName(selectedCategoryName) || Boolean(editingItem?.volumeMl);
  const detectedNameMl = extractVolumeMlFromName(name);
  const parsedVolumeMl = parseVolumeToMl(volumeText);

  const volumePresets = isDosesCategory
    ? DOSE_VOLUME_PRESETS
    : isSpiritBottlesCategory
    ? BOTTLE_PRESETS
    : GENERAL_DRINK_PRESETS;

  const bottlePriceNum = parseBRNumber(bottlePriceText);
  const bottleMlNum = parseBRNumber(bottleMlText);
  const doseMlNum = parseBRNumber(doseMlText);
  const doseMetrics = isDosesCategory
    ? calcDoseMetrics(bottlePriceNum, bottleMlNum, doseMlNum, counter)
    : null;

  const handleCostChange = (val: string) => {
    setCostText(val);
    const nextCost = parseBRNumber(val);
    if (nextCost !== null && nextCost > 0) {
      if (lastPriceSource === 'margin' && marginText.trim() !== '') {
        const parsedPct = parseBRNumber(marginText);
        if (parsedPct !== null) {
          const suggested = calcCounterFromMargin(nextCost, parsedPct);
          if (suggested !== null) {
            setCounterText(formatInputBR(suggested));
          }
        }
      } else {
        const curCounter = parseBRNumber(counterText);
        const pct = calcProfitPercent(nextCost, curCounter);
        setMarginText(pct !== null && pct >= 0 ? formatInputBR(pct) : '');
      }
    } else {
      setMarginText('');
    }
  };

  const handleCounterChange = (val: string) => {
    setCounterText(val);
    setLastPriceSource('counter');
    const nextCounter = parseBRNumber(val);
    const pct = calcProfitPercent(cost, nextCounter);
    setMarginText(pct !== null && pct >= 0 ? formatInputBR(pct) : '');
  };

  const handleMarginChange = (val: string) => {
    setMarginText(val);
    setLastPriceSource('margin');
    const nextPct = parseBRNumber(val);
    if (hasValidCost && nextPct !== null) {
      const suggested = calcCounterFromMargin(cost, nextPct);
      if (suggested !== null) {
        setCounterText(formatInputBR(suggested));
      }
    }
  };

  const applyMarginPreset = (pctValue: number) => {
    if (!hasValidCost) return;
    setMarginText(formatInputBR(pctValue));
    setLastPriceSource('margin');
    const suggested = calcCounterFromMargin(cost, pctValue);
    if (suggested !== null) {
      setCounterText(formatInputBR(suggested));
    }
  };

  const syncCostFromBottle = (nextPriceStr: string, nextBottleMlStr: string, nextDoseMlStr: string) => {
    const p = parseBRNumber(nextPriceStr);
    const bMl = parseBRNumber(nextBottleMlStr);
    const dMl = parseBRNumber(nextDoseMlStr);
    const metrics = calcDoseMetrics(p, bMl, dMl, counter);
    if (metrics.costPerDose !== null) {
      handleCostChange(formatInputBR(metrics.costPerDose));
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImageError(null);
    setUploadingImage(true);
    try {
      const compressed = await compressImageToDataURL(file, 480, 0.72);
      setImageUrl(compressed);
      setPhotoDirty(true);
    } catch (err) {
      setImageError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar esta foto. Tente outra imagem.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onClose();
      return;
    }
    const trimmed = name.trim().slice(0, MAX_ITEM_NAME);
    if (!trimmed || !categoryId) return;
    const doseConfig: DoseBottleConfig | null =
      isDosesCategory && bottlePriceNum !== null
        ? {
            bottlePrice: bottlePriceNum,
            bottleVolumeMl: bottleMlNum && bottleMlNum > 0 ? bottleMlNum : 1000,
            doseVolumeMl: doseMlNum && doseMlNum > 0 ? doseMlNum : DEFAULT_DOSE_ML,
          }
        : null;

    const finalVolumeMl = isDrinkCategory
      ? parsedVolumeMl ?? (isDosesCategory ? (doseMlNum && doseMlNum > 0 ? doseMlNum : DEFAULT_DOSE_ML) : null)
      : null;

    onSave({
      id: editingItem?.id,
      categoryId,
      name: trimmed,
      costPrice: cost,
      counterPrice: counter,
      volumeMl: finalVolumeMl,
      sourceBottleId: isDosesCategory && sourceBottleId ? sourceBottleId : null,
      imageUrl,
      photoDirty,
      hadPhotoBefore: Boolean(editingItem?.hasPhoto || editingItem?.imageUrl),
      doseConfig,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile bottom-sheet grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-200" aria-hidden="true" />
        </div>

        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 shrink-0">
          <h2 id="item-modal-title" className="font-display text-lg font-semibold text-slate-900">
            {editingItem ? 'Detalhes do item' : 'Novo item'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            aria-label="Fechar"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
            {/* Hidden photo input (supports camera or gallery on mobile) */}
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
              aria-hidden="true"
            />

            {/* Photo preview / upload slot */}
            {(loadingPhoto || imageUrl || !readOnly) && (
              <div>
                {loadingPhoto ? (
                  <div className="w-full h-36 rounded-xl border border-slate-200 bg-slate-100 animate-pulse flex items-center justify-center text-sm text-slate-400">
                    Carregando foto...
                  </div>
                ) : imageUrl ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                    <img
                      src={imageUrl}
                      alt={name || 'Foto do item'}
                      referrerPolicy="no-referrer"
                      onError={() => {
                        setImageUrl(null);
                        setImageError('Erro ao exibir a imagem.');
                      }}
                      className="w-full h-52 object-cover"
                    />
                    {!readOnly && (
                      <div className="flex items-center justify-end gap-2 px-3 py-2 bg-white border-t border-slate-200">
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                        >
                          <Camera className="h-4 w-4" />
                          <span>Trocar foto</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImageUrl(null);
                            setPhotoDirty(true);
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span>Remover</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : !readOnly ? (
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={uploadingImage}
                    className="w-full min-h-[68px] flex items-center justify-center gap-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-base font-medium text-slate-600 hover:border-teal-600 hover:text-teal-800 hover:bg-teal-50/40 active:bg-teal-50 transition-colors"
                  >
                    {uploadingImage ? (
                      <span>Processando foto...</span>
                    ) : (
                      <>
                        <ImageIcon className="h-5 w-5 text-slate-400 shrink-0" />
                        <span>Adicionar foto do item</span>
                      </>
                    )}
                  </button>
                ) : null}
                {imageError && <p className="mt-1.5 text-sm text-red-600">{imageError}</p>}
              </div>
            )}

            {readOnly ? (
              <div className="space-y-4">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    {selectedCategoryName || 'Item'}
                    {isDrinkCategory && (parsedVolumeMl ?? detectedNameMl) ? (
                      <span className="font-mono text-slate-400">
                        {' '}
                        · {formatVolumeMl((parsedVolumeMl ?? detectedNameMl)!)}
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 font-display text-xl font-bold text-slate-900 leading-snug">
                    {name}
                  </p>
                </div>

                <div className="rounded-xl border border-teal-600/30 bg-teal-50/50 px-4 py-3.5 flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-teal-900">Preço balcão</span>
                  <span className="font-mono text-2xl font-bold tabular-nums text-teal-950">
                    {counter !== null ? formatBRL(counter) : 'Sem preço'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                    <span className="block text-xs text-slate-500">Preço custo</span>
                    <span className="mt-0.5 block font-mono text-base font-semibold tabular-nums text-slate-900">
                      {cost !== null ? formatBRL(cost) : '—'}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                    <span className="block text-xs text-slate-500">Lucro calculado</span>
                    <span
                      className={`mt-0.5 block font-mono text-base font-semibold tabular-nums ${
                        profitVal === null
                          ? 'text-slate-400'
                          : isLoss
                          ? 'text-red-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {profitVal !== null && profitPct !== null
                        ? `${formatBRL(profitVal)} · ${formatPercent(profitPct)}`
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <>

            <div>
              <label htmlFor="item-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                Nome do item
              </label>
              <input
                ref={nameRef}
                id="item-name"
                type="text"
                required
                maxLength={MAX_ITEM_NAME}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Heineken Lata 350ml"
                className="w-full h-12 sm:h-11 rounded-xl sm:rounded-lg border border-slate-300 px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div>
              <label htmlFor="item-cat" className="block text-sm font-medium text-slate-700 mb-1.5">
                Categoria
              </label>
              <select
                id="item-cat"
                value={categoryId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setCategoryId(nextId);
                  const nextName = categories.find((c) => c.id === nextId)?.name ?? '';
                  if (isDosesCategoryName(nextName) && !volumeText.trim()) {
                    setVolumeText(String(DEFAULT_DOSE_ML));
                    setDoseMlText(String(DEFAULT_DOSE_ML));
                  }
                }}
                className="w-full h-12 sm:h-11 rounded-xl sm:rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Volume (ml) field for drink categories */}
            {isDrinkCategory && (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="item-volume-ml" className="block text-sm font-medium text-slate-700">
                    Volume (ml){isDosesCategory ? ' da dose' : isSpiritBottlesCategory ? ' da garrafa' : ''}
                  </label>
                  {parsedVolumeMl !== null ? (
                    <span className="font-mono text-xs text-teal-700 tabular-nums">
                      {formatVolumeMl(parsedVolumeMl)}
                    </span>
                  ) : detectedNameMl !== null ? (
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      Detectado: {formatVolumeMl(detectedNameMl)}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center h-12 sm:h-11 rounded-xl sm:rounded-lg border border-slate-300 bg-white px-3 focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20">
                  <input
                    id="item-volume-ml"
                    type="text"
                    inputMode="decimal"
                    value={volumeText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setVolumeText(val);
                      if (isDosesCategory) {
                        const p = parseVolumeToMl(val);
                        if (p !== null) {
                          const nextDoseStr = String(p);
                          setDoseMlText(nextDoseStr);
                          syncCostFromBottle(bottlePriceText, bottleMlText, nextDoseStr);
                        }
                      }
                    }}
                    placeholder={
                      detectedNameMl
                        ? `${detectedNameMl} (ou ex: 1L)`
                        : isDosesCategory
                        ? '65'
                        : isSpiritBottlesCategory
                        ? 'Ex: 1000 ou 1L'
                        : 'Ex: 300, 600 ou 1L'
                    }
                    className="w-full min-w-0 bg-transparent text-right font-mono text-base tabular-nums text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 focus:outline-none"
                  />
                  <span className="ml-1.5 font-mono text-sm text-slate-400 select-none">ml</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {volumePresets.map((preset) => {
                    const active = parsedVolumeMl === preset.ml;
                    return (
                      <button
                        key={preset.ml}
                        type="button"
                        onClick={() => {
                          const nextStr = String(preset.ml);
                          setVolumeText(nextStr);
                          if (isDosesCategory) {
                            setDoseMlText(nextStr);
                            syncCostFromBottle(bottlePriceText, bottleMlText, nextStr);
                          }
                        }}
                        className={`min-h-[34px] px-2.5 rounded-md text-xs font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-teal-700 text-white font-semibold'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Highlighted Counter Price */}
            <div>
              <label
                htmlFor="item-counter"
                className="block text-sm font-semibold text-teal-800 mb-1.5"
              >
                Preço balcão (R$)
              </label>
              <input
                id="item-counter"
                type="text"
                inputMode="decimal"
                value={counterText}
                onChange={(e) => handleCounterChange(e.target.value)}
                placeholder="0,00"
                className="w-full h-14 rounded-xl sm:rounded-lg border border-teal-600/50 bg-teal-50/40 px-3.5 text-right font-mono text-2xl font-bold tabular-nums text-teal-950 placeholder:text-slate-300 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            {/* Inline Bottle -> Dose (65 ml) calculator for Doses category */}
            {isDosesCategory && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowDoseCalc((prev) => !prev)}
                  className="w-full flex items-center justify-between gap-2 min-h-[44px] px-3.5 py-2 text-left text-sm font-medium text-teal-800 hover:bg-teal-50/50 transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Calculator className="h-4 w-4 shrink-0" />
                    <span>Calcular custo pela garrafa ({doseMlText || DEFAULT_DOSE_ML} ml/dose)</span>
                  </span>
                  {showDoseCalc ? (
                    <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {showDoseCalc && (
                  <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-200 space-y-3 bg-white">
                    {spiritBottles.length > 0 && (
                      <div>
                        <label
                          htmlFor="modal-source-bottle"
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          Garrafa fechada de origem
                        </label>
                        <select
                          id="modal-source-bottle"
                          value={sourceBottleId}
                          onChange={(e) => {
                            const bId = e.target.value;
                            setSourceBottleId(bId);
                            const bottle = spiritBottles.find((b) => b.id === bId);
                            if (bottle) {
                              const bPrice = bottle.costPrice ?? bottle.counterPrice;
                              const bMl = getEffectiveVolumeMl(bottle) ?? 1000;
                              const pStr = formatInputBR(bPrice);
                              const mStr = String(bMl);
                              setBottlePriceText(pStr);
                              setBottleMlText(mStr);
                              syncCostFromBottle(pStr, mStr, doseMlText);
                            }
                          }}
                          className="w-full h-10 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                        >
                          <option value="">Informar manualmente...</option>
                          {spiritBottles.map((b) => {
                            const bMl = getEffectiveVolumeMl(b);
                            const pLabel =
                              b.costPrice !== null
                                ? formatBRL(b.costPrice)
                                : b.counterPrice !== null
                                ? `Balcão ${formatBRL(b.counterPrice)}`
                                : 'Sem preço';
                            return (
                              <option key={b.id} value={b.id}>
                                {b.name} ({pLabel}
                                {bMl ? ` · ${formatVolumeMl(bMl)}` : ''})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label
                          htmlFor="modal-bottle-price"
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          Garrafa (R$)
                        </label>
                        <input
                          id="modal-bottle-price"
                          type="text"
                          inputMode="decimal"
                          value={bottlePriceText}
                          onChange={(e) => {
                            const val = e.target.value;
                            setBottlePriceText(val);
                            syncCostFromBottle(val, bottleMlText, doseMlText);
                          }}
                          placeholder="0,00"
                          className="w-full h-10 rounded-lg border border-slate-300 px-2 text-right font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="modal-bottle-ml"
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          Garrafa (ml)
                        </label>
                        <input
                          id="modal-bottle-ml"
                          type="text"
                          inputMode="numeric"
                          value={bottleMlText}
                          onChange={(e) => {
                            const val = e.target.value;
                            setBottleMlText(val);
                            syncCostFromBottle(bottlePriceText, val, doseMlText);
                          }}
                          placeholder="1000"
                          className="w-full h-10 rounded-lg border border-slate-300 px-2 text-right font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="modal-dose-ml"
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          Dose (ml)
                        </label>
                        <input
                          id="modal-dose-ml"
                          type="text"
                          inputMode="numeric"
                          value={doseMlText}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDoseMlText(val);
                            setVolumeText(val);
                            syncCostFromBottle(bottlePriceText, bottleMlText, val);
                          }}
                          placeholder="65"
                          className="w-full h-10 rounded-lg border border-slate-300 px-2 text-right font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1 overflow-x-auto">
                      {BOTTLE_PRESETS.map((preset) => {
                        const active = bottleMlNum === preset.ml;
                        return (
                          <button
                            key={preset.ml}
                            type="button"
                            onClick={() => {
                              const nextMl = String(preset.ml);
                              setBottleMlText(nextMl);
                              syncCostFromBottle(bottlePriceText, nextMl, doseMlText);
                            }}
                            className={`flex-1 min-h-[34px] px-2 rounded-md text-xs font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                              active
                                ? 'bg-teal-700 text-white font-semibold'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {doseMetrics && doseMetrics.fullDoses !== null && (
                      <p className="text-xs text-slate-500 font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5">
                        <span>
                          <strong className="text-slate-800">{doseMetrics.fullDoses}</strong> doses/garrafa
                        </span>
                        {doseMetrics.profitPerBottle !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                doseMetrics.profitPerBottle < 0
                                  ? 'text-red-700 font-semibold'
                                  : 'text-emerald-700 font-semibold'
                              }
                            >
                              Lucro/garrafa: {formatBRL(doseMetrics.profitPerBottle)}
                            </span>
                          </>
                        )}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Cost Price + Editable Profit % (auto-calculates Preço balcão) */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="item-cost"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Preço custo (R$)
                </label>
                <input
                  id="item-cost"
                  type="text"
                  inputMode="decimal"
                  value={costText}
                  onChange={(e) => handleCostChange(e.target.value)}
                  placeholder="0,00"
                  className="w-full h-12 sm:h-11 rounded-xl sm:rounded-lg border border-slate-300 px-3 text-right font-mono text-base tabular-nums text-slate-900 placeholder:text-slate-300 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="item-margin"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Lucro (%)
                </label>
                <div
                  className={`flex items-center h-12 sm:h-11 rounded-xl sm:rounded-lg border px-3 transition-colors ${
                    hasValidCost
                      ? 'border-slate-300 bg-white focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <input
                    id="item-margin"
                    type="text"
                    inputMode="decimal"
                    disabled={!hasValidCost}
                    value={marginText}
                    onChange={(e) => handleMarginChange(e.target.value)}
                    placeholder={hasValidCost ? '0,00' : 'Defina o custo'}
                    className="w-full min-w-0 bg-transparent text-right font-mono text-base font-semibold tabular-nums text-emerald-800 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed"
                  />
                  {hasValidCost && (
                    <span className="ml-1 font-mono text-sm text-slate-400 select-none">%</span>
                  )}
                </div>
              </div>
            </div>

            {/* Quick margin presets when cost is filled */}
            {hasValidCost && (
              <div className="flex items-center gap-1.5">
                {[50, 80, 100, 150].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => applyMarginPreset(pct)}
                    className="flex-1 min-h-[40px] py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 active:bg-slate-200 text-sm font-mono font-medium text-slate-700 transition-colors tabular-nums"
                  >
                    +{pct}%
                  </button>
                ))}
              </div>
            )}

            {/* Live calculated profit summary */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-200 text-base">
              <span className="text-slate-500 text-sm">Lucro calculado</span>
              {profitPct !== null && profitVal !== null ? (
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    isLoss ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatBRL(profitVal)} · {formatPercent(profitPct)}
                  {isLoss ? ' (prejuízo)' : ''}
                </span>
              ) : (
                <span className="font-mono text-sm text-slate-400">
                  Informe custo e balcão
                </span>
              )}
            </div>
              </>
            )}
          </div>

          {/* Sticky bottom action bar */}
          {readOnly ? (
            <div className="flex items-center justify-end px-5 sm:px-6 py-4 border-t border-slate-200 bg-white shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-6 rounded-xl sm:rounded-lg bg-slate-900 text-base font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                Fechar
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-t border-slate-200 bg-white shrink-0">
              {editingItem && onDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(editingItem);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-3 rounded-xl sm:rounded-lg text-base font-medium text-red-600 hover:bg-red-50 active:bg-red-100 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Excluir</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl sm:rounded-lg text-base font-medium text-slate-600 hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!name.trim() || !categoryId || uploadingImage}
                  className="min-h-[44px] sm:min-h-[40px] px-5 rounded-xl sm:rounded-lg bg-teal-700 text-base font-medium text-white hover:bg-teal-800 active:bg-teal-900 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  {editingItem ? 'Salvar' : 'Adicionar'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

interface NewCategoryModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string) => void;
}

export function NewCategoryModal({ open, onClose, onCreate }: NewCategoryModalProps) {
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreate(trimmed);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cat-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="cat-modal-title" className="font-display text-lg font-semibold text-slate-900">
            Nova categoria
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="new-cat-name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Nome da categoria
            </label>
            <input
              ref={inputRef}
              id="new-cat-name"
              type="text"
              required
              maxLength={MAX_CATEGORY_NAME}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Energéticos, Porções, Drinks"
              className="w-full h-11 rounded-lg border border-slate-300 px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-base font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-2 rounded-lg bg-teal-700 text-base font-medium text-white hover:bg-teal-800 disabled:opacity-40 whitespace-nowrap"
            >
              Criar categoria
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteCategoryModalProps {
  category: Category | null;
  itemCount: number;
  otherCategories: Category[];
  onClose: () => void;
  onConfirm: (categoryId: string, moveToCategoryId: string | null) => void;
}

export function DeleteCategoryModal({
  category,
  itemCount,
  otherCategories,
  onClose,
  onConfirm,
}: DeleteCategoryModalProps) {
  const [action, setAction] = useState<'delete' | 'move'>('delete');
  const [targetId, setTargetId] = useState('');

  useEffect(() => {
    if (category) {
      setAction(itemCount > 0 && otherCategories.length > 0 ? 'move' : 'delete');
      setTargetId(otherCategories[0]?.id ?? '');
    }
  }, [category, itemCount, otherCategories]);

  if (!category) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="del-cat-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="del-cat-title" className="font-display text-lg font-semibold text-slate-900">
          Excluir categoria “{category.name}”?
        </h2>

        {itemCount === 0 ? (
          <p className="text-base text-slate-600">
            Esta categoria está vazia e será removida da sua tabela.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-base text-slate-600">
              Esta categoria possui{' '}
              <span className="font-semibold text-slate-900 tabular-nums">
                {itemCount} {itemCount === 1 ? 'item' : 'itens'}
              </span>
              . O que deseja fazer com eles?
            </p>

            {otherCategories.length > 0 && (
              <label className="flex items-start gap-2.5 text-base text-slate-800 cursor-pointer">
                <input
                  type="radio"
                  name="del-action"
                  checked={action === 'move'}
                  onChange={() => setAction('move')}
                  className="mt-1.5 accent-teal-700"
                />
                <div className="flex-1 space-y-1.5">
                  <span>Mover os itens para outra categoria</span>
                  {action === 'move' && (
                    <select
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="w-full h-11 rounded-lg border border-slate-300 bg-white px-2.5 text-base text-slate-900 focus:border-teal-600 focus:outline-none"
                    >
                      {otherCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </label>
            )}

            <label className="flex items-center gap-2.5 text-base text-slate-800 cursor-pointer">
              <input
                type="radio"
                name="del-action"
                checked={action === 'delete'}
                onChange={() => setAction('delete')}
                className="accent-red-600"
              />
              <span>Excluir categoria e todos os {itemCount} itens</span>
            </label>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-base font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm(category.id, action === 'move' && targetId ? targetId : null);
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-red-600 text-base font-medium text-white hover:bg-red-700 whitespace-nowrap"
          >
            Excluir categoria
          </button>
        </div>
      </div>
    </div>
  );
}

interface ConfirmResetModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmResetModal({ open, onClose, onConfirm }: ConfirmResetModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-slate-200 bg-white shadow-xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="reset-title" className="font-display text-lg font-semibold text-slate-900">
          Restaurar planilha original?
        </h2>
        <p className="text-base text-slate-600">
          Todas as edições e categorias adicionadas serão substituídas pelos dados originais da
          planilha. Você ainda poderá desfazer logo em seguida.
        </p>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-base font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-slate-900 text-base font-medium text-white hover:bg-slate-800 whitespace-nowrap"
          >
            Restaurar
          </button>
        </div>
      </div>
    </div>
  );
}
