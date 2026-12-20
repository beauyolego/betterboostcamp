import { useMemo, useState } from 'react';
import { BookOpen, Check, Plus, Sparkles } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { computeSemesterAverage, computeSubjectAverage, formatFrenchGrade } from '@/lib/grades';

function fmtH(val: number): string {
  const h = Math.floor(val);
  const m = Math.round((val - h) * 60);
  return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
}

export function HomeView() {
  const exams = useAppStore((s) => s.exams);
  const subjects = useAppStore((s) => s.subjects);
  const schedule = useAppStore((s) => s.schedule);
  const homeworks = useAppStore((s) => s.homeworks);
  const mails = useAppStore((s) => s.mails);
  const files = useAppStore((s) => s.files);
  const packs = useAppStore((s) => s.packs);
  const grades = useAppStore((s) => s.grades);

  const setView = useAppStore((s) => s.setView);
  const openMail = useAppStore((s) => s.openMail);
  const openPdfReader = useAppStore((s) => s.openPdfReader);
  const jumpToCourseSubject = useAppStore((s) => s.jumpToCourseSubject);
  const toggleHomework = useAppStore((s) => s.toggleHomework);
  const startQcmForSubject = useAppStore((s) => s.startQcmForSubject);
  const startQcmSession = useAppStore((s) => s.startQcmSession);

  const [quickOpen, setQuickOpen] = useState(false);

  const subjById = (id: string) => subjects.find((s) => s.id === id) ?? subjects[0];
  const todayEv = useMemo(
    () => schedule.filter((e) => e.day === 4).sort((a, b) => a.start - b.start),
    [schedule]
  );
  const dueHw = useMemo(() => homeworks.filter((h) => !h.done), [homeworks]);
  const p1Mails = useMemo(() => mails.filter((m) => m.priority === 'P1'), [mails]);
  const lastPdf = files[0];
  const flaggedCount = useMemo(
    () => packs.reduce((acc, p) => acc + p.questions.filter((q) => q.flaggedForReview).length, 0),
    [packs]
  );
  const nextEx = exams[0];
  const semStats = useMemo(() => computeSemesterAverage(grades), [grades]);

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Vendredi 18 décembre</h1>
          <div className="exam-inline">
            {exams.map((ex, idx) => (
              <span key={ex.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                {idx > 0 && <span className="dim">·</span>}
                <button type="button" onClick={() => startQcmForSubject(ex.subjectId)}>
                  <span className="sdot" style={{ ['--dot' as string]: subjById(ex.subjectId).dot }} />
                  <strong>{ex.title}</strong>
                  <span className="mono" style={{ color: 'var(--brand)' }}>J-{ex.daysLeft}</span>
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="page-head-right" style={{ position: 'relative' }}>
          <button
            type="button"
            className="btn-circle bordered"
            onClick={() => setQuickOpen((o) => !o)}
            title="Nouveau…"
            aria-label="Créer rapidement"
          >
            <Plus className="ic" />
          </button>
          {nextEx && (
            <button
              type="button"
              className="btn btn-brand"
              onClick={() => startQcmForSubject(nextEx.subjectId)}
            >
              Réviser · {nextEx.title} (J-{nextEx.daysLeft})
            </button>
          )}

          {quickOpen && (
            <div className="popover" style={{ position: 'absolute', top: 44, right: 0, width: 220 }}>
              <div className="pop-pad">
                <button type="button" className="pop-item" onClick={() => { setQuickOpen(false); setView('qcm'); }}>
                  <span>Créer un QCM (API)</span>
                </button>
                <button type="button" className="pop-item" onClick={() => { setQuickOpen(false); setView('homework'); }}>
                  <span>Ajouter un devoir</span>
                </button>
                <button type="button" className="pop-item" onClick={() => { setQuickOpen(false); setView('grades'); }}>
                  <span>Simuler une note cible</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Bandeau compact symétrique Reprendre (50/50) */}
      <section className="home-resume-row" aria-label="Reprendre rapidement">
        <button
          type="button"
          className="resume-tile"
          onClick={() => openPdfReader(lastPdf.id, lastPdf.lastPage)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
            <BookOpen className="ic" style={{ color: 'var(--brand)' }} />
            <div style={{ minWidth: 0 }}>
              <div className="row-title" style={{ fontSize: 13.5 }}>{lastPdf.title}</div>
              <div className="row-sub">
                <span className="sdot" style={{ ['--dot' as string]: subjById(lastPdf.subjectId).dot }} />
                <span>Reprendre la lecture · p. {lastPdf.lastPage}/{lastPdf.pages}</span>
              </div>
            </div>
          </div>
          <span className="sec-link">Ouvrir →</span>
        </button>

        <button
          type="button"
          className="resume-tile"
          onClick={() => startQcmSession(packs[0].id, 'train')}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
            <Sparkles className="ic" style={{ color: 'var(--brand)' }} />
            <div style={{ minWidth: 0 }}>
              <div className="row-title" style={{ fontSize: 13.5 }}>Refaire mes erreurs QCM</div>
              <div className="row-sub">
                <span>{flaggedCount} questions marquées « À revoir » · FSRS actif</span>
              </div>
            </div>
          </div>
          <span className="sec-link">Lancer →</span>
        </button>
      </section>

      {/* Option A : Vrai tableau de bord symétrique 2×2 homogène */}
      <section className="home-bento-2x2" aria-label="Tableau de bord principal">
        {/* Tuile 1 : Aujourd'hui / Emploi du temps */}
        <div className="home-tile">
          <div className="sec-head">
            <h2 className="sec-h2">Aujourd’hui</h2>
            <button type="button" className="sec-link" onClick={() => setView('calendar')}>
              Emploi du temps →
            </button>
          </div>
          <div className="home-tile-body">
            {todayEv.map((ev, idx) => {
              const s = subjById(ev.subjectId);
              const isNow = idx === 0;
              const linkedMail = ev.mailId ? mails.find((m) => m.id === ev.mailId) : undefined;
              return (
                <div key={ev.id} className={`row hoverable ${isNow ? 'now-row' : ''}`}>
                  <span className={`tl-time ${isNow ? 'now' : ''}`}>
                    {fmtH(ev.start)}–{fmtH(ev.end)}
                  </span>
                  <span className="sdot" style={{ ['--dot' as string]: s.dot }} />
                  <div className="row-body">
                    <div className="row-title">{ev.title}</div>
                    <div className="row-sub">
                      <span>{s.name}</span>
                      <span>·</span>
                      <span className="mono">{ev.room}</span>
                      {isNow && (
                        <>
                          <span>·</span>
                          <span className="status-txt is-brand"><i />En cours</span>
                        </>
                      )}
                      {ev.status === 'moved' && linkedMail && (
                        <button
                          type="button"
                          className="status-txt is-warn status-link"
                          onClick={() => openMail(linkedMail.id)}
                          title={linkedMail.snippet}
                        >
                          <i />Déplacé · voir le mail
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm reveal-hover"
                    onClick={() => jumpToCourseSubject(ev.subjectId)}
                  >
                    Supports
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tuile 2 : Mails importants / Boîte mail */}
        <div className="home-tile">
          <div className="sec-head">
            <h2 className="sec-h2">Mails importants</h2>
            <button type="button" className="sec-link" onClick={() => setView('mail')}>
              Boîte mail →
            </button>
          </div>
          <div className="home-tile-body">
            {p1Mails.map((m) => (
              <div
                key={m.id}
                className="row clickable"
                onClick={() => openMail(m.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') openMail(m.id);
                }}
              >
                <span
                  className="sdot"
                  style={{ ['--dot' as string]: m.read ? 'var(--text-dim)' : 'var(--brand)' }}
                />
                <div className="row-body">
                  <div className="row-title" style={{ opacity: m.read ? 0.5 : 1 }}>
                    {m.subject}
                  </div>
                  <div className="row-sub">
                    <span>{m.sender}</span>
                    <span>·</span>
                    <span className="mono">{m.at}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Tuile 3 : À rendre / Tous les devoirs */}
        <div className="home-tile">
          <div className="sec-head">
            <h2 className="sec-h2">À rendre</h2>
            <button type="button" className="sec-link" onClick={() => setView('homework')}>
              Tous les devoirs →
            </button>
          </div>
          <div className="home-tile-body">
            {dueHw.slice(0, 4).map((h) => {
              const s = subjById(h.subjectId);
              const urgCls = h.urgency === 'late' ? 'is-err' : h.urgency === 'soon' ? 'is-warn' : '';
              return (
                <div key={h.id} className="row hoverable">
                  <button
                    type="button"
                    className={`chk ${h.done ? 'checked' : ''}`}
                    onClick={() => toggleHomework(h.id)}
                    aria-label={`Marquer ${h.title} terminé`}
                  >
                    {h.done && <Check size={10} strokeWidth={3} />}
                  </button>
                  <div className="row-body">
                    <div className="row-title">{h.title}</div>
                    <div className="row-sub">
                      <span className="sdot" style={{ ['--dot' as string]: s.dot }} />
                      <span>{s.name}</span>
                    </div>
                  </div>
                  <span className={`mono status-txt ${urgCls}`}>{h.dueLabel}</span>
                </div>
              );
            })}
            {dueHw.length === 0 && (
              <div className="dim" style={{ padding: '16px 0', fontSize: 13 }}>
                Tous les devoirs sont à jour.
              </div>
            )}
          </div>
        </div>

        {/* Tuile 4 : Notes & Suivi */}
        <div className="home-tile">
          <div className="sec-head">
            <h2 className="sec-h2">Notes & Suivi</h2>
            <button type="button" className="sec-link" onClick={() => setView('grades')}>
              Détail notes →
            </button>
          </div>
          <div className="home-tile-body" style={{ justifyContent: 'space-between', gap: 12 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                padding: '6px 2px 10px',
                borderBottom: '1px solid var(--line-soft)',
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>Moyenne du semestre (Mode B)</div>
                <div className="dim" style={{ fontSize: 12 }}>
                  {semStats.gradedCount} matières · {semStats.totalCoef} coefficients
                </div>
              </div>
              <div className="mono" style={{ fontSize: 24, fontWeight: 600, color: 'var(--brand)' }}>
                {formatFrenchGrade(semStats.average)}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {grades.slice(0, 3).map((g) => {
                const s = subjById(g.subjectId);
                const avg = computeSubjectAverage(g.items);
                return (
                  <div key={g.subjectId} className="row clickable" onClick={() => setView('grades')}>
                    <span className="sdot" style={{ ['--dot' as string]: s.dot }} />
                    <div className="row-body">
                      <div className="row-title" style={{ fontSize: 13.5 }}>{s.name}</div>
                    </div>
                    <span className="mono dim" style={{ fontSize: 11.5 }}>coef {g.coef}</span>
                    <span className="mono" style={{ fontWeight: 600, fontSize: 13 }}>
                      {formatFrenchGrade(avg)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
