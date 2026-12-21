import { useState } from 'react';
import { Activity, Download, Eye, FlaskConical, Lock, Megaphone, Save, Shield, Smartphone, Terminal } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { buildSupportExportJson } from '@/lib/petition';
import type { FeatureFlags, UserRole } from '@/lib/types';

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
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Modération</h1>
          <span className="status-txt is-warn">
            <i />Accès Admin · Modération anti-récidive, annonces globales & santé parseurs (tracé dans audit_log)
          </span>
        </div>
        <button type="button" className="btn btn-sm" onClick={exportSupport}>
          <Download className="ic-sm" /> Exporter soutien ({supportSignatures.length})
        </button>
      </header>

      <div className="equal-col">
        <div className="col-stack" style={{ gap: 24 }}>
          {/* Signalements Messages & QCM */}
          <section>
            <div className="sec-head">
              <h2 className="sec-h2">Messages & QCM signalés</h2>
              <span className="mono dim" style={{ fontSize: 12 }}>{openReports.length}</span>
            </div>
            {openReports.length === 0 ? (
              <div className="panel panel-pad muted">Aucun signalement en attente.</div>
            ) : (
              openReports.map((r) => (
                <div key={r.id} className="panel" style={{ marginBottom: 12 }}>
                  <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
                </div>
              ))
            )}
          </section>

          {/* Demandes changement TD */}
          <section>
            <div className="sec-head">
              <h2 className="sec-h2">Demandes de changement de TD</h2>
              <span className="mono dim" style={{ fontSize: 12 }}>{pendingTd.length}</span>
            </div>
            {pendingTd.length === 0 ? (
              <div className="panel panel-pad muted">Aucune demande en attente.</div>
            ) : (
              pendingTd.map((req) => (
                <div key={req.id} className="panel" style={{ marginBottom: 12 }}>
                  <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
                </div>
              ))
            )}
          </section>
        </div>

        {/* Colonne droite Admin : Bandeau global & Santé parseurs (lecture seule) */}
        <div className="col-stack" style={{ gap: 24 }}>
          <section className="panel">
            <div className="panel-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <Megaphone className="ic-sm" style={{ color: 'var(--brand)' }} />
                Bandeau d’annonce / incident global
              </span>
              <span className={`status-txt ${announcement.active ? 'is-brand' : ''}`}>
                <i />{announcement.active ? 'Actif' : 'Masqué'}
              </span>
            </div>
            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <Activity className="ic-sm" style={{ color: 'var(--brand)' }} />
                Santé des parseurs (lecture seule)
              </span>
              <span className="dim" style={{ fontSize: 11.5 }}>Télémétrie anonyme</span>
            </div>
            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
    </div>
  );
}

interface DevViewProps {
  isMobileMode?: boolean;
  isPcDevFrame?: boolean;
}

