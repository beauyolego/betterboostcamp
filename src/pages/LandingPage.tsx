import { ArrowRight, BookOpen, CalendarCheck, Chrome, HeartHandshake, Lock, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import logoPng from '@/assets/logo-betterboostcamp.png';
import { useAppStore } from '@/store/useAppStore';

interface LandingPageProps {
  onOpenApp: () => void;
  onOpenPrivacy: () => void;
  onOpenSupport: () => void;
}

export function LandingPage({ onOpenApp, onOpenPrivacy, onOpenSupport }: LandingPageProps) {
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const supportCount = useAppStore((s) => s.supportSignatures.length);

  return (
    <div className="pub-shell">
      <header className="pub-nav">
        <div className="pub-nav-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src={logoPng} alt="BetterBoostcamp" style={{ width: 28, height: 28, borderRadius: 7 }} />
            <div className="sb-wordmark">
              Better<span>Boostcamp</span>
            </div>
          </div>

          <div className="toolbar-grp">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSupport}>
              Soutien ({supportCount})
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenPrivacy}>
              Confidentialité
            </button>
            <button
              type="button"
              className="btn-circle sm"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Mode clair' : 'Mode sombre'}
              aria-label="Changer le thème"
            >
              {theme === 'dark' ? <Sun className="ic" /> : <Moon className="ic" />}
            </button>
            <button type="button" className="btn btn-brand btn-sm" onClick={onOpenApp}>
              Ouvrir l’app <ArrowRight className="ic-sm" />
            </button>
          </div>
        </div>
      </header>

      <main className="pub-wrap" style={{ flex: 1 }}>
        {/* Hero */}
        <section className="pub-hero">
          <div>
            <span className="status-txt is-brand">
              <i />v6.0 · Universel toutes promos ECE · 100 % gratuit
            </span>
            <h1 className="pub-h1">
              Tes cours, tes QCM et tes partiels. Au même endroit, sans bruit.
            </h1>
            <p className="pub-lead">
              BetterBoostcamp réunit tes supports PDF hors ligne, des QCM ancrés page par page sur tes cours,
              un emploi du temps corrigé par tes mails profs et un simulateur de notes Mode B — dans une interface calme et rapide.
            </p>
            <div className="toolbar-grp">
              <button type="button" className="btn btn-brand btn-lg" onClick={onOpenApp}>
                Ouvrir l’app Web <ArrowRight className="ic-sm" />
              </button>
              <a
                href="#extension"
                className="btn btn-lg"
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById('extension')?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                <Chrome className="ic-sm" /> Extension Chrome MV3
              </a>
            </div>
          </div>

          {/* Sober Interactive Preview Card */}
          <div className="pub-preview" aria-label="Aperçu de l’interface">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10, borderBottom: '1px solid var(--line-soft)' }}>
              <span style={{ fontWeight: 600, fontSize: 14 }}>Vendredi 18 décembre</span>
              <span className="mono" style={{ fontSize: 12, color: 'var(--brand)' }}>Partiel Algèbre · J-6</span>
            </div>

            <div className="grid-2" style={{ gap: 10 }}>
              <div style={{ padding: 13, borderRadius: 12, background: 'var(--recessed)' }}>
                <div className="sec-over" style={{ marginBottom: 6 }}>Aujourd’hui</div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>Projet API & Revue</div>
                <div className="status-txt is-brand" style={{ marginTop: 4, fontSize: 11.5 }}><i />En cours · E218</div>
                <div style={{ fontSize: 12.5, marginTop: 8 }}>TP Bus SPI / STM32</div>
                <div className="status-txt is-warn" style={{ marginTop: 2, fontSize: 11 }}><i />Déplacé · Labo 02</div>
              </div>

              <div style={{ padding: 13, borderRadius: 12, background: 'var(--recessed)' }}>
                <div className="sec-over" style={{ marginBottom: 6 }}>Notes Mode B</div>
                <div className="mono" style={{ fontSize: 24, fontWeight: 600, color: 'var(--brand)' }}>15,09/20</div>
                <div className="dim" style={{ fontSize: 11.5, marginTop: 4 }}>6 matières · 24 coefs</div>
                <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-2)' }}>Simulateur d’objectif intégré</div>
              </div>
            </div>

            <div style={{ padding: 13, borderRadius: 12, background: 'var(--surface)', boxShadow: 'inset 0 0 0 1px var(--line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span className="sec-over is-brand">QCM ancré · Cours PDF</span>
                <span className="cite-chip" style={{ height: 22, fontSize: 10.5 }}>Cours · p. 14 ↗</span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 500 }}>
                Règle de descente de gradient & régularisation L1/L2 — rendu KaTeX hors ligne.
              </div>
            </div>
          </div>
        </section>

        {/* 3 Core Pillars */}
        <section style={{ padding: '24px 0 56px' }}>
          <div className="pub-grid-3">
            <div className="pub-card">
              <Sparkles className="ic" style={{ color: 'var(--brand)' }} />
              <h2 className="sec-h2" style={{ marginTop: 6 }}>QCM universels & .bbqcm</h2>
              <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
                Générez des lots de 15 QCM avec votre clé API gratuite (Gemini, Groq, GitHub Models) ou importez en 1 clic depuis ChatGPT, Gemini et Claude.
              </p>
            </div>

            <div className="pub-card">
              <CalendarCheck className="ic" style={{ color: 'var(--brand)' }} />
              <h2 className="sec-h2" style={{ marginTop: 6 }}>EDT corrigé & Mode B</h2>
              <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
                Les cours déplacés, annulés ou remplacés dans vos mails sont directement signalés sur l’emploi du temps, exportable en <span className="mono">.ics</span>.
              </p>
            </div>

            <div className="pub-card">
              <Lock className="ic" style={{ color: 'var(--brand)' }} />
              <h2 className="sec-h2" style={{ marginTop: 6 }}>Privé, local & hors ligne</h2>
              <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
                Zéro mot de passe stocké, clés API strictement locales, recherche plein texte dans vos PDF même sans Wi-Fi sur le campus.
              </p>
            </div>
          </div>
        </section>

        {/* Extension vs Web clarity */}
        <section id="extension" style={{ paddingBottom: 56 }}>
          <div className="equal-col" style={{ gap: 20 }}>
            <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <BookOpen className="ic-sm" style={{ color: 'var(--brand)' }} />
                Sur ce site Web (PC & mobile)
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.65 }}>
                Utilisable immédiatement sans installation : mode démo interactif, QCM <span className="mono">.bbqcm</span>, flashcards, simulateur de notes Mode B,
                export <span className="mono">.ics</span> et stockage hors ligne dans votre navigateur (<span className="mono">IndexedDB</span>).
              </p>
              <div>
                <button type="button" className="btn btn-brand btn-sm" onClick={onOpenApp}>
                  Lancer l’app Web →
                </button>
              </div>
            </div>

            <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <Chrome className="ic-sm" style={{ color: 'var(--brand)' }} />
                Avec l’extension Chrome MV3
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.65 }}>
                Débloque la synchronisation automatique silencieuse avec Boostcamp, Planning Omnes, Outlook et prochainement Glyps
                (impossible depuis un site web seul pour des raisons de sécurité navigateur CORS).
              </p>
              <div className="status-txt is-brand"><i />Extension Chrome MV3 v6 prête (pont Boostcamp → Site Web + Boîte mail)</div>
            </div>
          </div>
        </section>

        {/* Student Support Petition Callout */}
        <section style={{ paddingBottom: 64 }}>
          <div className="support-callout" style={{ marginTop: 0, padding: '20px 24px' }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                <HeartHandshake className="ic" style={{ color: 'var(--err)' }} />
                Projet étudiant sans budget (0 €) — Soutenir une IA intégrée sans clé API
              </div>
              <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                {supportCount} signatures vérifiées (@edu.ece.fr) dans un registre chaîné SHA-256 vérifiable publiquement.
              </div>
            </div>
            <div className="toolbar-grp">
              <button type="button" className="btn btn-support-red" onClick={onOpenSupport}>
                Voir la preuve & signer
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="pub-foot">
        <div className="pub-wrap" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck className="ic-sm" style={{ color: 'var(--brand)' }} />
            <span>Projet étudiant indépendant · Non affilié à l’ECE Paris ni à Omnes Education.</span>
          </div>
          <div className="toolbar-grp">
            <button type="button" className="sec-link" onClick={onOpenPrivacy}>Politique de confidentialité</button>
            <span className="dim">·</span>
            <button type="button" className="sec-link" onClick={onOpenSupport}>Soutien vérifié (SHA-256)</button>
            <span className="dim">·</span>
            <button type="button" className="sec-link" onClick={onOpenApp}>Ouvrir l’app</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
