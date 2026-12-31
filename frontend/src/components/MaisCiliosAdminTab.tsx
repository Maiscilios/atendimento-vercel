import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  Copy,
  ImagePlus,
  Images,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  LASH_CATALOG_MODELS,
  PROCEDURE_TOPICS,
  formatBRL,
  parseCurrencyInput,
  type LashCatalogModelId,
  type ProcedureTopicId,
} from '../../../shared/catalog';
import type {
  LashCatalogPhoto,
  ProcedureGuide,
  ProcedureVideo,
  StudioCombo,
} from '../../../shared/panelTypes';
import {
  addProcedureVideoLink,
  createStudioCombo,
  deleteLashCatalogPhoto,
  deleteProcedureVideo,
  deleteStudioCombo,
  deleteStudioComboImage,
  fetchAdminCombos,
  fetchLashCatalogPhotos,
  fetchProcedureGuides,
  replaceLashCatalogPhoto,
  replaceProcedureVideo,
  saveProcedureGuide,
  updateLashCatalogPhoto,
  updateProcedureVideo,
  updateStudioCombo,
  uploadLashCatalogPhoto,
  uploadProcedureVideo,
  uploadStudioComboImage,
} from '../lib/api';
import { prepareImageForUpload } from '../lib/imageUpload';
import { validateVideoFileForUpload } from '../lib/mediaUpload';

type AdminSubTab = 'lashes' | 'procedures' | 'combos';

