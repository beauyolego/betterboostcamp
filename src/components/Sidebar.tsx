import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CheckSquare,
  ExternalLink,
  FolderOpen,
  Globe,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sun,
  Terminal,
  User,
  UserPlus,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import logoPng from '@/assets/logo-betterboostcamp.png';
import { useAppStore } from '@/store/useAppStore';
import { isSupabaseConfigured } from '@/lib/supabaseClient';
import type { AppView } from '@/lib/types';

interface SidebarProps {
  isMobileMode: boolean;
}

export function Sidebar({ isMobileMode }: SidebarProps) {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const mobileMenuOpen = useAppStore((s) => s.mobileMenuOpen);
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);
  const setCmdOpen = useAppStore((s) => s.setCmdOpen);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const profile = useAppStore((s) => s.profile);
  const cloudConnected = useAppStore((s) => s.cloudConnected);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);
  const signOutUser = useAppStore((s) => s.signOutUser);
  const simulatedRole = useAppStore((s) => s.simulatedRole);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const syncing = useAppStore((s) => s.syncing);
  const lastSyncLabel = useAppStore((s) => s.lastSyncLabel);
  const triggerSync = useAppStore((s) => s.triggerSync);
  const homeworks = useAppStore((s) => s.homeworks);
  const mails = useAppStore((s) => s.mails);
  const showToast = useAppStore((s) => s.showToast);

  const [openMenu, setOpenMenu] = useState<'none' | 'portals' | 'user' | 'notifs'>('none');
  const menuRef = useRef<HTMLDivElement>(null);

  const effectiveRole = simulatedRole ?? profile.role;
  const openHwCount = homeworks.filter((h) => !h.done).length;
  const unreadP1Count = mails.filter((m) => !m.read && m.priority === 'P1').length;
  const initials = `${profile.firstName?.[0] ?? 'E'}${profile.lastName?.[0] ?? 'C'}`.toUpperCase();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !isMobileMode) {
        e.preventDefault();
        toggleSidebar();
      } else if (e.key === 'Escape') {
        setOpenMenu('none');
        if (mobileMenuOpen) setMobileMenuOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [toggleSidebar, isMobileMode, mobileMenuOpen, setMobileMenuOpen]);

  const navPrimary: Array<{ id: AppView; label: string; icon: typeof Home; count?: number }> = [
    { id: 'home', label: 'Accueil', icon: LayoutGrid },
    { id: 'courses', label: 'Cours', icon: FolderOpen },
    { id: 'qcm', label: 'QCM', icon: BookOpen },
    { id: 'calendar', label: 'Emploi du temps', icon: Calendar },
    { id: 'homework', label: 'Devoirs', icon: CheckSquare, count: openHwCount || undefined },
    { id: 'grades', label: 'Notes', icon: BarChart3 },
  ];

  const navSoon: Array<{ id: AppView; label: string; icon: typeof Users; toastMsg: string }> = [
    { id: 'projects', label: 'Projets', icon: Users, toastMsg: 'Projets — bientôt disponible' },
    { id: 'assos', label: 'Assos', icon: UserPlus, toastMsg: 'Assos (Glyps) — bientôt connecté' },
  ];

  const go = (v: AppView) => {
    setView(v);
    setOpenMenu('none');
    setMobileMenuOpen(false);
  };

  return (
    <>
      {isMobileMode && mobileMenuOpen && (
        <div
          className="sb-mobile-backdrop"
          onClick={() => {
            setOpenMenu('none');
            setMobileMenuOpen(false);
          }}
        />
      )}

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Navigation principale" ref={menuRef}>
        <div className="sb-top">
          <div className="sb-wordmark">
            Better<span>Boostcamp</span>
          </div>

          {isMobileMode ? (
            <button
              type="button"
              className="sb-toggle"
              onClick={() => setMobileMenuOpen(false)}
              title="Fermer le menu"
              aria-label="Fermer le menu"
            >
              <X className="ic" />
            </button>
          ) : (
            <>
              <button
                type="button"
                className="sb-toggle"
                onClick={toggleSidebar}
                title="Réduire la barre latérale (Ctrl+B)"
                aria-label="Réduire la barre latérale"
              >
                <PanelLeftClose className="ic" />
              </button>

              <button
                type="button"
                className="sb-collapsed-brand"
                onClick={toggleSidebar}
                title="Déplier la barre latérale (Ctrl+B)"
                aria-label="Déplier la barre latérale"
              >
                <img className="logo-mark" src={logoPng} alt="BetterBoostcamp" />
                <PanelLeftOpen className="ic expand-ic" />
              </button>
            </>
          )}
        </div>

        {/* Recherche : sur mobile = vrai champ tactile plein largeur façon ChatGPT mobile */}
        {isMobileMode ? (
          <button
            type="button"
            className="sb-search-mobile"
            onClick={() => {
              setMobileMenuOpen(false);
              setCmdOpen(true);
            }}
          >
            <Search className="ic" />
            <span>Rechercher cours, PDF, QCM…</span>
          </button>
        ) : (
          <button
            type="button"
            className="sb-search"
            onClick={() => setCmdOpen(true)}
            title="Rechercher dans les PDF, QCM et actions (Ctrl+K)"
          >
            <Search className="ic" />
            <span className="lbl">Rechercher</span>
            <span className="key">Ctrl+K</span>
          </button>
        )}

        <nav className="nav" style={{ overflowY: 'auto', flex: 1 }}>
          {navPrimary.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${view === item.id ? 'active' : ''}`}
                onClick={() => go(item.id)}
                title={item.label}
              >
                <Icon className="ic" />
                <span className="lbl">{item.label}</span>
                {item.count !== undefined && <span className="nav-num">{item.count}</span>}
              </button>
            );
          })}

          <div className="nav-sep" />

          <button
            type="button"
            className={`nav-btn ${view === 'mail' ? 'active' : ''}`}
            onClick={() => go('mail')}
            title="Boîte mail"
          >
            <Mail className="ic" />
            <span className="lbl">Boîte mail</span>
            {unreadP1Count > 0 && <span className="nav-num is-brand">{unreadP1Count}</span>}
          </button>

          <button
            type="button"
            className={`nav-btn ${view === 'forum' || view === 'td' ? 'active' : ''}`}
            onClick={() => go('forum')}
            title="Forum ECE (Alertes campus, QCM promo, Q&A)"
          >
            <MessageSquare className="ic" />
            <span className="lbl">Forum</span>
          </button>

          {navSoon.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-btn nav-soon ${view === item.id ? 'active' : ''}`}
                onClick={() => {
                  go(item.id);
                  showToast(item.toastMsg);
                }}
                title={`${item.label} — Bientôt disponible`}
              >
                <Icon className="ic" />
                <span className="lbl">{item.label}</span>
                <span className="soon-tag">Bientôt</span>
              </button>
            );
          })}
        </nav>

        <div className="sb-foot">
          {(syncing || simulatedOffline) && (
            <button
              type="button"
              className="sb-sync-live"
              onClick={() => go('sync')}
              title={simulatedOffline ? 'Hors ligne (cache local)' : 'Synchronisation en cours'}
            >
              {simulatedOffline ? <WifiOff className="ic-sm" /> : <i />}
              <span>{simulatedOffline ? 'Hors ligne · Cache' : 'Synchronisation…'}</span>
            </button>
          )}

          <button
            type="button"
            className={`sb-foot-btn ${view === 'feedback' ? 'open' : ''}`}
            onClick={() => go('feedback')}
            title="Donner mon avis aux devs (5 questions)"
          >
            <MessageSquarePlus className="ic" />
            <span className="lbl">Feedback</span>
          </button>

          <button
            type="button"
            className={`sb-foot-btn ${openMenu === 'portals' ? 'open' : ''}`}
            onClick={() => setOpenMenu(openMenu === 'portals' ? 'none' : 'portals')}
            title="Portails ECE"
          >
            <Globe className="ic" />
            <span className="lbl">Portails ECE</span>
            <span className="arr">↗</span>
          </button>

          <div className="sb-bottom-row">
            <button
              type="button"
              className={`sb-user-btn ${openMenu === 'user' ? 'open' : ''}`}
              onClick={() => setOpenMenu(openMenu === 'user' ? 'none' : 'user')}
              title="Profil, Glyps, synchronisation et paramètres"
            >
              <div className="avatar">{initials}</div>
              <div className="sb-user-meta">
                <div className="sb-user-name">
                  {profile.firstName} {profile.lastName}
                </div>
                <div className="sb-user-sub">
                  {profile.tdGroup || (profile.email ? 'Connecté ECE' : 'Non connecté')}
                </div>
              </div>
            </button>

            <div className="sb-utils">
              <button
                type="button"
                className="btn-circle sm"
                onClick={() => setOpenMenu(openMenu === 'notifs' ? 'none' : 'notifs')}
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="ic" />
                {unreadP1Count > 0 && <span className="notif-pip" />}
              </button>
              {/* Sur mobile, le réglage Clair/Sombre est déplacé dans Paramètres (v2.11) */}
              {!isMobileMode && (
                <button
                  type="button"
                  className="btn-circle sm"
                  onClick={toggleTheme}
                  title={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
                  aria-label="Changer le thème"
                >
                  {theme === 'dark' ? <Sun className="ic" /> : <Moon className="ic" />}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Portails ECE Popover */}
        {openMenu === 'portals' && (
          <div
            className="popover sb-local-popover"
            style={{ left: !isMobileMode && sidebarCollapsed ? 64 : 12, bottom: 110, width: 236 }}
          >
            <div className="pop-pad">
              {[
                { name: 'Boostcamp (Omnes)', url: 'https://boostcamp.omneseducation.com/' },
                {
                  name: 'Planning Omnes',
                  url:
                    useAppStore.getState().storageSettings.personalPlanningUrl?.trim() ||
                    'https://planning-paris.omneseducation.com/etudiant',
                },
                { name: 'Outlook Web', url: 'https://outlook.office.com/' },
                { name: 'Projets ECE', url: 'https://projets-ece.fr/' },
                { name: 'Glyps (Assos ECE)', url: 'https://ece.glyps.fr/portal/home' },
              ].map((p) => (
                <a
                  key={p.name}
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="pop-item"
                  onClick={() => setOpenMenu('none')}
                >
                  <span>{p.name}</span>
                  <ExternalLink className="ic-sm dim" />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Notifications Popover */}
        {openMenu === 'notifs' && (
          <div
            className="popover sb-local-popover"
            style={{ left: !isMobileMode && sidebarCollapsed ? 64 : 12, bottom: 72, width: 266 }}
          >
            <div className="pop-pad">
              <div style={{ padding: '6px 10px', fontSize: 12, fontWeight: 600 }}>Notifications</div>
              {mails.filter((m) => m.priority === 'P1').length === 0 ? (
                <div className="dim" style={{ padding: '8px 10px', fontSize: 12.5 }}>
                  Aucune alerte urgente.
                </div>
              ) : (
                mails
                  .filter((m) => m.priority === 'P1')
                  .slice(0, 3)
                  .map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="pop-item"
                      onClick={() => {
                        useAppStore.getState().openMail(m.id);
                        setOpenMenu('none');
                        setMobileMenuOpen(false);
                      }}
                    >
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {m.subject}
                      </span>
                      <span className="mono dim" style={{ fontSize: 11 }}>{m.at}</span>
                    </button>
                  ))
              )}
            </div>
          </div>
        )}

        {/* ChatGPT-style Bottom-Left Profile Dropdown (NO Mode Démo & NO Mode Mobile PC here!) */}
        {openMenu === 'user' && (
          <div
            className="popover sb-local-popover"
            style={{ left: !isMobileMode && sidebarCollapsed ? 64 : 12, bottom: 72, width: 252 }}
          >
            <div className="pop-pad">
              <button type="button" className="pop-item" onClick={() => go('profile')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <User className="ic-sm" /> Mon profil
                </span>
                {profile.pseudo && <span className="mono dim" style={{ fontSize: 11 }}>@{profile.pseudo}</span>}
              </button>

              <a
                href="https://ece.glyps.fr/portal/home"
                target="_blank"
                rel="noreferrer"
                className="pop-item"
                onClick={() => setOpenMenu('none')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <UserPlus className="ic-sm" /> Glyps · Assos
                </span>
                <span className="dim" style={{ fontSize: 11 }}>Bientôt ↗</span>
              </a>

              <button type="button" className="pop-item" onClick={() => go('sync')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <RefreshCw className="ic-sm" /> Synchronisation
                </span>
                <span className="mono dim" style={{ fontSize: 11 }}>{lastSyncLabel}</span>
              </button>

              <button type="button" className="pop-item" onClick={() => go('settings')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Settings className="ic-sm" /> Paramètres
                </span>
                <span className="dim">→</span>
              </button>

              {/* Admin conserve 100 % de ses droits sur mobile comme sur PC */}
              {(effectiveRole === 'admin' || effectiveRole === 'dev') && (
                <>
                  <div className="pop-sep" />
                  <button type="button" className="pop-item" onClick={() => go('admin')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <Shield className="ic-sm" /> Modération
                    </span>
                    <span className="role-pill is-admin">Admin</span>
                  </button>
                </>
              )}

              {/* Console Dev strictement réservée au PC (masquée sur vrai mobile) */}
              {effectiveRole === 'dev' && !isMobileMode && (
                <button type="button" className="pop-item" onClick={() => go('dev')}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Terminal className="ic-sm" /> Console Dev
                  </span>
                  <span className="role-pill is-dev">Dev</span>
                </button>
              )}

              {!isMobileMode && (
                <>
                  <div className="pop-sep" />
                  <button
                    type="button"
                    className="pop-item"
                    onClick={() => {
                      triggerSync();
                      setOpenMenu('none');
                    }}
                  >
                    <span>Actualiser Boostcamp</span>
                  </button>
                </>
              )}

              <div className="pop-sep" />
              {isSupabaseConfigured && !cloudConnected ? (
                <button
                  type="button"
                  className="pop-item"
                  onClick={() => {
                    setOnboardingOpen(true);
                    setOpenMenu('none');
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--brand)', fontWeight: 500 }}>
                    <LogIn className="ic-sm" /> Se connecter (@edu.ece.fr)
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  className="pop-item"
                  onClick={() => {
                    void signOutUser();
                    setOpenMenu('none');
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--err)' }}>
                    <LogOut className="ic-sm" /> Se déconnecter
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
