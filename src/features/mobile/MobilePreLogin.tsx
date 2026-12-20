import { Cloud, Laptop } from 'lucide-react';
import logoPng from '@/assets/logo-betterboostcamp.png';
import { useAppStore } from '@/store/useAppStore';

export function MobilePreLogin() {
  const setMobilePreLoginSeen = useAppStore((s) => s.setMobilePreLoginSeen);
  const setOnboardingOpen = useAppStore((s) => s.setOnboardingOpen);

  return (
    <div className="mob-prelogin">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <img src={logoPng} alt="BetterBoostcamp" style={{ width: 28, height: 28, borderRadius: 7 }} />
          <div className="sb-wordmark">
            Better<span>Boostcamp</span>
          </div>
        </div>
        <span className="role-pill is-dev">Mobile Web</span>
      </div>

      <div style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.2 }}>
          Tout ton espace PC, synchronisé sur ton téléphone.
        </h1>

        <div
          style={{
            padding: 16,
            borderRadius: 16,
            background: 'var(--recessed)',
            boxShadow: 'inset 0 0 0 1px var(--line)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            fontSize: 13,
            color: 'var(--text-2)',
            lineHeight: 1.55,
          }}
        >
          <div style={{ display: 'flex', gap: 10 }}>
            <Laptop className="ic-sm" style={{ color: 'var(--brand)', marginTop: 2 }} />
            <span>
              <strong style={{ color: 'var(--text)' }}>Même compte que sur ton PC :</strong> connecte-toi avec ton compte <span className="mono">@edu.ece.fr</span> pour retrouver tes cours, QCM, devoirs, notes, emploi du temps et échanges.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Cloud className="ic-sm" style={{ color: 'var(--brand)', marginTop: 2 }} />
            <span>
              La synchronisation automatique Boostcamp se fait d’abord sur PC via l’extension Chrome (puis partage OneDrive ECE, cache PWA ou transfert QR).
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 6 }}>
          <button
            type="button"
            className="btn btn-brand btn-lg"
            style={{ width: '100%' }}
            onClick={() => {
              setMobilePreLoginSeen(true);
              setOnboardingOpen(true);
            }}
          >
            Se connecter avec mon compte ECE
          </button>
          <button
            type="button"
            className="btn btn-lg"
            style={{ width: '100%' }}
            onClick={() => setMobilePreLoginSeen(true)}
          >
            Accéder à mon espace (déjà connecté)
          </button>
        </div>
      </div>

      <div className="dim" style={{ fontSize: 11.5, textAlign: 'center' }}>
        Astuce : « Ajouter à l’écran d’accueil » pour ouvrir BetterBoostcamp plein écran hors ligne.
      </div>
    </div>
  );
}
