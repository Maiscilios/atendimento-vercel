import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { getWorkCatalogCategoryLabel } from '../../../shared/catalog';
import type { WorkCatalogPhoto } from '../../../shared/panelTypes';

interface WorkCatalogLightboxProps {
  photos: WorkCatalogPhoto[];
  activeIndex: number | null;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
}

export function WorkCatalogLightbox({
  photos,
  activeIndex,
  onClose,
  onNavigate,
}: WorkCatalogLightboxProps) {
  const isOpen = activeIndex !== null && photos.length > 0;
  const safeIndex =
    isOpen && activeIndex !== null
      ? Math.max(0, Math.min(activeIndex, photos.length - 1))
      : 0;
  const currentPhoto = isOpen ? photos[safeIndex] : null;
  const canNavigate = photos.length > 1;

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowLeft' && canNavigate) {
        onNavigate((safeIndex - 1 + photos.length) % photos.length);
      } else if (event.key === 'ArrowRight' && canNavigate) {
        onNavigate((safeIndex + 1) % photos.length);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, canNavigate, safeIndex, photos.length, onClose, onNavigate]);

  if (!isOpen || !currentPhoto) return null;

  const categoryLabel = getWorkCatalogCategoryLabel(currentPhoto.category);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ampliada: ${categoryLabel}`}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex flex-col"
    >
      {/* Top bar */}
      <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-3 shrink-0 text-white">
        <div className="min-w-0">
          <p className="font-display text-lg sm:text-xl font-semibold truncate">
            {categoryLabel}
          </p>
          <p className="text-xs text-white/75 tabular-nums">
            {safeIndex + 1} de {photos.length}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar foto ampliada"
          className="min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main image area */}
      <div
        className="flex-1 relative flex items-center justify-center px-4 sm:px-16 pb-6 min-h-0"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
      >
        {canNavigate && (
          <button
            type="button"
            onClick={() =>
              onNavigate((safeIndex - 1 + photos.length) % photos.length)
            }
            aria-label="Foto anterior"
            className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 z-10 min-h-[46px] min-w-[46px] rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/20 flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        <figure className="max-w-full max-h-full flex flex-col items-center justify-center gap-3">
          <img
            src={currentPhoto.imageUrl}
            alt={currentPhoto.caption || `Trabalho real - ${categoryLabel}`}
            className="max-h-[76vh] max-w-[92vw] sm:max-w-[80vw] object-contain rounded-2xl shadow-2xl select-none"
          />
          {currentPhoto.caption && (
            <figcaption className="text-sm text-white/90 text-center max-w-xl px-3">
              {currentPhoto.caption}
            </figcaption>
          )}
        </figure>

        {canNavigate && (
          <button
            type="button"
            onClick={() => onNavigate((safeIndex + 1) % photos.length)}
            aria-label="Próxima foto"
            className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 z-10 min-h-[46px] min-w-[46px] rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/20 flex items-center justify-center transition-colors"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>
    </div>
  );
}
