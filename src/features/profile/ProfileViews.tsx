import { ExternalLink, Fingerprint, Lock, LogIn, LogOut, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { BANNERS, LOCKED_GLYPS_ASSOS, PROMO_BADGES, RINGS } from '@/adapters/seedData';
import { useAppStore } from '@/store/useAppStore';
import { isSupabaseConfigured } from '@/lib/supabaseClient';
import { isPasskeySupported } from '@/lib/passkeyClient';

export function ProfileView() {
  const profile = useAppStore((s) => s.profile);
  const cloudConnected = useAppStore((s) => s.cloudConnected);
  const enrolledPasskeys = useAppStore((s) => s.enrolledPasskeys);
  const devPasskeyRequired = useAppStore((s) => s.devPasskeyRequired);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const registerPasskeyOnDevice = useAppStore((s) => s.registerPasskeyOnDevice);
  const removePasskey = useAppStore((s) => s.removePasskey);
  const toggleDevPasskeyLock = useAppStore((s) => s.toggleDevPasskeyLock);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);
  const signOutUser = useAppStore((s) => s.signOutUser);
  const showToast = useAppStore((s) => s.showToast);

  const banner = BANNERS.find((b) => b.id === profile.bannerId) ?? BANNERS[0];
  const ring = RINGS.find((r) => r.id === profile.ringId) ?? RINGS[0];
  const initials = `${profile.firstName[0] ?? 'E'}${profile.lastName[0] ?? 'C'}`.toUpperCase();

  const togglePromoBadge = (b: string) => {
    const next = profile.promoBadges.includes(b)
      ? profile.promoBadges.filter((x) => x !== b)
      : [...profile.promoBadges, b];
    updateProfile({ promoBadges: next });
  };

  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Mon profil</h1>
          <span className="muted" style={{ fontSize: 13 }}>
            Personnalisation complète de ton espace · Aucune boutique, 100 % gratuit
          </span>
        </div>
        <a
          href="https://ece.glyps.fr/portal/home"
          target="_blank"
          rel="noreferrer"
          className="btn btn-sm"
        >
          Glyps · Assos <ExternalLink className="ic-sm" />
        </a>
      </header>

      <div className="editorial-stack">
        {/* Live Member Card Preview */}
        <div className="panel">
          <div
            className="profile-banner"
            style={{ ['--banner-a' as string]: banner.a, ['--banner-b' as string]: banner.b }}
          />
          <div className="profile-avatar-lg" style={{ ['--ring' as string]: ring.color }}>
            {initials}
          </div>
          <div className="panel-pad" style={{ paddingTop: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 18, fontWeight: 600 }}>
                  {profile.firstName} {profile.lastName}
                </span>
                <span className="mono dim" style={{ fontSize: 12.5 }}>@{profile.pseudo}</span>
                <span className={`role-pill ${profile.role === 'dev' ? 'is-dev' : profile.role === 'admin' ? 'is-admin' : ''}`}>
                  {profile.role}
                </span>
              </div>
              <div className="status-txt is-brand" style={{ marginTop: 4 }}>
                <i />{profile.tdGroup} vérifié via Boostcamp · {profile.email}
              </div>
            </div>

            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>{profile.bio}</p>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {profile.promoBadges.map((b) => (
                <span key={b} className="badge-chip active">{b}</span>
              ))}
            </div>
          </div>
        </div>

        {/* Customization Controls */}
        <div className="col-stack" style={{ gap: 22 }}>
          <div className="field">
            <label>Bannière de profil</label>
            <div className="swatch-row">
              {BANNERS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  title={b.label}
                  className={`swatch ${profile.bannerId === b.id ? 'active' : ''}`}
                  style={{ background: `linear-gradient(135deg, ${b.a}, ${b.b})` }}
                  onClick={() => updateProfile({ bannerId: b.id })}
                />
              ))}
            </div>
          </div>

          <div className="field">
            <label>Anneau d’avatar</label>
            <div className="swatch-row">
              {RINGS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  title={r.label}
                  className={`swatch ${profile.ringId === r.id ? 'active' : ''}`}
                  style={{ background: r.color }}
                  onClick={() => updateProfile({ ringId: r.id })}
                />
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="prof-pseudo">Pseudo affiché dans Projets (distinct du Canal TD)</label>
            <input
              id="prof-pseudo"
              className="input mono"
              value={profile.pseudo}
              onChange={(e) => updateProfile({ pseudo: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') })}
            />
          </div>

          <div className="field">
            <label htmlFor="prof-bio">Bio courte</label>
            <textarea
              id="prof-bio"
              className="textarea"
              rows={2}
              value={profile.bio}
              onChange={(e) => updateProfile({ bio: e.target.value })}
            />
          </div>

          <div className="field">
            <label>Badges promo & parcours</label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {PROMO_BADGES.map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`badge-chip ${profile.promoBadges.includes(b) ? 'active' : ''}`}
                  onClick={() => togglePromoBadge(b)}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          {/* Locked Glyps Paid-Membership Association Badges */}
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Lock className="ic-sm" /> Badges associations (cotisation vérifiée via Glyps)
              </span>
              <a
                href="https://ece.glyps.fr/portal/home"
                target="_blank"
                rel="noreferrer"
                className="sec-link"
              >
                ece.glyps.fr ↗
              </a>
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {LOCKED_GLYPS_ASSOS.map((asso) => (
                <button
                  key={asso}
                  type="button"
                  className="badge-chip locked"
                  onClick={() =>
                    showToast('Badges assos indisponibles tant que Glyps (cotisations) n’est pas connecté')
                  }
                >
                  <Lock size={11} /> {asso}
                </button>
              ))}
            </div>
            <span className="dim" style={{ fontSize: 12 }}>
              Déblocage automatique réservé aux associations où ta cotisation est payée sur Glyps (bientôt disponible).
            </span>
          </div>

          {/* Sécurité, Passkeys (Face ID / Touch ID) & Déconnexion (Lot 2) */}
          <section className="panel" style={{ marginTop: 8 }}>
            <div className="panel-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <Fingerprint className="ic-sm" style={{ color: 'var(--brand)' }} />
                Sécurité & Connexion rapide (Face ID / Touch ID)
              </span>
              <span className={`status-txt ${cloudConnected ? 'is-brand' : ''}`}>
                <i />{cloudConnected ? 'Compte cloud Paris' : isSupabaseConfigured ? 'Hors session' : 'Local'}
              </span>
            </div>
            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p className="muted" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55 }}>
                Enregistre une clé d’accès matérielle (WebAuthn) sur ton Mac, iPhone ou Android pour te reconnecter en 1 clic sans mot de passe.
              </p>

              {enrolledPasskeys.length > 0 && (
                <div>
                  {enrolledPasskeys.map((pk) => (
                    <div key={pk.id} className="row lined">
                      <Fingerprint className="ic-sm" style={{ color: 'var(--brand)' }} />
                      <div className="row-body">
                        <div className="row-title" style={{ fontSize: 13 }}>{pk.deviceName}</div>
                        <div className="row-sub mono">
                          Ajoutée le {new Date(pk.createdAt).toLocaleDateString('fr-FR')}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn-circle sm"
                        onClick={() => void removePasskey(pk.id)}
                        aria-label="Supprimer cette clé d’accès"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {profile.role === 'dev' && (
                <div className="row lined" style={{ padding: '6px 0' }}>
                  <div className="row-body">
                    <div className="row-title" style={{ fontSize: 13 }}>Double verrou Touch ID sur Console Dev</div>
                    <div className="row-sub">Exige ton empreinte biométrique avant toute action critique (rôles, Kill Switch)</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={devPasskeyRequired}
                    className="switch"
                    onClick={() => void toggleDevPasskeyLock()}
                  />
                </div>
              )}

              <div className="toolbar-grp" style={{ justifyContent: 'space-between' }}>
                {isSupabaseConfigured && !cloudConnected ? (
                  <button
                    type="button"
                    className="btn btn-brand btn-sm"
                    onClick={() => setOnboardingOpen(true)}
                  >
                    <LogIn className="ic-sm" /> Se connecter au cloud (@edu.ece.fr)
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-brand btn-sm"
                    disabled={!isPasskeySupported()}
                    onClick={() => void registerPasskeyOnDevice()}
                  >
                    <Fingerprint className="ic-sm" /> Activer Face ID / Touch ID
                  </button>
                )}
                <button type="button" className="btn btn-danger btn-sm" onClick={() => void signOutUser()}>
                  <LogOut className="ic-sm" /> Se déconnecter
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export function SyncView({ isMobileMode = false }: { isMobileMode?: boolean }) {
  const syncing = useAppStore((s) => s.syncing);
  const lastSyncLabel = useAppStore((s) => s.lastSyncLabel);
  const triggerSync = useAppStore((s) => s.triggerSync);
  const cacheAllBoostcampFilesOffline = useAppStore((s) => s.cacheAllBoostcampFilesOffline);
  const extensionStatus = useAppStore((s) => s.extensionStatus);
  const files = useAppStore((s) => s.files);
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const syncProgress = useAppStore((s) => s.syncProgress);
  const syncStatusText = useAppStore((s) => s.syncStatusText);

  const offlineCount = files.filter((f) => f.offline).length;
  const pendingBinaryCount = files.filter((f) => Boolean(f.sourceUrl) && !f.hasBinaryBlob).length;

  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Synchronisation</h1>
          <span className={`status-txt ${simulatedOffline ? 'is-warn' : 'is-brand'}`}>
            <i />
            {simulatedOffline
              ? 'Hors ligne — lecture depuis IndexedDB'
              : `Dernière synchro : ${lastSyncLabel}`}
          </span>
        </div>
        {!isMobileMode && (
          <button type="button" className="btn btn-brand" onClick={triggerSync} disabled={syncing}>
            <RefreshCw className="ic-sm" /> {syncing ? 'Synchronisation…' : 'Actualiser maintenant'}
          </button>
        )}
      </header>

      {isMobileMode && (
        <div className="home-sync-card" style={{ marginBottom: 20 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>Synchronisation Boostcamp réservée au PC</div>
          <p className="muted" style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.55 }}>
            La récupération initiale des cours Boostcamp se fait sur ordinateur via l’extension Chrome BetterBoostcamp. Une fois synchronisés sur PC, tes cours sont accessibles ici sur mobile.
          </p>
        </div>
      )}

      <div className="editorial-stack">
        <div className="panel">
          <div className="panel-head">
            <span style={{ fontWeight: 600 }}>Sources connectées</span>
            {extensionStatus.connected && (
              <span className="status-txt is-brand"><i />Extension v{extensionStatus.version} active</span>
            )}
          </div>
          <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[
              {
                name: 'Boostcamp (cours, PDF & groupe TD)',
                meta: extensionStatus.connected
                  ? `Pont Extension Chrome v${extensionStatus.version} · ${extensionStatus.cachedCoursesCount} cours · ${extensionStatus.detectedTdGroup || 'TD en attente'}`
                  : 'Extension Chrome MV3 PC requise (contourne CORS et stocke les fichiers dans le site)',
                status: extensionStatus.connected ? 'Connecté' : 'Extension requise',
              },
              {
                name: 'Planning Omnes (emploi du temps iCal)',
                meta: 'planning-paris.omneseducation.com · flux .ics + diff mails auto',
                status: 'Actif',
              },
              {
                name: 'Outlook / Annonces Boostcamp',
                meta: 'Microsoft Graph (Mail.Read) + lecteur local Outlook Web via Extension',
                status: extensionStatus.connected ? 'Connecté' : 'Prêt',
              },
              {
                name: 'Glyps (associations & cotisations)',
                meta: 'https://ece.glyps.fr/portal/home',
                status: 'Bientôt',
              },
            ].map((src) => (
              <div key={src.name} className="row lined">
                <div className="row-body">
                  <div className="row-title">{src.name}</div>
                  <div className="row-sub">{src.meta}</div>
                </div>
                <span className="status-txt is-brand"><i />{src.status}</span>
              </div>
            ))}
            {syncProgress !== null && (
              <div style={{ marginTop: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                  <span className="dim">{syncStatusText || 'Synchronisation en cours…'}</span>
                  <span className="mono dim">{syncProgress}%</span>
                </div>
                <div className="bar" style={{ height: 5 }}>
                  <i style={{ width: `${syncProgress}%`, transition: 'width 240ms ease' }} />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <span style={{ fontWeight: 600 }}>Cache hors ligne local (IndexedDB / Dexie)</span>
          </div>
          <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck className="ic" style={{ color: 'var(--brand)' }} />
                <span><strong>{offlineCount} / {files.length}</strong> supports en cache local lecture instantanée.</span>
              </div>
              {!isMobileMode && pendingBinaryCount > 0 && extensionStatus.connected && (
                <button
                  type="button"
                  className="btn btn-brand btn-sm"
                  disabled={syncing}
                  onClick={() => void cacheAllBoostcampFilesOffline(25)}
                >
                  Stocker {pendingBinaryCount} fichier(s) hors ligne dans le site
                </button>
              )}
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Une fois synchronisés depuis ton PC avec l’extension Chrome, tes cours et fichiers binaires sont stockés
              localement dans ton navigateur (<span className="mono">IndexedDB</span>) : ils restent accessibles sur le site même extension fermée.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
