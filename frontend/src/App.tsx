import { useEffect, useState } from 'react';
import { AttendanceForm } from './components/AttendanceForm';
import { DudaPanel } from './components/DudaPanel';
import { HomeScreen } from './components/HomeScreen';
import { HomeSwipeShell } from './components/HomeSwipeShell';
import { InterestedLeadForm } from './components/InterestedLeadForm';
import { LaisAdminPanel } from './components/LaisAdminPanel';
import { LashCatalogGalleryPage } from './components/LashCatalogGalleryPage';
import { LoginScreen } from './components/LoginScreen';
import { MaisCiliosPage } from './components/MaisCiliosPage';
import { ProceduresGuidePage } from './components/ProceduresGuidePage';
import { PublicPreBookingForm } from './components/PublicPreBookingForm';
import { WorkCatalogGallery } from './components/WorkCatalogGallery';
import { CombosShowcasePage } from './components/CombosShowcasePage';
import { fetchCurrentUser, logoutRequest } from './lib/api';
import type { AuthUser, Professional } from '../../shared/catalog';

export interface PanelDeepLink {
  token: number;
  tab: 'appointments' | 'agenda';
  returnRequestId?: string | null;
  appointmentId?: string | null;
  targetDate?: string | null;
  targetProfessional?: Professional | null;
}

type ViewState =
  | { screen: 'home' }
  | { screen: 'form'; professional: Professional }
  | { screen: 'pre-booking' }
  | { screen: 'interested' }
  | { screen: 'catalog' }
  | { screen: 'lashes-catalog' }
  | { screen: 'procedures' }
  | { screen: 'combos' }
  | { screen: 'login'; exclusiveProfessional?: 'duda' }
  | { screen: 'panel' };

function isCatalogRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const normalized = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  return normalized === '/catalogo' || normalized === '/catalogo-de-trabalhos';
}

function getMaisCiliosSubRoute():
  | 'page'
  | 'lashes-catalog'
  | 'procedures'
  | 'combos'
  | null {
  if (typeof window === 'undefined') return null;
  const normalized = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (normalized === '/mais-cilios') return 'page';
  if (normalized === '/mais-cilios/catalogo') return 'lashes-catalog';
  if (normalized === '/mais-cilios/procedimento') return 'procedures';
  if (normalized === '/mais-cilios/combos') return 'combos';
  return null;
}

function isDudaFormRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const normalized = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (normalized === '/atendimento-duda' || normalized === '/duda/atendimento') {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('formulario') === 'duda';
}

function isDudaLoginRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const normalized = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (normalized === '/duda') return true;
  const params = new URLSearchParams(window.location.search);
  return params.get('acesso') === 'duda';
}

function parseDeepLinkFromSearch(): PanelDeepLink | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get('notifTab');
  const reqId = params.get('notifReqId');
  const apptId = params.get('notifApptId');
  const targetDate = params.get('notifDate');
  const rawProf = params.get('notifProf');

  if (!rawTab && !reqId && !apptId && !targetDate) {
    return null;
  }

  const tab: 'appointments' | 'agenda' =
    rawTab === 'agenda' ? 'agenda' : 'appointments';
  const targetProfessional: Professional | null =
    rawProf === 'lais' || rawProf === 'duda' ? rawProf : null;

  params.delete('notifTab');
  params.delete('notifReqId');
  params.delete('notifApptId');
  params.delete('notifDate');
  params.delete('notifProf');
  const nextQs = params.toString();
  const nextUrl =
    window.location.pathname +
    (nextQs ? `?${nextQs}` : '') +
    window.location.hash;
  window.history.replaceState({}, '', nextUrl);

  return {
    token: Date.now(),
    tab,
    returnRequestId: reqId,
    appointmentId: apptId,
    targetDate,
    targetProfessional,
  };
}

