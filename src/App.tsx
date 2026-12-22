import { useEffect, useState } from 'react';
import { Laptop, Menu, Search } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { AppView, PublicRoute } from '@/lib/types';
import { Sidebar } from '@/components/Sidebar';
import { CommandPalette } from '@/components/CommandPalette';
import { PdfReaderModal } from '@/components/PdfReaderModal';
import { SupportPetitionModal } from '@/components/SupportPetitionModal';
import { OnboardingModal } from '@/components/OnboardingModal';
import { HomeView } from '@/features/home/HomeView';
import { CoursesView } from '@/features/courses/CoursesView';
import { QcmView } from '@/features/qcm/QcmView';
import { CalendarView } from '@/features/calendar/CalendarView';
import { HomeworkView } from '@/features/homework/HomeworkView';
import { GradesView } from '@/features/grades/GradesView';
import { MailView } from '@/features/mail/MailView';
import { ForumView } from '@/features/forum/ForumView';
import { FeedbackView } from '@/features/feedback/FeedbackView';
import { AssosView, ProjectsView } from '@/features/collab/CollabViews';
import { ProfileView, SyncView } from '@/features/profile/ProfileViews';
import { SettingsView } from '@/features/settings/SettingsView';
import { AdminView, DevView } from '@/features/admin/AdminDevViews';
import { MobilePreLogin } from '@/features/mobile/MobilePreLogin';
import { decodeTransferToken } from '@/lib/mobileTransfer';
import { subscribeExtensionBridgeEvents } from '@/lib/extensionBridge';
import type { BoostcampSyncPayload } from '@/lib/types';
import { LandingPage } from '@/pages/LandingPage';
import { PrivacyPage } from '@/pages/PrivacyPage';
import { SupportPublicPage } from '@/pages/SupportPublicPage';

const VIEW_TITLES: Record<AppView, string> = {
  home: 'Accueil',
  courses: 'Cours',
  qcm: 'QCM',
  calendar: 'Emploi du temps',
  homework: 'Devoirs',
  grades: 'Notes',
  mail: 'Boîte mail',
  forum: 'Forum',
  td: 'Forum',
  feedback: 'Feedback',
  projects: 'Projets',
  assos: 'Assos',
  profile: 'Mon profil',
  sync: 'Synchronisation',
  settings: 'Paramètres',
  admin: 'Modération',
  dev: 'Console Dev',
};

function parseHashRoute(): PublicRoute {
  const h = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (h === 'app' || h.startsWith('access_token=') || h.startsWith('error=')) return 'app';
  if (h === 'confidentialite' || h === 'privacy') return 'privacy';
  if (h === 'soutien' || h === 'support') return 'support';
  if (typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:') {
    return 'app';
  }
  return 'landing';
}

