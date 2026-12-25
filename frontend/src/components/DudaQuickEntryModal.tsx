import { useMemo, useRef, useState, type FormEvent } from 'react';
import { X, Zap } from 'lucide-react';
import {
  addDaysToISO,
  calculateReturnDateISO,
  findStudioServiceById,
  formatBRL,
  formatBrazilPhone,
  getBrazilTodayISO,
  getLocalDateISO,
  isValidHHMMTime,
  normalizeWhatsAppDigits,
  parseCurrencyInput,
  type AttendanceRecord,
  type ExtraReturnService,
  type ReturnOption,
} from '../../../shared/catalog';
import { submitDudaQuickEntry } from '../lib/api';
import { ReturnScheduleSection } from './ReturnScheduleSection';

interface DudaQuickEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (attendance: AttendanceRecord) => void;
  apiScope?: 'admin' | 'duda';
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function DudaQuickEntryModal({
  isOpen,
  onClose,
  onSaved,
  apiScope = 'admin',
}: DudaQuickEntryModalProps) {
  const [clientName, setClientName] = useState('');
  const [totalPaidInput, setTotalPaidInput] = useState('');
  const [whatsapp, setWhatsapp] = useState('');

  // Exact same return state as the normal attendance registration form
  const [wantsToScheduleReturn, setWantsToScheduleReturn] = useState<
    'yes' | 'no' | null
  >(null);
  const [returnOption, setReturnOption] = useState<ReturnOption | null>(null);
  const [customReturnDays, setCustomReturnDays] = useState('');
  const [calculationBaseDate, setCalculationBaseDate] = useState<string>(() =>
    getLocalDateISO(),
  );
  const [specificReturnDate, setSpecificReturnDate] = useState('');
  const [selectedPreferredHour, setSelectedPreferredHour] = useState('');
  const [showExtraProceduresPicker, setShowExtraProceduresPicker] =
    useState(false);
  const [extraReturnServiceIds, setExtraReturnServiceIds] = useState<string[]>(
    [],
  );

  const [serviceDate] = useState<string>(() => getLocalDateISO());
  const brazilToday = useMemo(() => getBrazilTodayISO(), []);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateIdempotencyKey(),
  );
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState('');

  const parsedTotalPaid = useMemo(
    () => parseCurrencyInput(totalPaidInput),
    [totalPaidInput],
  );
  const previewCommission = useMemo(
    () =>
      parsedTotalPaid > 0
        ? Math.round(parsedTotalPaid * 0.25 * 100) / 100
        : 0,
    [parsedTotalPaid],
  );

  const parsedCustomReturnDays = useMemo(() => {
    const trimmed = customReturnDays.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const value = Number.parseInt(trimmed, 10);
    if (!Number.isInteger(value) || value < 1 || value > 3650) return null;
    return value;
  }, [customReturnDays]);

  const effectiveBaseDate = calculationBaseDate || serviceDate;

  const calculatedReturnDate = useMemo(() => {
    if (returnOption !== 'custom_days' || parsedCustomReturnDays === null) {
      return null;
    }
    return calculateReturnDateISO(effectiveBaseDate, parsedCustomReturnDays);
  }, [returnOption, parsedCustomReturnDays, effectiveBaseDate]);

  const wasAdjustedFromSunday = useMemo(() => {
    if (returnOption !== 'custom_days' || parsedCustomReturnDays === null) {
      return false;
    }
    return (
      calculateReturnDateISO(effectiveBaseDate, parsedCustomReturnDays) !==
      addDaysToISO(effectiveBaseDate, parsedCustomReturnDays)
    );
  }, [returnOption, parsedCustomReturnDays, effectiveBaseDate]);

  const preferredTimesPayload = useMemo(() => {
    if (
      returnOption !== 'specific_date' ||
      !specificReturnDate ||
      !isValidHHMMTime(selectedPreferredHour)
    ) {
      return [];
    }
    return [selectedPreferredHour.trim()];
  }, [returnOption, specificReturnDate, selectedPreferredHour]);

  const selectedExtraReturnServices = useMemo<ExtraReturnService[]>(
    () =>
      extraReturnServiceIds
        .map((id) => findStudioServiceById(id))
        .filter((item): item is ExtraReturnService => item !== null),
    [extraReturnServiceIds],
  );

  const hasJointReturnBooking = useMemo(
    () =>
      wantsToScheduleReturn === 'yes' &&
      selectedExtraReturnServices.some((svc) => svc.professional !== 'duda'),
    [wantsToScheduleReturn, selectedExtraReturnServices],
  );

  if (!isOpen) return null;

  function resetAllFields() {
    setClientName('');
    setTotalPaidInput('');
    setWhatsapp('');
    setWantsToScheduleReturn(null);
    setReturnOption(null);
    setCustomReturnDays('');
    setCalculationBaseDate(getLocalDateISO());
    setSpecificReturnDate('');
    setSelectedPreferredHour('');
    setShowExtraProceduresPicker(false);
    setExtraReturnServiceIds([]);
    setErrorMessage('');
    setIdempotencyKey(generateIdempotencyKey());
    submittingRef.current = false;
  }

  function handleClose() {
    if (submitting) return;
    resetAllFields();
    onClose();
  }

  function handleSelectWantsReturn(answer: 'yes' | 'no') {
    setErrorMessage('');
    setWantsToScheduleReturn(answer);
    if (answer === 'no') {
      setReturnOption('no_schedule');
      setCustomReturnDays('');
      setSpecificReturnDate('');
      setSelectedPreferredHour('');
      setShowExtraProceduresPicker(false);
      setExtraReturnServiceIds([]);
    } else if (returnOption === 'no_schedule') {
      setReturnOption(null);
    }
  }

  function handleCustomDaysChange(rawValue: string) {
    setErrorMessage('');
    const digitsOnly = rawValue.replace(/\D/g, '').slice(0, 4);
    setCustomReturnDays(digitsOnly);
    if (digitsOnly.length > 0) {
      setReturnOption('custom_days');
      setSpecificReturnDate('');
      setSelectedPreferredHour('');
    } else if (returnOption === 'custom_days') {
      setReturnOption(null);
    }
  }

  function handleSelectReturnOption(option: ReturnOption) {
    setErrorMessage('');
    setReturnOption(option);
    if (option !== 'custom_days') {
      setCustomReturnDays('');
    }
    if (option === 'to_arrange' || option === 'no_schedule') {
      setSpecificReturnDate('');
      setSelectedPreferredHour('');
    }
  }

  function toggleExtraReturnService(serviceId: string) {
    setErrorMessage('');
    setExtraReturnServiceIds((prev) =>
      prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId],
    );
  }

  function validate(): boolean {
    if (clientName.trim().length < 2) {
      setErrorMessage('Por favor, informe o nome da cliente.');
      return false;
    }
    if (parsedTotalPaid <= 0) {
      setErrorMessage('Por favor, informe o valor total do atendimento.');
      return false;
    }
    if (whatsapp.trim().length > 0) {
      const digits = normalizeWhatsAppDigits(whatsapp);
      if (digits.length < 10 || digits.length > 11) {
        setErrorMessage(
          'Se informar o WhatsApp, digite um número válido com DDD (10 ou 11 dígitos).',
        );
        return false;
      }
    }
    if (wantsToScheduleReturn === null) {
      setErrorMessage(
        'Por favor, selecione Sim ou Não para o próximo retorno.',
      );
      return false;
    }
    if (
      wantsToScheduleReturn === 'yes' &&
      (!returnOption || returnOption === 'no_schedule')
    ) {
      setErrorMessage(
        'Por favor, selecione uma opção para o próximo retorno.',
      );
      return false;
    }
    if (
      wantsToScheduleReturn === 'yes' &&
      returnOption === 'custom_days' &&
      parsedCustomReturnDays === null
    ) {
      setErrorMessage(
        'Por favor, digite uma quantidade válida de dias (número inteiro maior que zero).',
      );
      return false;
    }
    if (
      wantsToScheduleReturn === 'yes' &&
      returnOption === 'specific_date' &&
      (!specificReturnDate || specificReturnDate < brazilToday)
    ) {
      setErrorMessage(
        'Por favor, selecione no calendário uma data futura para o próximo retorno.',
      );
      return false;
    }
    if (
      wantsToScheduleReturn === 'yes' &&
      returnOption === 'specific_date' &&
      specificReturnDate &&
      !isValidHHMMTime(selectedPreferredHour)
    ) {
      setErrorMessage(
        'Por favor, digite um horário válido no formato 24h (ex: 09:00, 14:30).',
      );
      return false;
    }
    return true;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submittingRef.current || submitting) return;
    setErrorMessage('');

    if (!validate() || !returnOption) return;

    submittingRef.current = true;
    setSubmitting(true);

    try {
      const attendance = await submitDudaQuickEntry(
        {
          clientName: clientName.trim(),
          totalPaid: parsedTotalPaid,
          whatsapp: whatsapp.trim() || undefined,
          serviceDate,
          returnOption,
          returnDays:
            returnOption === 'custom_days' ? parsedCustomReturnDays : undefined,
          returnBaseDate:
            returnOption === 'custom_days' ? effectiveBaseDate : undefined,
          returnDate:
            returnOption === 'specific_date' ? specificReturnDate : undefined,
          preferredTimes: preferredTimesPayload,
          extraReturnServiceIds:
            returnOption === 'no_schedule' ? [] : extraReturnServiceIds,
          idempotencyKey,
        },
        apiScope,
      );
      resetAllFields();
      onSaved(attendance);
    } catch (err) {
      submittingRef.current = false;
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar o lançamento rápido.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="duda-quick-entry-title"
    >
      <div className="w-full sm:max-w-2xl max-h-[92vh] bg-surface border border-border rounded-t-3xl sm:rounded-3xl shadow-dialog flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-border bg-background flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-soft border border-brand/35 flex items-center justify-center text-brand-strong shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="duda-quick-entry-title"
                className="font-display text-xl font-bold text-brand-strong leading-tight"
              >
                Lançamento rápido · Duda
              </h2>
              <p className="text-xs text-text-secondary">
                Registra direto no financeiro da Duda com cálculo automático de 25%
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar lançamento rápido"
            className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center btn-ghost shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex-1 overflow-y-auto p-5 space-y-5"
        >
          {/* 1. Nome da cliente (obrigatório) */}
          <div>
            <label
              htmlFor="quick-entry-client-name"
              className="block text-sm font-semibold text-text-primary mb-1.5"
            >
              Nome da cliente{' '}
              <span className="text-red-600 font-semibold">(obrigatório)</span>
            </label>
            <input
              id="quick-entry-client-name"
              type="text"
              required
              autoFocus
              value={clientName}
              onChange={(e) => {
                setClientName(e.target.value);
                setErrorMessage('');
              }}
              placeholder="Digite o nome da cliente"
              className="w-full min-h-[50px] px-4 py-2.5 border rounded-2xl field-control text-base"
            />
          </div>

          {/* 2. Valor total do atendimento (obrigatório) */}
          <div>
            <label
              htmlFor="quick-entry-total-paid"
              className="block text-sm font-semibold text-text-primary mb-1.5"
            >
              Valor total do atendimento{' '}
              <span className="text-red-600 font-semibold">(obrigatório)</span>
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-bold text-brand-strong select-none">
                R$
              </span>
              <input
                id="quick-entry-total-paid"
                type="text"
                inputMode="decimal"
                required
                value={totalPaidInput}
                onChange={(e) => {
                  setTotalPaidInput(e.target.value.replace(/[^\d.,]/g, ''));
                  setErrorMessage('');
                }}
                placeholder="0,00"
                className="w-full min-h-[52px] pl-12 pr-4 py-2.5 text-lg font-bold border rounded-2xl tabular-nums field-control"
              />
            </div>
            {parsedTotalPaid > 0 && (
              <p className="mt-1.5 text-xs font-medium text-brand-strong tabular-nums">
                Comissão automática (25%):{' '}
                <strong>{formatBRL(previewCommission)}</strong>
              </p>
            )}
          </div>

          {/* 3. WhatsApp (opcional) */}
          <div>
            <label
              htmlFor="quick-entry-whatsapp"
              className="block text-sm font-semibold text-text-primary mb-1.5"
            >
              WhatsApp{' '}
              <span className="text-text-secondary font-normal">(opcional)</span>
            </label>
            <input
              id="quick-entry-whatsapp"
              type="tel"
              inputMode="numeric"
              value={whatsapp}
              onChange={(e) => {
                setWhatsapp(formatBrazilPhone(e.target.value));
                setErrorMessage('');
              }}
              placeholder="(00) 00000-0000"
              className="w-full min-h-[50px] px-4 py-2.5 border rounded-2xl tabular-nums field-control text-base"
            />
          </div>

          {/* 4. Próximo retorno: Sim ou Não (mesmo formulário completo do cadastro normal) */}
          <div className="pt-2 border-t border-border">
            <ReturnScheduleSection
              professional="duda"
              idPrefix="duda-quick-return"
              hideHeader
              wantsToScheduleReturn={wantsToScheduleReturn}
              onSelectWantsReturn={handleSelectWantsReturn}
              returnOption={returnOption}
              onSelectReturnOption={handleSelectReturnOption}
              effectiveBaseDate={effectiveBaseDate}
              onChangeBaseDate={(iso) => {
                setCalculationBaseDate(iso);
                setErrorMessage('');
              }}
              customReturnDays={customReturnDays}
              onChangeCustomDays={handleCustomDaysChange}
              parsedCustomReturnDays={parsedCustomReturnDays}
              calculatedReturnDate={calculatedReturnDate}
              wasAdjustedFromSunday={wasAdjustedFromSunday}
              brazilToday={brazilToday}
              specificReturnDate={specificReturnDate}
              onSelectSpecificDate={(iso) => {
                setErrorMessage('');
                setSpecificReturnDate(iso);
              }}
              selectedPreferredHour={selectedPreferredHour}
              onChangePreferredHour={(formatted) => {
                setErrorMessage('');
                setSelectedPreferredHour(formatted);
              }}
              showExtraProceduresPicker={showExtraProceduresPicker}
              onToggleExtraProceduresPicker={(open) =>
                setShowExtraProceduresPicker((prev) =>
                  typeof open === 'boolean' ? open : !prev,
                )
              }
              extraReturnServiceIds={extraReturnServiceIds}
              selectedExtraReturnServices={selectedExtraReturnServices}
              onToggleExtraReturnService={toggleExtraReturnService}
              hasJointReturnBooking={hasJointReturnBooking}
            />
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-error-soft border border-error-border text-sm font-medium text-error">
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={handleClose}
              className="min-h-[48px] px-4 py-2.5 rounded-2xl text-sm font-semibold btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] px-5 py-2.5 rounded-2xl text-sm sm:text-base font-semibold btn-primary disabled:opacity-60"
            >
              {submitting ? 'Salvando...' : 'Salvar lançamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
