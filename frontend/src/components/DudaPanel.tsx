import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  KeyRound,
  LogOut,
  RefreshCw,
  X,
  Zap,
} from 'lucide-react';
import {
  addDaysToISO,
  formatBRL,
  formatBrazilTimeBR,
  formatDateBR,
  getLocalDateISO,
  type AuthUser,
} from '../../../shared/catalog';
import type { DailyCommissionSummary } from '../../../shared/panelTypes';
import { fetchDudaCommissions } from '../lib/api';
import { ChangePasswordModal } from './ChangePasswordModal';
import { DudaQuickEntryModal } from './DudaQuickEntryModal';

interface DudaPanelProps {
  user: AuthUser;
  onLogout: () => void;
}

export function DudaPanel({ user, onLogout }: DudaPanelProps) {
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [quickEntryFeedback, setQuickEntryFeedback] = useState('');
  const [commissionDate, setCommissionDate] = useState<string>(() => getLocalDateISO());
  const [selectedDay, setSelectedDay] = useState<DailyCommissionSummary | null>(null);
  const [availableDays, setAvailableDays] = useState<DailyCommissionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCommissions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchDudaCommissions(commissionDate);
      setSelectedDay(data.selectedDay);
      setAvailableDays(data.availableDays);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar as comissões no momento.',
      );
    } finally {
      setLoading(false);
    }
  }, [commissionDate]);

  useEffect(() => {
    void loadCommissions();
  }, [loadCommissions]);

  const dayCount = selectedDay?.count ?? 0;

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-display text-xl sm:text-2xl font-bold text-brand-strong whitespace-nowrap">
              MAIS CÍLIOS
            </span>
            <span className="hidden sm:inline text-sm text-text-secondary whitespace-nowrap">
              · Área da {user.displayName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              aria-label="Alterar senha"
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap btn-ghost"
            >
              <KeyRound className="w-4 h-4" />
              <span className="hidden sm:inline">Alterar senha</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sair"
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap btn-danger"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold text-brand-strong">
              Comissões e Valores
            </h1>
            <p className="text-sm text-text-secondary mt-1">
              Visualização exclusiva dos seus atendimentos, valores e repasses de 25% calculados pelo sistema.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-soft border border-border text-xs font-medium text-brand-strong self-start sm:self-auto whitespace-nowrap">
            <Eye className="w-3.5 h-3.5" />
            <span>Consulta e lançamento rápido</span>
          </span>
        </div>

        {quickEntryFeedback && (
          <div className="p-3.5 rounded-xl bg-success-soft border border-success-border text-sm text-success flex items-center justify-between gap-3">
            <span>{quickEntryFeedback}</span>
            <button
              type="button"
              onClick={() => setQuickEntryFeedback('')}
              aria-label="Fechar aviso"
              className="text-success hover:opacity-75 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-error-soft border border-error-border text-sm text-error">
            {error}
          </div>
        )}

        {/* Seletor de data */}
        <div className="bg-surface border border-border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="w-4 h-4 text-brand shrink-0" />
            <span className="text-sm font-medium text-text-primary">
              Consultar dia:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCommissionDate((d) => addDaysToISO(d, -1))}
                aria-label="Dia anterior"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-border bg-background btn-ghost"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="date"
                aria-label="Data das comissões"
                value={commissionDate}
                onChange={(e) => e.target.value && setCommissionDate(e.target.value)}
                className="w-40 min-w-0 min-h-[44px] px-3 py-1.5 font-semibold border rounded-xl tabular-nums field-control text-base"
              />
              <button
                type="button"
                onClick={() => setCommissionDate((d) => addDaysToISO(d, 1))}
                aria-label="Próximo dia"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-border bg-background btn-ghost"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCommissionDate(getLocalDateISO())}
                className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-xl btn-secondary"
              >
                Hoje
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadCommissions()}
            className="min-h-[40px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-semibold rounded-xl transition-colors btn-secondary"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>

        {/* Resumo do dia */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-surface border border-border rounded-2xl p-5">
            <span className="text-xs font-medium text-text-secondary">
              Total produzido em {formatDateBR(commissionDate)}
            </span>
            <p className="mt-1.5 text-2xl sm:text-3xl font-bold metric-value tabular-nums">
              {formatBRL(selectedDay?.totalProduced ?? 0)}
            </p>
            <span className="block mt-1 text-xs text-text-secondary tabular-nums">
              {dayCount} {dayCount === 1 ? 'atendimento' : 'atendimentos'}
            </span>
          </div>

          <div className="bg-brand-soft rounded-2xl p-5 metric-card-accent">
            <span className="text-xs font-medium text-brand-strong">
              Comissão calculada (25%)
            </span>
            <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-brand-strong tabular-nums">
              {formatBRL(selectedDay?.commissionAmount ?? 0)}
            </p>
            <span className="block mt-1 text-xs text-text-secondary">
              Cálculo automático sobre os valores recebidos
            </span>
          </div>

          <div className="bg-surface border border-border rounded-2xl p-5 flex flex-col justify-between">
            <span className="text-xs font-medium text-text-secondary">
              Situação do repasse
            </span>
            <div className="mt-1.5 flex items-center gap-2">
              {dayCount === 0 ? (
                <span className="text-lg font-semibold text-text-secondary">
                  Sem movimento
                </span>
              ) : selectedDay?.payoutStatus === 'paid' ? (
                <span className="inline-flex items-center gap-1.5 text-xl font-bold text-success">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Repassado</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xl font-bold text-warning">
                  <Clock className="w-5 h-5" />
                  <span>Pendente</span>
                </span>
              )}
            </div>
            <span className="block mt-1 text-xs text-text-secondary">
              Definida pela administração
            </span>
          </div>
        </div>

        {/* Detalhamento do dia selecionado */}
        <div className="bg-surface border border-border rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
            <h2 className="text-base font-semibold text-text-primary">
              Detalhamento de {formatDateBR(commissionDate)}
            </h2>
            <span className="text-xs text-text-secondary tabular-nums">
              {dayCount} {dayCount === 1 ? 'registro' : 'registros'}
            </span>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-text-secondary">
              Carregando valores do dia...
            </div>
          ) : !selectedDay || selectedDay.attendances.length === 0 ? (
            <div className="p-8 text-center text-sm text-text-secondary">
              Nenhum atendimento registrado nesta data.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {selectedDay.attendances.map((item) => (
                <div
                  key={item.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-semibold text-text-primary">
                      {item.clientName}{' '}
                      <span className="text-xs font-normal text-text-secondary tabular-nums">
                        · {formatBrazilTimeBR(item.createdAt)}
                      </span>
                    </p>
                    <p className="text-sm text-text-secondary">
                      {item.services.map((s) => s.name).join(' · ')}
                      {item.additionals.length > 0 && (
                        <span className="text-xs text-brand-strong">
                          {' '}
                          · Adicionais: {item.additionals.join(', ')}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-6 sm:text-right tabular-nums shrink-0">
                    <div>
                      <span className="block text-xs text-text-secondary">
                        Valor
                      </span>
                      <span className="font-bold metric-value">
                        {formatBRL(item.totalPaid)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs text-brand-strong">
                        Comissão (25%)
                      </span>
                      <span className="font-bold text-brand-strong">
                        {formatBRL(item.commissionAmount)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Histórico por dia */}
        <div className="bg-surface border border-border rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border">
            <h2 className="text-base font-semibold text-text-primary">
              Consulta por dia
            </h2>
          </div>
          {availableDays.length === 0 ? (
            <div className="p-8 text-center text-sm text-text-secondary">
              Ainda não há dias com valores registrados.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {availableDays.map((day) => {
                const selected = day.date === commissionDate;
                const isPaid = day.payoutStatus === 'paid';
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setCommissionDate(day.date)}
                    className={`w-full text-left p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                      selected ? 'bg-brand-soft' : 'hover:bg-background'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <span className="text-base font-semibold text-text-primary tabular-nums">
                        {formatDateBR(day.date)}
                      </span>
                      <span className="block text-xs text-text-secondary tabular-nums">
                        {day.count} {day.count === 1 ? 'atendimento' : 'atendimentos'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-6 tabular-nums">
                      <div className="text-right">
                        <span className="block text-xs text-text-secondary">
                          Produzido
                        </span>
                        <span className="text-sm font-bold metric-value">
                          {formatBRL(day.totalProduced)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-xs text-brand-strong">
                          Comissão 25%
                        </span>
                        <span className="text-sm font-bold text-brand-strong">
                          {formatBRL(day.commissionAmount)}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-semibold inline-flex items-center gap-1 ${
                          isPaid ? 'text-success' : 'text-warning'
                        }`}
                      >
                        {isPaid ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{isPaid ? 'Repassado' : 'Pendente'}</span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <p className="text-center text-xs text-text-secondary px-2">
          Acesso restrito para consulta de comissões e lançamento rápido. Caso identifique alguma divergência nos valores, fale diretamente com a Laís.
        </p>
      </main>

      <button
        type="button"
        onClick={() => {
          setQuickEntryFeedback('');
          setQuickEntryOpen(true);
        }}
        aria-label="Abrir lançamento rápido"
        className="fixed bottom-5 right-5 z-30 min-h-[44px] px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold shadow-dialog inline-flex items-center gap-1.5 active:scale-95 transition-all btn-primary"
      >
        <Zap className="w-4 h-4 shrink-0" />
        <span>Lançamento rápido</span>
      </button>

      <DudaQuickEntryModal
        isOpen={quickEntryOpen}
        apiScope="duda"
        onClose={() => setQuickEntryOpen(false)}
        onSaved={(attendance) => {
          setQuickEntryOpen(false);
          setQuickEntryFeedback(
            `Lançamento salvo: ${attendance.clientName} · ${formatBRL(attendance.totalPaid)} (comissão 25%: ${formatBRL(attendance.commissionAmount)}) em ${formatDateBR(attendance.serviceDate)}.`,
          );
          if (attendance.serviceDate === commissionDate) {
            void loadCommissions();
          } else {
            setCommissionDate(attendance.serviceDate);
          }
        }}
      />

      <ChangePasswordModal
        isOpen={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        userName={user.displayName}
      />
    </div>
  );
}
