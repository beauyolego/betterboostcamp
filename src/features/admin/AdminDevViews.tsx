import { useEffect, useState } from 'react';
import {
  Activity,
  Download,
  ExternalLink,
  Eye,
  Fingerprint,
  FlaskConical,
  Lock,
  LogIn,
  Megaphone,
  MessageSquareHeart,
  RefreshCw,
  Save,
  Shield,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { buildSupportExportJson } from '@/lib/petition';
import { isSupabaseConfigured } from '@/lib/supabaseClient';
import { fetchUserFeedbacksDevCloud } from '@/lib/communityClient';
import type { FeatureFlags, UserFeedbackEntry, UserRole } from '@/lib/types';

export function AdminView() {
  const reports = useAppStore((s) => s.reports);
  const tdRequests = useAppStore((s) => s.tdRequests);
  const parserHealth = useAppStore((s) => s.parserHealth);
  const announcement = useAppStore((s) => s.announcement);
  const supportSignatures = useAppStore((s) => s.supportSignatures);
  const resolveReport = useAppStore((s) => s.resolveReport);
  const handleTdRequest = useAppStore((s) => s.handleTdRequest);
  const updateAnnouncement = useAppStore((s) => s.updateAnnouncement);
  const showToast = useAppStore((s) => s.showToast);

  const [bannerText, setBannerText] = useState(announcement.text);
  const [bannerLevel, setBannerLevel] = useState(announcement.level);

  const openReports = reports.filter((r) => !r.resolved);
  const pendingTd = tdRequests.filter((r) => r.status === 'pending');

  const exportSupport = () => {
    const verificationUrl = `${window.location.origin}${window.location.pathname}#/soutien`;
    const json = buildSupportExportJson(supportSignatures, verificationUrl);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `soutien-verifie-${supportSignatures.length}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Registre de soutien vérifié exporté');
  };

  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Modération</h1>
          <span className="status-txt is-warn">
            <i />Accès Admin · Modération anti-récidive, annonces globales & santé parseurs
          </span>
        </div>
        <button type="button" className="btn btn-sm" onClick={exportSupport}>
          <Download className="ic-sm" /> Exporter soutien ({supportSignatures.length})
        </button>
      </header>

      <div className="editorial-stack">
        {/* 1. Bandeau global */}
        <section className="editorial-section">
          <div className="sec-head">
            <h2 className="sec-h2" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Megaphone className="ic-sm" style={{ color: 'var(--brand)' }} />
              Bandeau d’annonce / incident global
            </h2>
            <span className={`status-txt ${announcement.active ? 'is-brand' : ''}`}>
              <i />{announcement.active ? 'Actif' : 'Masqué'}
            </span>
          </div>
          <div className="field">
            <label htmlFor="ann-text">Message affiché en haut de l’application</label>
            <input
              id="ann-text"
              className="input"
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
            />
          </div>
          <div className="toolbar-grp" style={{ justifyContent: 'space-between' }}>
            <div className="seg quiet">
              {(['brand', 'warn', 'err'] as const).map((lvl) => (
                <button key={lvl} type="button" className={bannerLevel === lvl ? 'active' : ''} onClick={() => setBannerLevel(lvl)}>
                  {lvl === 'brand' ? 'Info' : lvl === 'warn' ? 'Incident' : 'Critique'}
                </button>
              ))}
            </div>
            <div className="toolbar-grp">
              {announcement.active && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateAnnouncement({ active: false })}>
                  Masquer
                </button>
              )}
              <button
                type="button"
                className="btn btn-brand btn-sm"
                onClick={() => updateAnnouncement({ active: true, text: bannerText, level: bannerLevel })}
              >
                Publier
              </button>
            </div>
          </div>
        </section>

        {/* 2. Signalements */}
        <section className="editorial-section">
          <div className="sec-head">
            <h2 className="sec-h2">Messages & QCM signalés</h2>
            <span className="mono dim" style={{ fontSize: 12 }}>{openReports.length}</span>
          </div>
          {openReports.length === 0 ? (
            <div className="dim" style={{ fontSize: 13 }}>Aucun signalement en attente.</div>
          ) : (
            openReports.map((r) => (
              <div key={r.id} className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <strong>{r.authorName}</strong>{' '}
                    <span className="mono dim" style={{ fontSize: 12 }}>({r.authorEmail})</span>
                  </div>
                  <span className="mono" style={{ fontSize: 12, color: r.kind === 'message' ? 'var(--err)' : 'var(--warn)' }}>
                    {r.kind === 'message' ? `Récidive #${r.strikes}` : 'QCM signalé'}
                  </span>
                </div>
                <div className="mono dim" style={{ fontSize: 11.5 }}>{r.context}</div>
                <div style={{ fontSize: 13.5 }}>{r.excerpt}</div>
                <div className="toolbar-grp">
                  {r.kind === 'message' ? (
                    <>
                      <button type="button" className="btn btn-sm" onClick={() => resolveReport(r.id, 'Mute 24 h')}>
                        Mute 24 h
                      </button>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => resolveReport(r.id, 'Ban anti-récidive')}>
                        Ban anti-récidive
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-brand btn-sm" onClick={() => resolveReport(r.id, 'Question QCM masquée/corrigée')}>
                      Masquer / Corriger QCM
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => resolveReport(r.id, 'Signalement ignoré')}>
                    Ignorer
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        {/* 3. Demandes de changement TD */}
        <section className="editorial-section">
          <div className="sec-head">
            <h2 className="sec-h2">Demandes de changement de TD</h2>
            <span className="mono dim" style={{ fontSize: 12 }}>{pendingTd.length}</span>
          </div>
          {pendingTd.length === 0 ? (
            <div className="dim" style={{ fontSize: 13 }}>Aucune demande en attente.</div>
          ) : (
            pendingTd.map((req) => (
              <div key={req.id} className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <strong>{req.studentName}</strong>
                  <div className="mono dim" style={{ fontSize: 12 }}>
                    {req.studentEmail} · <strong style={{ color: 'var(--text)' }}>{req.fromTd} → {req.toTd}</strong>
                  </div>
                </div>
                <div className="muted" style={{ fontSize: 13 }}>{req.reason}</div>
                <div className="toolbar-grp">
                  <button type="button" className="btn btn-brand btn-sm" onClick={() => handleTdRequest(req.id, true)}>
                    Approuver
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => handleTdRequest(req.id, false)}>
                    Refuser
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        {/* 4. Santé des parseurs */}
        <section className="editorial-section">
          <div className="sec-head">
            <h2 className="sec-h2" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Activity className="ic-sm" style={{ color: 'var(--brand)' }} />
              Santé des parseurs (lecture seule)
            </h2>
            <span className="dim" style={{ fontSize: 12 }}>Télémétrie anonyme</span>
          </div>
          <div>
            {parserHealth.map((ph) => (
              <div key={ph.id} className="row lined">
                <div className="row-body">
                  <div className="row-title" style={{ fontSize: 13.5 }}>{ph.name}</div>
                  <div className="row-sub">{ph.detail}</div>
                </div>
                <span
                  className={`mono status-txt ${
                    ph.status === 'ok' ? 'is-brand' : ph.status === 'degraded' ? 'is-warn' : ''
                  }`}
                >
                  <i />{ph.rate}%
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

interface DevViewProps {
  isMobileMode?: boolean;
  isPcDevFrame?: boolean;
  onGoLanding: () => void;
}

export function DevView({ isMobileMode = false, isPcDevFrame = false, onGoLanding }: DevViewProps) {
  const managedUsers = useAppStore((s) => s.managedUsers);
  const auditLog = useAppStore((s) => s.auditLog);
  const flags = useAppStore((s) => s.flags);
  const remoteSelectors = useAppStore((s) => s.remoteSelectors);
  const demoMode = useAppStore((s) => s.demoMode);
  const cloudConnected = useAppStore((s) => s.cloudConnected);
  const devPasskeyRequired = useAppStore((s) => s.devPasskeyRequired);
  const devPasskeyUnlockedUntil = useAppStore((s) => s.devPasskeyUnlockedUntil);
  const simulatedRole = useAppStore((s) => s.simulatedRole);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const devMobilePreview = useAppStore((s) => s.devMobilePreview);

  const setDemoMode = useAppStore((s) => s.setDemoMode);
  const verifyDevTouchId = useAppStore((s) => s.verifyDevTouchId);
  const changeUserRole = useAppStore((s) => s.changeUserRole);
  const toggleFeatureFlag = useAppStore((s) => s.toggleFeatureFlag);
  const saveRemoteSelectors = useAppStore((s) => s.saveRemoteSelectors);
  const setSimulatedRole = useAppStore((s) => s.setSimulatedRole);
  const setSimulatedOffline = useAppStore((s) => s.setSimulatedOffline);
  const setDevMobilePreview = useAppStore((s) => s.setDevMobilePreview);
  const setMobilePreLoginSeen = useAppStore((s) => s.setMobilePreLoginSeen);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);

  const [selectorsDraft, setSelectorsDraft] = useState(remoteSelectors);
  const [feedbacks, setFeedbacks] = useState<UserFeedbackEntry[]>([]);
  const [fbLoading, setFbLoading] = useState(false);

  const loadFeedbacks = async () => {
    if (!isSupabaseConfigured || !cloudConnected) return;
    setFbLoading(true);
    try {
      const list = await fetchUserFeedbacksDevCloud();
      setFeedbacks(list);
    } finally {
      setFbLoading(false);
    }
  };

  useEffect(() => {
    void loadFeedbacks();
  }, [cloudConnected]);

  const exportFeedbacksJson = () => {
    const blob = new Blob([JSON.stringify(feedbacks, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `betterboostcamp-feedbacks-${feedbacks.length}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Console Dev strictement indisponible sur vrai mobile (v2.11)
  if (isMobileMode && !isPcDevFrame) {
    return (
      <div className="page-wrap centered">
        <header className="page-head">
          <div className="page-head-left">
            <h1 className="page-h1">Console Dev</h1>
          </div>
        </header>
        <div className="panel panel-pad" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Lock className="ic" style={{ color: 'var(--brand)' }} />
          <span className="muted" style={{ fontSize: 13.5 }}>
            La Console Dev est accessible uniquement sur ordinateur (les outils de Modération Admin restent disponibles sur mobile).
          </span>
        </div>
      </div>
    );
  }

  const flagMeta: Array<{ key: keyof FeatureFlags; label: string; desc: string }> = [
    { key: 'assosGlyps', label: 'Assos & badges Glyps', desc: 'Active l’onglet Assos et la lecture des cotisations' },
    { key: 'canalTd', label: 'Canal TD collaboratif', desc: 'Discussion privée et partage packs 50/100/250/1 000' },
    { key: 'promoLibrary', label: 'Bibliothèque QCM promo', desc: 'Catalogue officiel certifié par les devs' },
    { key: 'geminiMultimodal', label: 'Mode multimodal Gemini', desc: 'Analyse image pour schémas & PDF scannés' },
    { key: 'maintenanceMode', label: 'Kill Switch maintenance', desc: 'Coupe les écritures réseau en urgence' },
  ];

  const needsTouchIdUnlock =
    devPasskeyRequired && (!devPasskeyUnlockedUntil || devPasskeyUnlockedUntil < Date.now());

  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Console Dev</h1>
          <span className="status-txt is-brand">
            <i />
            {isSupabaseConfigured && cloudConnected
              ? 'Rôle dev vérifié côté serveur (Supabase Paris · RLS + SECURITY DEFINER)'
              : 'Mode local pré-Supabase · Configure les secrets GitHub Actions pour activer la vérif serveur'}
          </span>
        </div>
      </header>

      {needsTouchIdUnlock && (
        <div className="home-sync-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Fingerprint className="ic" style={{ color: 'var(--brand)' }} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>Double verrou Touch ID actif</div>
              <div className="dim" style={{ fontSize: 12 }}>Valide ton empreinte pour autoriser les actions critiques (rôles, Kill Switch).</div>
            </div>
          </div>
          <button type="button" className="btn btn-brand btn-sm" onClick={() => void verifyDevTouchId()}>
            <Fingerprint className="ic-sm" /> Déverrouiller (Touch ID)
          </button>
        </div>
      )}

      <div className="editorial-stack">
        {/* 1. Outils de test & aperçus (Mode Démo, Mode Mobile PC, 1re connexion, Vitrine publique) */}
        <section className="editorial-section">
          <div className="sec-head">
            <h2 className="sec-h2" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Eye className="ic-sm" style={{ color: 'var(--brand)' }} />
              Tests, Mode Démo & Aperçu Mobile
            </h2>
          </div>

          <div className="row lined">
            <div className="row-body">
              <div className="row-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <FlaskConical className="ic-sm" style={{ color: 'var(--brand)' }} />
                Mode Démo (données fictives)
              </div>
              <div className="row-sub">Injecte des cours, notes, mails et QCM de test sans écraser tes vraies données</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={demoMode}
              aria-label="Activer le Mode Démo"
              className="switch"
              onClick={() => setDemoMode(!demoMode)}
            />
          </div>

          <div className="row lined">
            <div className="row-body">
              <div className="row-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Smartphone className="ic-sm" style={{ color: 'var(--brand)' }} />
                Mode Mobile sur PC (cadre 390 px)
              </div>
              <div className="row-sub">Teste la version mobile complète directement sur ordinateur</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={devMobilePreview}
              aria-label="Activer le Mode Mobile sur PC"
              className="switch"
              onClick={() => setDevMobilePreview(!devMobilePreview)}
            />
          </div>

          <div className="row lined">
            <div className="row-body">
              <div className="row-title">Simuler hors ligne</div>
              <div className="row-sub">Teste la lecture depuis le cache local IndexedDB</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={simulatedOffline}
              className="switch"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
            />
          </div>

          <div className="toolbar-grp" style={{ paddingTop: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setOnboardingOpen(true)}
            >
              <LogIn className="ic-sm" /> Revoir la 1re connexion
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setMobilePreLoginSeen(false);
                setDevMobilePreview(true);
              }}
            >
              <Smartphone className="ic-sm" /> Revoir l’écran pré-connexion mobile
            </button>
            <button type="button" className="btn btn-sm" onClick={onGoLanding}>
              <ExternalLink className="ic-sm" /> Page vitrine publique
            </button>
          </div>

          <div className="toolbar-grp" style={{ paddingTop: 4 }}>
            <span className="dim" style={{ fontSize: 12 }}>Simuler un rôle :</span>
            <button type="button" className={`btn btn-sm ${simulatedRole === null ? 'btn-brand' : ''}`} onClick={() => setSimulatedRole(null)}>
              Mon rôle (dev)
            </button>
            <button type="button" className={`btn btn-sm ${simulatedRole === 'admin' ? 'btn-brand' : ''}`} onClick={() => setSimulatedRole('admin')}>
              Voir en admin
            </button>
            <button type="button" className={`btn btn-sm ${simulatedRole === 'student' ? 'btn-brand' : ''}`} onClick={() => setSimulatedRole('student')}>
              Voir en student
            </button>
          </div>
        </section>

        {/* 2. Feature Flags */}
        <section className="editorial-section">
          <div className="sec-head">
            <h2 className="sec-h2">Feature Flags & Kill Switches</h2>
          </div>
          <div>
            {flagMeta.map((f) => (
              <div key={f.key} className="row lined">
                <div className="row-body">
                  <div className="row-title" style={{ fontSize: 13.5 }}>{f.label}</div>
                  <div className="row-sub">{f.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={flags[f.key]}
                  className="switch"
                  onClick={() => toggleFeatureFlag(f.key)}
                />
              </div>
            ))}
          </div>
        </section>

        {/* 3. Gestion des rôles */}
        <section className="editorial-section">
          <div className="sec-head">
            <h2 className="sec-h2" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Shield className="ic-sm" style={{ color: 'var(--brand)' }} />
              Gestion des rôles (serveur Supabase en Lot 2)
            </h2>
          </div>
          {managedUsers.length === 0 ? (
            <div className="dim" style={{ fontSize: 13 }}>
              Aucun utilisateur chargé (active le Mode Démo ci-dessus ou connecte Supabase en Lot 2).
            </div>
          ) : (
            <div>
              {managedUsers.map((u) => (
                <div key={u.id} className="row lined">
                  <div className="row-body">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="row-title">{u.name}</span>
                      <span className={`role-pill ${u.role === 'dev' ? 'is-dev' : u.role === 'admin' ? 'is-admin' : ''}`}>
                        {u.role}
                      </span>
                    </div>
                    <div className="row-sub mono">{u.email} · {u.tdGroup}</div>
                  </div>
                  <select
                    className="select"
                    style={{ width: 126, height: 32 }}
                    value={u.role}
                    onChange={(e) => changeUserRole(u.id, e.target.value as UserRole)}
                  >
                    <option value="student">student</option>
                    <option value="admin">admin</option>
                    <option value="dev">dev</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Remote Config sélecteurs CSS */}
        <section className="editorial-section">
          <div className="sec-head">
            <h2 className="sec-h2" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Terminal className="ic-sm" style={{ color: 'var(--brand)' }} />
              Remote Config sélecteurs CSS (MV3 JSON)
            </h2>
            <button type="button" className="btn btn-brand btn-sm" onClick={() => saveRemoteSelectors(selectorsDraft)}>
              <Save className="ic-sm" /> Publier
            </button>
          </div>
          <div className="dim" style={{ fontSize: 12.5 }}>
            JSON statique uniquement (aucun code JS distant — 100 % conforme MV3) pour réparer Boostcamp/Pronote/Glyps à chaud.
          </div>
          <textarea
            className="textarea mono"
            rows={9}
            style={{ fontSize: 12 }}
            value={selectorsDraft}
            onChange={(e) => setSelectorsDraft(e.target.value)}
          />
        </section>

        {/* 5. Retours utilisateurs (Feedbacks — strictement privés Devs) */}
        <section className="editorial-section">
          <div className="sec-head">
            <h2 className="sec-h2" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <MessageSquareHeart className="ic-sm" style={{ color: 'var(--brand)' }} />
              Retours utilisateurs (Feedbacks)
            </h2>
            <div className="toolbar-grp">
              <span className="mono dim" style={{ fontSize: 12 }}>{feedbacks.length} retour(s)</span>
              <button
                type="button"
                className="btn btn-sm"
                disabled={fbLoading}
                onClick={() => void loadFeedbacks()}
              >
                <RefreshCw className="ic-sm" /> {fbLoading ? 'Chargement…' : 'Actualiser'}
              </button>
              {feedbacks.length > 0 && (
                <button type="button" className="btn btn-sm" onClick={exportFeedbacksJson}>
                  <Download className="ic-sm" /> JSON
                </button>
              )}
            </div>
          </div>

          {feedbacks.length === 0 ? (
            <div className="dim" style={{ fontSize: 13 }}>
              Aucun feedback utilisateur enregistré pour le moment (visibles uniquement par les comptes Dev via RLS Supabase).
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {feedbacks.map((fb) => (
                <div key={fb.id} className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="role-pill is-admin">{fb.promo}</span>
                      <strong style={{ fontSize: 13 }}>{fb.q1Feeling}</strong>
                    </div>
                    <span className="mono dim" style={{ fontSize: 11 }}>
                      {new Date(fb.createdAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="dim" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
                    <div><strong>Synchro / bugs :</strong> {fb.q2Sync}</div>
                    <div><strong>Plus utile :</strong> {fb.q3Useful}</div>
                    <div><strong>Manquant :</strong> {fb.q4Missing}</div>
                  </div>
                  {fb.q5Comment && (
                    <div style={{ fontSize: 13, paddingTop: 4, borderTop: '1px solid var(--line-soft)' }}>
                      « {fb.q5Comment} »
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 6. Journal d'audit */}
        <section className="editorial-section">
          <div className="sec-head">
            <h2 className="sec-h2">Journal d’audit immuable</h2>
            <span className="mono dim" style={{ fontSize: 12 }}>{auditLog.length} entrée(s)</span>
          </div>
          {auditLog.length === 0 ? (
            <div className="dim" style={{ fontSize: 13 }}>Aucune action enregistrée sur cette session.</div>
          ) : (
            <div>
              {auditLog.map((entry) => (
                <div key={entry.id} className="row lined">
                  <span className="mono dim" style={{ width: 72, fontSize: 11.5, flexShrink: 0 }}>{entry.at}</span>
                  <div className="row-body">
                    <div className="row-title" style={{ fontSize: 13 }}>{entry.action}</div>
                    <div className="row-sub mono">{entry.actor}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
