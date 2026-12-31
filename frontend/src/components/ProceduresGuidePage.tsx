import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  ExternalLink,
  Heart,
  Loader2,
  PlayCircle,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { PROCEDURE_TOPICS, type ProcedureTopicId } from '../../../shared/catalog';
import type { ProcedureGuide, ProcedureVideo } from '../../../shared/panelTypes';
import { fetchProcedureGuides } from '../lib/api';
import {
  getSafeYouTubeEmbedUrl,
  isDirectVideoFileUrl,
  isSafeHttpUrl,
} from '../lib/mediaUpload';

interface ProceduresGuidePageProps {
  onBack: () => void;
}

const TOPIC_ICON: Record<ProcedureTopicId, typeof Sparkles> = {
  aplicacao: Sparkles,
  cuidados: Heart,
  manutencao: Clock,
};

function ProcedureVideoPlayer({ video }: { video: ProcedureVideo }) {
  if (video.sourceType === 'upload' && video.videoUrl) {
    return (
      <div className="rounded-2xl overflow-hidden border border-border bg-black">
        <video
          src={video.videoUrl}
          controls
          playsInline
          preload="metadata"
          className="w-full max-h-[520px] object-contain bg-black"
        />
        {video.title && (
          <div className="px-4 py-2.5 bg-surface border-t border-border text-sm font-medium text-text-primary">
            {video.title}
          </div>
        )}
      </div>
    );
  }

  const embedUrl = getSafeYouTubeEmbedUrl(video.externalUrl);
  if (embedUrl) {
    return (
      <div className="rounded-2xl overflow-hidden border border-border bg-surface">
        <div className="relative w-full aspect-video bg-black">
          <iframe
            src={embedUrl}
            title={video.title || 'Vídeo explicativo'}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
        {video.title && (
          <div className="px-4 py-2.5 text-sm font-medium text-text-primary border-t border-border">
            {video.title}
          </div>
        )}
      </div>
    );
  }

  if (isDirectVideoFileUrl(video.externalUrl) && video.externalUrl) {
    return (
      <div className="rounded-2xl overflow-hidden border border-border bg-black">
        <video
          src={video.externalUrl}
          controls
          playsInline
          preload="metadata"
          className="w-full max-h-[520px] object-contain bg-black"
        />
        {video.title && (
          <div className="px-4 py-2.5 bg-surface border-t border-border text-sm font-medium text-text-primary">
            {video.title}
          </div>
        )}
      </div>
    );
  }

  if (isSafeHttpUrl(video.externalUrl) && video.externalUrl) {
    return (
      <a
        href={video.externalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="p-4 rounded-2xl bg-brand-soft border border-brand/30 flex items-center justify-between gap-3 hover:bg-brand-soft/80 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <PlayCircle className="w-6 h-6 text-brand-strong shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-brand-strong truncate">
              {video.title || 'Assistir vídeo explicativo'}
            </p>
            <p className="text-xs text-text-secondary truncate">
              {video.externalUrl}
            </p>
          </div>
        </div>
        <ExternalLink className="w-4 h-4 text-brand-strong shrink-0" />
      </a>
    );
  }

  return null;
}

export function ProceduresGuidePage({ onBack }: ProceduresGuidePageProps) {
  const [guides, setGuides] = useState<ProcedureGuide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTopicId, setActiveTopicId] = useState<ProcedureTopicId | null>(null);

  const loadGuides = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchProcedureGuides();
      setGuides(data.guides);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar as informações do procedimento.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGuides();
  }, [loadGuides]);

  const activeGuide = activeTopicId
    ? guides.find((g) => g.id === activeTopicId) ?? null
    : null;

  function handleHeaderBack() {
    if (activeTopicId) {
      setActiveTopicId(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      onBack();
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col pb-12">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleHeaderBack}
            className="min-h-[44px] px-2.5 -ml-2 inline-flex items-center gap-1.5 text-sm font-medium rounded-xl transition-colors btn-ghost whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{activeTopicId ? 'Conteúdos' : 'Voltar'}</span>
          </button>

          <span className="font-display text-xl sm:text-2xl font-bold text-brand-strong whitespace-nowrap shrink-0">
            MAIS CÍLIOS
          </span>

          <div className="w-16" aria-hidden="true" />
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-8 pt-6 sm:pt-10 space-y-6">
        {error && (
          <div className="p-4 rounded-2xl bg-error-soft border border-error-border text-center space-y-3">
            <p className="text-sm font-medium text-error">{error}</p>
            <button
              type="button"
              onClick={() => void loadGuides()}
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
            <p className="text-sm">Carregando conteúdos...</p>
          </div>
        ) : activeGuide ? (
          <article className="bg-surface border border-border rounded-3xl p-6 sm:p-9 shadow-card space-y-6">
            <div className="space-y-2 border-b border-border pb-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
                Conheça o Procedimento
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-brand-strong [text-wrap:balance]">
                {activeGuide.title}
              </h1>
            </div>

            {activeGuide.bodyText ? (
              <p className="text-base sm:text-lg text-text-primary leading-relaxed whitespace-pre-line">
                {activeGuide.bodyText}
              </p>
            ) : (
              <p className="text-sm text-text-secondary">
                Em breve adicionaremos a explicação completa deste conteúdo.
              </p>
            )}

            {activeGuide.videos.length > 0 && (
              <div className="space-y-4 pt-3 border-t border-border">
                <h2 className="font-display text-2xl font-semibold text-brand-strong flex items-center gap-2">
                  <PlayCircle className="w-5 h-5 text-brand" />
                  <span>Vídeos explicativos</span>
                </h2>
                <div className="space-y-4">
                  {activeGuide.videos.map((video) => (
                    <ProcedureVideoPlayer key={video.id} video={video} />
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => {
                  setActiveTopicId(null);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-[46px] px-5 py-2.5 rounded-2xl text-sm font-semibold btn-secondary inline-flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Ver os outros conteúdos</span>
              </button>
            </div>
          </article>
        ) : (
          <>
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <h1 className="font-display text-3xl sm:text-5xl font-semibold text-brand-strong [text-wrap:balance]">
                Conheça o Procedimento
              </h1>
              <p className="text-sm sm:text-base text-text-secondary">
                Escolha um tema abaixo para ver explicações completas e vídeos
                sobre sua extensão de cílios.
              </p>
            </div>

            <div className="space-y-4">
              {PROCEDURE_TOPICS.map((topic) => {
                const guide = guides.find((g) => g.id === topic.id);
                const Icon = TOPIC_ICON[topic.id];
                const videoCount = guide?.videos.length ?? 0;

                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => {
                      setActiveTopicId(topic.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="group w-full bg-surface hover:bg-brand-soft/75 border border-border rounded-3xl p-5 sm:p-7 shadow-card text-left flex items-center justify-between gap-4 transition-colors active:scale-[0.99]"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <span className="w-12 h-12 rounded-2xl bg-brand-soft border border-brand/25 text-brand-strong flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-6 h-6" />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <h2 className="font-display text-2xl font-bold text-brand-strong leading-snug">
                          {guide?.title ?? topic.title}
                        </h2>
                        <p className="text-sm text-text-secondary leading-relaxed">
                          {topic.shortDescription}
                        </p>
                        {videoCount > 0 && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand pt-1">
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>
                              {videoCount} {videoCount === 1 ? 'vídeo' : 'vídeos'}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                    <ArrowRight className="w-5 h-5 text-brand group-hover:translate-x-1 transition-transform shrink-0" />
                  </button>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
