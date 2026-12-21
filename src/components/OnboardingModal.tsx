import { useState } from 'react';
import { ExternalLink, Fingerprint, ShieldCheck } from 'lucide-react';
import logoPng from '@/assets/logo-betterboostcamp.png';
import { useAppStore } from '@/store/useAppStore';
import { deriveNameFromEmail } from '@/lib/petition';

export function OnboardingModal() {
  const open = useAppStore((s) => s.onboardingOpen);
  const setOpen = useAppStore((s) => s.setOnboardingOpen);
  const profile = useAppStore((s) => s.profile);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);

  const [email, setEmail] = useState(profile.email || '');
  const [pseudo, setPseudo] = useState(profile.pseudo || '');
  const [authMethod, setAuthMethod] = useState<'microsoft' | 'otp'>('microsoft');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const trimmedEmail = email.trim().toLowerCase();
  const derived = trimmedEmail.includes('@') ? deriveNameFromEmail(trimmedEmail) : null;

  const submit = () => {
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Entre ton adresse e-mail étudiante (ex. prenom.nom@edu.ece.fr).');
      return;
    }
    setError(null);
    completeOnboarding(trimmedEmail, pseudo, authMethod);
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
          <span className="mono dim" style={{ fontSize: 11.5 }}>Connexion ECE</span>
        </div>

        <h1 className="onb-h1">Connexion Omnes Education & Microsoft</h1>
        <p className="muted" style={{ margin: '0 0 22px', fontSize: 13.5, lineHeight: 1.55 }}>
          Chaque espace est personnel et vierge au départ. Aux ouvertures suivantes, tu arrives directement sur Accueil.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Microsoft Entra ID + Plan B OTP */}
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
                  className={authMethod === 'microsoft' ? 'active' : ''}
                  onClick={() => setAuthMethod('microsoft')}
                >
                  Microsoft Connect
                </button>
                <button
                  type="button"
                  className={authMethod === 'otp' ? 'active' : ''}
                  onClick={() => setAuthMethod('otp')}
                >
                  Code OTP (Plan B)
                </button>
              </div>
            </div>
            <div className="dim" style={{ fontSize: 12, lineHeight: 1.5 }}>
              {authMethod === 'microsoft'
                ? 'Connexion Microsoft 365 ECE (@edu.ece.fr). Zéro mot de passe stocké dans BetterBoostcamp. Relié à Entra ID + Passkey Face ID / Touch ID en Lot 2.'
                : 'Plan B automatique si la DSI bloque Entra ID : code à 6 chiffres envoyé sur ta boîte @edu.ece.fr.'}
            </div>
          </div>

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
              onKeyDown={(e) => {
                if (e.key === 'Enter') submit();
              }}
            />
            {derived && (
              <span className="dim" style={{ fontSize: 12 }}>
                Prénom Nom déduits : <strong style={{ color: 'var(--text)' }}>{derived.firstName} {derived.lastName}</strong>
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="onb-pseudo">Pseudo Projets (optionnel, distinct du Canal TD)</label>
            <input
              id="onb-pseudo"
              className="input mono"
              value={pseudo}
              onChange={(e) => setPseudo(e.target.value)}
              placeholder="ex. paul_ece"
            />
          </div>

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
                Connecte-toi sur Boostcamp dans Chrome sur PC : l’extension synchronisera tes cours et vérifiera ton TD sans jamais demander ton mot de passe.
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

          <div className="dim" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Fingerprint className="ic-sm" style={{ color: 'var(--brand)', flexShrink: 0 }} />
            <span>Clé d’accès rapide Face ID / Touch ID (WebAuthn) activable dès le déploiement du serveur Auth (Lot 2).</span>
          </div>

          {error && <div style={{ fontSize: 12.5, color: 'var(--err)' }}>{error}</div>}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
            {profile.onboardingDone ? (
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                Fermer
              </button>
            ) : (
              <span className="dim" style={{ fontSize: 12 }}>Stockage local privé</span>
            )}
            <button type="button" className="btn btn-brand" onClick={submit}>
              Continuer vers Accueil →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
