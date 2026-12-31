import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Camera, Loader2, RefreshCw, ZoomIn } from 'lucide-react';
import {
  WORK_CATALOG_CATEGORIES,
  type WorkCatalogCategoryId,
} from '../../../shared/catalog';
import type { WorkCatalogPhoto } from '../../../shared/panelTypes';
import { fetchWorkCatalogPhotos } from '../lib/api';
import { WorkCatalogLightbox } from './WorkCatalogLightbox';

interface WorkCatalogGalleryProps {
  onBack: () => void;
}

export function WorkCatalogGallery({ onBack }: WorkCatalogGalleryProps) {
  const [photos, setPhotos] = useState<WorkCatalogPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    'all' | WorkCatalogCategoryId
  >('all');
  const [lightboxState, setLightboxState] = useState<{
    photos: WorkCatalogPhoto[];
    index: number;
  } | null>(null);

  const loadPhotos = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchWorkCatalogPhotos();
      setPhotos(data.photos);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar o catálogo no momento.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  const photosByCategory = useMemo(() => {
    const grouped: Record<WorkCatalogCategoryId, WorkCatalogPhoto[]> = {
      volume_brasileiro: [],
      volume_5d: [],
      fox_express: [],
      '5d_express': [],
      '6d_express': [],
    };
    for (const photo of photos) {
      if (photo.category in grouped) {
        grouped[photo.category].push(photo);
      }
    }
    return grouped;
  }, [photos]);

  const visibleCategories = useMemo(
    () =>
      selectedCategory === 'all'
        ? WORK_CATALOG_CATEGORIES
        : WORK_CATALOG_CATEGORIES.filter((cat) => cat.id === selectedCategory),
    [selectedCategory],
  );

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
            Catálogo de Trabalhos
          </h1>
          <p className="text-sm sm:text-base text-text-secondary">
            Fotos reais dos atendimentos realizados no estúdio. Toque em qualquer
            imagem para ampliar e conferir cada detalhe.
          </p>
        </div>

        {/* Filtro por categoria */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            aria-pressed={selectedCategory === 'all'}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
              selectedCategory === 'all'
                ? 'choice-selected shadow-xs'
                : 'choice-idle'
            }`}
          >
            Todas ({photos.length})
          </button>
          {WORK_CATALOG_CATEGORIES.map((category) => {
            const count = photosByCategory[category.id].length;
            const active = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setSelectedCategory(category.id)}
                aria-pressed={active}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                  active ? 'choice-selected shadow-xs' : 'choice-idle'
                }`}
              >
                {category.label} ({count})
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
            <p className="text-sm">Carregando fotos reais do catálogo...</p>
          </div>
        ) : (
          <div className="space-y-8">
            {visibleCategories.map((category) => {
              const items = photosByCategory[category.id];
              return (
                <section
                  key={category.id}
                  aria-labelledby={`catalog-cat-${category.id}`}
                  className="bg-surface border border-border rounded-3xl p-5 sm:p-7 shadow-card space-y-4"
                >
                  <div className="flex items-baseline justify-between gap-3 border-b border-border pb-3">
                    <h2
                      id={`catalog-cat-${category.id}`}
                      className="font-display text-2xl sm:text-3xl font-semibold text-brand-strong"
                    >
                      {category.label}
                    </h2>
                    <span className="text-xs sm:text-sm font-medium text-text-secondary tabular-nums whitespace-nowrap">
                      {items.length} {items.length === 1 ? 'foto' : 'fotos'}
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <div className="py-10 px-4 rounded-2xl bg-background border border-dashed border-border text-center space-y-2">
                      <Camera className="w-6 h-6 text-text-secondary/60 mx-auto" />
                      <p className="text-sm text-text-secondary">
                        Em breve fotos reais desta categoria.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
                      {items.map((photo, index) => (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() =>
                            setLightboxState({ photos: items, index })
                          }
                          aria-label={`Ampliar foto ${index + 1} de ${category.label}`}
                          className="group relative aspect-[4/5] rounded-2xl overflow-hidden border border-border bg-background focus:outline-none focus:ring-2 focus:ring-brand"
                        >
                          <img
                            src={photo.imageUrl}
                            alt={
                              photo.caption ||
                              `${category.label} - foto ${index + 1}`
                            }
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

      <WorkCatalogLightbox
        photos={lightboxState?.photos ?? []}
        activeIndex={lightboxState?.index ?? null}
        onClose={() => setLightboxState(null)}
        onNavigate={(nextIndex) =>
          setLightboxState((prev) =>
            prev ? { ...prev, index: nextIndex } : null,
          )
        }
      />
    </div>
  );
}
