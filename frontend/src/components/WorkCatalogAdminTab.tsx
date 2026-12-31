import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  ImagePlus,
  Link2,
  Loader2,
  RefreshCw,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import {
  WORK_CATALOG_CATEGORIES,
  type WorkCatalogCategoryId,
} from '../../../shared/catalog';
import type { WorkCatalogPhoto } from '../../../shared/panelTypes';
import {
  deleteWorkCatalogPhoto,
  fetchWorkCatalogPhotos,
  replaceWorkCatalogPhoto,
  uploadWorkCatalogPhoto,
} from '../lib/api';
import { prepareImageForUpload } from '../lib/imageUpload';
import { WorkCatalogLightbox } from './WorkCatalogLightbox';

export function WorkCatalogAdminTab() {
  const [photos, setPhotos] = useState<WorkCatalogPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    'all' | WorkCatalogCategoryId
  >('all');
  const [uploadingState, setUploadingState] = useState<{
    category: WorkCatalogCategoryId;
    current: number;
    total: number;
  } | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    photos: WorkCatalogPhoto[];
    index: number;
  } | null>(null);

  const uploadInputRefs = useRef<
    Partial<Record<WorkCatalogCategoryId, HTMLInputElement | null>>
  >({});
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const pendingReplaceIdRef = useRef<string | null>(null);

  const publicCatalogUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/catalogo`
      : '/catalogo';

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
          : 'Erro ao carregar as fotos do catálogo.',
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

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(publicCatalogUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setError(
        'Não foi possível copiar o link automaticamente. Selecione e copie o endereço exibido.',
      );
    }
  }

  async function handleUploadFiles(
    category: WorkCatalogCategoryId,
    fileList: FileList | null,
  ) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setError('');
    setFeedback('');
    setUploadingState({ category, current: 0, total: files.length });

    const added: WorkCatalogPhoto[] = [];
    const failures: string[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      setUploadingState({ category, current: i + 1, total: files.length });
      try {
        const prepared = await prepareImageForUpload(file);
        const created = await uploadWorkCatalogPhoto({
          category,
          blob: prepared.blob,
          mimeType: prepared.mimeType,
        });
        added.push(created);
      } catch (err) {
        failures.push(
          err instanceof Error
            ? `${file.name}: ${err.message}`
            : `${file.name}: falha no envio.`,
        );
      }
    }

    if (added.length > 0) {
      setPhotos((prev) => [...prev, ...added]);
      setFeedback(
        added.length === 1
          ? '1 foto adicionada ao catálogo.'
          : `${added.length} fotos adicionadas ao catálogo.`,
      );
    }
    if (failures.length > 0) {
      setError(failures.join(' '));
    }

    setUploadingState(null);
    const input = uploadInputRefs.current[category];
    if (input) input.value = '';
  }

  function triggerReplace(photoId: string) {
    pendingReplaceIdRef.current = photoId;
    if (replaceInputRef.current) {
      replaceInputRef.current.value = '';
      replaceInputRef.current.click();
    }
  }

  async function handleReplaceFileChange(fileList: FileList | null) {
    const targetId = pendingReplaceIdRef.current;
    pendingReplaceIdRef.current = null;
    if (!targetId || !fileList || fileList.length === 0) return;

    const file = fileList[0];
    setError('');
    setFeedback('');
    setReplacingId(targetId);

    try {
      const prepared = await prepareImageForUpload(file);
      const updated = await replaceWorkCatalogPhoto({
        id: targetId,
        blob: prepared.blob,
        mimeType: prepared.mimeType,
      });
      setPhotos((prev) =>
        prev.map((item) => (item.id === targetId ? updated : item)),
      );
      setFeedback('Foto substituída com sucesso.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível substituir a foto.',
      );
    } finally {
      setReplacingId(null);
      if (replaceInputRef.current) {
        replaceInputRef.current.value = '';
      }
    }
  }

  async function handleDelete(photoId: string) {
    setError('');
    setFeedback('');
    setDeletingId(photoId);
    try {
      await deleteWorkCatalogPhoto(photoId);
      setPhotos((prev) => prev.filter((item) => item.id !== photoId));
      setConfirmDeleteId(null);
      setFeedback('Foto excluída do catálogo.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível excluir a foto.',
      );
    } finally {
      setDeletingId(null);
    }
  }

  const isBusyUploading = uploadingState !== null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-brand-strong">
            Catálogo de Trabalhos
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Adicione, substitua ou exclua fotos reais dos seus atendimentos em
            cada categoria. Aceita JPG, PNG ou WebP (múltiplas fotos por vez).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPhotos()}
          disabled={loading}
          className="min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 self-start sm:self-auto btn-secondary"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {/* Link compartilhável do catálogo */}
      <div className="p-3.5 sm:px-4 rounded-2xl bg-brand-soft/70 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-strong">
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span>Link público do Catálogo de Trabalhos</span>
          </span>
          <p className="text-xs text-text-primary font-mono truncate select-all">
            {publicCatalogUrl}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCopyLink()}
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 btn-secondary"
        >
          {copiedLink ? (
            <>
              <Check className="w-3.5 h-3.5 text-success" />
              <span>Link copiado</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar link</span>
            </>
          )}
        </button>
      </div>

      {/* Filtro rápido por categoria */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          aria-pressed={selectedCategory === 'all'}
          className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
            selectedCategory === 'all' ? 'choice-selected' : 'choice-idle'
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
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
                active ? 'choice-selected' : 'choice-idle'
              }`}
            >
              {category.label} ({count})
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-error-soft border border-error-border text-sm font-medium text-error">
          {error}
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-xl bg-success-soft border border-success-border text-sm font-medium text-success">
          {feedback}
        </div>
      )}

      {/* Hidden input used for single-photo replacement */}
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void handleReplaceFileChange(e.target.files)}
      />

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-2 text-text-secondary">
          <Loader2 className="w-6 h-6 animate-spin text-brand" />
          <p className="text-sm">Carregando catálogo...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleCategories.map((category) => {
            const items = photosByCategory[category.id];
            const isUploadingThis = uploadingState?.category === category.id;

            return (
              <section
                key={category.id}
                className="bg-surface border border-border rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-brand-strong">
                      {category.label}
                    </h2>
                    <p className="text-xs text-text-secondary tabular-nums">
                      {items.length} {items.length === 1 ? 'foto cadastrada' : 'fotos cadastradas'}
                    </p>
                  </div>

                  <div>
                    <input
                      ref={(el) => {
                        uploadInputRefs.current[category.id] = el;
                      }}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        void handleUploadFiles(category.id, e.target.files)
                      }
                    />
                    <button
                      type="button"
                      disabled={isBusyUploading}
                      onClick={() => uploadInputRefs.current[category.id]?.click()}
                      className="min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold btn-primary inline-flex items-center justify-center gap-2 disabled:opacity-60 w-full sm:w-auto"
                    >
                      {isUploadingThis ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>
                            Enviando {uploadingState.current} de{' '}
                            {uploadingState.total}...
                          </span>
                        </>
                      ) : (
                        <>
                          <ImagePlus className="w-4 h-4" />
                          <span>Adicionar fotos</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {items.length === 0 ? (
                  <div className="py-8 px-4 rounded-xl bg-background border border-dashed border-border text-center space-y-1.5">
                    <Camera className="w-6 h-6 text-text-secondary/60 mx-auto" />
                    <p className="text-sm font-medium text-text-secondary">
                      Nenhuma foto enviada para {category.label} ainda.
                    </p>
                    <p className="text-xs text-text-secondary">
                      Use o botão &ldquo;Adicionar fotos&rdquo; para subir fotos reais dos seus atendimentos.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
                    {items.map((photo, index) => {
                      const isReplacing = replacingId === photo.id;
                      const isDeleting = deletingId === photo.id;
                      const confirming = confirmDeleteId === photo.id;

                      return (
                        <div
                          key={photo.id}
                          className="rounded-2xl border border-border bg-background overflow-hidden flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxState({ photos: items, index })
                            }
                            aria-label={`Ampliar foto ${index + 1} de ${category.label}`}
                            className="group relative aspect-[4/5] w-full overflow-hidden bg-surface"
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
                            <span className="absolute right-2 bottom-2 w-7 h-7 rounded-full bg-black/55 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <ZoomIn className="w-4 h-4" />
                            </span>
                            {isReplacing && (
                              <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white text-xs font-semibold gap-1.5">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Substituindo...</span>
                              </div>
                            )}
                          </button>

                          <div className="p-2 flex flex-col gap-1.5 bg-surface border-t border-border">
                            {confirming ? (
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => void handleDelete(photo.id)}
                                  className="min-h-[36px] px-2 py-1 rounded-lg text-xs font-semibold btn-danger disabled:opacity-60"
                                >
                                  {isDeleting ? 'Excluindo...' : 'Confirmar'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-[36px] px-2 py-1 rounded-lg text-xs font-semibold btn-secondary"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  disabled={isReplacing || isDeleting}
                                  onClick={() => triggerReplace(photo.id)}
                                  className="min-h-[36px] px-2 py-1 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 btn-secondary disabled:opacity-60"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                                  <span>Substituir</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isReplacing || isDeleting}
                                  onClick={() => setConfirmDeleteId(photo.id)}
                                  className="min-h-[36px] px-2 py-1 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 btn-danger disabled:opacity-60"
                                >
                                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Excluir</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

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