export default function App() {
  const [dudaFormRoute, setDudaFormRoute] = useState<boolean>(() =>
    isDudaFormRoute(),
  );
  const [dudaRoute, setDudaRoute] = useState<boolean>(
    () => !isDudaFormRoute() && isDudaLoginRoute(),
  );
  const [homePage, setHomePage] = useState<0 | 1>(() =>
    getMaisCiliosSubRoute() === 'page' ? 1 : 0,
  );
  const [view, setView] = useState<ViewState>(() => {
    if (isDudaFormRoute()) {
      return { screen: 'form', professional: 'duda' };
    }
    if (isDudaLoginRoute()) {
      return { screen: 'login', exclusiveProfessional: 'duda' };
    }
    if (isCatalogRoute()) {
      return { screen: 'catalog' };
    }
    const sub = getMaisCiliosSubRoute();
    if (sub === 'lashes-catalog') return { screen: 'lashes-catalog' };
    if (sub === 'procedures') return { screen: 'procedures' };
    if (sub === 'combos') return { screen: 'combos' };
    return { screen: 'home' };
  });
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [pendingDeepLink, setPendingDeepLink] = useState<PanelDeepLink | null>(
    () => parseDeepLinkFromSearch(),
  );

  useEffect(() => {
    const handlePopState = () => {
      const isDudaForm = isDudaFormRoute();
      const isDuda = !isDudaForm && isDudaLoginRoute();
      setDudaFormRoute(isDudaForm);
      setDudaRoute(isDuda);
      if (isDudaForm) {
        setView({ screen: 'form', professional: 'duda' });
      } else if (isDuda) {
        setView({ screen: 'login', exclusiveProfessional: 'duda' });
      } else if (isCatalogRoute()) {
        setView({ screen: 'catalog' });
      } else {
        const sub = getMaisCiliosSubRoute();
        if (sub === 'lashes-catalog') {
          setView({ screen: 'lashes-catalog' });
        } else if (sub === 'procedures') {
          setView({ screen: 'procedures' });
        } else if (sub === 'combos') {
          setView({ screen: 'combos' });
        } else if (sub === 'page') {
          setHomePage(1);
          setView({ screen: 'home' });
        } else if (
          window.location.pathname === '/' ||
          window.location.pathname === ''
        ) {
          setHomePage(0);
          setView({ screen: 'home' });
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((user) => {
        if (active) {
          setCurrentUser(user);
        }
      })
      .catch(() => {
        if (active) {
          setCurrentUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setAuthChecked(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authChecked) return;

    if (dudaFormRoute) return;

    if (dudaRoute && currentUser && currentUser.role !== 'admin') {
      setView({ screen: 'panel' });
      return;
    }

    if (!pendingDeepLink) return;

    if (!currentUser) {
      setView({ screen: 'login' });
      return;
    }

    const canAccessTarget =
      currentUser.role === 'admin' ||
      !pendingDeepLink.targetProfessional ||
      pendingDeepLink.targetProfessional === currentUser.professional;

    if (canAccessTarget) {
      setView({ screen: 'panel' });
    }
  }, [authChecked, currentUser, dudaFormRoute, dudaRoute, pendingDeepLink]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        data?: {
          targetTab?: string | null;
          relatedReturnRequestId?: string | null;
          relatedAppointmentId?: string | null;
          targetDate?: string | null;
          targetProfessional?: string | null;
        };
      } | null;

      if (payload?.type !== 'MAIS_CILIOS_NOTIFICATION_CLICK' || !payload.data) {
        return;
      }

      const d = payload.data;
      const targetProf: Professional | null =
        d.targetProfessional === 'lais' || d.targetProfessional === 'duda'
          ? d.targetProfessional
          : null;

      setPendingDeepLink({
        token: Date.now(),
        tab: d.targetTab === 'agenda' ? 'agenda' : 'appointments',
        returnRequestId: d.relatedReturnRequestId ?? null,
        appointmentId: d.relatedAppointmentId ?? null,
        targetDate: d.targetDate ?? null,
        targetProfessional: targetProf,
      });
    };

    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, []);

  function handleOpenStaffAccess() {
    if (currentUser) {
      setView({ screen: 'panel' });
    } else {
      setView({ screen: 'login' });
    }
  }

  function handleLoginSuccess(user: AuthUser) {
    setCurrentUser(user);
    setView({ screen: 'panel' });
  }

  async function handleLogout() {
    const wasDuda = currentUser?.role !== 'admin';
    await logoutRequest();
    setCurrentUser(null);
    setPendingDeepLink(null);
    if (wasDuda || dudaRoute) {
      if (typeof window !== 'undefined' && window.location.pathname !== '/duda') {
        window.history.replaceState({}, '', '/duda');
      }
      setDudaRoute(true);
      setView({ screen: 'login', exclusiveProfessional: 'duda' });
      return;
    }
    setView({ screen: 'home' });
  }

  function handleNavigateHome() {
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setDudaFormRoute(false);
    setDudaRoute(false);
    setHomePage(0);
    setView({ screen: 'home' });
  }

  function handleNavigateMaisCiliosHub() {
    if (typeof window !== 'undefined' && window.location.pathname !== '/mais-cilios') {
      window.history.pushState({}, '', '/mais-cilios');
    }
    setDudaFormRoute(false);
    setDudaRoute(false);
    setHomePage(1);
    setView({ screen: 'home' });
  }

  if (!authChecked && (view.screen === 'panel' || dudaRoute) && !dudaFormRoute) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-sm text-text-secondary">
        Carregando sistema MAIS CÍLIOS...
      </div>
    );
  }

  if (view.screen === 'form') {
    return (
      <AttendanceForm
        professional={dudaFormRoute ? 'duda' : view.professional}
        exclusiveDirect={dudaFormRoute}
        onBack={() => {
          if (dudaFormRoute) return;
          setView({ screen: 'home' });
        }}
      />
    );
  }

  if (view.screen === 'pre-booking') {
    return <PublicPreBookingForm onBack={() => setView({ screen: 'home' })} />;
  }

  if (view.screen === 'interested') {
    return <InterestedLeadForm onBack={() => setView({ screen: 'home' })} />;
  }

  if (view.screen === 'catalog') {
    return <WorkCatalogGallery onBack={handleNavigateHome} />;
  }

  if (view.screen === 'lashes-catalog') {
    return <LashCatalogGalleryPage onBack={handleNavigateMaisCiliosHub} />;
  }

  if (view.screen === 'procedures') {
    return <ProceduresGuidePage onBack={handleNavigateMaisCiliosHub} />;
  }

  if (view.screen === 'combos') {
    return <CombosShowcasePage onBack={handleNavigateMaisCiliosHub} />;
  }

  if (dudaRoute && currentUser && currentUser.role === 'admin' && view.screen !== 'panel') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-surface border border-border rounded-3xl p-6 sm:p-8 shadow-card space-y-4 text-center">
          <span className="font-display text-2xl font-bold text-brand-strong block">
            MAIS CÍLIOS
          </span>
          <h1 className="text-lg font-bold text-text-primary">
            Você está conectada como Laís (Admin)
          </h1>
          <p className="text-sm text-text-secondary leading-relaxed">
            Este é o link exclusivo de login da Duda. Para entrar com o acesso restrito da Duda, saia da conta atual.
          </p>
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.history.replaceState({}, '', '/');
                }
                setDudaRoute(false);
                setView({ screen: 'panel' });
              }}
              className="w-full min-h-[46px] px-4 py-2 rounded-xl text-sm font-semibold btn-primary"
            >
              Voltar para o painel da Laís
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold btn-secondary"
            >
              Sair e abrir login da Duda
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (view.screen === 'login') {
    return (
      <LoginScreen
        onBack={handleNavigateHome}
        onLoginSuccess={handleLoginSuccess}
        exclusiveProfessional={view.exclusiveProfessional}
      />
    );
  }

  if (view.screen === 'panel' && currentUser) {
    if (currentUser.role === 'admin') {
      return (
        <LaisAdminPanel
          user={currentUser}
          onGoHome={handleNavigateHome}
          onLogout={() => void handleLogout()}
          deepLink={pendingDeepLink}
          onDeepLinkConsumed={() => setPendingDeepLink(null)}
        />
      );
    }

    return (
      <DudaPanel
        user={currentUser}
        onLogout={() => void handleLogout()}
      />
    );
  }

  return (
    <HomeSwipeShell
      activePage={homePage}
      onChangePage={(page) => {
        setHomePage(page);
        if (typeof window !== 'undefined') {
          const nextPath = page === 1 ? '/mais-cilios' : '/';
          if (window.location.pathname !== nextPath) {
            window.history.replaceState({}, '', nextPath);
          }
        }
      }}
      firstPage={
        <HomeScreen
          currentUser={currentUser}
          onSelectProfessional={(professional) =>
            setView({ screen: 'form', professional })
          }
          onOpenStaffAccess={handleOpenStaffAccess}
          onOpenPreBooking={() => setView({ screen: 'pre-booking' })}
          onOpenInterestedLead={() => setView({ screen: 'interested' })}
        />
      }
      secondPage={
        <MaisCiliosPage
          currentUser={currentUser}
          onSwipeBackHome={() => {
            setHomePage(0);
            if (typeof window !== 'undefined' && window.location.pathname !== '/') {
              window.history.replaceState({}, '', '/');
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenStaffAccess={handleOpenStaffAccess}
          onOpenLashCatalog={() => {
            if (typeof window !== 'undefined') {
              window.history.pushState({}, '', '/mais-cilios/catalogo');
            }
            setView({ screen: 'lashes-catalog' });
          }}
          onOpenProcedures={() => {
            if (typeof window !== 'undefined') {
              window.history.pushState({}, '', '/mais-cilios/procedimento');
            }
            setView({ screen: 'procedures' });
          }}
          onOpenCombos={() => {
            if (typeof window !== 'undefined') {
              window.history.pushState({}, '', '/mais-cilios/combos');
            }
            setView({ screen: 'combos' });
          }}
        />
      }
    />
  );
}