export function DevView({ isMobileMode = false, isPcDevFrame = false }: DevViewProps) {
  const managedUsers = useAppStore((s) => s.managedUsers);
  const auditLog = useAppStore((s) => s.auditLog);
  const flags = useAppStore((s) => s.flags);
  const remoteSelectors = useAppStore((s) => s.remoteSelectors);
  const demoMode = useAppStore((s) => s.demoMode);
  const simulatedRole = useAppStore((s) => s.simulatedRole);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const devMobilePreview = useAppStore((s) => s.devMobilePreview);

  const setDemoMode = useAppStore((s) => s.setDemoMode);
  const changeUserRole = useAppStore((s) => s.changeUserRole);
  const toggleFeatureFlag = useAppStore((s) => s.toggleFeatureFlag);
  const saveRemoteSelectors = useAppStore((s) => s.saveRemoteSelectors);
  const setSimulatedRole = useAppStore((s) => s.setSimulatedRole);
  const setSimulatedOffline = useAppStore((s) => s.setSimulatedOffline);
  const setDevMobilePreview = useAppStore((s) => s.setDevMobilePreview);

  const [selectorsDraft, setSelectorsDraft] = useState(remoteSelectors);

  // Console Dev strictement indisponible sur vrai mobile (v2.11)
  if (isMobileMode && !isPcDevFrame) {
    return (
      <div className="page-wrap" style={{ maxWidth: 620 }}>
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

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Console Dev</h1>
          <span className="status-txt is-brand">
            <i />Ingénierie & sécurité · Rôles SECURITY DEFINER, Feature Flags, Remote Config MV3 & Audit immuable
          </span>
        </div>
      </header>

      <div className="equal-col">
        {/* Colonne gauche : Rôles + Feature Flags + Simulateur */}
        <div className="col-stack" style={{ gap: 24 }}>
          <section className="panel">
            <div className="panel-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <Shield className="ic-sm" style={{ color: 'var(--brand)' }} /> Gestion des rôles
              </span>
            </div>
            <div className="panel-pad">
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
          </section>

          <section className="panel">
            <div className="panel-head">
              <span style={{ fontWeight: 600 }}>Feature Flags & Kill Switches (temps réel)</span>
            </div>
            <div className="panel-pad">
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

          <section className="panel">
            <div className="panel-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <Eye className="ic-sm" style={{ color: 'var(--brand)' }} /> Outils Dev : Mode Démo, Mobile & Aperçus
              </span>
            </div>
            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="row lined" style={{ padding: '6px 0' }}>
                <div className="row-body">
                  <div className="row-title" style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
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

              <div className="row lined" style={{ padding: '6px 0' }}>
                <div className="row-body">
                  <div className="row-title" style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Smartphone className="ic-sm" style={{ color: 'var(--brand)' }} />
                    Utiliser en Mode Mobile sur PC (390 px)
                  </div>
                  <div className="row-sub">Ouvre le compagnon mobile ChatGPT interactif directement sur ordinateur</div>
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

              <div className="row lined" style={{ padding: '6px 0' }}>
                <div className="row-body">
                  <div className="row-title" style={{ fontSize: 13 }}>Simuler hors ligne</div>
                  <div className="row-sub">Teste la bascule cache local IndexedDB</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={simulatedOffline}
                  className="switch"
                  onClick={() => setSimulatedOffline(!simulatedOffline)}
                />
              </div>

              <div className="toolbar-grp" style={{ paddingTop: 4 }}>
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
            </div>
          </section>
        </div>

        {/* Colonne droite : Remote Config sélecteurs CSS + Journal d'audit immuable */}
        <div className="col-stack" style={{ gap: 24 }}>
          <section className="panel">
            <div className="panel-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <Terminal className="ic-sm" style={{ color: 'var(--brand)' }} /> Remote Config sélecteurs CSS (MV3 JSON)
              </span>
              <button type="button" className="btn btn-brand btn-sm" onClick={() => saveRemoteSelectors(selectorsDraft)}>
                <Save className="ic-sm" /> Publier
              </button>
            </div>
            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="dim" style={{ fontSize: 12 }}>
                Données JSON statiques uniquement (aucun code JS distant — 100 % conforme MV3) pour réparer Boostcamp/Pronote/Glyps sans attendre le Chrome Web Store.
              </div>
              <textarea
                className="textarea mono"
                rows={11}
                style={{ fontSize: 12 }}
                value={selectorsDraft}
                onChange={(e) => setSelectorsDraft(e.target.value)}
              />
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <span style={{ fontWeight: 600 }}>Journal d’audit immuable</span>
              <span className="mono dim" style={{ fontSize: 11.5 }}>{auditLog.length} entrées</span>
            </div>
            <div className="panel-pad">
              {auditLog.map((entry) => (
                <div key={entry.id} className="row lined">
                  <span className="mono dim" style={{ width: 64, fontSize: 11.5, flexShrink: 0 }}>{entry.at}</span>
                  <div className="row-body">
                    <div className="row-title" style={{ fontSize: 13 }}>{entry.action}</div>
                    <div className="row-sub mono">{entry.actor}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
