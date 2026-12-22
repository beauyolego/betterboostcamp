import { useEffect, useState } from 'react';
import { ExternalLink, Fingerprint, KeyRound, Mail, ShieldCheck, Sparkles, UserPlus } from 'lucide-react';
import logoPng from '@/assets/logo-betterboostcamp.png';
import { useAppStore } from '@/store/useAppStore';
import { deriveNameFromEmail } from '@/lib/petition';
import {
  isSupabaseConfigured,
  isValidEceEmail,
  sendEceEmailOtp,
  signInWithMicrosoftEntraId,
  verifyEceEmailOtp,
} from '@/lib/supabaseClient';
import {
  authenticateWithPasskey,
  detectDefaultDeviceName,
  hasDeviceSignedInBefore,
  isPasskeySupported,
  shouldOfferPasskeyLogin,
} from '@/lib/passkeyClient';

const isAzureAuthEnabled = import.meta.env.VITE_AZURE_AUTH_ENABLED === 'true';

export function OnboardingModal() {
  const open = useAppStore((s) => s.onboardingOpen);
  const setOpen = useAppStore((s) => s.setOnboardingOpen);
  const passkeySetupOpen = useAppStore((s) => s.passkeySetupPromptOpen);
  const setPasskeySetupOpen = useAppStore((s) => s.setPasskeySetupPromptOpen);
  const registerPasskeyOnDevice = useAppStore((s) => s.registerPasskeyOnDevice);
  const profile = useAppStore((s) => s.profile);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const showToast = useAppStore((s) => s.showToast);

  const [hasSignedInBefore, setHasSignedInBefore] = useState<boolean>(() => hasDeviceSignedInBefore());
  const [authMode, setAuthMode] = useState<'signup' | 'login'>(() =>
    hasDeviceSignedInBefore() ? 'login' : 'signup'
  );
  const [showEmailFallback, setShowEmailFallback] = useState(false);

  const [email, setEmail] = useState(profile.email || '');
  const [pseudo, setPseudo] = useState(profile.pseudo || '');
  const [authMethod, setAuthMethod] = useState<'microsoft' | 'otp'>(isAzureAuthEnabled ? 'microsoft' : 'otp');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      const seen = hasDeviceSignedInBefore();
      setHasSignedInBefore(seen);
      setAuthMode(seen ? 'login' : 'signup');
      setShowEmailFallback(false);
      setError(null);
      setOtpSent(false);
    }
  }, [open]);

  // 1) Automatic Passkey Enrollment Prompt right after first email registration
  if (!open && passkeySetupOpen) {
    const dismissPrompt = () => {
      try {
        window.sessionStorage.setItem('bb_passkey_prompt_dismissed', '1');
      } catch {
        // ignore
      }
      setPasskeySetupOpen(false);
    };

    const handleCreatePasskey = async () => {
      setBusy(true);
      try {
        await registerPasskeyOnDevice(detectDefaultDeviceName());
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-label="Activer ta Passkey">
        <div className="onb-wrap">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <img src={logoPng} alt="BetterBoostcamp" style={{ width: 28, height: 28, borderRadius: 7 }} />
            <div className="sb-wordmark">
              Better<span>Boostcamp</span>
            </div>
          </div>

          <h1 className="onb-h1" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Fingerprint className="ic" style={{ color: 'var(--brand)', width: 24, height: 24 }} />
            Active ta Passkey en 1 clic
          </h1>
          <p className="muted" style={{ margin: '0 0 18px', fontSize: 13.5, lineHeight: 1.55 }}>
            Ton compte <strong style={{ color: 'var(--text)' }}>{profile.email}</strong> est maintenant vérifié.
            Crée ta Passkey une seule fois pour te reconnecter en 1 seconde sans jamais attendre d’e-mail :
          </p>

          <div
            style={{
              padding: '13px 15px',
              borderRadius: 14,
              background: 'var(--recessed)',
              boxShadow: 'inset 0 0 0 1px var(--line)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              marginBottom: 18,
              fontSize: 13,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles className="ic-sm" style={{ color: 'var(--brand)' }} />
              <strong>Apple</strong> <span className="dim">· Face ID / Touch ID (Trousseau iCloud)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles className="ic-sm" style={{ color: 'var(--brand)' }} />
              <strong>Google</strong> <span className="dim">· Gestionnaire de mots de passe Chrome / Android</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles className="ic-sm" style={{ color: 'var(--brand)' }} />
              <strong>Microsoft</strong> <span className="dim">· Windows Hello (empreinte / PIN)</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              type="button"
              className="btn btn-brand"
              style={{ width: '100%', height: 42, justifyContent: 'center' }}
              disabled={busy}
              onClick={() => void handleCreatePasskey()}
            >
              <Fingerprint className="ic" />
              {busy ? 'Enregistrement biométrique…' : 'Créer ma Passkey (Apple / Google / Microsoft)'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%', justifyContent: 'center' }}
              disabled={busy}
              onClick={dismissPrompt}
            >
              Plus tard (dans Paramètres → Sécurité)
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!open) return null;

  const trimmedEmail = email.trim().toLowerCase();
  const derived = trimmedEmail.includes('@') ? deriveNameFromEmail(trimmedEmail) : null;
  const passkeyAvailable = isPasskeySupported();

  // Hard rule: NEVER show Passkey login for a first-time user; ALWAYS offer it for a returning user
  const showPasskeyButton = shouldOfferPasskeyLogin(hasSignedInBefore, authMode, passkeyAvailable);
  const showEmailForm = !showPasskeyButton || showEmailFallback;

  const handleMicrosoftOAuth = async () => {
    setError(null);
    if (!isSupabaseConfigured) {
      if (!trimmedEmail || !trimmedEmail.includes('@')) {
        setError('Entre ton adresse @edu.ece.fr ci-dessous pour démarrer en local.');
        return;
      }
      completeOnboarding(trimmedEmail, pseudo, 'microsoft');
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await signInWithMicrosoftEntraId(false);
      if (err) setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async () => {
    setError(null);
    if (!isValidEceEmail(trimmedEmail)) {
      setError('Utilise ton adresse étudiante @edu.ece.fr (ou @ece.fr).');
      return;
    }
    if (!isSupabaseConfigured) {
      completeOnboarding(trimmedEmail, pseudo, 'otp');
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await sendEceEmailOtp(trimmedEmail);
      if (err) {
        setError(err);
      } else {
        setOtpSent(true);
        showToast(`Lien / code envoyé sur ${trimmedEmail}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    if (otpCode.trim().length < 6) {
      setError('Entre le code numérique reçu par mail.');
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await verifyEceEmailOtp(trimmedEmail, otpCode);
      if (err) setError(err);
      else {
        showToast('Compte @edu.ece.fr vérifié');
        setOpen(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await authenticateWithPasskey(trimmedEmail);
      if (!res.ok) {
        setError(res.error);
      } else {
        showToast(`Connecté par Passkey (${res.email})`);
        setOpen(false);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-label="Connexion BetterBoostcamp">
      <div className="onb-wrap">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src={logoPng} alt="BetterBoostcamp" style={{ width: 28, height: 28, borderRadius: 7 }} />
            <div className="sb-wordmark">
              Better<span>Boostcamp</span>
            </div>
          </div>
          <span className={`status-txt ${isSupabaseConfigured ? 'is-brand' : ''}`} style={{ fontSize: 11.5 }}>
            <i />{isSupabaseConfigured ? 'Serveur Paris · Sécurisé' : 'Mode local (pré-config)'}
          </span>
        </div>

        {/* Mode selector: only show "Connexion" tab if student has already signed in on this device */}
        {hasSignedInBefore && (
          <div className="seg quiet" style={{ marginBottom: 14 }}>
            <button
              type="button"
              className={authMode === 'login' ? 'active' : ''}
              onClick={() => {
                setAuthMode('login');
                setShowEmailFallback(false);
                setError(null);
              }}
            >
              <Fingerprint className="ic-sm" /> Connexion
            </button>
            <button
              type="button"
              className={authMode === 'signup' ? 'active' : ''}
              onClick={() => {
                setAuthMode('signup');
                setError(null);
              }}
            >
              <UserPlus className="ic-sm" /> Autre compte
            </button>
          </div>
        )}

        <h1 className="onb-h1">
          {showPasskeyButton
            ? 'Bon retour sur BetterBoostcamp'
            : 'Première inscription étudiante ECE'}
        </h1>
        <p className="muted" style={{ margin: '0 0 20px', fontSize: 13.5, lineHeight: 1.55 }}>
          {showPasskeyButton ? (
            <>
              Reconnecte-toi en 1 seconde avec ta <strong style={{ color: 'var(--text)' }}>Passkey</strong>{' '}
              (Apple Face ID / Touch ID, Google ou Microsoft Windows Hello) — aucun e-mail requis.
            </>
          ) : (
            <>
              Première connexion obligatoire par e-mail <span className="mono">@edu.ece.fr</span> pour vérifier ton
              statut d’étudiant ECE. Juste après, la création de ta <strong style={{ color: 'var(--text)' }}>Passkey</strong>{' '}
              (Apple / Google / Microsoft) te sera proposée automatiquement.
            </>
          )}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Primary Passkey Login — ONLY for returning students (NEVER on first signup) */}
          {showPasskeyButton && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="btn btn-brand"
                disabled={busy}
                style={{ width: '100%', height: 44, justifyContent: 'center' }}
                onClick={() => void handlePasskeyLogin()}
              >
                <Fingerprint className="ic" />
                Se connecter avec ma Passkey (Apple / Google / Microsoft)
              </button>

              {!showEmailFallback && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ alignSelf: 'center' }}
                  onClick={() => setShowEmailFallback(true)}
                >
                  <Mail className="ic-sm" /> Pas encore de Passkey ? Recevoir un lien e-mail
                </button>
              )}
            </div>
          )}

          {/* Email @edu.ece.fr form (mandatory for 1st signup, discreet fallback for returning users) */}
          {showEmailForm && (
            <>
              {isAzureAuthEnabled && (
                <div
                  style={{
                    padding: 14,
                    borderRadius: 14,
                    background: 'var(--recessed)',
                    boxShadow: 'inset 0 0 0 1px var(--line)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>Identité @edu.ece.fr</span>
                    <div className="seg quiet">
                      <button
                        type="button"
                        className={authMethod === 'otp' ? 'active' : ''}
                        onClick={() => {
                          setAuthMethod('otp');
                          setError(null);
                        }}
                      >
                        E-mail @edu.ece.fr
                      </button>
                      <button
                        type="button"
                        className={authMethod === 'microsoft' ? 'active' : ''}
                        onClick={() => {
                          setAuthMethod('microsoft');
                          setOtpSent(false);
                          setError(null);
                        }}
                      >
                        Microsoft Connect
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="field">
                <label htmlFor="onb-email">Adresse e-mail étudiante (@edu.ece.fr)</label>
                <input
                  id="onb-email"
                  type="email"
                  className="input mono"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="prenom.nom@edu.ece.fr"
                />
                {derived && (
                  <span className="dim" style={{ fontSize: 12 }}>
                    Prénom Nom déduits : <strong style={{ color: 'var(--text)' }}>{derived.firstName} {derived.lastName}</strong>
                  </span>
                )}
              </div>

              {authMethod === 'otp' && otpSent && (
                <div className="field">
                  <label htmlFor="onb-otp">Lien ou code reçu sur {trimmedEmail}</label>
                  <div className="dim" style={{ fontSize: 12, marginBottom: 6, lineHeight: 1.45 }}>
                    Ouvre ton mail Outlook ECE : clique directement sur le lien de confirmation, ou saisis le code numérique ci-dessous.
                  </div>
                  <input
                    id="onb-otp"
                    className="input mono"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="Code reçu par mail"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleVerifyOtp();
                    }}
                  />
                </div>
              )}

              {!isSupabaseConfigured && (
                <div className="field">
                  <label htmlFor="onb-pseudo">Pseudo Forum / Projets (optionnel)</label>
                  <input
                    id="onb-pseudo"
                    className="input mono"
                    value={pseudo}
                    onChange={(e) => setPseudo(e.target.value)}
                    placeholder="ex. paul_ece"
                  />
                </div>
              )}
            </>
          )}

          <div
            style={{
              padding: '13px 15px',
              borderRadius: 14,
              background: 'var(--recessed)',
              boxShadow: 'inset 0 0 0 1px var(--line)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 13, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck className="ic-sm" style={{ color: 'var(--brand)' }} />
                Session Omnes Education (Boostcamp)
              </div>
              <div className="dim" style={{ fontSize: 12, marginTop: 4, lineHeight: 1.45 }}>
                Connecte-toi sur Boostcamp dans Chrome sur PC : l’extension importera tes cours dans le site sans jamais demander ton mot de passe.
              </div>
            </div>
            <a
              href="https://boostcamp.omneseducation.com/"
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm"
            >
              Ouvrir Boostcamp <ExternalLink className="ic-sm" />
            </a>
          </div>

          {error && <div style={{ fontSize: 12.5, color: 'var(--err)' }}>{error}</div>}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, gap: 10, flexWrap: 'wrap' }}>
            {profile.onboardingDone ? (
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                Fermer
              </button>
            ) : (
              <span className="dim" style={{ fontSize: 12 }}>RGPD UE · Paris</span>
            )}

            {showEmailForm && (
              authMethod === 'microsoft' ? (
                <button
                  type="button"
                  className="btn btn-brand"
                  disabled={busy}
                  onClick={() => void handleMicrosoftOAuth()}
                >
                  <KeyRound className="ic-sm" />
                  {isSupabaseConfigured ? 'Se connecter avec Microsoft →' : 'Continuer vers Accueil →'}
                </button>
              ) : otpSent ? (
                <button
                  type="button"
                  className="btn btn-brand"
                  disabled={busy}
                  onClick={() => void handleVerifyOtp()}
                >
                  Vérifier le code →
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-brand"
                  disabled={busy}
                  onClick={() => void handleSendOtp()}
                >
                  <Mail className="ic-sm" />
                  {isSupabaseConfigured ? 'Recevoir mon lien / code par mail' : 'Continuer vers Accueil →'}
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
