import { useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import logoPng from '@/assets/logo-betterboostcamp.png';
import { useAppStore } from '@/store/useAppStore';
import { deriveNameFromEmail } from '@/lib/petition';

export function OnboardingModal() {
  const open = useAppStore((s) => s.onboardingOpen);
  const setOpen = useAppStore((s) => s.setOnboardingOpen);
  const profile = useAppStore((s) => s.profile);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);

  const [email, setEmail] = useState(profile.email);
  const [pseudo, setPseudo] = useState(profile.pseudo);
  const [authMethod, setAuthMethod] = useState<'microsoft' | 'otp'>('microsoft');
  const [verified, setVerified] = useState(true);

  if (!open) return null;

  const derived = deriveNameFromEmail(email);

  return (
    <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-label="Première connexion BetterBoostcamp">
      <div className="onb-wrap">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src={logoPng} alt="BetterBoostcamp" style={{ width: 28, height: 28, borderRadius: 7 }} />
            <div className="sb-wordmark">
              Better<span>Boostcamp</span>
            </div>
          </div>
          <span className="mono dim" style={{ fontSize: 11.5 }}>1re connexion</span>
        </div>

        <h1 className="onb-h1">Configure ton espace personnel</h1>
        <p className="muted" style={{ margin: '0 0 22px', fontSize: 13.5 }}>
          Tes données restent sur cet appareil. Aux ouvertures suivantes, tu arrives directement sur Accueil.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Primary Microsoft Entra ID + Plan B OTP */}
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
              <span style={{ fontSize: 13, fontWeight: 600 }}>Méthode de vérification @edu.ece.fr</span>
              <div className="seg quiet">
                <button
                  type="button"
                  className={authMethod === 'microsoft' ? 'active' : ''}
                  onClick={() => setAuthMethod('microsoft')}
                >
                  Microsoft Entra ID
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
            <div className="dim" style={{ fontSize: 12 }}>
              {authMethod === 'microsoft'
                ? 'Connexion officielle Microsoft 365 ECE (@edu.ece.fr). Zéro mot de passe stocké dans l’extension.'
                : 'Plan B automatique si la DSI bloque Entra ID : code à 6 chiffres envoyé sur ta boîte @edu.ece.fr.'}
            </div>
          </div>

          <div className="field">
            <label htmlFor="onb-email">Adresse e-mail ECE (affiche automatiquement ton Prénom Nom)</label>
            <input
              id="onb-email"
              className="input mono"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom.nom@edu.ece.fr"
            />
            <span className="dim" style={{ fontSize: 12 }}>
              Nom déduit : <strong style={{ color: 'var(--text)' }}>{derived.firstName} {derived.lastName}</strong>
            </span>
          </div>

          <div className="field">
            <label htmlFor="onb-pseudo">Pseudo (affiché uniquement dans les canaux de groupe de Projet)</label>
            <input
              id="onb-pseudo"
              className="input mono"
              value={pseudo}
              onChange={(e) => setPseudo(e.target.value)}
              placeholder="cam_dev"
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
            <div>
              <div style={{ fontSize: 13, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck className="ic-sm" style={{ color: 'var(--brand)' }} />
                Vérification Omnes Education (Boostcamp)
              </div>
              <div className="status-txt is-brand" style={{ marginTop: 4 }}>
                <i />
                {verified
                  ? `Session vérifiée · ${profile.promo} · ${profile.semester} · ${profile.tdGroup} verrouillé`
                  : 'En attente de lecture de session Boostcamp'}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setVerified(true)}
            >
              {verified ? (
                <>
                  Vérifié <Check className="ic-sm" />
                </>
              ) : (
                'Vérifier'
              )}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Fermer
            </button>
            <button
              type="button"
              className="btn btn-brand"
              onClick={() => completeOnboarding(email, pseudo, authMethod)}
            >
              Accéder à Accueil →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
