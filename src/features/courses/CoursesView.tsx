import { useMemo, useRef, useState } from 'react';
import { Check, ChevronRight, Eye, EyeOff, FolderPlus, Laptop, Pin, Sparkles, Trash2, Upload } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';

interface CoursesViewProps {
  isMobileMode?: boolean;
}

export function CoursesView({ isMobileMode = false }: CoursesViewProps) {
  const subjects = useAppStore((s) => s.subjects);
  const files = useAppStore((s) => s.files);
  const academicYear = useAppStore((s) => s.academicYear);
  const selectedSubj = useAppStore((s) => s.selectedCourseSubjectId);
  const jumpToCourseSubject = useAppStore((s) => s.jumpToCourseSubject);
  const openPdfReader = useAppStore((s) => s.openPdfReader);
  const setView = useAppStore((s) => s.setView);
  const showToast = useAppStore((s) => s.showToast);
  const addSubject = useAppStore((s) => s.addSubject);
  const deleteSubject = useAppStore((s) => s.deleteSubject);
  const toggleSubjectPinned = useAppStore((s) => s.toggleSubjectPinned);
  const toggleSubjectHidden = useAppStore((s) => s.toggleSubjectHidden);
  const uploadCourseFiles = useAppStore((s) => s.uploadCourseFiles);
  const deleteCourseFile = useAppStore((s) => s.deleteCourseFile);

  const [mode, setMode] = useState<'flat' | 'tree'>('flat');
  const [spaceFilter, setSpaceFilter] = useState<'all' | 'toolbox'>('all');
  const [showHidden, setShowHidden] = useState(false);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [addingSubj, setAddingSubj] = useState(false);
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjSpace, setNewSubjSpace] = useState<'courses' | 'toolbox'>('courses');
  const [uploading, setUploading] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);

  const scopedSubjects = useMemo(() => {
    const bySpace =
      spaceFilter === 'toolbox'
        ? subjects.filter((s) => s.space === 'toolbox' || s.semesterTag === 'toolbox')
        : subjects.filter((s) => s.space !== 'toolbox' && s.semesterTag !== 'toolbox');

    return [...bySpace].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return a.name.localeCompare(b.name, 'fr');
    });
  }, [subjects, spaceFilter]);

  const hiddenCount = useMemo(() => scopedSubjects.filter((s) => s.hidden).length, [scopedSubjects]);

  const visibleSubjects = useMemo(
    () => (showHidden ? scopedSubjects : scopedSubjects.filter((s) => !s.hidden)),
    [scopedSubjects, showHidden]
  );

  const pinnedSubjects = useMemo(() => visibleSubjects.filter((s) => s.pinned), [visibleSubjects]);
  const otherSubjects = useMemo(() => visibleSubjects.filter((s) => !s.pinned), [visibleSubjects]);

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

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      const targetSubj = selectedSubj !== 'all' ? selectedSubj : visibleSubjects[0]?.id;
      await uploadCourseFiles(fileList, targetSubj);
    } finally {
      setUploading(false);
    }
  };

  const handleCreateSubject = () => {
    if (!newSubjName.trim()) return;
    const id = addSubject(newSubjName, newSubjSpace === 'toolbox' ? 'toolbox' : 'S1', 3);
    setNewSubjName('');
    setAddingSubj(false);
    jumpToCourseSubject(id);
  };

  const renderSubjectRow = (s: (typeof visibleSubjects)[number]) => {
    const count = files.filter((f) => f.subjectId === s.id).length;
    return (
      <div
        key={s.id}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 3,
          minWidth: 0,
          opacity: s.hidden ? 0.48 : 1,
        }}
      >
        <button
          type="button"
          className="btn-circle sm"
          onClick={() => toggleSubjectPinned(s.id)}
          title={s.pinned ? `Désépingler ${s.name}` : `Épingler ${s.name} en matière principale`}
          aria-label={s.pinned ? `Désépingler ${s.name}` : `Épingler ${s.name}`}
          style={{
            color: s.pinned ? 'var(--brand)' : 'var(--text-dim)',
            opacity: s.pinned ? 1 : 0.45,
            flexShrink: 0,
          }}
        >
          <Pin size={12} />
        </button>
        <button
          type="button"
          className={`rail-btn ${selectedSubj === s.id ? 'active' : ''}`}
          onClick={() => jumpToCourseSubject(s.id)}
          style={{ flex: 1, minWidth: 0 }}
          title={s.name}
        >
          <span className="sdot" style={{ ['--dot' as string]: s.dot }} />
          <span className="name">{s.name}</span>
          <span className="cnt">{count}</span>
        </button>
        {!isMobileMode && (
          <>
            <button
              type="button"
              className="btn-circle sm"
              style={{ opacity: 0.48, flexShrink: 0 }}
              onClick={() => toggleSubjectHidden(s.id)}
              title={s.hidden ? `Réafficher ${s.name}` : `Masquer ${s.name}`}
              aria-label={s.hidden ? `Réafficher ${s.name}` : `Masquer ${s.name}`}
            >
              {s.hidden ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>
            <button
              type="button"
              className="btn-circle sm"
              style={{ opacity: 0.42, flexShrink: 0 }}
              onClick={() => deleteSubject(s.id)}
              title={`Supprimer ${s.name}`}
              aria-label={`Supprimer ${s.name}`}
            >
              <Trash2 size={12} />
            </button>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Cours</h1>
          <div className="toolbar-grp">
            <div className="seg quiet">
              <button
                type="button"
                className={spaceFilter === 'all' ? 'active' : ''}
                onClick={() => {
                  setSpaceFilter('all');
                  jumpToCourseSubject('all');
                }}
              >
                Tout ({files.filter((f) => subjects.some((s) => s.id === f.subjectId && s.space !== 'toolbox' && s.semesterTag !== 'toolbox')).length})
              </button>
              <button
                type="button"
                className={spaceFilter === 'toolbox' ? 'active' : ''}
                onClick={() => {
                  setSpaceFilter('toolbox');
                  jumpToCourseSubject('all');
                }}
              >
                Toolbox
              </button>
            </div>
            <span className="mono dim" style={{ fontSize: 11.5 }}>
              Année {academicYear} · purge annuelle auto
            </span>
            {newCount > 0 && (
              <span className="status-txt is-brand">
                <i />+{newCount} nouveau(x)
              </span>
            )}
          </div>
        </div>

        <div className="page-head-right">
          {!isMobileMode && (
            <>
              <button type="button" className="btn btn-sm" onClick={() => setAddingSubj((v) => !v)}>
                <FolderPlus className="ic-sm" /> Matière
              </button>
              <button
                type="button"
                className="btn btn-brand btn-sm"
                disabled={uploading}
                onClick={() => uploadRef.current?.click()}
              >
                <Upload className="ic-sm" /> {uploading ? 'Extraction PDF…' : 'Importer fichier'}
              </button>
              <input
                ref={uploadRef}
                type="file"
                multiple
                accept=".pdf,.pptx,.docx,.zip,.c,.h,.py,.ipynb,.txt,.md,.png,.jpg,.jpeg"
                style={{ display: 'none' }}
                onChange={(e) => {
                  void handleUpload(e.target.files);
                  e.target.value = '';
                }}
              />
            </>
          )}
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

      {addingSubj && !isMobileMode && (
        <div className="panel" style={{ marginBottom: 22 }}>
          <div
            className="panel-pad"
            style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.6fr) 160px auto', gap: 10, alignItems: 'end' }}
          >
            <div className="field">
              <label htmlFor="new-subj-name">Nom officiel de la matière</label>
              <input
                id="new-subj-name"
                className="input"
                value={newSubjName}
                onChange={(e) => setNewSubjName(e.target.value)}
                placeholder="Ex. Électronique numérique, Algèbre linéaire…"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateSubject();
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="new-subj-space">Catégorie</label>
              <select
                id="new-subj-space"
                className="select"
                value={newSubjSpace}
                onChange={(e) => setNewSubjSpace(e.target.value as 'courses' | 'toolbox')}
              >
                <option value="courses">Matières</option>
                <option value="toolbox">Toolbox</option>
              </select>
            </div>
            <button type="button" className="btn btn-brand" onClick={handleCreateSubject}>
              Ajouter
            </button>
          </div>
        </div>
      )}

      {subjects.length === 0 && files.length === 0 ? (
        <div className="panel panel-pad" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 600 }}>
            {isMobileMode ? <Laptop className="ic" style={{ color: 'var(--brand)' }} /> : null}
            <span>Aucun cours enregistré</span>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
            {isMobileMode
              ? 'Synchronise tes cours Boostcamp depuis ton ordinateur avec l’extension Chrome BetterBoostcamp : ils apparaîtront ici automatiquement sur ton téléphone.'
              : 'Lance la synchronisation Boostcamp depuis Accueil (via l’extension Chrome PC) ou importe dès maintenant tes supports PDF locaux ci-dessus pour les lire hors ligne et générer des QCM.'}
          </p>
          {!isMobileMode && (
            <div className="toolbar-grp" style={{ marginTop: 4 }}>
              <button type="button" className="btn btn-brand btn-sm" onClick={() => uploadRef.current?.click()}>
                <Upload className="ic-sm" /> Importer des PDF locaux
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setView('home')}>
                Retour à Accueil
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="courses-flat">
          <nav className="flat-rail" aria-label="Filtrer par matière">
            <button
              type="button"
              className={`rail-btn ${selectedSubj === 'all' ? 'active' : ''}`}
              onClick={() => jumpToCourseSubject('all')}
            >
              <span className="name">{spaceFilter === 'toolbox' ? 'Toute la Toolbox' : 'Toutes les matières'}</span>
              <span className="cnt">{visibleFiles.length}</span>
            </button>

            {pinnedSubjects.length > 0 && (
              <>
                <div className="dim" style={{ fontSize: 11, fontWeight: 600, padding: '8px 8px 2px', letterSpacing: '0.02em' }}>
                  Épinglées ({pinnedSubjects.length})
                </div>
                {pinnedSubjects.map(renderSubjectRow)}
                {otherSubjects.length > 0 && (
                  <div className="dim" style={{ fontSize: 11, fontWeight: 600, padding: '10px 8px 2px', letterSpacing: '0.02em' }}>
                    Autres matières
                  </div>
                )}
              </>
            )}

            {otherSubjects.map(renderSubjectRow)}

            {hiddenCount > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: 'flex-start', marginTop: 6, fontSize: 11.5 }}
                onClick={() => setShowHidden((v) => !v)}
              >
                {showHidden ? <EyeOff size={12} /> : <Eye size={12} />}
                {showHidden ? 'Masquer les matières retirées' : `Afficher ${hiddenCount} matière(s) masquée(s)`}
              </button>
            )}
          </nav>

          <div>
            {visibleFiles.length === 0 ? (
              <div className="panel panel-pad muted" style={{ fontSize: 13.5 }}>
                Aucun support dans cette vue. {!isMobileMode && 'Clique sur « Importer fichier » pour ajouter un PDF ou support.'}
              </div>
            ) : mode === 'flat' ? (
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
                        <span>{subj?.name ?? 'Matière'}</span>
                        <span>·</span>
                        <span>{f.folder}</span>
                        <span>·</span>
                        <span className="mono">{f.sizeLabel}</span>
                        <span>·</span>
                        <span className="mono">p. {f.lastPage}/{f.pages}</span>
                      </div>
                    </div>
                    <span className={`status-txt ${f.offline ? 'is-brand' : ''}`}>
                      <i />{f.offline ? 'Hors ligne' : 'En ligne'}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => openPdfReader(f.id, f.lastPage)}
                      >
                        Lire
                      </button>
                      {!isMobileMode && (
                        <button
                          type="button"
                          className="btn-circle sm"
                          onClick={() => void deleteCourseFile(f.id)}
                          title="Supprimer ce support"
                          aria-label={`Supprimer ${f.title}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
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
                      {s.semesterTag && (
                        <span className="mono dim" style={{ fontSize: 11 }}>
                          {s.semesterTag === 'toolbox' ? 'Toolbox' : s.semesterTag}
                        </span>
                      )}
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
      )}

      {checkedIds.length > 0 && !isMobileMode && (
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