export function App() {
  const hydrate = useAppStore((s) => s.hydrate);
  const refreshExtensionBridge = useAppStore((s) => s.refreshExtensionBridge);
  const ingestBoostcampSyncPayload = useAppStore((s) => s.ingestBoostcampSyncPayload);
  const view = useAppStore((s) => s.view);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const activeQcm = useAppStore((s) => s.activeQcm);
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);
  const setCmdOpen = useAppStore((s) => s.setCmdOpen);
  const announcement = useAppStore((s) => s.announcement);
  const simulatedRole = useAppStore((s) => s.simulatedRole);
  const setSimulatedRole = useAppStore((s) => s.setSimulatedRole);
  const devMobilePreview = useAppStore((s) => s.devMobilePreview);
  const setDevMobilePreview = useAppStore((s) => s.setDevMobilePreview);
  const mobilePreLoginSeen = useAppStore((s) => s.mobilePreLoginSeen);
  const setMobilePreLoginSeen = useAppStore((s) => s.setMobilePreLoginSeen);
  const receiveQrTransfer = useAppStore((s) => s.receiveQrTransfer);
  const toast = useAppStore((s) => s.toast);

  const [route, setRoute] = useState<PublicRoute>(() => parseHashRoute());
  const [isNarrowScreen, setIsNarrowScreen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 900px)').matches : false
  );

  useEffect(() => {
    void hydrate().then(() => {
      void refreshExtensionBridge(true);
    });
  }, [hydrate, refreshExtensionBridge]);

  useEffect(() => {
    const unsub = subscribeExtensionBridgeEvents((ev) => {
      if (ev.type === 'BB_EXT_READY') {
        void refreshExtensionBridge(true);
      } else if (ev.type === 'BB_BRIDGE_PROGRESS' && ev.payload && typeof ev.payload === 'object') {
        const p = ev.payload as { percent?: number; message?: string };
        useAppStore.setState({
          syncing: true,
          syncProgress: typeof p.percent === 'number' ? p.percent : null,
          syncStatusText: typeof p.message === 'string' ? p.message : '',
        });
      } else if (ev.type === 'BB_BRIDGE_PUSH_SNAPSHOT' && ev.payload && typeof ev.payload === 'object') {
        if (!useAppStore.getState().demoMode) {
          void ingestBoostcampSyncPayload(ev.payload as BoostcampSyncPayload, true);
        }
      }
    });
    return unsub;
  }, [refreshExtensionBridge, ingestBoostcampSyncPayload]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
    const onChange = (e: MediaQueryListEvent) => setIsNarrowScreen(e.matches);
    setIsNarrowScreen(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const checkReceive = () => {
      const hash = window.location.hash;
      const idx = hash.indexOf('receive=');
      if (idx === -1) return;
      const token = hash.slice(idx + 8).split('&')[0];
      const res = decodeTransferToken(token);
      if (res.ok) {
        receiveQrTransfer(res.payload.fileIds, res.payload.sender);
        window.location.hash = '#/app';
      }
    };
    checkReceive();
    window.addEventListener('hashchange', checkReceive);
    return () => window.removeEventListener('hashchange', checkReceive);
  }, [receiveQrTransfer]);

  const isMobileMode = isNarrowScreen || devMobilePreview;
  const isPcDevFrame = !isNarrowScreen && devMobilePreview;

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('sb-collapsed', route === 'app' && !isMobileMode && sidebarCollapsed);
    document.body.classList.toggle('in-qcm', route === 'app' && Boolean(activeQcm));
  }, [route, isMobileMode, sidebarCollapsed, activeQcm]);

  const navigate = (next: PublicRoute) => {
    const hashMap: Record<PublicRoute, string> = {
      landing: '#/',
      app: '#/app',
      privacy: '#/confidentialite',
      support: '#/soutien',
    };
    window.location.hash = hashMap[next];
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  if (route === 'landing') {
    return (
      <>
        <LandingPage
          onOpenApp={() => navigate('app')}
          onOpenPrivacy={() => navigate('privacy')}
          onOpenSupport={() => navigate('support')}
        />
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  if (route === 'privacy') {
    return (
      <>
        <PrivacyPage onBack={() => navigate('landing')} onOpenApp={() => navigate('app')} />
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  if (route === 'support') {
    return (
      <>
        <SupportPublicPage onBack={() => navigate('landing')} onOpenApp={() => navigate('app')} />
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  const appShell =
    isMobileMode && !mobilePreLoginSeen ? (
      <MobilePreLogin />
    ) : (
      <div className={`app ${isMobileMode ? 'is-mobile-mode' : ''}`}>
        <Sidebar isMobileMode={isMobileMode} />

        <div className="main-col">
          {/* ChatGPT-style Mobile Top Bar (1 line: drawer ≡ + title + Search) */}
          <div className="mob-bar">
            <button
              type="button"
              className="btn-circle sm"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir la barre latérale"
            >
              <Menu className="ic" />
            </button>
            <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.02em' }}>
              {VIEW_TITLES[view]}
            </div>
            <button
              type="button"
              className="btn-circle sm"
              onClick={() => setCmdOpen(true)}
              aria-label="Rechercher"
            >
              <Search className="ic" />
            </button>
          </div>

          {announcement.active && (
            <div
              className={`global-banner ${
                announcement.level === 'warn'
                  ? 'is-warn'
                  : announcement.level === 'err'
                    ? 'is-err'
                    : ''
              }`}
            >
              <span>{announcement.text}</span>
              <span className="mono dim" style={{ fontSize: 11 }}>Annonce officielle</span>
            </div>
          )}

          {simulatedRole && (
            <div className="global-banner is-warn">
              <span>Mode aperçu Dev actif : interface affichée en tant que <strong>{simulatedRole}</strong>.</span>
              <button type="button" className="btn btn-sm" onClick={() => setSimulatedRole(null)}>
                Quitter l’aperçu
              </button>
            </div>
          )}

          <main style={{ flex: 1, minWidth: 0 }}>
            {view === 'home' && <HomeView isMobileMode={isMobileMode} />}
            {view === 'courses' && <CoursesView isMobileMode={isMobileMode} />}
            {view === 'qcm' && <QcmView isMobileMode={isMobileMode} />}
            {view === 'calendar' && <CalendarView isMobileMode={isMobileMode} />}
            {view === 'homework' && <HomeworkView />}
            {view === 'grades' && <GradesView />}
            {view === 'mail' && <MailView isMobileMode={isMobileMode} />}
            {(view === 'forum' || view === 'td') && <ForumView />}
            {view === 'feedback' && <FeedbackView />}
            {view === 'projects' && <ProjectsView />}
            {view === 'assos' && <AssosView />}
            {view === 'profile' && <ProfileView />}
            {view === 'sync' && <SyncView isMobileMode={isMobileMode} />}
            {view === 'settings' && <SettingsView isMobileMode={isMobileMode} />}
            {view === 'admin' && <AdminView />}
            {view === 'dev' && (
              <DevView
                isMobileMode={isMobileMode}
                isPcDevFrame={isPcDevFrame}
                onGoLanding={() => {
                  setDevMobilePreview(false);
                  navigate('landing');
                }}
              />
            )}
          </main>
        </div>

        <CommandPalette isMobileMode={isMobileMode} />
      </div>
    );

  if (isPcDevFrame) {
    return (
      <div className="dev-mobile-stage">
        <div className="dev-mobile-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="role-pill is-dev">Mode Mobile Dev sur PC · 390 × 844</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setMobilePreLoginSeen(!mobilePreLoginSeen)}
            >
              {mobilePreLoginSeen ? 'Voir écran pré-connexion' : 'Passer à l’app mobile'}
            </button>
          </div>
          <button type="button" className="btn btn-brand btn-sm" onClick={() => setDevMobilePreview(false)}>
            <Laptop className="ic-sm" /> Revenir en vue Desktop
          </button>
        </div>

        <div className="dev-phone-frame">{appShell}</div>

        <PdfReaderModal />
        <SupportPetitionModal onNavigateSupportPage={() => navigate('support')} />
        <OnboardingModal />
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  return (
    <>
      {appShell}
      <PdfReaderModal />
      <SupportPetitionModal onNavigateSupportPage={() => navigate('support')} />
      <OnboardingModal />
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
