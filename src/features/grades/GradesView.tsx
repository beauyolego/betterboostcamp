import { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, FileUp, Plus, RefreshCw, Target, Trash2, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import {
  computeRequiredGradeForTarget,
  computeSemesterAverage,
  computeSubjectAverage,
  formatFrenchGrade,
} from '@/lib/grades';
import { extractPdfPages } from '@/lib/pdfEngine';
import { parseBulletinText, type BulletinDraftRow } from '@/lib/bulletin';

export function GradesView() {
  const grades = useAppStore((s) => s.grades);
  const subjects = useAppStore((s) => s.subjects);
  const syncing = useAppStore((s) => s.syncing);
  const triggerSync = useAppStore((s) => s.triggerSync);
  const addGradeItem = useAppStore((s) => s.addGradeItem);
  const deleteGradeItem = useAppStore((s) => s.deleteGradeItem);
  const addSubject = useAppStore((s) => s.addSubject);
  const importBulletinRows = useAppStore((s) => s.importBulletinRows);
  const showToast = useAppStore((s) => s.showToast);

  const [openSubj, setOpenSubj] = useState<string>(grades[0]?.subjectId ?? '');
  const [targetSubj, setTargetSubj] = useState<string>(subjects[0]?.id ?? '');
  const [targetAvg, setTargetAvg] = useState<string>('15');
  const [examWeight, setExamWeight] = useState<string>('1.0');

  const [newLabel, setNewLabel] = useState('');
  const [newVal, setNewVal] = useState('15');
  const [newWeight, setNewWeight] = useState('0.5');

  // Pronote Bulletin PDF review state (PDF is NEVER saved)
  const [bulletinDraft, setBulletinDraft] = useState<BulletinDraftRow[] | null>(null);
  const [bulletinBusy, setBulletinBusy] = useState(false);
  const [newSubjInput, setNewSubjInput] = useState('');
  const bulletinRef = useRef<HTMLInputElement>(null);

  const sem = useMemo(() => computeSemesterAverage(grades), [grades]);
  const effectiveTargetSubj = subjects.some((s) => s.id === targetSubj) ? targetSubj : (subjects[0]?.id ?? '');

  const simResult = useMemo(() => {
    if (!effectiveTargetSubj || sem.average === null) return null;
    const t = Number(targetAvg.replace(',', '.'));
    const w = Number(examWeight.replace(',', '.'));
    if (!Number.isFinite(t) || !Number.isFinite(w) || w <= 0) return null;
    return computeRequiredGradeForTarget({
      subjects: grades,
      targetSubjectId: effectiveTargetSubj,
      examWeight: w,
      targetSemesterAverage: t,
    });
  }, [grades, effectiveTargetSubj, targetAvg, examWeight, sem.average]);

  const handleBulletinFile = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setBulletinBusy(true);
    try {
      const extracted = await extractPdfPages(file);
      const rows = parseBulletinText(extracted.fullText);
      setBulletinDraft(
        rows.length > 0 ? rows : [{ name: '', coef: 3, average: null, evaluations: [] }]
      );
      showToast(
        rows.length > 0
          ? `${rows.length} ligne(s) détectée(s) — vérifie avant d’enregistrer`
          : 'Texte illisible (scan ?) — saisis les lignes ci-dessous'
      );
    } catch {
      setBulletinDraft([{ name: '', coef: 3, average: null, evaluations: [] }]);
      showToast('Lecture PDF impossible — saisis tes notes manuellement');
    } finally {
      setBulletinBusy(false);
    }
  };

  return (
    <div className="page-wrap centered">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Notes</h1>
          <span className="muted" style={{ fontSize: 13 }}>
            Calcul Mode B strict (coefficients entiers par matière, pondérations décimales dépliables)
          </span>
        </div>
        <div className="page-head-right">
          <button
            type="button"
            className="btn btn-brand btn-sm"
            disabled={syncing}
            onClick={triggerSync}
          >
            <RefreshCw className="ic-sm" /> {syncing ? 'Synchro…' : 'Synchroniser mes notes Boostcamp'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={bulletinBusy}
            onClick={() => bulletinRef.current?.click()}
          >
            <FileUp className="ic-sm" /> {bulletinBusy ? 'Lecture PDF…' : 'Importer PDF'}
          </button>
          <input
            ref={bulletinRef}
            type="file"
            accept=".pdf,application/pdf"
            style={{ display: 'none' }}
            onChange={(e) => {
              void handleBulletinFile(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {/* Écran de relecture du bulletin Pronote PDF avant enregistrement (PDF jamais conservé) */}
      {bulletinDraft && (
        <section className="panel" style={{ marginBottom: 24 }}>
          <div className="panel-head">
            <span style={{ fontWeight: 600 }}>Relecture du bulletin PDF (le fichier PDF n’est pas conservé)</span>
            <button type="button" className="btn-circle sm" onClick={() => setBulletinDraft(null)} aria-label="Annuler">
              <X className="ic-sm" />
            </button>
          </div>
          <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {bulletinDraft.map((row, idx) => (
              <div
                key={idx}
                style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.6fr) 82px 92px auto', gap: 8, alignItems: 'center' }}
              >
                <input
                  className="input"
                  value={row.name}
                  placeholder="Nom de la matière"
                  onChange={(e) =>
                    setBulletinDraft((prev) =>
                      prev ? prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)) : null
                    )
                  }
                />
                <input
                  type="number"
                  min={1}
                  step={1}
                  className="input mono"
                  value={row.coef}
                  onChange={(e) =>
                    setBulletinDraft((prev) =>
                      prev
                        ? prev.map((r, i) => (i === idx ? { ...r, coef: Math.max(1, Math.round(Number(e.target.value) || 1)) } : r))
                        : null
                    )
                  }
                />
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.01}
                  className="input mono"
                  value={row.average ?? ''}
                  placeholder="/20"
                  onChange={(e) =>
                    setBulletinDraft((prev) =>
                      prev
                        ? prev.map((r, i) =>
                            i === idx ? { ...r, average: e.target.value === '' ? null : Number(e.target.value) } : r
                          )
                        : null
                    )
                  }
                />
                <button
                  type="button"
                  className="btn-circle sm"
                  onClick={() => setBulletinDraft((prev) => (prev ? prev.filter((_, i) => i !== idx) : null))}
                  aria-label="Retirer ligne"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            <div className="toolbar-grp" style={{ justifyContent: 'space-between', marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  setBulletinDraft((prev) => [...(prev ?? []), { name: '', coef: 3, average: null, evaluations: [] }])
                }
              >
                <Plus className="ic-sm" /> Ajouter une ligne
              </button>
              <div className="toolbar-grp">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBulletinDraft(null)}>
                  Annuler
                </button>
                <button
                  type="button"
                  className="btn btn-brand btn-sm"
                  onClick={() => {
                    const valid = bulletinDraft.filter((r) => r.name.trim().length > 0);
                    if (valid.length === 0) return;
                    importBulletinRows(valid);
                    setBulletinDraft(null);
                  }}
                >
                  Enregistrer ces notes
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="metrics-strip">
        <div>
          <div className="sec-over is-brand">Moyenne du semestre</div>
          <div className={`metric-val ${sem.average !== null ? 'is-brand' : ''}`}>
            {sem.average === null ? 'Pas de note' : formatFrenchGrade(sem.average)}
          </div>
        </div>
        <div>
          <div className="sec-over">Coefficients validés</div>
          <div className="metric-val">{sem.totalCoef}</div>
        </div>
        <div>
          <div className="sec-over">Matières notées</div>
          <div className="metric-val">{sem.gradedCount} / {subjects.length}</div>
        </div>
      </div>

      <div className="editorial-stack">
        <div>
          <div className="sec-head">
            <h2 className="sec-h2">Détail par matière</h2>
            <span className="dim" style={{ fontSize: 12 }}>Cliquer pour déplier</span>
          </div>

          {subjects.length === 0 ? (
            <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontWeight: 600 }}>Pas de note enregistrée</div>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                Importe ton bulletin Pronote en PDF ci-dessus ou ajoute ta première matière pour saisir une note.
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  value={newSubjInput}
                  onChange={(e) => setNewSubjInput(e.target.value)}
                  placeholder="Ex. Mathématiques, Électronique…"
                />
                <button
                  type="button"
                  className="btn btn-brand btn-sm"
                  onClick={() => {
                    if (!newSubjInput.trim()) return;
                    const id = addSubject(newSubjInput, 'S1', 3);
                    setOpenSubj(id);
                    setNewSubjInput('');
                  }}
                >
                  Ajouter
                </button>
              </div>
            </div>
          ) : (
            subjects.map((subj) => {
              const g = grades.find((x) => x.subjectId === subj.id) ?? {
                subjectId: subj.id,
                coef: subj.coef,
                items: [],
              };
              const avg = computeSubjectAverage(g.items);
              const isOpen = openSubj === subj.id;
              return (
                <div key={subj.id}>
                  <button
                    type="button"
                    className="grade-subj-head"
                    onClick={() => setOpenSubj(isOpen ? '' : subj.id)}
                  >
                    {isOpen ? <ChevronDown className="ic-sm dim" /> : <ChevronRight className="ic-sm dim" />}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <span className="sdot" style={{ ['--dot' as string]: subj.dot }} />
                      <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {subj.name}
                      </span>
                    </div>
                    <span className="mono dim" style={{ fontSize: 12 }}>coef {g.coef}</span>
                    <span className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {avg === null ? 'Pas de note' : formatFrenchGrade(avg)}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="grade-detail">
                      {g.items.length === 0 ? (
                        <div className="dim" style={{ padding: '6px 10px', fontSize: 12.5 }}>
                          Pas de note dans cette matière.
                        </div>
                      ) : (
                        g.items.map((it) => (
                          <div key={it.id} className="grade-item">
                            <span>{it.label}</span>
                            <span className="mono dim">poids {it.weight}</span>
                            <span className="mono" style={{ fontWeight: 600 }}>{formatFrenchGrade(it.value)}</span>
                            <button
                              type="button"
                              className="btn-circle sm"
                              onClick={() => deleteGradeItem(subj.id, it.id)}
                              aria-label="Supprimer cette note"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))
                      )}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'minmax(0,1.4fr) 74px 74px auto',
                          gap: 8,
                          padding: '10px 8px 4px',
                          borderTop: '1px solid var(--line-soft)',
                          marginTop: 6,
                        }}
                      >
                        <input
                          className="input"
                          style={{ height: 32 }}
                          value={newLabel}
                          onChange={(e) => setNewLabel(e.target.value)}
                          placeholder="Ajouter une note (ex. Partiel)…"
                        />
                        <input
                          className="input mono"
                          style={{ height: 32 }}
                          value={newVal}
                          onChange={(e) => setNewVal(e.target.value)}
                          placeholder="/20"
                        />
                        <input
                          className="input mono"
                          style={{ height: 32 }}
                          value={newWeight}
                          onChange={(e) => setNewWeight(e.target.value)}
                          placeholder="poids"
                        />
                        <button
                          type="button"
                          className="btn btn-brand btn-sm"
                          style={{ height: 32 }}
                          onClick={() => {
                            addGradeItem(
                              subj.id,
                              newLabel || 'Évaluation',
                              Number(newVal.replace(',', '.')),
                              Number(newWeight.replace(',', '.'))
                            );
                            setNewLabel('');
                          }}
                        >
                          <Plus className="ic-sm" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Simulateur d'objectif : Combien il me faut au partiel ? */}
        <div className="panel">
          <div className="panel-head">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <Target className="ic-sm" style={{ color: 'var(--brand)' }} />
              Combien il me faut au partiel ?
            </span>
          </div>
          <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {subjects.length === 0 || sem.average === null ? (
              <div className="dim" style={{ fontSize: 13, lineHeight: 1.55 }}>
                Saisis au moins une note (ou importe ton bulletin PDF) pour activer le simulateur d’objectif de semestre.
              </div>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="sim-subj">Prochaine épreuve (matière)</label>
                  <select
                    id="sim-subj"
                    className="select"
                    value={effectiveTargetSubj}
                    onChange={(e) => setTargetSubj(e.target.value)}
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} (coef {s.coef})</option>
                    ))}
                  </select>
                </div>

                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="sim-target">Objectif semestre (/20)</label>
                    <input
                      id="sim-target"
                      className="input mono"
                      value={targetAvg}
                      onChange={(e) => setTargetAvg(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="sim-weight">Poids du partiel</label>
                    <input
                      id="sim-weight"
                      className="input mono"
                      value={examWeight}
                      onChange={(e) => setExamWeight(e.target.value)}
                    />
                  </div>
                </div>

                {simResult && (
                  <div
                    style={{
                      padding: '16px 18px',
                      borderRadius: 14,
                      background: simResult.achievable ? 'var(--brand-soft)' : 'var(--err-soft)',
                      boxShadow: `inset 0 0 0 1px ${simResult.achievable ? 'var(--brand-ring)' : 'var(--err-ring)'}`,
                    }}
                  >
                    <div className="sec-over" style={{ color: simResult.achievable ? 'var(--brand)' : 'var(--err)' }}>
                      Note minimale requise
                    </div>
                    <div
                      className="mono"
                      style={{
                        fontSize: 28,
                        fontWeight: 600,
                        marginTop: 4,
                        color: simResult.achievable ? 'var(--brand)' : 'var(--err)',
                      }}
                    >
                      {simResult.alreadyMet
                        ? 'Objectif déjà atteint'
                        : simResult.achievable
                          ? formatFrenchGrade(simResult.requiredGrade)
                          : `> 20/20 (${formatFrenchGrade(simResult.requiredGrade)})`}
                    </div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                      Moyenne visée dans la matière : {formatFrenchGrade(simResult.newSubjectAverageNeeded)}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
