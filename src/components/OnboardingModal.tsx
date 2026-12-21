import { useState } from 'react';
import { ExternalLink, Fingerprint, KeyRound, Mail, ShieldCheck } from 'lucide-react';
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
import { authenticateWithPasskey, isPasskeySupported } from '@/lib/passkeyClient';

const isAzureAuthEnabled = import.meta.env.VITE_AZURE_AUTH_ENABLED === 'true';

export function OnboardingModal() {
  const open = useAppStore((s) => s.onboardingOpen);
  const setOpen = useAppStore((s) => s.setOnboardingOpen);
  const profile = useAppStore((s) => s.profile);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const showToast = useAppStore((s) => s.showToast);

  const [email, setEmail] = useState(profile.email || '');
  const [pseudo, setPseudo] = useState(profile.pseudo || '');
  const [authMethod, setAuthMethod] = useState<'microsoft' | 'otp'>(isAzureAuthEnabled ? 'microsoft' : 'otp');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const trimmedEmail = email.trim().toLowerCase();
  const derived = trimmedEmail.includes('@') ? deriveNameFromEmail(trimmedEmail) : null;
  const passkeyAvailable = isPasskeySupported();

  const handleMicrosoftOAuth = async () => {
    setError(null);
    if (!isSupabaseConfigured) {
      if (!trimmedEmail || !trimmedEmail.includes('@')) {
        setError('Entre ton adresse @edu.ece.fr ci-dessous pour démarrer en local (en attendant la config Supabase).');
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
        showToast(`Code à 6 chiffres envoyé sur ${trimmedEmail}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    if (otpCode.trim().length < 6) {
      setError('Entre le code à 6 chiffres reçu par mail.');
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
        showToast(`Connecté par Face ID / Touch ID (${res.email})`);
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

        <h1 className="onb-h1">Connexion étudiante ECE (@edu.ece.fr)</h1>
        <p className="muted" style={{ margin: '0 0 22px', fontSize: 13.5, lineHeight: 1.55 }}>
          Vérification sécurisée par e-mail étudiant <span className="mono">@edu.ece.fr</span> (zéro mot de passe stocké).
          Aux connexions suivantes, connecte-toi en 1 seconde avec{' '}
          <strong style={{ color: 'var(--text)' }}>Face ID / Touch ID</strong>.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Quick Passkey Biometric Login (Face ID / Touch ID / Windows Hello) */}
          {passkeyAvailable && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              style={{ width: '100%', height: 42, justifyContent: 'center' }}
              onClick={() => void handlePasskeyLogin()}
            >
              <Fingerprint className="ic" style={{ color: 'var(--brand)' }} />
              Connexion rapide Face ID / Touch ID (Passkey)
            </button>
          )}

          {/* Primary @edu.ece.fr verification (OTP / Magic Link) + optional Microsoft Entra ID when enabled */}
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
              <div className="dim" style={{ fontSize: 12, lineHeight: 1.5 }}>
                {authMethod === 'microsoft'
                  ? 'Authentification OAuth 2.0 Microsoft Entra ID (@edu.ece.fr).'
                  : 'Lien magique / code envoyé directement sur ta boîte Outlook @edu.ece.fr.'}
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
              <label htmlFor="onb-pseudo">Pseudo Projets (optionnel)</label>
              <input
                id="onb-pseudo"
                className="input mono"
                value={pseudo}
                onChange={(e) => setPseudo(e.target.value)}
                placeholder="ex. paul_ece"
              />
            </div>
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

            {authMethod === 'microsoft' ? (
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
