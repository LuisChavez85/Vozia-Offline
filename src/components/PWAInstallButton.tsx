import { useRef, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall';
import { useModalA11y } from '../utils/useModalA11y';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useModalA11y(showIOSGuide, dialogRef, () => setShowIOSGuide(false));

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className="inline-flex items-center gap-1.5 text-[#1B4332] dark:text-[#C8A878] hover:underline font-medium"
      >
        <Download className="h-3.5 w-3.5" />
        Instalar app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 text-[#1B4332] dark:text-[#C8A878] hover:underline font-medium"
        >
          <Download className="h-3.5 w-3.5" />
          Instalar app
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-title"
              tabIndex={-1}
              className="w-full max-w-sm bg-[#FAF8F4] dark:bg-[#1C1A17] border border-[#E4DDD2] dark:border-[#2F2B26] p-6 shadow-xl outline-none"
            >
              <div className="flex items-start justify-between gap-4">
                <h3
                  id="ios-install-title"
                  className="font-display text-2xl font-medium text-[#1C1917] dark:text-[#F1EDE5]"
                >
                  Instalar Vozia Offline
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar instrucciones"
                  className="p-1 text-[#665F57] hover:text-[#1C1917] dark:text-[#9E978C] dark:hover:text-[#F1EDE5]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-[#443F3A] dark:text-[#CFC8BE] leading-relaxed">
                <li>
                  1. Pulsa el botón <span className="inline-flex items-center gap-1 font-medium text-[#1C1917] dark:text-[#F1EDE5]"><Share className="h-3.5 w-3.5" /> Compartir</span> en Safari.
                </li>
                <li>
                  2. Desplázate y elige <span className="font-medium text-[#1C1917] dark:text-[#F1EDE5]">Agregar a inicio</span>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full py-2.5 text-sm font-medium bg-[#1B4332] text-[#FAF8F4] dark:bg-[#C8A878] dark:text-[#141311] hover:opacity-90 transition-opacity"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
