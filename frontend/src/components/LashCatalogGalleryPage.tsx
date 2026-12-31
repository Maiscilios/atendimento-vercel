import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Camera, ChevronLeft, ChevronRight, Loader2, RefreshCw, X, ZoomIn } from 'lucide-react';
import {
  LASH_CATALOG_MODELS,
  getLashCatalogModelLabel,
  type LashCatalogModelId,
} from '../../../shared/catalog';
import type { LashCatalogPhoto } from '../../../shared/panelTypes';
import { fetchLashCatalogPhotos } from '../lib/api';

interface LashCatalogGalleryPageProps {
  onBack: () => void;
}

export function LashCatalogGalleryPage({ onBack }: LashCatalogGalleryPageProps) {
  const [photos, setPhotos] = useState<LashCatalogPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedModel, setSelectedModel] = useState<'all' | LashCatalogModelId>('all');
  const [lightbox, setLightbox] = useState<{
    items: LashCatalogPhoto[];
    index: number;
  } | null>(null);

  const loadPhotos = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchLashCatalogPhotos();
      setPhotos(data.photos);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar o catálogo de cílios.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  useEffect(() => {
    if (!lightbox) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
      else if (e.key === 'ArrowLeft' && lightbox.items.length > 1) {
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index - 1 + prev.items.length) % prev.items.length,
              }
            : null,
        );
      } else if (e.key === 'ArrowRight' && lightbox.items.length > 1) {
        setLightbox((prev) =>
          prev
            ? { ...prev, index: (prev.index + 1) % prev.items.length }
            : null,
        );
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKey);
    };
  }, [lightbox]);

  const photosByModel = useMemo(() => {
    const grouped: Record<LashCatalogModelId, LashCatalogPhoto[]> = {
      volume_brasileiro: [],
      volume_brasileiro_express: [],
      volume_5d: [],
      volume_5d_express: [],
      volume_6d_express: [],
      fox: [],
    };
    for (const p of photos) {
      if (p.model in grouped) grouped[p.model].push(p);
    }
    return grouped;
  }, [photos]);

  const visibleModels = useMemo(
    () =>
      selectedModel === 'all'
        ? LASH_CATALOG_MODELS
        : LASH_CATALOG_MODELS.filter((m) => m.id === selectedModel),
    [selectedModel],
  );

  const activePhoto = lightbox ? lightbox.items[lightbox.index] ?? null : null;

  return (
    <div className="min-h-screen bg-background flex flex-col pb-12">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-2.5 -ml-2 inline-flex items-center gap-1.5 text-sm font-medium rounded-xl transition-colors btn-ghost whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>

          <span className="font-display text-xl sm:text-2xl font-bold text-brand-strong whitespace-nowrap shrink-0">
            MAIS CÍLIOS
          </span>

          <div className="w-16" aria-hidden="true" />
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6 sm:pt-10 space-y-6 sm:space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold text-brand-strong [text-wrap:balance]">
            Catálogo de Cílios
          </h1>
          <p className="text-sm sm:text-base text-text-secondary">
            Confira fotos reais de cada modelo realizado no estúdio. Toque em
            qualquer foto para visualizar ampliada.
          </p>
        </div>

        {/* Filtro dos 6 modelos */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedModel('all')}
            aria-pressed={selectedModel === 'all'}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
              selectedModel === 'all' ? 'choice-selected shadow-xs' : 'choice-idle'
            }`}
          >
            Todos ({photos.length})
          </button>
          {LASH_CATALOG_MODELS.map((model) => {
            const count = photosByModel[model.id].length;
            const active = selectedModel === model.id;
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => setSelectedModel(model.id)}
                aria-pressed={active}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                  active ? 'choice-selected shadow-xs' : 'choice-idle'
                }`}
              >
                {model.label} ({count})
              </button>
            );
          })}
        </div>

        {error && (
          <div className="max-w-xl mx-auto p-4 rounded-2xl bg-error-soft border border-error-border text-center space-y-3">
            <p className="text-sm font-medium text-error">{error}</p>
            <button
              type="button"
              onClick={() => void loadPhotos()}
              className="min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold btn-secondary inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Tentar novamente</span>
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-text-secondary">
            <Loader2 className="w-6 h-6 animate-spin text-brand" />
            <p className="text-sm">Carregando fotos dos modelos...</p>
          </div>
        ) : (
          <div className="space-y-7">
            {visibleModels.map((model) => {
              const items = photosByModel[model.id];
              return (
                <section
                  key={model.id}
                  className="bg-surface border border-border rounded-3xl p-5 sm:p-7 shadow-card space-y-4"
                >
                  <div className="flex items-baseline justify-between gap-3 border-b border-border pb-3">
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-brand-strong">
                      {model.label}
                    </h2>
                    <span className="text-xs sm:text-sm font-medium text-text-secondary tabular-nums whitespace-nowrap">
                      {items.length} {items.length === 1 ? 'foto' : 'fotos'}
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <div className="py-10 px-4 rounded-2xl bg-background border border-dashed border-border text-center space-y-2">
                      <Camera className="w-6 h-6 text-text-secondary/60 mx-auto" />
                      <p className="text-sm text-text-secondary">
                        Em breve fotos reais de {model.label}.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
                      {items.map((photo, index) => (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => setLightbox({ items, index })}
                          aria-label={`Ampliar foto ${index + 1} de ${model.label}`}
                          className="group relative aspect-[4/5] rounded-2xl overflow-hidden border border-border bg-background focus:outline-none focus:ring-2 focus:ring-brand"
                        >
                          <img
                            src={photo.imageUrl}
                            alt={photo.caption || `${model.label} - foto ${index + 1}`}
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/60 via-black/20 to-transparent opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-end justify-between gap-2">
                            <span className="text-xs text-white font-medium truncate">
                              {photo.caption || 'Ver ampliada'}
                            </span>
                            <span className="w-7 h-7 rounded-full bg-white/25 backdrop-blur-xs text-white flex items-center justify-center shrink-0">
                              <ZoomIn className="w-4 h-4" />
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      {lightbox && activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Foto ampliada: ${getLashCatalogModelLabel(activePhoto.model)}`}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex flex-col"
        >
          <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-3 shrink-0 text-white">
            <div className="min-w-0">
              <p className="font-display text-lg sm:text-xl font-semibold truncate">
                {getLashCatalogModelLabel(activePhoto.model)}
              </p>
              <p className="text-xs text-white/75 tabular-nums">
                {lightbox.index + 1} de {lightbox.items.length}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Fechar foto ampliada"
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="flex-1 relative flex items-center justify-center px-4 sm:px-16 pb-6 min-h-0"
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightbox(null);
            }}
          >
            {lightbox.items.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightbox((prev) =>
                    prev
                      ? {
                          ...prev,
                          index:
                            (prev.index - 1 + prev.items.length) %
                            prev.items.length,
                        }
                      : null,
                  )
                }
                aria-label="Foto anterior"
                className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 z-10 min-h-[46px] min-w-[46px] rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/20 flex items-center justify-center"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}
            <figure className="max-w-full max-h-full flex flex-col items-center justify-center gap-3">
              <img
                src={activePhoto.imageUrl}
                alt={
                  activePhoto.caption ||
                  getLashCatalogModelLabel(activePhoto.model)
                }
                className="max-h-[76vh] max-w-[92vw] sm:max-w-[80vw] object-contain rounded-2xl shadow-2xl"
              />
              {activePhoto.caption && (
                <figcaption className="text-sm text-white/90 text-center max-w-xl px-3">
                  {activePhoto.caption}
                </figcaption>
              )}
            </figure>
            {lightbox.items.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightbox((prev) =>
                    prev
                      ? { ...prev, index: (prev.index + 1) % prev.items.length }
                      : null,
                  )
                }
                aria-label="Próxima foto"
                className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 z-10 min-h-[46px] min-w-[46px] rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/20 flex items-center justify-center"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
