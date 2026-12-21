import { useMemo, useRef, useState } from 'react';
import { BookOpen, Calendar, Check, Laptop, Plus, RefreshCw, Sparkles, Upload } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { computeSemesterAverage, computeSubjectAverage, formatFrenchGrade } from '@/lib/grades';
import { formatFrenchToday, resolveEventDotColor, resolveSubjectForEvent } from '@/lib/ics';

interface HomeViewProps {
  isMobileMode?: boolean;
}

function fmtH(val: number): string {
  const h = Math.floor(val);
  const m = Math.round((val - h) * 60);
  return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
}

export function HomeView({ isMobileMode = false }: HomeViewProps) {
  const exams = useAppStore((s) => s.exams);
  const subjects = useAppStore((s) => s.subjects);
  const schedule = useAppStore((s) => s.schedule);
  const homeworks = useAppStore((s) => s.homeworks);
  const mails = useAppStore((s) => s.mails);
  const files = useAppStore((s) => s.files);
  const packs = useAppStore((s) => s.packs);
  const grades = useAppStore((s) => s.grades);
  const demoMode = useAppStore((s) => s.demoMode);
  const boostcampSynced = useAppStore((s) => s.boostcampSynced);
  const syncing = useAppStore((s) => s.syncing);
  const syncProgress = useAppStore((s) => s.syncProgress);
  const syncStatusText = useAppStore((s) => s.syncStatusText);

  const setView = useAppStore((s) => s.setView);
  const openMail = useAppStore((s) => s.openMail);
  const openPdfReader = useAppStore((s) => s.openPdfReader);
  const jumpToCourseSubject = useAppStore((s) => s.jumpToCourseSubject);
  const toggleHomework = useAppStore((s) => s.toggleHomework);
  const startQcmForSubject = useAppStore((s) => s.startQcmForSubject);
  const startQcmSession = useAppStore((s) => s.startQcmSession);
  const runBoostcampSyncFromHome = useAppStore((s) => s.runBoostcampSyncFromHome);
  const uploadCourseFiles = useAppStore((s) => s.uploadCourseFiles);

  const [quickOpen, setQuickOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const todayLabel = useMemo(() => (demoMode ? 'Vendredi 18 décembre' : formatFrenchToday(new Date())), [demoMode]);
  const todayDayIndex = useMemo(() => {
    if (demoMode) return 4;
    const d = new Date().getDay();
    return d >= 1 && d <= 5 ? d - 1 : -1;
  }, [demoMode]);

  const subjById = (id: string) => subjects.find((s) => s.id === id);

  const todayEv = useMemo(() => {
    if (todayDayIndex < 0) return [];
    return schedule.filter((e) => e.day === todayDayIndex).sort((a, b) => a.start - b.start);
  }, [schedule, todayDayIndex]);

  const dueHw = useMemo(() => homeworks.filter((h) => !h.done), [homeworks]);
  const p1Mails = useMemo(() => mails.filter((m) => m.priority === 'P1'), [mails]);
  const lastPdf = files[0] ?? null;
  const flaggedCount = useMemo(
    () => packs.reduce((acc, p) => acc + p.questions.filter((q) => q.flaggedForReview).length, 0),
    [packs]
  );
  const nextEx = exams[0] ?? null;
  const semStats = useMemo(() => computeSemesterAverage(grades), [grades]);
  const hasAnyCourse = subjects.length > 0 || files.length > 0;
  const needsSyncBanner = !hasAnyCourse || !boostcampSynced || syncing || syncProgress !== null;

  return (
    <div className="page-wrap centered">
      <header className="page-head" style={{ marginBottom: 34 }}>
        <div className="page-head-left">
          <h1 className="page-h1">{todayLabel}</h1>
          {exams.length > 0 ? (
            <div className="exam-inline">
              {exams.map((ex, idx) => (
                <span key={ex.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  {idx > 0 && <span className="dim">·</span>}
                  <button type="button" onClick={() => startQcmForSubject(ex.subjectId)}>
                    <span className="sdot" style={{ ['--dot' as string]: subjById(ex.subjectId)?.dot ?? 'var(--brand)' }} />
                    <strong>{ex.title}</strong>
                    <span className="mono" style={{ color: 'var(--brand)' }}>J-{ex.daysLeft}</span>
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <span className="dim" style={{ fontSize: 13 }}>
              {hasAnyCourse
                ? 'Aucun examen programmé · Ajoute tes partiels depuis Emploi du temps'
                : 'Espace vierge prêt pour ta première synchronisation'}
            </span>
          )}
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
          {nextEx ? (
            <button
              type="button"
              className="btn btn-brand"
              onClick={() => startQcmForSubject(nextEx.subjectId)}
            >
              Réviser · {nextEx.title} (J-{nextEx.daysLeft})
            </button>
          ) : !hasAnyCourse && !isMobileMode ? (
            <button
              type="button"
              className="btn btn-brand"
              onClick={runBoostcampSyncFromHome}
              disabled={syncing}
            >
              <RefreshCw className="ic-sm" /> {syncing ? 'Synchronisation…' : 'Synchroniser Boostcamp'}
            </button>
          ) : null}

          {quickOpen && (
            <div className="popover" style={{ position: 'absolute', top: 44, right: 0, width: 224 }}>
              <div className="pop-pad">
                {!isMobileMode && (
                  <button
                    type="button"
                    className="pop-item"
                    onClick={() => {
                      setQuickOpen(false);
                      fileInputRef.current?.click();
                    }}
                  >
                    <span>Importer un cours (PDF…)</span>
                  </button>
                )}
                <button type="button" className="pop-item" onClick={() => { setQuickOpen(false); setView('qcm'); }}>
                  <span>Accéder aux QCM</span>
                </button>
                <button type="button" className="pop-item" onClick={() => { setQuickOpen(false); setView('homework'); }}>
                  <span>Ajouter un devoir</span>
                </button>
                <button type="button" className="pop-item" onClick={() => { setQuickOpen(false); setView('calendar'); }}>
                  <span>Importer l’EDT (.ics)</span>
                </button>
                <button type="button" className="pop-item" onClick={() => { setQuickOpen(false); setView('grades'); }}>
                  <span>Importer un bulletin PDF</span>
                </button>
              </div>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.pptx,.docx,.zip,.c,.py,.ipynb,.txt,.md"
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files?.length) {
                void uploadCourseFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>
      </header>

      <div className="home-flow">
        {/* Bandeau & barre de synchronisation Boostcamp (1er usage ou synchro en cours) */}
        {needsSyncBanner && (
          <section className="home-sync-card" style={{ marginBottom: 0 }} aria-label="Synchronisation Boostcamp">
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14.5, fontWeight: 600 }}>
                  {isMobileMode ? (
                    <Laptop className="ic-sm" style={{ color: 'var(--brand)' }} />
                  ) : (
                    <RefreshCw className="ic-sm" style={{ color: 'var(--brand)' }} />
                  )}
                  <span>
                    {isMobileMode
                      ? 'Synchronisation Boostcamp disponible uniquement sur PC'
                      : hasAnyCourse
                        ? 'Synchronisation Boostcamp'
                        : 'Aucun cours synchronisé pour le moment'}
                  </span>
                </div>
                <p className="muted" style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.55 }}>
                  {isMobileMode
                    ? 'La récupération initiale des cours Boostcamp se fait depuis ton ordinateur via l’extension Chrome BetterBoostcamp. Une fois synchronisés sur PC, tes cours apparaissent ici sur ton téléphone avec le même compte.'
                    : syncStatusText ||
                      'Lance la synchronisation depuis ton ordinateur pour aspirer tes cours, dossiers et fichiers Boostcamp et les enregistrer dans le site.'}
                </p>
              </div>

              {!isMobileMode && (
                <div className="toolbar-grp">
                  <button
                    type="button"
                    className="btn btn-brand btn-sm"
                    disabled={syncing}
                    onClick={runBoostcampSyncFromHome}
                  >
                    <RefreshCw className="ic-sm" /> {syncing ? 'Synchro…' : 'Synchroniser'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="ic-sm" /> Importer des PDF
                  </button>
                </div>
              )}
            </div>

            <div style={{ marginTop: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 6 }}>
                <span className="dim">
                  {syncing
                    ? syncStatusText
                    : hasAnyCourse
                      ? `${subjects.length} matière(s) · ${files.length} support(s) enregistrés`
                      : isMobileMode
                        ? 'En attente d’une première synchro depuis un PC'
                        : 'Prêt pour la synchronisation Boostcamp'}
                </span>
                <span className="mono dim">{syncProgress !== null ? `${syncProgress}%` : hasAnyCourse ? '100%' : '0%'}</span>
              </div>
              <div className="bar" style={{ height: 5 }}>
                <i style={{ width: `${syncProgress ?? (hasAnyCourse ? 100 : 0)}%`, transition: 'width 260ms ease' }} />
              </div>
            </div>
          </section>
        )}

        {/* Une fois synchronisé mais EDT pas encore connecté */}
        {hasAnyCourse && schedule.length === 0 && (
          <section className="home-sync-card" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Calendar className="ic" style={{ color: 'var(--brand)' }} />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>Connecter ton Emploi du temps (Planning Omnes)</div>
                  <div className="dim" style={{ fontSize: 12.5 }}>
                    Importe ton fichier <span className="mono">.ics</span> depuis Planning Omnes ou synchronise via l’extension pour voir tes cours du jour.
                  </div>
                </div>
              </div>
              <button type="button" className="btn btn-brand btn-sm" onClick={() => setView('calendar')}>
                Connecter l’EDT →
              </button>
            </div>
          </section>
        )}

        {/* Reprendre (uniquement s'il y a déjà un PDF ou un pack QCM) */}
        {(lastPdf || packs.length > 0) && (
          <section className="home-section" aria-label="Reprendre rapidement">
            <div className="sec-head">
              <h2 className="sec-h2">Reprendre</h2>
            </div>
            <div className="home-resume-stack">
              {lastPdf && (
                <button
                  type="button"
                  className="resume-row-btn"
                  onClick={() => openPdfReader(lastPdf.id, lastPdf.lastPage)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <BookOpen className="ic" style={{ color: 'var(--brand)' }} />
                    <div style={{ minWidth: 0 }}>
                      <div className="row-title">{lastPdf.title}</div>
                      <div className="row-sub">
                        <span className="sdot" style={{ ['--dot' as string]: subjById(lastPdf.subjectId)?.dot ?? 'var(--brand)' }} />
                        <span>Reprendre la lecture · p. {lastPdf.lastPage}/{lastPdf.pages}</span>
                      </div>
                    </div>
                  </div>
                  <span className="sec-link">Ouvrir →</span>
                </button>
              )}

              {packs.length > 0 && (
                <button
                  type="button"
                  className="resume-row-btn"
                  onClick={() => startQcmSession(packs[0].id, 'train')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <Sparkles className="ic" style={{ color: 'var(--brand)' }} />
                    <div style={{ minWidth: 0 }}>
                      <div className="row-title">
                        {flaggedCount > 0 ? 'Refaire mes erreurs QCM' : packs[0].title}
                      </div>
                      <div className="row-sub">
                        <span>
                          {flaggedCount > 0
                            ? `${flaggedCount} question(s) marquée(s) « À revoir » · FSRS actif`
                            : `${packs[0].questions.length} questions prêtes`}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="sec-link">Lancer →</span>
                </button>
              )}
            </div>
          </section>
        )}

        {/* Section 1 : Aujourd'hui (seul sur sa ligne, zéro encadré gris) */}
        <section className="home-section" aria-label="Emploi du temps du jour">
          <div className="sec-head">
            <h2 className="sec-h2">Aujourd’hui</h2>
            <button type="button" className="sec-link" onClick={() => setView('calendar')}>
              Emploi du temps →
            </button>
          </div>
          {todayEv.length === 0 ? (
            <div className="dim" style={{ padding: '10px 0', fontSize: 13 }}>
              {schedule.length === 0
                ? 'Emploi du temps non connecté (importe ton flux .ics depuis Planning Omnes).'
                : 'Aucun cours prévu aujourd’hui.'}
            </div>
          ) : (
            todayEv.map((ev, idx) => {
              const s = resolveSubjectForEvent(ev, subjects);
              const dotColor = resolveEventDotColor(ev, subjects);
              const isNow = demoMode && idx === 0;
              const linkedMail = ev.mailId ? mails.find((m) => m.id === ev.mailId) : undefined;
              return (
                <div key={ev.id} className={`row hoverable ${isNow ? 'now-row' : ''}`}>
                  <span className={`tl-time ${isNow ? 'now' : ''}`}>
                    {fmtH(ev.start)}–{fmtH(ev.end)}
                  </span>
                  <span className="sdot" style={{ ['--dot' as string]: dotColor }} />
                  <div className="row-body">
                    <div className="row-title">{ev.title}</div>
                    <div className="row-sub">
                      <span>{s?.name ?? 'Cours'}</span>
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
                  {s && (
                    <button
                      type="button"
                      className="btn btn-sm reveal-hover"
                      onClick={() => jumpToCourseSubject(ev.subjectId)}
                    >
                      Supports
                    </button>
                  )}
                </div>
              );
            })
          )}
        </section>

        {/* Section 2 : Mails importants (seul sur sa ligne, en dessous) */}
        <section className="home-section" aria-label="Mails importants">
          <div className="sec-head">
            <h2 className="sec-h2">Mails importants</h2>
            <button type="button" className="sec-link" onClick={() => setView('mail')}>
              Boîte mail →
            </button>
          </div>
          {p1Mails.length === 0 ? (
            <div className="dim" style={{ padding: '10px 0', fontSize: 13 }}>
              Aucun mail important synchronisé.
            </div>
          ) : (
            p1Mails.map((m) => (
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
            ))
          )}
        </section>

        {/* Section 3 : À rendre (seul sur sa ligne, en dessous) */}
        <section className="home-section" aria-label="Devoirs à rendre">
          <div className="sec-head">
            <h2 className="sec-h2">À rendre</h2>
            <button type="button" className="sec-link" onClick={() => setView('homework')}>
              Tous les devoirs →
            </button>
          </div>
          {dueHw.length === 0 ? (
            <div className="dim" style={{ padding: '10px 0', fontSize: 13 }}>
              Aucun devoir en cours.
            </div>
          ) : (
            dueHw.slice(0, 5).map((h) => {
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
                      <span className="sdot" style={{ ['--dot' as string]: s?.dot ?? 'var(--text-dim)' }} />
                      <span>{s?.name ?? 'Général'}</span>
                    </div>
                  </div>
                  <span className={`mono status-txt ${urgCls}`}>{h.dueLabel}</span>
                </div>
              );
            })
          )}
        </section>

        {/* Section 4 : Notes & Suivi (seul sur sa ligne, en dessous) */}
        <section className="home-section" aria-label="Notes et suivi">
          <div className="sec-head">
            <h2 className="sec-h2">Notes & Suivi</h2>
            <button type="button" className="sec-link" onClick={() => setView('grades')}>
              Détail notes →
            </button>
          </div>
          {semStats.average === null ? (
            <div style={{ padding: '8px 0', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-2)' }}>Pas de note</div>
              <div className="dim" style={{ fontSize: 12.5 }}>
                Importe ton bulletin Pronote (PDF) ou saisis tes notes dans l’onglet Notes.
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '6px 0' }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>Moyenne du semestre (Mode B)</div>
                  <div className="dim" style={{ fontSize: 12 }}>
                    {semStats.gradedCount} matière(s) · {semStats.totalCoef} coefficients
                  </div>
                </div>
                <div className="mono" style={{ fontSize: 24, fontWeight: 600, color: 'var(--brand)' }}>
                  {formatFrenchGrade(semStats.average)}
                </div>
              </div>

              {grades
                .filter((g) => g.items.length > 0)
                .slice(0, 4)
                .map((g) => {
                  const s = subjById(g.subjectId);
                  const avg = computeSubjectAverage(g.items);
                  return (
                    <div key={g.subjectId} className="row clickable" onClick={() => setView('grades')}>
                      <span className="sdot" style={{ ['--dot' as string]: s?.dot ?? 'var(--brand)' }} />
                      <div className="row-body">
                        <div className="row-title">{s?.name ?? 'Matière'}</div>
                      </div>
                      <span className="mono dim" style={{ fontSize: 11.5 }}>coef {g.coef}</span>
                      <span className="mono" style={{ fontWeight: 600, fontSize: 13.5 }}>
                        {formatFrenchGrade(avg)}
                      </span>
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
