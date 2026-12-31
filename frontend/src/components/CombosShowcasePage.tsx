import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Loader2, RefreshCw, Sparkles, X, ZoomIn } from 'lucide-react';
import { formatBRL } from '../../../shared/catalog';
import type { StudioCombo } from '../../../shared/panelTypes';
import { fetchPublicCombos } from '../lib/api';

interface CombosShowcasePageProps {
  onBack: () => void;
}

export function CombosShowcasePage({ onBack }: CombosShowcasePageProps) {
  const [combos, setCombos] = useState<StudioCombo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [zoomedCombo, setZoomedCombo] = useState<StudioCombo | null>(null);

  const loadCombos = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchPublicCombos();
      setCombos(data.combos);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os combos no momento.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCombos();
  }, [loadCombos]);

  useEffect(() => {
    if (!zoomedCombo) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomedCombo(null);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKey);
    };
  }, [zoomedCombo]);

  return (
    <div className="min-h-screen bg-background flex flex-col pb-12">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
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

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 pt-6 sm:pt-10 space-y-6 sm:space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold text-brand-strong [text-wrap:balance]">
            Combos
          </h1>
          <p className="text-sm sm:text-base text-text-secondary">
            Confira as combinações especiais preparadas pelo estúdio Mais Cílios.
          </p>
        </div>

        {error && (
          <div className="max-w-xl mx-auto p-4 rounded-2xl bg-error-soft border border-error-border text-center space-y-3">
            <p className="text-sm font-medium text-error">{error}</p>
            <button
              type="button"
              onClick={() => void loadCombos()}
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
            <p className="text-sm">Carregando combos...</p>
          </div>
        ) : combos.length === 0 ? (
          <div className="bg-surface border border-border rounded-3xl p-10 sm:p-14 text-center shadow-card space-y-3 max-w-lg mx-auto">
            <span className="w-14 h-14 mx-auto rounded-2xl bg-brand-soft text-brand-strong flex items-center justify-center">
              <Sparkles className="w-7 h-7" />
            </span>
            <h2 className="font-display text-2xl font-semibold text-brand-strong">
              Em breve novos combos!
            </h2>
            <p className="text-sm text-text-secondary">
              Estamos preparando combinações especiais para você. Volte em breve
              para conferir as novidades.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {combos.map((combo) => (
              <article
                key={combo.id}
                className="bg-surface border border-border rounded-3xl overflow-hidden shadow-card flex flex-col"
              >
                {combo.imageUrl ? (
                  <button
                    type="button"
                    onClick={() => setZoomedCombo(combo)}
                    aria-label={`Ampliar foto do combo ${combo.title}`}
                    className="group relative aspect-[4/3] w-full overflow-hidden bg-brand-soft"
                  >
                    <img
                      src={combo.imageUrl}
                      alt={combo.title}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute right-3 bottom-3 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <ZoomIn className="w-4 h-4" />
                    </span>
                  </button>
                ) : (
                  <div className="aspect-[4/3] w-full bg-brand-soft flex items-center justify-center text-brand/60">
                    <Sparkles className="w-9 h-9" />
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <h2 className="font-display text-2xl font-bold text-brand-strong leading-snug">
                      {combo.title}
                    </h2>
                    {combo.description && (
                      <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-line">
                        {combo.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-text-secondary">
                      Valor do combo
                    </span>
                    <span className="text-2xl font-bold text-brand-strong tabular-nums">
                      {formatBRL(combo.price)}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {zoomedCombo?.imageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Imagem ampliada do combo ${zoomedCombo.title}`}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex flex-col p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setZoomedCombo(null);
          }}
        >
          <div className="flex items-center justify-between text-white pb-3">
            <p className="font-display text-xl font-semibold truncate">
              {zoomedCombo.title}
            </p>
            <button
              type="button"
              onClick={() => setZoomedCombo(null)}
              aria-label="Fechar"
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="flex-1 flex items-center justify-center min-h-0"
            onClick={(e) => {
              if (e.target === e.currentTarget) setZoomedCombo(null);
            }}
          >
            <img
              src={zoomedCombo.imageUrl}
              alt={zoomedCombo.title}
              className="max-h-[82vh] max-w-[92vw] object-contain rounded-2xl shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
