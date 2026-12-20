import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Target } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import {
  computeRequiredGradeForTarget,
  computeSemesterAverage,
  computeSubjectAverage,
  formatFrenchGrade,
} from '@/lib/grades';

export function GradesView() {
  const grades = useAppStore((s) => s.grades);
  const subjects = useAppStore((s) => s.subjects);
  const addGradeItem = useAppStore((s) => s.addGradeItem);

  const [openSubj, setOpenSubj] = useState<string>('alg');
  const [targetSubj, setTargetSubj] = useState<string>('alg');
  const [targetAvg, setTargetAvg] = useState<string>('15.5');
  const [examWeight, setExamWeight] = useState<string>('1.0');

  const [newLabel, setNewLabel] = useState('');
  const [newVal, setNewVal] = useState('16');
  const [newWeight, setNewWeight] = useState('0.5');

  const sem = useMemo(() => computeSemesterAverage(grades), [grades]);
  const simResult = useMemo(() => {
    const t = Number(targetAvg.replace(',', '.'));
    const w = Number(examWeight.replace(',', '.'));
    if (!Number.isFinite(t) || !Number.isFinite(w) || w <= 0) return null;
    return computeRequiredGradeForTarget({
      subjects: grades,
      targetSubjectId: targetSubj,
      examWeight: w,
      targetSemesterAverage: t,
    });
  }, [grades, targetSubj, targetAvg, examWeight]);

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Notes</h1>
          <span className="muted" style={{ fontSize: 13 }}>
            Calcul Mode B strict (coefficients entiers par matière, pondérations décimales dépliables)
          </span>
        </div>
      </header>

      <div className="metrics-strip">
        <div>
          <div className="sec-over is-brand">Moyenne du semestre</div>
          <div className="metric-val is-brand">{formatFrenchGrade(sem.average)}</div>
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

      <div className="two-col">
        <div>
          <div className="sec-head">
            <h2 className="sec-h2">Détail par matière</h2>
            <span className="dim" style={{ fontSize: 12 }}>Cliquer pour déplier</span>
          </div>

          {grades.map((g) => {
            const subj = subjects.find((s) => s.id === g.subjectId);
            const avg = computeSubjectAverage(g.items);
            const isOpen = openSubj === g.subjectId;
            return (
              <div key={g.subjectId}>
                <button
                  type="button"
                  className="grade-subj-head"
                  onClick={() => setOpenSubj(isOpen ? '' : g.subjectId)}
                >
                  {isOpen ? <ChevronDown className="ic-sm dim" /> : <ChevronRight className="ic-sm dim" />}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <span className="sdot" style={{ ['--dot' as string]: subj?.dot }} />
                    <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {subj?.name}
                    </span>
                  </div>
                  <span className="mono dim" style={{ fontSize: 12 }}>coef {g.coef}</span>
                  <span className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                    {formatFrenchGrade(avg)}
                  </span>
                </button>

                {isOpen && (
                  <div className="grade-detail">
                    {g.items.map((it) => (
                      <div key={it.id} className="grade-item">
                        <span>{it.label}</span>
                        <span className="mono dim">poids {it.weight}</span>
                        <span className="mono" style={{ fontWeight: 600 }}>{formatFrenchGrade(it.value)}</span>
                      </div>
                    ))}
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
                        placeholder="Simuler une note (ex. Partiel)…"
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
                            g.subjectId,
                            newLabel || 'Simulation',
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
          })}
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
            <div className="field">
              <label htmlFor="sim-subj">Prochaine épreuve (matière)</label>
              <select
                id="sim-subj"
                className="select"
                value={targetSubj}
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
          </div>
        </div>
      </div>
    </div>
  );
}
