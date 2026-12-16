import React, { useState } from 'react';
import { Check, Copy, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'banner';
  onAfterClick?: () => void;
}

export function PWAInstallButton({
  variant = 'sidebar',
  onAfterClick,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      onAfterClick?.();
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <>
      {variant === 'banner' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[56px] flex items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/80 px-4 py-3 text-left active:bg-teal-100 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white border border-teal-200/80 shadow-xs p-1">
              <img
                src="/assets/aistudio/tes.fw_c910a1e0.png"
                alt="Logotipo Bar do Leonardo"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-base font-semibold text-teal-950 truncate">
                Instalar app Bar do Leonardo
              </p>
              <p className="text-sm text-teal-800/85 truncate">
                {isInstallable
                  ? 'Toque para instalar no Android'
                  : isIOS
                    ? 'Adicionar à tela inicial do iPhone'
                    : 'Android e iOS · Abrir como app'}
              </p>
            </div>
          </div>
          <span className="text-sm font-semibold text-teal-800 whitespace-nowrap shrink-0">
            Instalar
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 transition-colors whitespace-nowrap"
        >
          <img
            src="/assets/aistudio/tes.fw_c910a1e0.png"
            alt=""
            aria-hidden="true"
            className="h-6 w-6 shrink-0 object-contain"
          />
          <span className="truncate">Instalar app (Android / iOS)</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-xl border border-slate-200 bg-white shadow-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center -mt-3 pb-1">
              <div className="w-10 h-1.5 rounded-full bg-slate-200" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/assets/aistudio/tes.fw_c910a1e0.png"
                  alt="Logotipo Bar do Leonardo"
                  className="h-10 w-10 shrink-0 object-contain"
                />
                <div className="min-w-0">
                  <h3
                    id="pwa-guide-title"
                    className="font-display text-lg font-semibold text-slate-900 truncate"
                  >
                    {isIOS ? 'Instalar no iPhone / iPad' : 'Instalar no Android'}
                  </h3>
                  <p className="text-xs font-medium text-slate-500 truncate">
                    Bar do Leonardo
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-base text-slate-600 list-decimal list-inside">
                <li>
                  Abra este link no navegador <strong className="text-slate-900">Safari</strong>.
                </li>
                <li>
                  Toque no botão <strong className="text-slate-900">Compartilhar</strong> na barra
                  inferior.
                </li>
                <li>
                  Toque em <strong className="text-slate-900">Adicionar à Tela de Início</strong> e
                  confirme.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-base text-slate-600 list-decimal list-inside">
                <li>
                  Abra o link no <strong className="text-slate-900">Google Chrome</strong> (fora de
                  navegadores internos).
                </li>
                <li>
                  Toque no menu de <strong className="text-slate-900">três pontinhos (⋮)</strong>{' '}
                  no canto superior direito.
                </li>
                <li>
                  Toque em <strong className="text-slate-900">Instalar aplicativo</strong> (ou{' '}
                  <strong className="text-slate-900">Adicionar à tela inicial</strong>).
                </li>
              </ol>
            )}

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 text-base font-medium text-slate-800 hover:bg-slate-100 transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-700" />
                    <span>Link copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-slate-500" />
                    <span>Copiar link do app</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-teal-700 text-base font-medium text-white hover:bg-teal-800 transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-sm font-medium text-amber-900 flex items-center justify-center gap-2"
      role="status"
      aria-live="polite"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
      <span>Modo offline — exibindo os últimos preços salvos.</span>
    </div>
  );
}
