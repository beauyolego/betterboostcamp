import { useMemo, useState } from 'react';
import { Check, ChevronRight, Sparkles } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';

export function CoursesView() {
  const subjects = useAppStore((s) => s.subjects);
  const files = useAppStore((s) => s.files);
  const selectedSubj = useAppStore((s) => s.selectedCourseSubjectId);
  const jumpToCourseSubject = useAppStore((s) => s.jumpToCourseSubject);
  const openPdfReader = useAppStore((s) => s.openPdfReader);
  const setView = useAppStore((s) => s.setView);
  const showToast = useAppStore((s) => s.showToast);

  const [mode, setMode] = useState<'flat' | 'tree'>('flat');
  const [space, setSpace] = useState<'all' | 'courses' | 'toolbox'>('all');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  const visibleSubjects = useMemo(
    () => (space === 'all' ? subjects : subjects.filter((s) => s.space === space)),
    [subjects, space]
  );

  const visibleFiles = useMemo(() => {
    const subjIds = new Set(visibleSubjects.map((s) => s.id));
    return files.filter(
      (f) => subjIds.has(f.subjectId) && (selectedSubj === 'all' || f.subjectId === selectedSubj)
    );
  }, [files, visibleSubjects, selectedSubj]);

  const newCount = useMemo(() => files.filter((f) => f.isNew).length, [files]);

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Cours</h1>
          <div className="toolbar-grp">
            <div className="seg quiet">
              <button type="button" className={space === 'all' ? 'active' : ''} onClick={() => setSpace('all')}>
                Tous ({files.length})
              </button>
              <button type="button" className={space === 'courses' ? 'active' : ''} onClick={() => setSpace('courses')}>
                Mes cours
              </button>
              <button type="button" className={space === 'toolbox' ? 'active' : ''} onClick={() => setSpace('toolbox')}>
                Toolbox
              </button>
            </div>
            {newCount > 0 && (
              <span className="status-txt is-brand">
                <i />+{newCount} nouveaux supports depuis la dernière visite
              </span>
            )}
          </div>
        </div>

        <div className="page-head-right">
          <div className="seg quiet">
            <button type="button" className={mode === 'flat' ? 'active' : ''} onClick={() => setMode('flat')}>
              Par matière
            </button>
            <button type="button" className={mode === 'tree' ? 'active' : ''} onClick={() => setMode('tree')}>
              Arborescence
            </button>
          </div>
        </div>
      </header>

      <div className="courses-flat">
        <nav className="flat-rail" aria-label="Filtrer par matière">
          <button
            type="button"
            className={`rail-btn ${selectedSubj === 'all' ? 'active' : ''}`}
            onClick={() => jumpToCourseSubject('all')}
          >
            <span className="name">Toutes les matières</span>
            <span className="cnt">{files.length}</span>
          </button>
          {visibleSubjects.map((s) => {
            const count = files.filter((f) => f.subjectId === s.id).length;
            return (
              <button
                key={s.id}
                type="button"
                className={`rail-btn ${selectedSubj === s.id ? 'active' : ''}`}
                onClick={() => jumpToCourseSubject(s.id)}
              >
                <span className="sdot" style={{ ['--dot' as string]: s.dot }} />
                <span className="name">{s.name}</span>
                <span className="cnt">{count}</span>
              </button>
            );
          })}
        </nav>

        <div>
          {mode === 'flat' ? (
            visibleFiles.map((f) => {
              const checked = checkedIds.includes(f.id);
              const subj = subjects.find((s) => s.id === f.subjectId);
              return (
                <div key={f.id} className="file-row">
                  <button
                    type="button"
                    className={`chk ${checked ? 'checked' : ''}`}
                    onClick={() => toggleCheck(f.id)}
                    aria-label={`Sélectionner ${f.title}`}
                  >
                    {checked && <Check size={10} strokeWidth={3} />}
                  </button>
                  <span className="ext-pill">{f.ext}</span>
                  <div style={{ minWidth: 0 }}>
                    <div
                      className="file-name"
                      onClick={() => openPdfReader(f.id, f.lastPage)}
                      style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.title}</span>
                      {f.isNew && <span className="new-pill">Nouveau</span>}
                    </div>
                    <div className="row-sub">
                      {subj && <span className="sdot" style={{ ['--dot' as string]: subj.dot }} />}
                      <span>{subj?.name}</span>
                      <span>·</span>
                      <span className="mono">{f.sizeLabel}</span>
                      <span>·</span>
                      <span className="mono">p. {f.lastPage}/{f.pages}</span>
                    </div>
                  </div>
                  <span className={`status-txt ${f.offline ? 'is-brand' : ''}`}>
                    <i />{f.offline ? 'Hors ligne' : 'En ligne'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => openPdfReader(f.id, f.lastPage)}
                  >
                    Lire
                  </button>
                </div>
              );
            })
          ) : (
            visibleSubjects.map((s) => {
              const sFiles = visibleFiles.filter((f) => f.subjectId === s.id);
              if (sFiles.length === 0) return null;
              return (
                <details key={s.id} open style={{ marginBottom: 14 }}>
                  <summary style={{ listStyle: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 4px', fontWeight: 600 }}>
                    <ChevronRight className="ic-sm dim" />
                    <span className="sdot" style={{ ['--dot' as string]: s.dot }} />
                    <span>{s.name}</span>
                    <span className="mono dim" style={{ fontSize: 11.5, marginLeft: 'auto' }}>{sFiles.length} fichiers</span>
                  </summary>
                  <div style={{ paddingLeft: 20 }}>
                    {sFiles.map((f) => (
                      <div key={f.id} className="row clickable" onClick={() => openPdfReader(f.id, f.lastPage)}>
                        <span className="ext-pill" style={{ width: 42 }}>{f.ext}</span>
                        <div className="row-body">
                          <div className="row-title">{f.title}</div>
                          <div className="row-sub">{f.folder} · {f.sizeLabel}</div>
                        </div>
                        {f.isNew && <span className="new-pill">Nouveau</span>}
                      </div>
                    ))}
                  </div>
                </details>
              );
            })
          )}
        </div>
      </div>

      {checkedIds.length > 0 && (
        <div className="batch-bar">
          <span className="mono" style={{ fontSize: 12.5 }}>{checkedIds.length} sélectionnés</span>
          <button
            type="button"
            className="btn btn-brand btn-sm"
            onClick={() => {
              setCheckedIds([]);
              setView('qcm');
              showToast('Supports sélectionnés prêts pour un lot de 15 QCM');
            }}
          >
            <Sparkles className="ic-sm" /> Générer 15 QCM
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCheckedIds([])}>
            Annuler
          </button>
        </div>
      )}
    </div>
  );
}
