import { useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  X,
} from 'lucide-react';
import {
  DUDA_RETURN_OPTIONS,
  DUDA_SERVICES,
  LAIS_RETURN_OPTIONS,
  LAIS_SERVICES,
  formatBRL,
  formatDateBR,
  type ExtraReturnService,
  type Professional,
  type ReturnOption,
} from '../../../shared/catalog';
import { formatTimeInputHHMM } from './AgendaBookingModal';

const CALENDAR_WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const CALENDAR_MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function parseISOYearMonth(iso: string): { year: number; month: number } {
  const [y, m] = iso.split('-').map(Number);
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) ? m : 1,
  };
}

function toISODate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

interface ReturnDateCalendarProps {
  value: string;
  minDate: string;
  onSelect: (isoDate: string) => void;
}

export function ReturnDateCalendar({
  value,
  minDate,
  onSelect,
}: ReturnDateCalendarProps) {
  const initialYM = parseISOYearMonth(value || minDate);
  const minYM = parseISOYearMonth(minDate);
  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);

  const canGoPrev =
    viewYear > minYM.year || (viewYear === minYM.year && viewMonth > minYM.month);

  function goPrevMonth() {
    if (!canGoPrev) return;
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  const firstDayWeekday = new Date(viewYear, viewMonth - 1, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
  const cells: Array<{ day: number; iso: string } | null> = [];
  for (let i = 0; i < firstDayWeekday; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ day, iso: toISODate(viewYear, viewMonth, day) });
  }

  return (
    <div className="rounded-2xl bg-surface border border-brand/35 p-3.5 sm:p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={goPrevMonth}
          disabled={!canGoPrev}
          aria-label="Mês anterior"
          className="min-h-[38px] min-w-[38px] rounded-xl border border-border flex items-center justify-center btn-ghost disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm sm:text-base font-semibold text-brand-strong">
          {CALENDAR_MONTHS[viewMonth - 1]} de {viewYear}
        </span>
        <button
          type="button"
          onClick={goNextMonth}
          aria-label="Próximo mês"
          className="min-h-[38px] min-w-[38px] rounded-xl border border-border flex items-center justify-center btn-ghost"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {CALENDAR_WEEKDAYS.map((weekday) => (
          <div
            key={weekday}
            className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary py-1"
          >
            {weekday}
          </div>
        ))}
        {cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-10" />;
          }
          const isPast = cell.iso < minDate;
          const isSelected = cell.iso === value;
          const isToday = cell.iso === minDate;
          return (
            <button
              key={cell.iso}
              type="button"
              disabled={isPast}
              onClick={() => onSelect(cell.iso)}
              aria-pressed={isSelected}
              aria-label={`Selecionar ${formatDateBR(cell.iso)}`}
              className={`h-10 rounded-xl text-sm tabular-nums transition-colors ${
                isPast
                  ? 'text-text-secondary/35 cursor-not-allowed'
                  : isSelected
                    ? 'bg-brand-strong text-surface font-bold shadow-sm'
                    : isToday
                      ? 'bg-brand-soft/80 border border-brand/50 text-brand-strong font-semibold hover:bg-brand/20'
                      : 'bg-background border border-border/70 text-text-primary font-medium hover:border-brand/60 hover:bg-brand-soft/50'
              }`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface ReturnScheduleSectionProps {
  professional: Professional;
  idPrefix?: string;
  wantsToScheduleReturn: 'yes' | 'no' | null;
  onSelectWantsReturn: (answer: 'yes' | 'no') => void;
  returnOption: ReturnOption | null;
  onSelectReturnOption: (option: ReturnOption) => void;
  effectiveBaseDate: string;
  onChangeBaseDate: (isoDate: string) => void;
  customReturnDays: string;
  onChangeCustomDays: (rawValue: string) => void;
  parsedCustomReturnDays: number | null;
  calculatedReturnDate: string | null;
  wasAdjustedFromSunday: boolean;
  brazilToday: string;
  specificReturnDate: string;
  onSelectSpecificDate: (isoDate: string) => void;
  returnTimeMode: 'define_time' | 'whatsapp' | null;
  onSelectReturnTimeMode: (mode: 'define_time' | 'whatsapp') => void;
  selectedPreferredHour: string;
  onChangePreferredHour: (rawValue: string) => void;
  showExtraProceduresPicker: boolean;
  onToggleExtraProceduresPicker: (open?: boolean) => void;
  extraReturnServiceIds: string[];
  selectedExtraReturnServices: ExtraReturnService[];
  onToggleExtraReturnService: (serviceId: string) => void;
  hasJointReturnBooking: boolean;
  hideHeader?: boolean;
}

export function ReturnScheduleSection({
  professional,
  idPrefix = 'return',
  wantsToScheduleReturn,
  onSelectWantsReturn,
  returnOption,
  onSelectReturnOption,
  effectiveBaseDate,
  onChangeBaseDate,
  customReturnDays,
  onChangeCustomDays,
  parsedCustomReturnDays,
  calculatedReturnDate,
  wasAdjustedFromSunday,
  brazilToday,
  specificReturnDate,
  onSelectSpecificDate,
  returnTimeMode,
  onSelectReturnTimeMode,
  selectedPreferredHour,
  onChangePreferredHour,
  showExtraProceduresPicker,
  onToggleExtraProceduresPicker,
  extraReturnServiceIds,
  selectedExtraReturnServices,
  onToggleExtraReturnService,
  hasJointReturnBooking,
  hideHeader = false,
}: ReturnScheduleSectionProps) {
  const isDuda = professional === 'duda';
  const returnOptions = isDuda ? DUDA_RETURN_OPTIONS : LAIS_RETURN_OPTIONS;
  const professionalName = isDuda ? 'Duda' : 'Laís';
  const baseDateId = `${idPrefix}-calculation-base-date`;
  const customDaysId = `${idPrefix}-custom-return-days`;
  const preferredTimeId = `${idPrefix}-preferred-time`;

  return (
    <section className="space-y-4">
      {!hideHeader ? (
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-brand-strong [text-wrap:balance]">
            Próximo retorno
          </h1>
          <p className="mt-1 text-sm sm:text-base font-medium text-text-secondary leading-relaxed">
            {isDuda
              ? 'Deseja agendar sua próxima manutenção?'
              : 'Deseja agendar o seu retorno?'}
          </p>
        </div>
      ) : (
        <div>
          <span className="block text-sm font-semibold text-text-primary">
            Próximo retorno{' '}
            <span className="text-text-secondary font-normal">
              ({isDuda ? 'Deseja agendar sua próxima manutenção?' : 'Deseja agendar o seu retorno?'})
            </span>
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        {(
          [
            { id: 'yes', label: 'Sim' },
            { id: 'no', label: 'Não' },
          ] as const
        ).map((opt) => {
          const active = wantsToScheduleReturn === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectWantsReturn(opt.id)}
              aria-pressed={active}
              className={`min-h-[52px] px-4 py-3 rounded-2xl border text-base font-semibold flex items-center justify-center gap-2.5 transition-colors ${
                active ? 'choice-selected' : 'choice-idle'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                  active
                    ? 'border-brand-strong bg-surface'
                    : 'border-placeholder bg-surface'
                }`}
              >
                {active && (
                  <span className="w-2 h-2 rounded-full bg-brand-strong" />
                )}
              </span>
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {wantsToScheduleReturn === 'yes' && (
        <div className="space-y-3.5 pt-1">
          <p className="text-sm sm:text-base font-semibold text-text-primary">
            Quando deseja fazer sua próxima manutenção?
          </p>

          <div className="p-4 sm:p-5 rounded-2xl bg-surface border-2 border-brand/35 shadow-sm space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor={baseDateId}
                  className="block text-sm font-semibold text-text-primary mb-1.5"
                >
                  Data do último atendimento
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-brand absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id={baseDateId}
                    type="date"
                    value={effectiveBaseDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        onChangeBaseDate(e.target.value);
                      }
                    }}
                    className="w-full min-h-[50px] pl-10 pr-4 py-2.5 border rounded-2xl font-semibold tabular-nums field-control text-base"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={customDaysId}
                  className="block text-sm font-semibold text-text-primary mb-1.5"
                >
                  Quantidade de dias
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    id={customDaysId}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    value={customReturnDays}
                    onChange={(e) => onChangeCustomDays(e.target.value)}
                    placeholder="Ex: 20"
                    className="w-full min-h-[50px] px-4 py-2.5 border rounded-2xl font-semibold tabular-nums field-control text-base"
                  />
                  <span className="text-sm font-medium text-text-secondary shrink-0">
                    {parsedCustomReturnDays === 1 ? 'dia' : 'dias'}
                  </span>
                </div>
              </div>
            </div>

            {customReturnDays.trim().length > 0 &&
              parsedCustomReturnDays === null && (
                <p className="text-xs font-medium text-error">
                  Informe um número inteiro maior que zero.
                </p>
              )}
          </div>

          {calculatedReturnDate && (
            <div className="p-4 sm:p-5 rounded-2xl bg-brand-soft border-2 border-brand/45 shadow-sm space-y-1.5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-2 text-brand-strong">
                  <Calendar className="w-5 h-5 shrink-0" />
                  <span className="text-sm sm:text-base font-semibold">
                    Data calculada:
                  </span>
                </div>
                <div className="sm:text-right">
                  <div className="text-2xl sm:text-3xl font-bold tracking-tight text-brand-strong tabular-nums">
                    {formatDateBR(calculatedReturnDate)}
                  </div>
                  {wasAdjustedFromSunday && (
                    <p className="text-xs font-medium text-brand-strong/80 mt-0.5">
                      Antecipado para sábado (domingo)
                    </p>
                  )}
                </div>
              </div>
              <p className="text-xs text-text-secondary">
                Apenas consulta · não cria agendamento automático.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {returnOptions
              .filter(
                (opt) =>
                  opt.value === 'specific_date' || opt.value === 'to_arrange',
              )
              .map((opt) => {
                const active = returnOption === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onSelectReturnOption(opt.value)}
                    aria-pressed={active}
                    className={`min-h-[52px] px-4 py-3 rounded-2xl border text-left text-base font-medium flex items-center gap-3 transition-colors ${
                      active ? 'choice-selected' : 'choice-idle'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        active
                          ? 'border-brand-strong bg-surface'
                          : 'border-placeholder bg-surface'
                      }`}
                    >
                      {active && (
                        <span className="w-2 h-2 rounded-full bg-brand-strong" />
                      )}
                    </span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
          </div>

          {returnOption === 'specific_date' && (
            <div className="p-4 sm:p-5 rounded-2xl bg-brand-soft border-2 border-brand/45 shadow-sm space-y-3.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-brand-strong">
                  <Calendar className="w-5 h-5 shrink-0" />
                  <span className="text-sm sm:text-base font-semibold">
                    Escolha a data desejada no calendário
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-text-secondary">
                  Selecione qualquer data futura disponível. A confirmação do horário será feita após combinar pelo WhatsApp.
                </p>
              </div>

              <ReturnDateCalendar
                value={specificReturnDate}
                minDate={brazilToday}
                onSelect={onSelectSpecificDate}
              />

              {specificReturnDate && (
                <div className="pt-3 border-t border-border/80 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <span className="text-sm font-semibold text-brand-strong">
                      Data desejada escolhida:
                    </span>
                    <span className="text-2xl font-bold tracking-tight text-brand-strong tabular-nums">
                      {formatDateBR(specificReturnDate)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-brand-strong leading-relaxed">
                    {isDuda
                      ? 'A Duda consultará a disponibilidade para o dia escolhido e entrará em contato pelo WhatsApp para confirmar o melhor horário. 🩷'
                      : 'A Laís consultará a disponibilidade para o dia escolhido e entrará em contato pelo WhatsApp para confirmar o melhor horário. 🩷'}
                  </p>
                </div>
              )}
            </div>
          )}

          {returnOption === 'specific_date' && specificReturnDate && (
            <div className="p-4 sm:p-5 rounded-2xl bg-surface border-2 border-brand/35 shadow-sm space-y-4">
              <div className="space-y-1">
                <span className="flex items-center gap-2 text-brand-strong text-sm sm:text-base font-semibold">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>Como deseja definir o horário?</span>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    { id: 'define_time', label: 'Definir horário' },
                    { id: 'whatsapp', label: 'Combinar pelo WhatsApp' },
                  ] as const
                ).map((opt) => {
                  const active = returnTimeMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectReturnTimeMode(opt.id)}
                      aria-pressed={active}
                      className={`min-h-[52px] px-4 py-3 rounded-2xl border text-left text-base font-medium flex items-center gap-3 transition-colors ${
                        active ? 'choice-selected' : 'choice-idle'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          active
                            ? 'border-brand-strong bg-surface'
                            : 'border-placeholder bg-surface'
                        }`}
                      >
                        {active && (
                          <span className="w-2 h-2 rounded-full bg-brand-strong" />
                        )}
                      </span>
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {returnTimeMode === 'define_time' && (
                <div className="space-y-2.5 pt-1">
                  <label
                    htmlFor={preferredTimeId}
                    className="block text-sm font-semibold text-text-primary"
                  >
                    Informe o horário do retorno
                  </label>
                  <div className="max-w-xs">
                    <div className="relative">
                      <Clock className="w-4 h-4 text-brand absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id={preferredTimeId}
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        value={selectedPreferredHour}
                        onChange={(e) =>
                          onChangePreferredHour(
                            formatTimeInputHHMM(e.target.value),
                          )
                        }
                        placeholder="Ex: 14:30"
                        className="w-full min-h-[50px] pl-10 pr-4 py-2.5 border rounded-2xl font-semibold tabular-nums field-control text-base"
                      />
                    </div>
                    <span className="mt-1.5 block text-xs text-text-secondary">
                      Formato 24h (ex: 09:00, 14:30)
                    </span>
                  </div>
                </div>
              )}

              {returnTimeMode === 'whatsapp' && (
                <div className="p-3.5 sm:p-4 rounded-2xl bg-brand-soft border border-brand/35 space-y-1">
                  <p className="text-sm font-semibold text-brand-strong">
                    Horário a combinar pelo WhatsApp
                  </p>
                  <p className="text-xs sm:text-sm text-text-primary leading-relaxed">
                    A data {formatDateBR(specificReturnDate)} será salva sem horário definido.{' '}
                    {hasJointReturnBooking
                      ? 'A Laís e a Duda poderão preencher o horário depois, após combinar com a cliente pelo WhatsApp.'
                      : `A ${professionalName} poderá preencher o horário depois, após combinar com a cliente pelo WhatsApp.`}
                  </p>
                </div>
              )}
            </div>
          )}

          {returnOption === 'to_arrange' && (
            <div className="p-4 sm:p-5 rounded-2xl bg-brand-soft border-2 border-brand/45 shadow-sm space-y-1.5">
              <p className="text-base font-bold text-brand-strong">
                Confirmação pelo WhatsApp 🩷
              </p>
              <p className="text-sm sm:text-base text-text-primary leading-relaxed">
                {isDuda
                  ? 'A Duda entrará em contato pelo WhatsApp para confirmar a data da sua próxima manutenção.'
                  : 'A Laís entrará em contato pelo WhatsApp para confirmar a data da sua próxima manutenção.'}
              </p>
            </div>
          )}

          {returnOption && returnOption !== 'no_schedule' && (
            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={() => onToggleExtraProceduresPicker()}
                aria-expanded={showExtraProceduresPicker}
                className="w-full min-h-[50px] px-4 py-3 rounded-2xl border-2 border-brand/55 bg-brand-soft text-brand-strong font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 hover:bg-brand/15 transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>+ Adicionar outro procedimento</span>
                {selectedExtraReturnServices.length > 0 && (
                  <span className="text-xs font-bold tabular-nums opacity-85">
                    ({selectedExtraReturnServices.length})
                  </span>
                )}
              </button>

              {selectedExtraReturnServices.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-brand-soft/60 border border-brand/35 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-strong">
                    Procedimentos extras para o retorno
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedExtraReturnServices.map((svc) => (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => onToggleExtraReturnService(svc.id)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-surface border border-brand/45 text-xs sm:text-sm font-medium text-text-primary inline-flex items-center gap-2 hover:border-brand-strong transition-colors"
                      >
                        <span>
                          {svc.name} ·{' '}
                          <strong className="text-brand-strong">
                            {svc.professional === 'lais' ? 'Laís' : 'Duda'}
                          </strong>
                        </span>
                        <X className="w-3.5 h-3.5 text-brand-strong shrink-0" />
                      </button>
                    ))}
                  </div>
                  {hasJointReturnBooking && (
                    <p className="text-xs font-medium text-brand-strong leading-relaxed">
                      Agendamento conjunto: a mesma data desejada será
                      encaminhada para a Laís e para a Duda, permitindo que cada
                      profissional combine e confirme seu próprio horário com
                      você pelo WhatsApp. 🩷
                    </p>
                  )}
                </div>
              )}

              {showExtraProceduresPicker && (
                <div className="p-4 sm:p-5 rounded-2xl bg-surface border-2 border-brand/35 space-y-4 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm sm:text-base font-semibold text-brand-strong">
                        Escolha outros procedimentos do estúdio (opcional)
                      </p>
                      <p className="text-xs text-text-secondary">
                        Você pode adicionar ou remover serviços da Laís e da Duda.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleExtraProceduresPicker(false)}
                      aria-label="Fechar lista de procedimentos"
                      className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center btn-ghost shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-brand-strong">
                        Laís · Cílios e Sobrancelhas
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {LAIS_SERVICES.map((svc) => {
                          const checked = extraReturnServiceIds.includes(svc.id);
                          return (
                            <button
                              key={svc.id}
                              type="button"
                              onClick={() => onToggleExtraReturnService(svc.id)}
                              aria-pressed={checked}
                              className={`min-h-[46px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2.5 transition-colors ${
                                checked ? 'choice-selected' : 'choice-idle'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                    checked
                                      ? 'bg-brand-strong border-brand text-surface'
                                      : 'bg-surface border-border'
                                  }`}
                                >
                                  {checked && <Check className="w-3 h-3" />}
                                </span>
                                <span className="text-sm font-medium leading-tight">
                                  {svc.name}
                                </span>
                              </div>
                              <span className="text-xs text-text-secondary tabular-nums shrink-0">
                                {formatBRL(svc.price)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-border">
                      <p className="text-xs font-bold uppercase tracking-wider text-brand-strong">
                        Duda · Unhas e Cuidados
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {DUDA_SERVICES.map((svc) => {
                          const checked = extraReturnServiceIds.includes(svc.id);
                          return (
                            <button
                              key={svc.id}
                              type="button"
                              onClick={() => onToggleExtraReturnService(svc.id)}
                              aria-pressed={checked}
                              className={`min-h-[46px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2.5 transition-colors ${
                                checked ? 'choice-selected' : 'choice-idle'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                    checked
                                      ? 'bg-brand-strong border-brand text-surface'
                                      : 'bg-surface border-border'
                                  }`}
                                >
                                  {checked && <Check className="w-3 h-3" />}
                                </span>
                                <span className="text-sm font-medium leading-tight">
                                  {svc.name}
                                </span>
                              </div>
                              <span className="text-xs text-text-secondary tabular-nums shrink-0">
                                {formatBRL(svc.price)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
