import { ExternalLink, Lock } from 'lucide-react';

export function TdView() {
  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Canal TD</h1>
          <span className="status-txt"><i />Bientôt disponible · En conception</span>
        </div>
      </header>

      <div className="panel">
        <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            <Lock className="ic-sm" style={{ color: 'var(--brand)' }} />
            Salon privé de classe de TD actuellement indisponible
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.65 }}>
            Cet espace privé (isolé par groupe de TD vérifié via Boostcamp) est en cours de conception pour offrir une
            vraie valeur étudiante au-delà d’un simple chat : entraide structurée par matière, partage de packs QCM
            complets (<span className="mono">50 / 100 / 250 / 1 000</span> questions), errata et alertes terrain de TD.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ProjectsView() {
  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Projets</h1>
          <span className="status-txt"><i />Bientôt disponible · En conception</span>
        </div>
        <a href="https://projets-ece.fr/" target="_blank" rel="noreferrer" className="btn btn-brand btn-sm">
          Projets ECE <ExternalLink className="ic-sm" />
        </a>
      </header>

      <div className="panel">
        <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            <Lock className="ic-sm" style={{ color: 'var(--brand)' }} />
            Espace Projets actuellement indisponible
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.65 }}>
            Cet espace dédié aux équipes de projet (tâches à cases rondes, code d’invitation, jalons/soutenances et
            pseudo Projets distinct du Canal TD) sera ouvert une fois son intégration avec{' '}
            <span className="mono">projets-ece.fr</span> et le serveur collaboratif finalisée.
          </p>
        </div>
      </div>
    </div>
  );
}

export function AssosView() {
  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Associations ECE</h1>
          <span className="status-txt"><i />En attente de connexion à Glyps</span>
        </div>
        <a
          href="https://ece.glyps.fr/portal/home"
          target="_blank"
          rel="noreferrer"
          className="btn btn-brand btn-sm"
        >
          Ouvrir Glyps <ExternalLink className="ic-sm" />
        </a>
      </header>

      <div className="panel">
        <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            <Lock className="ic-sm" style={{ color: 'var(--brand)' }} />
            Intégration Glyps prévue (bientôt disponible)
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.65 }}>
            Cet espace regroupera les actualités, événements et adhésions des associations ECE depuis{' '}
            <span className="mono">ece.glyps.fr</span>. Les badges d’associations sur <strong>Mon profil</strong> seront
            automatiquement débloqués uniquement pour les associations où ta <strong>cotisation est payée et vérifiée sur Glyps</strong>.
          </p>
        </div>
      </div>
    </div>
  );
}
