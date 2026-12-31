import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Calculator,
  Calendar,
  Lock,
  Menu,
  UserPlus,
  X,
} from 'lucide-react';
import {
  addDaysToISO,
  calculateReturnDateISO,
  formatDateBR,
  getLocalDateISO,
  type AuthUser,
  type Professional,
} from '../../../shared/catalog';

interface HomeScreenProps {
  currentUser: AuthUser | null;
  onSelectProfessional: (professional: Professional) => void;
  onOpenStaffAccess: () => void;
  onOpenPreBooking: () => void;
  onOpenInterestedLead: () => void;
}

export function HomeScreen({
  currentUser,
  onSelectProfessional,
  onOpenStaffAccess,
  onOpenPreBooking,
  onOpenInterestedLead,
}: HomeScreenProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const [baseDate, setBaseDate] = useState<string>(() => getLocalDateISO());
  const [daysInput, setDaysInput] = useState('');

  const parsedDays = useMemo(() => {
    const trimmed = daysInput.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const value = Number.parseInt(trimmed, 10);
    if (!Number.isInteger(value) || value < 1 || value > 3650) return null;
    return value;
  }, [daysInput]);

  const effectiveBaseDate = baseDate || getLocalDateISO();

  const calculatedDate = useMemo(() => {
    if (parsedDays === null) return null;
    return calculateReturnDateISO(effectiveBaseDate, parsedDays);
  }, [effectiveBaseDate, parsedDays]);

  const wasAdjustedFromSunday = useMemo(() => {
    if (parsedDays === null || !calculatedDate) return false;
    return calculatedDate !== addDaysToISO(effectiveBaseDate, parsedDays);
  }, [effectiveBaseDate, parsedDays, calculatedDate]);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!calculatorOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCalculatorOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [calculatorOpen]);

  return (
    <div className="min-h-screen flex flex-col bg-background relative">
      <header className="w-full border-b border-border bg-surface/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
          <span className="font-display text-xl sm:text-2xl font-bold tracking-wide text-brand-strong whitespace-nowrap shrink-0">
            MAIS CÍLIOS
          </span>

          <button
            type="button"
            onClick={onOpenStaffAccess}
            className="min-h-[40px] px-3 sm:px-4 py-2 inline-flex items-center gap-2 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 btn-secondary"
          >
            <Lock className="w-4 h-4" />
            <span>
              {currentUser ? `Painel (${currentUser.displayName})` : 'Acesso da Equipe'}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center px-4 sm:px-8 py-8 sm:py-12 bg-[#dd57a5]">
        <div className="w-full max-w-5xl mx-auto bg-[#dd57a5] p-7 sm:p-12 md:p-16 flex flex-col justify-center">
          <div className="text-center">
            <h1 className="font-display text-4xl sm:text-[50px] leading-[1.12] text-left font-semibold text-[#ffffff] [text-wrap:balance]">
              Confirme seu atendimento
            </h1>
            <p className="mt-3 text-base sm:text-lg text-[#000000] font-semibold tracking-tight">
              Com quem foi realizado seu atendimento?
            </p>

            <div className="mt-8 sm:mt-10 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              <button
                type="button"
                onClick={() => onSelectProfessional('lais')}
                className="group min-h-[112px] sm:min-h-[140px] px-7 py-6 rounded-2xl active:scale-[0.99] flex items-center justify-between transition-all professional-card professional-card-featured"
              >
                <div className="text-left">
                  <span className="block font-display text-2xl sm:text-3xl font-bold tracking-wide">
                    LAÍS
                  </span>
                  <span className="block text-sm sm:text-base font-medium text-text-secondary mt-1">
                    Cílios e sobrancelhas
                  </span>
                </div>
                <ArrowRight className="w-6 h-6 sm:w-7 sm:h-7 text-brand group-hover:translate-x-1 transition-transform shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onSelectProfessional('duda')}
                className="group min-h-[112px] sm:min-h-[140px] px-7 py-6 rounded-2xl active:scale-[0.99] flex items-center justify-between transition-all professional-card"
              >
                <div className="text-left">
                  <span className="block font-display text-2xl sm:text-3xl font-bold tracking-wide">
                    DUDA
                  </span>
                  <span className="block text-sm sm:text-base font-medium text-text-secondary mt-1">
                    Unhas e cuidados
                  </span>
                </div>
                <ArrowRight className="w-6 h-6 sm:w-7 sm:h-7 text-brand group-hover:translate-x-1 transition-transform shrink-0" />
              </button>
            </div>
          </div>

          {/* Cartão compacto de acesso à Calculadora de Retorno */}
          <button
            type="button"
            onClick={() => setCalculatorOpen(true)}
            className="mt-5 sm:mt-6 w-full max-w-md mx-auto bg-brand-soft hover:bg-surface border border-brand/30 rounded-2xl px-4 py-3 shadow-card flex items-center justify-between gap-3 text-left transition-all active:scale-[0.99] group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-surface border border-brand/20 text-brand-strong flex items-center justify-center shrink-0">
                <Calculator className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <span className="block font-display text-base font-bold text-brand-strong leading-tight">
                  Calcule seu retorno
                </span>
                <span className="block text-xs text-text-secondary mt-0.5 leading-snug">
                  Descubra a data ideal para sua manutenção
                </span>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-brand group-hover:translate-x-1 transition-transform shrink-0" />
          </button>
        </div>
      </main>

      {/* Janela da Calculadora de Retorno completa (via portal para centralizar na tela do celular sem sofrer deslocamento lateral) */}
      {calculatorOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-black/45 backdrop-blur-xs overflow-x-hidden overscroll-contain"
            onClick={() => setCalculatorOpen(false)}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onTouchCancel={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerMove={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onPointerCancel={(e) => e.stopPropagation()}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="home-return-calculator-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md min-w-0 max-h-[calc(100dvh-1.75rem)] overflow-y-auto overflow-x-hidden overscroll-contain bg-surface border border-brand/30 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-dialog text-left space-y-3.5 sm:space-y-4 box-border"
            >
              <div className="flex items-start justify-between gap-2.5 min-w-0">
                <div className="min-w-0">
                  <h2
                    id="home-return-calculator-title"
                    className="font-display text-lg sm:text-2xl font-bold text-brand-strong flex items-center gap-2 leading-tight"
                  >
                    <Calculator className="w-4 h-4 sm:w-5 sm:h-5 text-brand shrink-0" />
                    <span className="min-w-0 break-words">Calculadora de Retorno</span>
                  </h2>
                  <p className="mt-1 text-xs text-text-secondary leading-snug">
                    Apenas para consulta rápida — não cria agendamento nem cadastra cliente.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCalculatorOpen(false)}
                  aria-label="Fechar calculadora"
                  className="w-9 h-9 rounded-xl bg-brand-soft hover:bg-brand-selected text-brand-strong flex items-center justify-center shrink-0 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                <div className="min-w-0">
                  <label
                    htmlFor="home-calc-base-date"
                    className="block text-xs sm:text-sm font-semibold text-text-primary mb-1"
                  >
                    Data inicial
                  </label>
                  <div className="relative min-w-0">
                    <Calendar className="w-4 h-4 text-brand absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="home-calc-base-date"
                      type="date"
                      value={effectiveBaseDate}
                      onChange={(e) => {
                        if (e.target.value) {
                          setBaseDate(e.target.value);
                        }
                      }}
                      className="block w-full max-w-full min-w-0 box-border min-h-[46px] pl-9 pr-3 py-2 border rounded-xl sm:rounded-2xl font-semibold tabular-nums field-control text-base"
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor="home-calc-days"
                    className="block text-xs sm:text-sm font-semibold text-text-primary mb-1"
                  >
                    Quantidade de dias
                  </label>
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      id="home-calc-days"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={3650}
                      step={1}
                      value={daysInput}
                      onChange={(e) =>
                        setDaysInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="Ex: 20"
                      className="block w-full max-w-full min-w-0 box-border min-h-[46px] px-3 py-2 border rounded-xl sm:rounded-2xl font-semibold tabular-nums field-control text-base"
                    />
                    <span className="text-xs sm:text-sm font-medium text-text-secondary shrink-0">
                      {parsedDays === 1 ? 'dia' : 'dias'}
                    </span>
                  </div>
                </div>
              </div>

              {daysInput.trim().length > 0 && parsedDays === null && (
                <p className="text-xs font-medium text-error leading-snug">
                  Digite um número inteiro de dias maior que zero (até 3650).
                </p>
              )}

              {calculatedDate && (
                <div className="p-3.5 sm:p-4 rounded-2xl bg-brand-soft border-2 border-brand/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-brand-strong min-w-0">
                    <Calendar className="w-4 h-4 shrink-0" />
                    <span className="text-sm font-semibold">
                      Data do retorno:
                    </span>
                  </div>
                  <div className="sm:text-right min-w-0">
                    <div className="text-xl sm:text-2xl font-bold tracking-tight text-brand-strong tabular-nums">
                      {formatDateBR(calculatedDate)}
                    </div>
                    {wasAdjustedFromSunday && (
                      <p className="text-xs font-medium text-brand-strong/80 mt-0.5 leading-snug">
                        Antecipado para sábado (não cai em domingo)
                      </p>
                    )}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setCalculatorOpen(false)}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl sm:rounded-2xl text-sm font-semibold transition-colors btn-secondary"
              >
                Voltar para a página inicial
              </button>
            </div>
          </div>,
          document.body,
        )}

      {/* Menu discreto no canto inferior direito */}
      <div
        ref={menuContainerRef}
        className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-30 flex flex-col items-end"
      >
        {menuOpen && (
          <div
            role="menu"
            aria-label="Outras opções"
            className="mb-3 w-64 bg-surface border border-brand/40 rounded-2xl shadow-dialog p-2 text-left"
          >
            <div className="px-3 py-1.5 border-b border-border/70 mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-strong">
                Outras opções
              </span>
            </div>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenPreBooking();
              }}
              className="w-full min-h-[46px] px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium text-text-primary hover:bg-brand-soft hover:text-brand-strong transition-colors"
            >
              <Calendar className="w-4 h-4 text-brand shrink-0" />
              <span>Novo agendamento</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenInterestedLead();
              }}
              className="w-full min-h-[46px] px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium text-text-primary hover:bg-brand-soft hover:text-brand-strong transition-colors"
            >
              <UserPlus className="w-4 h-4 text-brand shrink-0" />
              <span>Cadastrar interessada</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? 'Fechar outras opções' : 'Abrir outras opções'}
          aria-expanded={menuOpen}
          className="w-12 h-12 rounded-2xl bg-surface/95 hover:bg-surface border border-brand/40 text-brand-strong shadow-card flex items-center justify-center transition-all active:scale-95"
        >
          {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>
    </div>
  );
}