export function MaisCiliosAdminTab() {
  const [subTab, setSubTab] = useState<AdminSubTab>('lashes');
  const [copiedLink, setCopiedLink] = useState(false);

  const pageUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/mais-cilios`
      : '/mais-cilios';

  async function handleCopyPageLink() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback: user can select text directly
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-bold text-brand-strong">
          Página MAIS CÍLIOS
        </h1>
        <p className="text-sm text-text-secondary">
          Gerencie as fotos reais do Catálogo de Cílios, os textos e vídeos de
          Conheça o Procedimento e os seus Combos.
        </p>
      </div>

      {/* Link direto da segunda página */}
      <div className="p-3.5 sm:px-4 rounded-2xl bg-brand-soft/70 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0 space-y-0.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-strong">
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span>Link direto da página MAIS CÍLIOS</span>
          </span>
          <p className="text-xs text-text-primary font-mono truncate select-all">
            {pageUrl}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCopyPageLink()}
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

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'lashes', label: 'Catálogo de Cílios', icon: Images },
            { id: 'procedures', label: 'Conheça o Procedimento', icon: BookOpen },
            { id: 'combos', label: 'Combos', icon: Sparkles },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              aria-pressed={active}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors border ${
                active ? 'choice-selected shadow-xs' : 'choice-idle'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'lashes' && <LashCatalogAdminSection />}
      {subTab === 'procedures' && <ProceduresAdminSection />}
      {subTab === 'combos' && <CombosAdminSection />}
    </div>
  );
}

// ============================================================================
// 1. ADMIN — CATÁLOGO DE CÍLIOS (6 MODELOS)
// ============================================================================

function LashCatalogAdminSection() {
  const [photos, setPhotos] = useState<LashCatalogPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [filterModel, setFilterModel] = useState<'all' | LashCatalogModelId>('all');
  const [uploading, setUploading] = useState<{
    model: LashCatalogModelId;
    current: number;
    total: number;
  } | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [editingCaption, setEditingCaption] = useState('');
  const [savingCaption, setSavingCaption] = useState(false);

  const uploadRefs = useRef<
    Partial<Record<LashCatalogModelId, HTMLInputElement | null>>
  >({});
  const replaceRef = useRef<HTMLInputElement | null>(null);
  const pendingReplaceIdRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchLashCatalogPhotos();
      setPhotos(data.photos);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar fotos dos cílios.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const byModel = useMemo(() => {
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
      filterModel === 'all'
        ? LASH_CATALOG_MODELS
        : LASH_CATALOG_MODELS.filter((m) => m.id === filterModel),
    [filterModel],
  );

  async function handleUpload(
    model: LashCatalogModelId,
    files: FileList | null,
  ) {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    setError('');
    setFeedback('');
    setUploading({ model, current: 0, total: list.length });
    const created: LashCatalogPhoto[] = [];
    const errors: string[] = [];

    for (let i = 0; i < list.length; i += 1) {
      setUploading({ model, current: i + 1, total: list.length });
      try {
        const prepared = await prepareImageForUpload(list[i]);
        const photo = await uploadLashCatalogPhoto({
          model,
          blob: prepared.blob,
          mimeType: prepared.mimeType,
        });
        created.push(photo);
      } catch (err) {
        errors.push(
          `${list[i].name}: ${err instanceof Error ? err.message : 'erro no envio'}`,
        );
      }
    }

    if (created.length > 0) {
      setPhotos((prev) => [...prev, ...created]);
      setFeedback(
        created.length === 1
          ? '1 foto adicionada.'
          : `${created.length} fotos adicionadas.`,
      );
    }
    if (errors.length > 0) setError(errors.join(' '));
    setUploading(null);
    const input = uploadRefs.current[model];
    if (input) input.value = '';
  }

  async function handleReplace(files: FileList | null) {
    const id = pendingReplaceIdRef.current;
    pendingReplaceIdRef.current = null;
    if (!id || !files || files.length === 0) return;
    setReplacingId(id);
    setError('');
    setFeedback('');
    try {
      const prepared = await prepareImageForUpload(files[0]);
      const updated = await replaceLashCatalogPhoto({
        id,
        blob: prepared.blob,
        mimeType: prepared.mimeType,
      });
      setPhotos((prev) => prev.map((p) => (p.id === id ? updated : p)));
      setFeedback('Foto substituída com sucesso.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível substituir a foto.',
      );
    } finally {
      setReplacingId(null);
      if (replaceRef.current) replaceRef.current.value = '';
    }
  }

  async function handleSaveCaption(id: string) {
    setSavingCaption(true);
    setError('');
    try {
      const updated = await updateLashCatalogPhoto(id, {
        caption: editingCaption,
      });
      setPhotos((prev) => prev.map((p) => (p.id === id ? updated : p)));
      setEditingPhotoId(null);
      setFeedback('Legenda salva.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao salvar legenda.',
      );
    } finally {
      setSavingCaption(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    setError('');
    setFeedback('');
    try {
      await deleteLashCatalogPhoto(id);
      setPhotos((prev) => prev.filter((p) => p.id !== id));
      setConfirmDeleteId(null);
      setFeedback('Foto excluída.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível excluir a foto.',
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilterModel('all')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
            filterModel === 'all' ? 'choice-selected' : 'choice-idle'
          }`}
        >
          Todos ({photos.length})
        </button>
        {LASH_CATALOG_MODELS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setFilterModel(m.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
              filterModel === m.id ? 'choice-selected' : 'choice-idle'
            }`}
          >
            {m.label} ({byModel[m.id].length})
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-error-soft border border-error-border text-sm text-error">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-success-soft border border-success-border text-sm text-success">
          {feedback}
        </div>
      )}

      <input
        ref={replaceRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void handleReplace(e.target.files)}
      />

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-text-secondary">
          <Loader2 className="w-5 h-5 animate-spin text-brand" />
          <span>Carregando modelos...</span>
        </div>
      ) : (
        <div className="space-y-5">
          {visibleModels.map((model) => {
            const items = byModel[model.id];
            const isUploadingThis = uploading?.model === model.id;
            return (
              <section
                key={model.id}
                className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-brand-strong">
                      {model.label}
                    </h2>
                    <p className="text-xs text-text-secondary tabular-nums">
                      {items.length} {items.length === 1 ? 'foto' : 'fotos'}
                    </p>
                  </div>
                  <div>
                    <input
                      ref={(el) => {
                        uploadRefs.current[model.id] = el;
                      }}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        void handleUpload(model.id, e.target.files)
                      }
                    />
                    <button
                      type="button"
                      disabled={uploading !== null}
                      onClick={() => uploadRefs.current[model.id]?.click()}
                      className="min-h-[40px] px-4 py-2 rounded-xl text-sm font-semibold btn-primary inline-flex items-center justify-center gap-2 disabled:opacity-60 w-full sm:w-auto"
                    >
                      {isUploadingThis ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>
                            Enviando {uploading.current}/{uploading.total}...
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
                  <div className="py-7 px-4 rounded-xl bg-background border border-dashed border-border text-center text-sm text-text-secondary">
                    <Camera className="w-5 h-5 mx-auto mb-1.5 opacity-60" />
                    Nenhuma foto cadastrada em {model.label}.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {items.map((photo) => {
                      const isEditing = editingPhotoId === photo.id;
                      const isConfirming = confirmDeleteId === photo.id;
                      const isBusy =
                        replacingId === photo.id || deletingId === photo.id;

                      return (
                        <div
                          key={photo.id}
                          className="rounded-xl border border-border bg-background overflow-hidden flex flex-col"
                        >
                          <div className="relative aspect-[4/5] bg-surface">
                            <img
                              src={photo.imageUrl}
                              alt={photo.caption || model.label}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                            {replacingId === photo.id && (
                              <div className="absolute inset-0 bg-black/55 text-white flex items-center justify-center text-xs font-semibold gap-1.5">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Substituindo...</span>
                              </div>
                            )}
                          </div>

                          <div className="p-2 bg-surface border-t border-border space-y-1.5">
                            {isEditing ? (
                              <div className="space-y-1.5">
                                <input
                                  type="text"
                                  value={editingCaption}
                                  onChange={(e) =>
                                    setEditingCaption(e.target.value)
                                  }
                                  placeholder="Legenda opcional"
                                  className="w-full px-2.5 py-1.5 text-xs border rounded-lg field-control"
                                />
                                <div className="grid grid-cols-2 gap-1">
                                  <button
                                    type="button"
                                    disabled={savingCaption}
                                    onClick={() =>
                                      void handleSaveCaption(photo.id)
                                    }
                                    className="min-h-[32px] rounded-lg text-xs font-semibold btn-primary"
                                  >
                                    Salvar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingPhotoId(null)}
                                    className="min-h-[32px] rounded-lg text-xs font-semibold btn-secondary"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              </div>
                            ) : isConfirming ? (
                              <div className="grid grid-cols-2 gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDelete(photo.id)}
                                  className="min-h-[34px] rounded-lg text-xs font-semibold btn-danger"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-[34px] rounded-lg text-xs font-semibold btn-secondary"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <>
                                {photo.caption && (
                                  <p className="text-[11px] text-text-secondary truncate px-0.5">
                                    {photo.caption}
                                  </p>
                                )}
                                <div className="grid grid-cols-3 gap-1">
                                  <button
                                    type="button"
                                    title="Editar legenda"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setEditingPhotoId(photo.id);
                                      setEditingCaption(photo.caption);
                                    }}
                                    className="min-h-[34px] rounded-lg text-xs font-semibold btn-secondary flex items-center justify-center"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Substituir foto"
                                    disabled={isBusy}
                                    onClick={() => {
                                      pendingReplaceIdRef.current = photo.id;
                                      replaceRef.current?.click();
                                    }}
                                    className="min-h-[34px] rounded-lg text-xs font-semibold btn-secondary flex items-center justify-center"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Excluir foto"
                                    disabled={isBusy}
                                    onClick={() => setConfirmDeleteId(photo.id)}
                                    className="min-h-[34px] rounded-lg text-xs font-semibold btn-danger flex items-center justify-center"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </>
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
    </div>
  );
}

// ============================================================================
// 2. ADMIN — CONHEÇA O PROCEDIMENTO (TEXTOS E VÍDEOS)
// ============================================================================

function ProceduresAdminSection() {
  const [guides, setGuides] = useState<ProcedureGuide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [activeTopic, setActiveTopic] = useState<ProcedureTopicId>('aplicacao');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [savingGuide, setSavingGuide] = useState(false);

  const [newVideoTitle, setNewVideoTitle] = useState('');
  const [newVideoLink, setNewVideoLink] = useState('');
  const [busyVideo, setBusyVideo] = useState(false);
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [editVideoTitle, setEditVideoTitle] = useState('');
  const [editVideoUrl, setEditVideoUrl] = useState('');
  const [confirmDeleteVideoId, setConfirmDeleteVideoId] = useState<string | null>(
    null,
  );

  const uploadVideoRef = useRef<HTMLInputElement | null>(null);
  const replaceVideoRef = useRef<HTMLInputElement | null>(null);
  const pendingReplaceVideoIdRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchProcedureGuides();
      setGuides(data.guides);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar os conteúdos do procedimento.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const currentGuide = guides.find((g) => g.id === activeTopic) ?? null;

  useEffect(() => {
    if (currentGuide) {
      setDraftTitle(currentGuide.title);
      setDraftBody(currentGuide.bodyText);
    }
  }, [currentGuide]);

  async function handleSaveGuide() {
    if (!draftTitle.trim()) {
      setError('Informe um título para este conteúdo.');
      return;
    }
    setSavingGuide(true);
    setError('');
    setFeedback('');
    try {
      const updated = await saveProcedureGuide(activeTopic, {
        title: draftTitle,
        bodyText: draftBody,
      });
      setGuides((prev) =>
        prev.map((g) => (g.id === updated.id ? updated : g)),
      );
      setFeedback('Explicação salva com sucesso.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao salvar a explicação.',
      );
    } finally {
      setSavingGuide(false);
    }
  }

  async function handleAddVideoUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusyVideo(true);
    setError('');
    setFeedback('');
    try {
      const validated = validateVideoFileForUpload(files[0]);
      const created = await uploadProcedureVideo({
        topicId: activeTopic,
        file: validated.file,
        mimeType: validated.mimeType,
        title: newVideoTitle,
      });
      setGuides((prev) =>
        prev.map((g) =>
          g.id === activeTopic
            ? { ...g, videos: [...g.videos, created] }
            : g,
        ),
      );
      setNewVideoTitle('');
      setFeedback('Vídeo enviado com sucesso.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao enviar o vídeo.',
      );
    } finally {
      setBusyVideo(false);
      if (uploadVideoRef.current) uploadVideoRef.current.value = '';
    }
  }

  async function handleAddVideoLink() {
    if (!newVideoLink.trim()) {
      setError('Cole um link de vídeo válido (ex: YouTube ou link direto).');
      return;
    }
    setBusyVideo(true);
    setError('');
    setFeedback('');
    try {
      const created = await addProcedureVideoLink({
        topicId: activeTopic,
        title: newVideoTitle,
        externalUrl: newVideoLink.trim(),
      });
      setGuides((prev) =>
        prev.map((g) =>
          g.id === activeTopic
            ? { ...g, videos: [...g.videos, created] }
            : g,
        ),
      );
      setNewVideoTitle('');
      setNewVideoLink('');
      setFeedback('Link de vídeo adicionado.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao adicionar link de vídeo.',
      );
    } finally {
      setBusyVideo(false);
    }
  }

  async function handleReplaceVideoFile(files: FileList | null) {
    const id = pendingReplaceVideoIdRef.current;
    pendingReplaceVideoIdRef.current = null;
    if (!id || !files || files.length === 0) return;
    setBusyVideo(true);
    setError('');
    setFeedback('');
    try {
      const validated = validateVideoFileForUpload(files[0]);
      const updated = await replaceProcedureVideo({
        id,
        file: validated.file,
        mimeType: validated.mimeType,
      });
      setGuides((prev) =>
        prev.map((g) =>
          g.id === updated.topicId
            ? {
                ...g,
                videos: g.videos.map((v) => (v.id === id ? updated : v)),
              }
            : g,
        ),
      );
      setFeedback('Vídeo substituído com sucesso.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao substituir o vídeo.',
      );
    } finally {
      setBusyVideo(false);
      if (replaceVideoRef.current) replaceVideoRef.current.value = '';
    }
  }

  async function handleSaveVideoEdit(video: ProcedureVideo) {
    setBusyVideo(true);
    setError('');
    setFeedback('');
    try {
      const updated = await updateProcedureVideo(video.id, {
        title: editVideoTitle,
        externalUrl:
          video.sourceType === 'external_url' && editVideoUrl.trim()
            ? editVideoUrl.trim()
            : undefined,
      });
      setGuides((prev) =>
        prev.map((g) =>
          g.id === updated.topicId
            ? {
                ...g,
                videos: g.videos.map((v) => (v.id === video.id ? updated : v)),
              }
            : g,
        ),
      );
      setEditingVideoId(null);
      setFeedback('Vídeo atualizado.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao atualizar vídeo.',
      );
    } finally {
      setBusyVideo(false);
    }
  }

  async function handleDeleteVideo(id: string) {
    setBusyVideo(true);
    setError('');
    setFeedback('');
    try {
      await deleteProcedureVideo(id);
      setGuides((prev) =>
        prev.map((g) => ({
          ...g,
          videos: g.videos.filter((v) => v.id !== id),
        })),
      );
      setConfirmDeleteVideoId(null);
      setFeedback('Vídeo excluído.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao excluir vídeo.',
      );
    } finally {
      setBusyVideo(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {PROCEDURE_TOPICS.map((topic) => (
          <button
            key={topic.id}
            type="button"
            onClick={() => {
              setActiveTopic(topic.id);
              setError('');
              setFeedback('');
              setEditingVideoId(null);
            }}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border text-left ${
              activeTopic === topic.id ? 'choice-selected' : 'choice-idle'
            }`}
          >
            {topic.id === 'aplicacao'
              ? 'Como é feita a aplicação?'
              : topic.id === 'cuidados'
                ? 'Cuidados em casa'
                : 'Manutenção (15 a 20 dias)'}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-error-soft border border-error-border text-sm text-error">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-success-soft border border-success-border text-sm text-success">
          {feedback}
        </div>
      )}

      <input
        ref={replaceVideoRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        className="hidden"
        onChange={(e) => void handleReplaceVideoFile(e.target.files)}
      />

      {loading || !currentGuide ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-text-secondary">
          <Loader2 className="w-5 h-5 animate-spin text-brand" />
          <span>Carregando conteúdo...</span>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Texto explicativo */}
          <div className="bg-surface border border-border rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-brand-strong">
              Texto explicativo
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">
                  Título
                </label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border rounded-xl field-control text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">
                  Explicação
                </label>
                <textarea
                  rows={6}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  placeholder="Escreva a explicação detalhada para suas clientes..."
                  className="w-full px-3.5 py-2.5 border rounded-xl field-control text-sm leading-relaxed"
                />
              </div>
              <button
                type="button"
                disabled={savingGuide}
                onClick={() => void handleSaveGuide()}
                className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold btn-primary inline-flex items-center gap-2 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{savingGuide ? 'Salvando...' : 'Salvar explicação'}</span>
              </button>
            </div>
          </div>

          {/* Vídeos */}
          <div className="bg-surface border border-border rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-brand-strong flex items-center gap-2">
              <Video className="w-5 h-5 text-brand" />
              <span>Vídeos ({currentGuide.videos.length})</span>
            </h2>

            <div className="p-4 rounded-xl bg-background border border-border space-y-3">
              <p className="text-xs font-semibold text-brand-strong">
                Adicionar novo vídeo
              </p>
              <input
                type="text"
                value={newVideoTitle}
                onChange={(e) => setNewVideoTitle(e.target.value)}
                placeholder="Título do vídeo (opcional)"
                className="w-full min-h-[42px] px-3 py-2 border rounded-xl field-control text-sm"
              />
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={newVideoLink}
                  onChange={(e) => setNewVideoLink(e.target.value)}
                  placeholder="Cole um link do YouTube ou vídeo (https://...)"
                  className="flex-1 min-h-[42px] px-3 py-2 border rounded-xl field-control text-sm"
                />
                <button
                  type="button"
                  disabled={busyVideo}
                  onClick={() => void handleAddVideoLink()}
                  className="min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold btn-secondary inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  <span>Adicionar link</span>
                </button>
              </div>
              <div className="pt-1 border-t border-border/70 flex flex-wrap items-center gap-2">
                <input
                  ref={uploadVideoRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                  className="hidden"
                  onChange={(e) => void handleAddVideoUpload(e.target.files)}
                />
                <button
                  type="button"
                  disabled={busyVideo}
                  onClick={() => uploadVideoRef.current?.click()}
                  className="min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold btn-primary inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {busyVideo ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>Enviar arquivo de vídeo (MP4/WebM/MOV até 25 MB)</span>
                </button>
              </div>
            </div>

            {currentGuide.videos.length === 0 ? (
              <p className="text-sm text-text-secondary py-4 text-center">
                Nenhum vídeo adicionado neste conteúdo ainda.
              </p>
            ) : (
              <div className="space-y-3">
                {currentGuide.videos.map((video) => {
                  const isEditing = editingVideoId === video.id;
                  const confirming = confirmDeleteVideoId === video.id;
                  return (
                    <div
                      key={video.id}
                      className="p-4 rounded-xl bg-background border border-border space-y-3"
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <input
                            type="text"
                            value={editVideoTitle}
                            onChange={(e) => setEditVideoTitle(e.target.value)}
                            placeholder="Título do vídeo"
                            className="w-full min-h-[40px] px-3 py-1.5 border rounded-xl field-control text-sm"
                          />
                          {video.sourceType === 'external_url' && (
                            <input
                              type="url"
                              value={editVideoUrl}
                              onChange={(e) => setEditVideoUrl(e.target.value)}
                              placeholder="https://..."
                              className="w-full min-h-[40px] px-3 py-1.5 border rounded-xl field-control text-sm"
                            />
                          )}
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busyVideo}
                              onClick={() => void handleSaveVideoEdit(video)}
                              className="min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold btn-primary"
                            >
                              Salvar alterações
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingVideoId(null)}
                              className="min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold btn-secondary"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-text-primary truncate">
                              {video.title ||
                                (video.sourceType === 'upload'
                                  ? 'Vídeo enviado'
                                  : 'Link de vídeo')}
                            </p>
                            <p className="text-xs text-text-secondary truncate">
                              {video.sourceType === 'upload'
                                ? `Arquivo enviado (${(video.fileSize / (1024 * 1024)).toFixed(1)} MB)`
                                : video.externalUrl}
                            </p>
                          </div>

                          {confirming ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={busyVideo}
                                onClick={() => void handleDeleteVideo(video.id)}
                                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold btn-danger"
                              >
                                Confirmar exclusão
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteVideoId(null)}
                                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold btn-secondary"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={busyVideo}
                                onClick={() => {
                                  setEditingVideoId(video.id);
                                  setEditVideoTitle(video.title);
                                  setEditVideoUrl(video.externalUrl ?? '');
                                }}
                                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold btn-secondary inline-flex items-center gap-1"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyVideo}
                                onClick={() => {
                                  pendingReplaceVideoIdRef.current = video.id;
                                  replaceVideoRef.current?.click();
                                }}
                                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold btn-secondary inline-flex items-center gap-1"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Substituir</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyVideo}
                                onClick={() => setConfirmDeleteVideoId(video.id)}
                                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold btn-danger inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Excluir</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. ADMIN — COMBOS
// ============================================================================

function CombosAdminSection() {
  const [combos, setCombos] = useState<StudioCombo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageComboIdRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminCombos();
      setCombos(data.combos);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar os combos.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateCombo() {
    const parsedPrice = parseCurrencyInput(newPrice);
    if (!newTitle.trim()) {
      setError('Informe o nome do combo.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Informe um preço válido para o combo.');
      return;
    }
    setCreating(true);
    setError('');
    setFeedback('');
    try {
      const created = await createStudioCombo({
        title: newTitle.trim(),
        description: newDescription.trim(),
        price: parsedPrice,
        active: true,
      });
      setCombos((prev) => [...prev, created]);
      setNewTitle('');
      setNewDescription('');
      setNewPrice('');
      setFeedback('Combo cadastrado! Você já pode adicionar uma foto abaixo.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao cadastrar combo.',
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveEdit(id: string) {
    const parsedPrice = parseCurrencyInput(editPrice);
    if (!editTitle.trim()) {
      setError('O nome do combo não pode ficar vazio.');
      return;
    }
    setSavingId(id);
    setError('');
    setFeedback('');
    try {
      const updated = await updateStudioCombo(id, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        price: parsedPrice,
        active: editActive,
      });
      setCombos((prev) => prev.map((c) => (c.id === id ? updated : c)));
      setEditingId(null);
      setFeedback('Combo atualizado.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao atualizar combo.',
      );
    } finally {
      setSavingId(null);
    }
  }

  async function handleComboImageUpload(files: FileList | null) {
    const id = pendingImageComboIdRef.current;
    pendingImageComboIdRef.current = null;
    if (!id || !files || files.length === 0) return;
    setSavingId(id);
    setError('');
    setFeedback('');
    try {
      const prepared = await prepareImageForUpload(files[0]);
      const updated = await uploadStudioComboImage({
        id,
        blob: prepared.blob,
        mimeType: prepared.mimeType,
      });
      setCombos((prev) => prev.map((c) => (c.id === id ? updated : c)));
      setFeedback('Foto do combo atualizada.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao enviar foto do combo.',
      );
    } finally {
      setSavingId(null);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  }

  async function handleRemoveComboImage(id: string) {
    setSavingId(id);
    setError('');
    try {
      const updated = await deleteStudioComboImage(id);
      setCombos((prev) => prev.map((c) => (c.id === id ? updated : c)));
      setFeedback('Foto removida do combo.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao remover foto.',
      );
    } finally {
      setSavingId(null);
    }
  }

  async function handleDeleteCombo(id: string) {
    setSavingId(id);
    setError('');
    try {
      await deleteStudioCombo(id);
      setCombos((prev) => prev.filter((c) => c.id !== id));
      setConfirmDeleteId(null);
      setFeedback('Combo excluído.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao excluir combo.',
      );
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl bg-error-soft border border-error-border text-sm text-error">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-success-soft border border-success-border text-sm text-success">
          {feedback}
        </div>
      )}

      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void handleComboImageUpload(e.target.files)}
      />

      {/* Novo combo */}
      <div className="bg-surface border border-border rounded-2xl p-5 space-y-4">
        <h2 className="font-display text-2xl font-semibold text-brand-strong">
          Cadastrar novo combo
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Nome do combo"
            className="sm:col-span-2 min-h-[44px] px-3.5 py-2 border rounded-xl field-control text-sm"
          />
          <input
            type="text"
            inputMode="decimal"
            value={newPrice}
            onChange={(e) =>
              setNewPrice(e.target.value.replace(/[^\d.,]/g, ''))
            }
            placeholder="Preço (R$)"
            className="min-h-[44px] px-3.5 py-2 border rounded-xl field-control text-sm font-semibold tabular-nums"
          />
        </div>
        <textarea
          rows={3}
          value={newDescription}
          onChange={(e) => setNewDescription(e.target.value)}
          placeholder="Descrição do que está incluso no combo..."
          className="w-full px-3.5 py-2.5 border rounded-xl field-control text-sm"
        />
        <button
          type="button"
          disabled={creating}
          onClick={() => void handleCreateCombo()}
          className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold btn-primary inline-flex items-center gap-2 disabled:opacity-60"
        >
          <Plus className="w-4 h-4" />
          <span>{creating ? 'Cadastrando...' : 'Cadastrar combo'}</span>
        </button>
      </div>

      {/* Lista de combos */}
      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-sm text-text-secondary">
          <Loader2 className="w-5 h-5 animate-spin text-brand" />
          <span>Carregando combos...</span>
        </div>
      ) : combos.length === 0 ? (
        <div className="bg-surface border border-dashed border-border rounded-2xl p-8 text-center text-sm text-text-secondary">
          Nenhum combo cadastrado ainda. Use o formulário acima quando quiser
          montar seus combos.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {combos.map((combo) => {
            const isEditing = editingId === combo.id;
            const confirming = confirmDeleteId === combo.id;
            const busy = savingId === combo.id;

            return (
              <div
                key={combo.id}
                className="bg-surface border border-border rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/10] bg-brand-soft flex items-center justify-center">
                  {combo.imageUrl ? (
                    <img
                      src={combo.imageUrl}
                      alt={combo.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Sparkles className="w-8 h-8 text-brand/60" />
                  )}
                  <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        pendingImageComboIdRef.current = combo.id;
                        imageInputRef.current?.click();
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg bg-surface/95 border border-border text-xs font-semibold text-text-primary inline-flex items-center gap-1 shadow-xs"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{combo.hasImage ? 'Substituir foto' : 'Adicionar foto'}</span>
                    </button>
                    {combo.hasImage && (
                      <button
                        type="button"
                        disabled={busy}
                        title="Remover foto"
                        onClick={() => void handleRemoveComboImage(combo.id)}
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-surface/95 border border-border text-error flex items-center justify-center shadow-xs"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-1.5 border rounded-xl field-control text-sm font-semibold"
                      />
                      <textarea
                        rows={3}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="w-full px-3 py-2 border rounded-xl field-control text-sm"
                      />
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={editPrice}
                          onChange={(e) =>
                            setEditPrice(e.target.value.replace(/[^\d.,]/g, ''))
                          }
                          className="w-36 min-h-[40px] px-3 py-1.5 border rounded-xl field-control text-sm font-semibold tabular-nums"
                        />
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-text-secondary">
                          <input
                            type="checkbox"
                            checked={editActive}
                            onChange={(e) => setEditActive(e.target.checked)}
                            className="accent-brand-strong w-4 h-4"
                          />
                          <span>Visível no site</span>
                        </label>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveEdit(combo.id)}
                          className="min-h-[38px] px-4 rounded-xl text-xs font-semibold btn-primary"
                        >
                          Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[38px] px-4 rounded-xl text-xs font-semibold btn-secondary"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-xl font-bold text-brand-strong">
                            {combo.title}
                          </h3>
                          <span className="text-lg font-bold text-brand-strong tabular-nums shrink-0">
                            {formatBRL(combo.price)}
                          </span>
                        </div>
                        {combo.description && (
                          <p className="text-xs text-text-secondary whitespace-pre-line">
                            {combo.description}
                          </p>
                        )}
                        {!combo.active && (
                          <span className="inline-block text-[11px] font-semibold text-warning pt-1">
                            Oculto no site
                          </span>
                        )}
                      </div>

                      {confirming ? (
                        <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-border">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteCombo(combo.id)}
                            className="min-h-[36px] rounded-xl text-xs font-semibold btn-danger"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] rounded-xl text-xs font-semibold btn-secondary"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-border">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setEditingId(combo.id);
                              setEditTitle(combo.title);
                              setEditDescription(combo.description);
                              setEditPrice(String(combo.price).replace('.', ','));
                              setEditActive(combo.active);
                            }}
                            className="min-h-[36px] rounded-xl text-xs font-semibold btn-secondary inline-flex items-center justify-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(combo.id)}
                            className="min-h-[36px] rounded-xl text-xs font-semibold btn-danger inline-flex items-center justify-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Excluir</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
