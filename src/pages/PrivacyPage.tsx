import { ArrowLeft, ShieldCheck } from 'lucide-react';
import logoPng from '@/assets/logo-betterboostcamp.png';

interface PrivacyPageProps {
  onBack: () => void;
  onOpenApp: () => void;
}

export function PrivacyPage({ onBack, onOpenApp }: PrivacyPageProps) {
  return (
    <div className="pub-shell">
      <header className="pub-nav">
        <div className="pub-nav-inner">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
            <ArrowLeft className="ic-sm" /> Retour
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img src={logoPng} alt="BetterBoostcamp" style={{ width: 24, height: 24, borderRadius: 6 }} />
            <span style={{ fontWeight: 600 }}>Confidentialité & RGPD</span>
          </div>
          <button type="button" className="btn btn-brand btn-sm" onClick={onOpenApp}>
            Ouvrir l’app
          </button>
        </div>
      </header>

      <main className="pub-wrap" style={{ maxWidth: 820, paddingTop: 44, paddingBottom: 72 }}>
        <div className="status-txt is-brand" style={{ marginBottom: 10 }}>
          <ShieldCheck className="ic-sm" /> Conforme Chrome Web Store & RGPD (UE)
        </div>
        <h1 className="page-h1" style={{ fontSize: 30, marginBottom: 14 }}>
          Politique de confidentialité — BetterBoostcamp v6
        </h1>
        <p className="muted" style={{ marginBottom: 32 }}>
          Dernière mise à jour : 20 décembre 2026 · Projet étudiant indépendant, non affilié à l’ECE Paris ni à Omnes Education.
        </p>

        <div className="col-stack" style={{ gap: 24 }}>
          <section className="panel panel-pad">
            <h2 className="sec-h2" style={{ marginBottom: 8 }}>1. Principe local-first (v6.0)</h2>
            <p className="muted" style={{ margin: 0, lineHeight: 1.7 }}>
              Dans BetterBoostcamp v6.0, vos cours mis en cache, packs QCM <span className="mono">.bbqcm</span>, devoirs, notes et réglages sont stockés
              exclusivement en local sur votre appareil (<span className="mono">IndexedDB</span> / <span className="mono">chrome.storage.local</span>). Aucun serveur tiers ne collecte vos notes,
              vos bulletins PDF ou votre emploi du temps.
            </p>
          </section>

          <section className="panel panel-pad">
            <h2 className="sec-h2" style={{ marginBottom: 8 }}>2. Zéro mot de passe & clés API strictement locales</h2>
            <p className="muted" style={{ margin: 0, lineHeight: 1.7 }}>
              BetterBoostcamp ne demande et ne stocke jamais votre mot de passe Omnes Education / Microsoft. Les clés API personnelles
              que vous saisissez (Gemini, Groq, GitHub Models, Ollama…) restent strictement sur votre appareil, ne sont jamais envoyées
              à nos serveurs et sont automatiquement exclues des exports JSON de profil.
            </p>
          </section>

          <section className="panel panel-pad">
            <h2 className="sec-h2" style={{ marginBottom: 8 }}>3. Permissions minimales & fonctionnalités collaboratives (v6.1)</h2>
            <p className="muted" style={{ margin: 0, lineHeight: 1.7 }}>
              Les fonctionnalités collaboratives optionnelles (<strong>Canal TD</strong>, <strong>Projets</strong>, pétition de soutien) reposent sur un hébergement
              européen (<span className="mono">eu-west-3 Paris</span>) avec contrôle d’accès strict par groupe de TD vérifié (<span className="mono">PostgreSQL RLS</span>). Chaque étudiant
              peut supprimer l’intégralité de ses données ou révoquer sa signature de soutien en 1 clic depuis <strong>Paramètres</strong>.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
