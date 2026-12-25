import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import {
  fetchSetupStatus,
  loginRequest,
  resetPasswordWithKeyRequest,
  setupInitialPassword,
} from '../lib/api';
import type { AuthUser } from '../../../shared/catalog';
import type { SetupStatus } from '../../../shared/panelTypes';

interface LoginScreenProps {
  onBack: () => void;
  onLoginSuccess: (user: AuthUser) => void;
  exclusiveProfessional?: 'duda';
}

export function LoginScreen({
  onBack,
  onLoginSuccess,
  exclusiveProfessional,
}: LoginScreenProps) {
  const [username, setUsername] = useState<'lais' | 'duda'>(
    exclusiveProfessional ?? 'lais',
  );
  const isDudaExclusive = exclusiveProfessional === 'duda';
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showRecoveryKey, setShowRecoveryKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    let active = true;
    fetchSetupStatus()
      .then((status) => {
        if (active) setSetupStatus(status);
      })
      .catch(() => {
        if (active) setSetupStatus({ laisConfigured: false, dudaConfigured: false });
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const isConfigured =
    username === 'lais'
      ? Boolean(setupStatus?.laisConfigured)
      : Boolean(setupStatus?.dudaConfigured);

  const recoveryKeyConfigured = Boolean(setupStatus?.recoveryKeyConfigured);
  const professionalLabel = username === 'lais' ? 'Laís' : 'Duda';

  function handleSelectProfessional(next: 'lais' | 'duda') {
    setUsername(next);
    setMode('login');
    setPassword('');
    setConfirmPassword('');
    setRecoveryKey('');
    setError('');
    setSuccessMessage('');
  }

  function handleOpenForgot() {
    setMode('forgot');
    setPassword('');
    setConfirmPassword('');
    setRecoveryKey('');
    setError('');
    setSuccessMessage('');
  }

  function handleBackToLogin() {
    setMode('login');
    setPassword('');
    setConfirmPassword('');
    setRecoveryKey('');
    setError('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    if (mode === 'forgot') {
      if (!recoveryKey.trim()) {
        setError('Informe o código de recuperação.');
        return;
      }
      if (password.trim().length < 6) {
        setError('A nova senha deve ter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As duas senhas digitadas não conferem.');
        return;
      }

      setLoading(true);
      try {
        await resetPasswordWithKeyRequest(username, recoveryKey.trim(), password.trim());
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        setRecoveryKey('');
        setSuccessMessage(
          `Senha de ${professionalLabel} redefinida com sucesso! Entre com sua nova senha.`,
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Não foi possível redefinir a senha.',
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!isConfigured) {
      if (password.trim().length < 6) {
        setError('A senha inicial deve ter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As duas senhas digitadas não conferem.');
        return;
      }

      setLoading(true);
      try {
        const { user } = await setupInitialPassword(username, password.trim());
        onLoginSuccess(user);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Não foi possível cadastrar a senha inicial.'
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const { user } = await loginRequest(username, password);
      onLoginSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border bg-surface">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          {isDudaExclusive && mode !== 'forgot' ? (
            <div className="w-16" aria-hidden="true" />
          ) : (
            <button
              type="button"
              onClick={mode === 'forgot' ? handleBackToLogin : onBack}
              className="min-h-[40px] px-2.5 -ml-2 inline-flex items-center gap-1.5 text-sm font-medium rounded-xl transition-colors btn-ghost"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
          )}
          <span className="font-display text-2xl font-bold text-brand-strong">MAIS CÍLIOS</span>
          <div className="w-16" aria-hidden="true" />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-surface border border-border rounded-3xl p-6 sm:p-8 shadow-card">
          <div className="flex items-center gap-3 pb-4 border-b border-border">
            <div className="w-11 h-11 rounded-2xl bg-brand-soft border border-border flex items-center justify-center text-brand-strong">
              {mode === 'forgot' ? (
                <ShieldCheck className="w-5 h-5" />
              ) : isConfigured ? (
                <KeyRound className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-brand-strong">
                {mode === 'forgot'
                  ? 'Recuperar senha'
                  : isDudaExclusive
                    ? 'Área da Duda'
                    : 'Acesso da Equipe'}
              </h1>
              <p className="text-xs sm:text-sm text-text-secondary">
                {statusLoading
                  ? 'Verificando acesso...'
                  : mode === 'forgot'
                    ? `Redefina a senha de ${professionalLabel}`
                    : isConfigured
                      ? isDudaExclusive
                        ? 'Acesso exclusivo para consulta de comissões e valores'
                        : 'Entre com sua senha individual'
                      : `Primeiro acesso — Cadastre a senha de ${professionalLabel}`}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {isDudaExclusive ? (
              <div className="p-3 rounded-xl bg-brand-soft border border-border text-xs sm:text-sm text-text-secondary">
                Login exclusivo da <strong className="text-brand-strong">Duda</strong> · Visualização somente de comissões e valores calculados pelo sistema.
              </div>
            ) : (
              <div>
                <span className="block text-xs font-medium text-text-secondary mb-1.5">
                  Selecione a profissional
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 bg-brand-soft rounded-xl">
                  <button
                    type="button"
                    onClick={() => handleSelectProfessional('lais')}
                    className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                      username === 'lais'
                        ? 'tab-active'
                        : 'tab-idle'
                    }`} aria-pressed={username === 'lais'}
                  >
                    Laís (Admin)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectProfessional('duda')}
                    className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                      username === 'duda'
                        ? 'tab-active'
                        : 'tab-idle'
                    }`} aria-pressed={username === 'duda'}
                  >
                    Duda
                  </button>
                </div>
              </div>
            )}

            {statusLoading ? (
              <div className="py-6 text-center text-sm text-text-secondary">
                Carregando configuração de acesso...
              </div>
            ) : mode === 'forgot' ? (
              <>
                <div className="p-3.5 rounded-xl bg-brand-soft border border-border text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {username === 'duda' ? (
                    recoveryKeyConfigured ? (
                      <>
                        Peça para a <strong>Laís</strong> redefinir seu acesso pelo painel administrativo (aba <strong>Duda</strong>) ou informe o código de recuperação do estúdio abaixo.
                      </>
                    ) : (
                      <>
                        Peça para a <strong>Laís</strong> redefinir sua senha pelo painel administrativo (aba <strong>Duda</strong>). Para redefinir por aqui, é necessário configurar o código de recuperação (<strong>SETUP_KEY</strong>) no servidor.
                      </>
                    )
                  ) : recoveryKeyConfigured ? (
                    <>
                      Informe o código de recuperação configurado no servidor (<strong>SETUP_KEY</strong>) e crie uma nova senha para <strong>{professionalLabel}</strong>.
                    </>
                  ) : (
                    <>
                      O código de recuperação (<strong>SETUP_KEY</strong>) ainda não está configurado no ambiente do servidor. Configure essa variável nas configurações de hospedagem para redefinir sua senha por aqui.
                    </>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="loginscreen-recovery-key">
                    Código de recuperação
                  </label>
                  <div className="relative">
                    <input
                      type={showRecoveryKey ? 'text' : 'password'}
                      required
                      disabled={!recoveryKeyConfigured}
                      value={recoveryKey}
                      onChange={(e) => setRecoveryKey(e.target.value)}
                      placeholder="Digite o código de recuperação"
                      className="w-full min-h-[46px] pl-3.5 pr-11 py-2 border rounded-xl field-control text-base disabled:opacity-60"
                      id="loginscreen-recovery-key"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRecoveryKey((prev) => !prev)}
                      aria-label={showRecoveryKey ? 'Ocultar código' : 'Mostrar código'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-text-secondary hover:text-brand-strong rounded-lg"
                    >
                      {showRecoveryKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="loginscreen-new-password">
                    Nova senha de {professionalLabel}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      disabled={!recoveryKeyConfigured}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full min-h-[46px] pl-3.5 pr-11 py-2 border rounded-xl field-control text-base disabled:opacity-60"
                      id="loginscreen-new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-text-secondary hover:text-brand-strong rounded-lg"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="loginscreen-confirm-new-password">
                    Confirmar nova senha
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    disabled={!recoveryKeyConfigured}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a nova senha"
                    className="w-full min-h-[46px] px-3.5 py-2 border rounded-xl field-control text-base disabled:opacity-60"
                    id="loginscreen-confirm-new-password"
                  />
                </div>
              </>
            ) : !isConfigured ? (
              <>
                <div className="p-3.5 rounded-xl bg-brand-soft border border-border text-xs sm:text-sm text-text-secondary leading-relaxed">
                  <strong>Primeiro acesso de {professionalLabel}:</strong> crie agora uma senha individual (mínimo 6 caracteres). Depois de salva, somente essa senha dará acesso ao painel.
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="loginscreen-field-1">
                    Criar senha de {professionalLabel}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full min-h-[46px] pl-3.5 pr-11 py-2 border rounded-xl field-control text-base" id="loginscreen-field-1"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-text-secondary hover:text-brand-strong rounded-lg"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5" htmlFor="loginscreen-field-2">
                    Confirmar senha de {professionalLabel}
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a senha escolhida"
                    className="w-full min-h-[46px] px-3.5 py-2 border rounded-xl field-control text-base" id="loginscreen-field-2"
                  />
                </div>
              </>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-medium text-text-secondary" htmlFor="loginscreen-field-3">
                    Senha de acesso
                  </label>
                  <button
                    type="button"
                    onClick={handleOpenForgot}
                    className="text-xs font-semibold text-brand-strong hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={`Digite a senha de ${professionalLabel}`}
                    className="w-full min-h-[46px] pl-3.5 pr-11 py-2 border rounded-xl field-control text-base" id="loginscreen-field-3"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-text-secondary hover:text-brand-strong rounded-lg"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {successMessage && (
              <div className="p-3 rounded-xl bg-brand-soft border border-brand/35 text-sm text-brand-strong flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-error-soft border border-error-border text-sm text-error">
                {error}
              </div>
            )}

            {mode === 'forgot' ? (
              <div className="space-y-2.5">
                {recoveryKeyConfigured && (
                  <button
                    type="submit"
                    disabled={loading || statusLoading}
                    className="w-full min-h-[48px] px-5 py-2.5 rounded-xl disabled:opacity-60 text-sm sm:text-base font-semibold transition-colors btn-primary"
                  >
                    {loading ? 'Redefinindo...' : `Redefinir senha de ${professionalLabel}`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleBackToLogin}
                  className="w-full min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold transition-colors btn-secondary"
                >
                  Voltar para o login
                </button>
              </div>
            ) : (
              <button
                type="submit"
                disabled={loading || statusLoading}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-xl disabled:opacity-60 text-sm sm:text-base font-semibold transition-colors btn-primary"
              >
                {loading
                  ? 'Salvando...'
                  : isConfigured
                    ? `Entrar como ${professionalLabel}`
                    : `Cadastrar senha e entrar (${professionalLabel})`}
              </button>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}
