import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Images,
  Lock,
  Sparkles,
} from 'lucide-react';
import type { AuthUser } from '../../../shared/catalog';

interface MaisCiliosPageProps {
  currentUser: AuthUser | null;
  onSwipeBackHome: () => void;
  onOpenStaffAccess: () => void;
  onOpenLashCatalog: () => void;
  onOpenProcedures: () => void;
  onOpenCombos: () => void;
}

export function MaisCiliosPage({
  currentUser,
  onSwipeBackHome,
  onOpenStaffAccess,
  onOpenLashCatalog,
  onOpenProcedures,
  onOpenCombos,
}: MaisCiliosPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="w-full border-b border-border bg-surface/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
          <button
            type="button"
            onClick={onSwipeBackHome}
            className="min-h-[40px] px-2.5 -ml-2 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium rounded-xl transition-colors btn-ghost whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Início</span>
          </button>

          <span className="font-display text-xl sm:text-2xl font-bold tracking-wide text-brand-strong whitespace-nowrap shrink-0">
            MAIS CÍLIOS
          </span>

          <button
            type="button"
            onClick={onOpenStaffAccess}
            className="min-h-[40px] px-3 sm:px-4 py-2 inline-flex items-center gap-2 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 btn-secondary"
          >
            <Lock className="w-4 h-4" />
            <span className="hidden sm:inline">
              {currentUser ? `Painel (${currentUser.displayName})` : 'Equipe'}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center px-4 sm:px-8 py-10 sm:py-16 pb-24 bg-[#dd57a5]">
        <div className="w-full max-w-5xl mx-auto space-y-8 sm:space-y-10">
          <div className="text-center space-y-2.5 px-2">
            <h1 className="font-display text-5xl sm:text-6xl leading-[1.08] font-bold tracking-wide text-white [text-wrap:balance]">
              MAIS CÍLIOS
            </h1>
            <p className="text-sm sm:text-lg text-white/95 font-medium max-w-xl mx-auto">
              Conheça nossos modelos de cílios, tire suas dúvidas sobre o
              procedimento e confira nossos combos especiais.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {/* 1. Catálogo de Cílios */}
            <button
              type="button"
              onClick={onOpenLashCatalog}
              className="group bg-surface hover:bg-brand-soft/90 border border-white/60 rounded-3xl p-6 sm:p-7 shadow-card text-left flex flex-col justify-between gap-6 transition-all active:scale-[0.99]"
            >
              <div className="space-y-4">
                <span className="w-13 h-13 rounded-2xl bg-brand-soft border border-brand/25 text-brand-strong flex items-center justify-center">
                  <Images className="w-6 h-6" />
                </span>
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl sm:text-[26px] font-bold text-brand-strong leading-tight">
                    Catálogo de Cílios
                  </h2>
                  <p className="text-sm text-text-secondary leading-relaxed">
                    Fotos reais separadas por modelo: Volume Brasileiro, Volume
                    Brasileiro Express, Volume 5D, Volume 5D Express, Volume 6D
                    Express e Fox.
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 text-sm font-semibold text-brand-strong">
                <span>Explorar galeria</span>
                <ArrowRight className="w-4 h-4 text-brand group-hover:translate-x-1 transition-transform" />
              </span>
            </button>

            {/* 2. Conheça o Procedimento */}
            <button
              type="button"
              onClick={onOpenProcedures}
              className="group bg-surface hover:bg-brand-soft/90 border border-white/60 rounded-3xl p-6 sm:p-7 shadow-card text-left flex flex-col justify-between gap-6 transition-all active:scale-[0.99]"
            >
              <div className="space-y-4">
                <span className="w-13 h-13 rounded-2xl bg-brand-soft border border-brand/25 text-brand-strong flex items-center justify-center">
                  <BookOpen className="w-6 h-6" />
                </span>
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl sm:text-[26px] font-bold text-brand-strong leading-tight">
                    Conheça o Procedimento
                  </h2>
                  <p className="text-sm text-text-secondary leading-relaxed">
                    Vídeos e explicações sobre como é feita a aplicação,
                    cuidados em casa e a importância da manutenção de 15 a 20
                    dias.
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 text-sm font-semibold text-brand-strong">
                <span>Ver explicações</span>
                <ArrowRight className="w-4 h-4 text-brand group-hover:translate-x-1 transition-transform" />
              </span>
            </button>

            {/* 3. Combos */}
            <button
              type="button"
              onClick={onOpenCombos}
              className="group bg-surface hover:bg-brand-soft/90 border border-white/60 rounded-3xl p-6 sm:p-7 shadow-card text-left flex flex-col justify-between gap-6 transition-all active:scale-[0.99]"
            >
              <div className="space-y-4">
                <span className="w-13 h-13 rounded-2xl bg-brand-soft border border-brand/25 text-brand-strong flex items-center justify-center">
                  <Sparkles className="w-6 h-6" />
                </span>
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl sm:text-[26px] font-bold text-brand-strong leading-tight">
                    Combos
                  </h2>
                  <p className="text-sm text-text-secondary leading-relaxed">
                    Confira combinações especiais preparadas pelo estúdio com
                    fotos, descrições e valores atualizados.
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 text-sm font-semibold text-brand-strong">
                <span>Ver combos</span>
                <ArrowRight className="w-4 h-4 text-brand group-hover:translate-x-1 transition-transform" />
              </span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
