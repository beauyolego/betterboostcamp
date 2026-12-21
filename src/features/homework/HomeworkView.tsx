import { useMemo, useState } from 'react';
import { Check, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';

export function HomeworkView() {
  const homeworks = useAppStore((s) => s.homeworks);
  const subjects = useAppStore((s) => s.subjects);
  const syncing = useAppStore((s) => s.syncing);
  const toggleHomework = useAppStore((s) => s.toggleHomework);
  const addHomework = useAppStore((s) => s.addHomework);
  const deleteHomework = useAppStore((s) => s.deleteHomework);
  const triggerSync = useAppStore((s) => s.triggerSync);
  const syncMailsFromSources = useAppStore((s) => s.syncMailsFromSources);

  const [filterSubj, setFilterSubj] = useState<string>('all');
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubj, setNewSubj] = useState(subjects[0]?.id ?? 'general');
  const [newDue, setNewDue] = useState('Semaine prochaine');

  const filtered = useMemo(
    () => (filterSubj === 'all' ? homeworks : homeworks.filter((h) => h.subjectId === filterSubj)),
    [homeworks, filterSubj]
  );

  const groups = [
    { key: 'late', label: 'En retard', items: filtered.filter((h) => !h.done && h.urgency === 'late'), cls: 'is-err' },
    { key: 'soon', label: 'Sous 48 h', items: filtered.filter((h) => !h.done && h.urgency === 'soon'), cls: 'is-warn' },
    { key: 'upcoming', label: 'À venir', items: filtered.filter((h) => !h.done && h.urgency === 'upcoming'), cls: '' },
    { key: 'done', label: 'Terminés', items: filtered.filter((h) => h.done), cls: '' },
  ];

  const handleCreate = () => {
    if (!newTitle.trim()) return;
    addHomework(newTitle, newSubj || subjects[0]?.id || 'general', newDue);
    setNewTitle('');
    setAdding(false);
  };

  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Devoirs</h1>
        </div>
        <div className="page-head-right">
          <button
            type="button"
            className="btn btn-sm"
            disabled={syncing}
            onClick={() => {
              triggerSync();
              void syncMailsFromSources();
            }}
          >
            <RefreshCw className="ic-sm" /> {syncing ? 'Synchro…' : 'Synchroniser (Boostcamp + Mails)'}
          </button>
          <button type="button" className="btn btn-brand" onClick={() => setAdding((v) => !v)}>
            <Plus className="ic-sm" /> Nouveau devoir
          </button>
        </div>
      </header>

      {subjects.length > 0 && (
        <div className="toolbar-grp" style={{ marginBottom: 26 }}>
          <button
            type="button"
            className={`btn btn-sm ${filterSubj === 'all' ? 'btn-brand' : ''}`}
            onClick={() => setFilterSubj('all')}
          >
            Toutes
          </button>
          {subjects.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`btn btn-sm ${filterSubj === s.id ? 'btn-brand' : ''}`}
              onClick={() => setFilterSubj(s.id)}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {adding && (
        <div className="panel" style={{ marginBottom: 26 }}>
          <div className="panel-pad" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.6fr) minmax(160px,1fr) minmax(140px,0.8fr) auto', gap: 10, alignItems: 'end' }}>
            <div className="field">
              <label htmlFor="hw-title">Intitulé du devoir</label>
              <input
                id="hw-title"
                className="input"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ex. Compte-rendu TP05..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreate();
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="hw-subj">Matière</label>
              <select id="hw-subj" className="select" value={newSubj} onChange={(e) => setNewSubj(e.target.value)}>
                <option value="general">Général</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="hw-due">Échéance</label>
              <input id="hw-due" className="input" value={newDue} onChange={(e) => setNewDue(e.target.value)} />
            </div>
            <button type="button" className="btn btn-brand" onClick={handleCreate}>
              Ajouter
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="panel panel-pad muted" style={{ maxWidth: 620, fontSize: 13.5 }}>
          Aucun devoir enregistré pour le moment. Clique sur « Nouveau devoir » pour en ajouter un.
        </div>
      ) : (
        <div className="col-stack">
          {groups.map(
            (g) =>
              g.items.length > 0 && (
                <section key={g.key}>
                  <div className="sec-head">
                    <h2 className="sec-h2">{g.label}</h2>
                    <span className="mono dim" style={{ fontSize: 12 }}>{g.items.length}</span>
                  </div>
                  {g.items.map((h) => {
                    const s = subjects.find((x) => x.id === h.subjectId);
                    return (
                      <div key={h.id} className={`row hoverable ${h.done ? 'done' : ''}`}>
                        <button
                          type="button"
                          className={`chk ${h.done ? 'checked' : ''}`}
                          onClick={() => toggleHomework(h.id)}
                          aria-label={`Terminer ${h.title}`}
                        >
                          {h.done && <Check size={10} strokeWidth={3} />}
                        </button>
                        <div className="row-body">
                          <div className="row-title">{h.title}</div>
                          <div className="row-sub">
                            <span className="sdot" style={{ ['--dot' as string]: s?.dot ?? 'var(--text-dim)' }} />
                            <span>{s?.name ?? 'Général'}</span>
                          </div>
                        </div>
                        <span className={`mono status-txt ${g.cls}`}>{h.dueLabel}</span>
                        <button
                          type="button"
                          className="btn-circle sm reveal-hover"
                          onClick={() => deleteHomework(h.id)}
                          aria-label={`Supprimer ${h.title}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    );
                  })}
                </section>
              )
          )}
        </div>
      )}
    </div>
  );
}
