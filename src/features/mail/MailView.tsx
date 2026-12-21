import { useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink, RefreshCw } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';

interface MailViewProps {
  isMobileMode?: boolean;
}

export function MailView({ isMobileMode = false }: MailViewProps) {
  const mails = useAppStore((s) => s.mails);
  const selectedMailId = useAppStore((s) => s.selectedMailId);
  const openMail = useAppStore((s) => s.openMail);
  const setMailPriority = useAppStore((s) => s.setMailPriority);
  const toggleMailRead = useAppStore((s) => s.toggleMailRead);
  const syncMailsFromSources = useAppStore((s) => s.syncMailsFromSources);
  const setView = useAppStore((s) => s.setView);

  const [prioFilter, setPrioFilter] = useState<'all' | 'P1' | 'P2' | 'P3'>('all');
  const [srcFilter, setSrcFilter] = useState<'all' | 'Boostcamp' | 'Outlook'>('all');
  const [mobileReading, setMobileReading] = useState(false);
  const [syncingMails, setSyncingMails] = useState(false);

  const handleSyncMails = async () => {
    setSyncingMails(true);
    try {
      await syncMailsFromSources();
    } finally {
      setSyncingMails(false);
    }
  };

  const filtered = useMemo(
    () =>
      mails.filter(
        (m) =>
          (prioFilter === 'all' || m.priority === prioFilter) &&
          (srcFilter === 'all' || m.source === srcFilter)
      ),
    [mails, prioFilter, srcFilter]
  );

  const current = mails.find((m) => m.id === selectedMailId) ?? filtered[0] ?? null;

  if (mails.length === 0) {
    return (
      <div className="page-wrap" style={{ maxWidth: 700 }}>
        <header className="page-head">
          <div className="page-head-left">
            <h1 className="page-h1">Boîte mail</h1>
            <span className="muted" style={{ fontSize: 13 }}>
              Annonces Boostcamp & Outlook triées par importance (P1 / P2 / P3)
            </span>
          </div>
          <div className="toolbar-grp">
            <button type="button" className="btn btn-brand btn-sm" onClick={handleSyncMails} disabled={syncingMails}>
              <RefreshCw className="ic-sm" /> {syncingMails ? 'Synchro…' : 'Synchroniser mails'}
            </button>
            <a href="https://outlook.office.com/" target="_blank" rel="noreferrer" className="btn btn-sm">
              Ouvrir Outlook <ExternalLink className="ic-sm" />
            </a>
          </div>
        </header>
        <div className="panel panel-pad muted" style={{ fontSize: 13.5, lineHeight: 1.6 }}>
          Aucun mail synchronisé pour le moment. Clique sur <strong>Synchroniser mails</strong> (via Microsoft Connect ou l’extension Chrome PC ouverte sur Boostcamp / Outlook Web) pour trier automatiquement tes annonces et mails en <strong>P1 / P2 / P3</strong> et détecter les cours déplacés ou annulés.
        </div>
      </div>
    );
  }

  const showList = !isMobileMode || !mobileReading;
  const showReader = !isMobileMode || mobileReading;

  return (
    <div className="mail-page">
      {showList && (
        <div className="mail-top">
          <div className="page-head-left">
            <h1 className="page-h1">Boîte mail</h1>
            <div className="toolbar-grp">
              <div className="seg quiet">
                {(['all', 'P1', 'P2', 'P3'] as const).map((p) => (
                  <button key={p} type="button" className={prioFilter === p ? 'active' : ''} onClick={() => setPrioFilter(p)}>
                    {p === 'all' ? `Tous (${mails.length})` : p}
                  </button>
                ))}
              </div>
              <div className="seg quiet">
                {(['all', 'Boostcamp', 'Outlook'] as const).map((src) => (
                  <button key={src} type="button" className={srcFilter === src ? 'active' : ''} onClick={() => setSrcFilter(src)}>
                    {src === 'all' ? 'Tout' : src}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="toolbar-grp">
            <button type="button" className="btn btn-sm" onClick={handleSyncMails} disabled={syncingMails}>
              <RefreshCw className="ic-sm" /> {syncingMails ? 'Synchro…' : 'Actualiser'}
            </button>
            <a href="https://outlook.office.com/" target="_blank" rel="noreferrer" className="btn btn-sm">
              Ouvrir Outlook <ExternalLink className="ic-sm" />
            </a>
          </div>
        </div>
      )}

      <div className="mail-split">
        {showList && (
          <div className="mail-list">
            {filtered.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`mail-item ${current?.id === m.id ? 'selected' : ''} ${m.read ? 'dimmed' : ''}`}
                onClick={() => {
                  openMail(m.id);
                  if (isMobileMode) setMobileReading(true);
                }}
              >
                <div className="m-top">
                  <span
                    className="sdot"
                    style={{ ['--dot' as string]: m.priority === 'P1' ? 'var(--brand)' : 'var(--text-dim)' }}
                  />
                  <span style={{ fontWeight: 500, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {m.sender}
                  </span>
                  <span className="mono dim" style={{ fontSize: 11 }}>{m.source} · {m.at}</span>
                </div>
                <div className="m-title">{m.subject}</div>
                <div className="m-snip">{m.snippet}</div>
                {m.scheduleImpact && (
                  <span className="status-txt is-warn" style={{ marginTop: 4, fontSize: 11.5 }}>
                    <i />{m.scheduleImpact.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {showReader && (
          <div className="mail-reader">
            {isMobileMode && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ marginBottom: 14, paddingLeft: 4 }}
                onClick={() => setMobileReading(false)}
              >
                <ArrowLeft className="ic-sm" /> Retour à la liste
              </button>
            )}
            {current ? (
              <>
                <div className="toolbar-grp" style={{ marginBottom: 12 }}>
                  <span className="role-pill is-dev">{current.priority}</span>
                  <span className="mono dim" style={{ fontSize: 12 }}>{current.source} · {current.at}</span>
                </div>
                <h2 className="reader-h2">{current.subject}</h2>
                <div className="muted" style={{ fontSize: 13 }}>De : {current.sender}</div>

                {current.scheduleImpact && (
                  <div className="impact-banner">
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{current.scheduleImpact.summary}</div>
                      <div className="dim" style={{ fontSize: 12 }}>{current.scheduleImpact.badge}</div>
                    </div>
                    <button type="button" className="btn btn-sm btn-brand" onClick={() => setView('calendar')}>
                      Voir le créneau →
                    </button>
                  </div>
                )}

                <div className="reader-body">{current.body}</div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: 28,
                    paddingTop: 18,
                    borderTop: '1px solid var(--line-soft)',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="dim" style={{ fontSize: 12.5 }}>Priorité :</span>
                    {(['P1', 'P2', 'P3'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={`btn-circle sm bordered ${current.priority === p ? 'is-brand' : ''}`}
                        onClick={() => setMailPriority(current.id, p)}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="btn btn-sm" onClick={() => toggleMailRead(current.id)}>
                    {current.read ? 'Marquer non lu' : 'Marquer lu'}
                  </button>
                </div>
              </>
            ) : (
              <p className="dim">Sélectionne un message.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
