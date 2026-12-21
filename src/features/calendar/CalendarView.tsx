import { useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Download, Mail, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { addDays, buildCorrectedIcs, getWeekStart, resolveEventDotColor, resolveSubjectForEvent, toIsoDate } from '@/lib/ics';
import { PLANNING_OMNES_BASE_URL } from '@/lib/boostcampParser';

interface CalendarViewProps {
  isMobileMode?: boolean;
}

const DOW_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'] as const;

function fmtH(v: number): string {
  const h = Math.floor(v);
  const m = Math.round((v - h) * 60);
  return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
}

export function CalendarView({ isMobileMode = false }: CalendarViewProps) {
  const schedule = useAppStore((s) => s.schedule);
  const subjects = useAppStore((s) => s.subjects);
  const exams = useAppStore((s) => s.exams);
  const demoMode = useAppStore((s) => s.demoMode);
  const openMail = useAppStore((s) => s.openMail);
  const jumpToCourseSubject = useAppStore((s) => s.jumpToCourseSubject);
  const importIcsSchedule = useAppStore((s) => s.importIcsSchedule);
  const syncPlanningOmnesFromUrl = useAppStore((s) => s.syncPlanningOmnesFromUrl);
  const storageSettings = useAppStore((s) => s.storageSettings);
  const updateStorageSettings = useAppStore((s) => s.updateStorageSettings);
  const extensionStatus = useAppStore((s) => s.extensionStatus);
  const addExam = useAppStore((s) => s.addExam);
  const deleteExam = useAppStore((s) => s.deleteExam);
  const showToast = useAppStore((s) => s.showToast);

  const [planningUrlDraft, setPlanningUrlDraft] = useState(storageSettings.personalPlanningUrl || '');
  const [syncingPlanning, setSyncingPlanning] = useState(false);
  const personalPlanningHref = storageSettings.personalPlanningUrl?.trim() || PLANNING_OMNES_BASE_URL;

  const [weekOffset, setWeekOffset] = useState(0);
  const [mobileDayIdx, setMobileDayIdx] = useState<number>(() => {
    const d = new Date().getDay();
    return d >= 1 && d <= 6 ? d - 1 : 0;
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addingExam, setAddingExam] = useState(false);
  const [exTitle, setExTitle] = useState('');
  const [exDays, setExDays] = useState('7');
  const [exRoom, setExRoom] = useState('');
  const [exSubjId, setExSubjId] = useState(subjects[0]?.id ?? 'general');
  const icsInputRef = useRef<HTMLInputElement>(null);

  const weekMonday = useMemo(() => {
    if (demoMode && weekOffset === 0) return new Date(2026, 11, 14);
    const base = getWeekStart(new Date());
    return addDays(base, weekOffset * 7);
  }, [demoMode, weekOffset]);

  const weekDays = useMemo(() => {
    const todayIso = demoMode ? '2026-12-18' : toIsoDate(new Date());
    return DOW_LABELS.map((dow, i) => {
      const dt = addDays(weekMonday, i);
      const iso = toIsoDate(dt);
      return {
        dow,
        dom: String(dt.getDate()),
        iso,
        today: iso === todayIso,
      };
    });
  }, [weekMonday, demoMode]);

  const weekLabel = useMemo(() => {
    const start = weekMonday;
    const end = addDays(weekMonday, 5);
    const fmt = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
    return `Semaine du ${fmt(start)} au ${fmt(end)}`;
  }, [weekMonday]);

  const weekEvents = useMemo(() => {
    const isoSet = new Set(weekDays.map((d) => d.iso));
    const hasDatedEvents = schedule.some((e) => Boolean(e.dateIso));
    if (!hasDatedEvents) return schedule;
    return schedule.filter((e) => (e.dateIso ? isoSet.has(e.dateIso) : weekOffset === 0));
  }, [schedule, weekDays, weekOffset]);

  const selected = weekEvents.find((e) => e.id === selectedId) ?? schedule.find((e) => e.id === selectedId) ?? null;

  const handleIcsUpload = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importIcsSchedule(text);
      setWeekOffset(0);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Erreur de lecture .ics');
    }
  };

  const downloadIcs = () => {
    if (schedule.length === 0) {
      showToast('Importe d’abord un emploi du temps .ics');
      return;
    }
    const ics = buildCorrectedIcs(schedule, subjects, weekDays[0].iso);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'betterboostcamp-edt-corrige.ics';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Calendrier .ics corrigé téléchargé');
  };

  const handleAddExam = () => {
    if (!exTitle.trim()) return;
    addExam(exTitle, exSubjId || subjects[0]?.id || 'general', Number(exDays) || 7, exRoom);
    setExTitle('');
    setExRoom('');
    setAddingExam(false);
  };

  // ======================== IMMERSIVE MOBILE DAY-BY-DAY VIEW (v2.11) ========================
  if (isMobileMode) {
    const activeDay = weekDays[mobileDayIdx] ?? weekDays[0];
    const dayEvents = weekEvents
      .filter((e) => (e.dateIso ? e.dateIso === activeDay.iso : e.day === mobileDayIdx))
      .sort((a, b) => a.start - b.start);

    return (
      <div className="mob-cal-immersive">
        <div className="mob-cal-head">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <button
              type="button"
              className="btn-circle sm bordered"
              onClick={() => setWeekOffset((w) => w - 1)}
              aria-label="Semaine précédente"
            >
              <ChevronLeft className="ic-sm" />
            </button>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{weekLabel}</span>
            <button
              type="button"
              className="btn-circle sm bordered"
              onClick={() => setWeekOffset((w) => w + 1)}
              aria-label="Semaine suivante"
            >
              <ChevronRight className="ic-sm" />
            </button>
          </div>

          <div className="mob-day-strip" role="tablist" aria-label="Jours de la semaine">
            {weekDays.map((d, idx) => (
              <button
                key={d.iso}
                type="button"
                role="tab"
                aria-selected={mobileDayIdx === idx}
                className={`mob-day-pill ${mobileDayIdx === idx ? 'active' : ''} ${d.today ? 'today' : ''}`}
                onClick={() => setMobileDayIdx(idx)}
              >
                <span className="dow">{d.dow}</span>
                <span className="dom">{d.dom}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mob-day-list">
          {schedule.length === 0 ? (
            <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 14.5 }}>Emploi du temps non connecté</div>
              <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>
                Importe ton fichier Planning Omnes <span className="mono">.ics</span> ci-dessous (ou depuis ton PC) pour afficher tes séances jour par jour.
              </p>
              <button type="button" className="btn btn-brand btn-sm" onClick={() => icsInputRef.current?.click()}>
                <Upload className="ic-sm" /> Importer Planning (.ics)
              </button>
            </div>
          ) : dayEvents.length === 0 ? (
            <div className="dim" style={{ padding: '28px 8px', textAlign: 'center', fontSize: 13.5 }}>
              Aucun cours le {activeDay.dow} {activeDay.dom}.
            </div>
          ) : (
            dayEvents.map((ev) => {
              const subj = resolveSubjectForEvent(ev, subjects);
              const dotColor = resolveEventDotColor(ev, subjects);
              return (
                <button
                  key={ev.id}
                  type="button"
                  className={`mob-day-card ${ev.status === 'cancelled' ? 'cancelled' : ''} ${selectedId === ev.id ? 'selected' : ''}`}
                  onClick={() => setSelectedId(selectedId === ev.id ? null : ev.id)}
                >
                  <div className="mob-day-time mono">
                    <span>{fmtH(ev.start)}</span>
                    <span className="dim">{fmtH(ev.end)}</span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span className="sdot" style={{ ['--dot' as string]: dotColor }} />
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{ev.title}</span>
                    </div>
                    <div className="dim" style={{ fontSize: 12, marginTop: 4 }}>
                      {ev.room} · {ev.teacher}
                    </div>
                    {ev.status && ev.status !== 'normal' && (
                      <span
                        className={`status-txt ${ev.status === 'cancelled' ? 'is-err' : ev.status === 'moved' ? 'is-warn' : 'is-brand'}`}
                        style={{ marginTop: 6, fontSize: 11.5 }}
                      >
                        <i />
                        {ev.statusNote || (ev.status === 'moved' ? 'Déplacé' : ev.status === 'cancelled' ? 'Annulé' : 'Remplacé')}
                      </span>
                    )}
                    {selectedId === ev.id && (
                      <div className="toolbar-grp" style={{ marginTop: 10 }}>
                        {ev.mailId && (
                          <span
                            role="button"
                            className="btn btn-brand btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              openMail(ev.mailId!);
                            }}
                          >
                            <Mail className="ic-sm" /> Mail
                          </span>
                        )}
                        {subj && (
                          <span
                            role="button"
                            className="btn btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              jumpToCourseSubject(ev.subjectId);
                            }}
                          >
                            Supports
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <input
          ref={icsInputRef}
          type="file"
          accept=".ics,text/calendar"
          style={{ display: 'none' }}
          onChange={(e) => {
            void handleIcsUpload(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
    );
  }

  // ======================== DESKTOP 5-DAY VIEW ========================
  return (
    <div className="page-wrap wide">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Emploi du temps</h1>
          <div className="toolbar-grp">
            <button
              type="button"
              className="btn-circle sm bordered"
              onClick={() => setWeekOffset((w) => w - 1)}
              aria-label="Semaine précédente"
            >
              <ChevronLeft className="ic-sm" />
            </button>
            <span className="muted" style={{ fontSize: 13 }}>{weekLabel}</span>
            <button
              type="button"
              className="btn-circle sm bordered"
              onClick={() => setWeekOffset((w) => w + 1)}
              aria-label="Semaine suivante"
            >
              <ChevronRight className="ic-sm" />
            </button>
            {weekOffset !== 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWeekOffset(0)}>
                Aujourd’hui
              </button>
            )}
          </div>
        </div>
        <div className="page-head-right">
          <button type="button" className="btn btn-sm" onClick={() => setAddingExam((v) => !v)}>
            <Plus className="ic-sm" /> Examen (J-X)
          </button>
          <button type="button" className="btn btn-brand btn-sm" onClick={() => icsInputRef.current?.click()}>
            <Upload className="ic-sm" /> Importer Planning (.ics)
          </button>
          {schedule.length > 0 && (
            <button type="button" className="btn btn-sm" onClick={downloadIcs}>
              <Download className="ic-sm" /> Exporter .ics corrigé
            </button>
          )}
          <input
            ref={icsInputRef}
            type="file"
            accept=".ics,text/calendar"
            style={{ display: 'none' }}
            onChange={(e) => {
              void handleIcsUpload(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {addingExam && (
        <div className="panel" style={{ marginBottom: 20 }}>
          <div
            className="panel-pad"
            style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) minmax(140px,1fr) 90px 120px auto', gap: 10, alignItems: 'end' }}
          >
            <div className="field">
              <label htmlFor="ex-title">Examen / Partiel</label>
              <input
                id="ex-title"
                className="input"
                value={exTitle}
                onChange={(e) => setExTitle(e.target.value)}
                placeholder="Ex. Partiel Algèbre"
              />
            </div>
            <div className="field">
              <label htmlFor="ex-subj">Matière</label>
              <select id="ex-subj" className="select" value={exSubjId} onChange={(e) => setExSubjId(e.target.value)}>
                <option value="general">Général</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ex-days">Dans (j.)</label>
              <input id="ex-days" type="number" min={0} className="input mono" value={exDays} onChange={(e) => setExDays(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="ex-room">Salle</label>
              <input id="ex-room" className="input" value={exRoom} onChange={(e) => setExRoom(e.target.value)} placeholder="E401" />
            </div>
            <button type="button" className="btn btn-brand" onClick={handleAddExam}>Ajouter</button>
          </div>
          {exams.length > 0 && (
            <div style={{ padding: '0 20px 14px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {exams.map((ex) => (
                <span key={ex.id} className="role-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {ex.title} · J-{ex.daysLeft}
                  <button type="button" onClick={() => deleteExam(ex.id)} aria-label="Supprimer examen">
                    <Trash2 size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {schedule.length === 0 ? (
        <div className="panel panel-pad" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 600 }}>
            <Calendar className="ic" style={{ color: 'var(--brand)' }} />
            <span>Connecte ton Emploi du temps (Planning Omnes)</span>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
            Exporte ton calendrier <span className="mono">.ics</span> depuis <strong>Planning Omnes</strong> ou colle ton lien personnel ci-dessous (enregistré uniquement dans ton navigateur, jamais partagé).
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="url"
              className="input"
              style={{ flex: 1, minWidth: 240 }}
              value={planningUrlDraft}
              onChange={(e) => setPlanningUrlDraft(e.target.value)}
              placeholder="https://planning-paris.omneseducation.com/etudiant?identifiant=..."
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={syncingPlanning}
              onClick={async () => {
                const cleanUrl = planningUrlDraft.trim();
                updateStorageSettings({ personalPlanningUrl: cleanUrl });
                if (extensionStatus.connected && cleanUrl) {
                  setSyncingPlanning(true);
                  await syncPlanningOmnesFromUrl(cleanUrl);
                  setSyncingPlanning(false);
                } else {
                  showToast('Lien personnel Planning Omnes enregistré localement');
                }
              }}
            >
              <RefreshCw className="ic-sm" /> {extensionStatus.connected ? (syncingPlanning ? 'Synchro…' : 'Synchroniser URL') : 'Enregistrer le lien'}
            </button>
          </div>
          <div className="toolbar-grp">
            <button type="button" className="btn btn-brand btn-sm" onClick={() => icsInputRef.current?.click()}>
              <Upload className="ic-sm" /> Importer mon fichier .ics
            </button>
            <a href={personalPlanningHref} target="_blank" rel="noreferrer" className="btn btn-sm">
              Ouvrir Planning Omnes ↗
            </a>
          </div>
        </div>
      ) : (
        <div className={`cal-shell ${selected ? 'with-detail' : ''}`}>
          <div className="cal-wrap">
            <div className="cal-hd-row">
              <div />
              {weekDays.map((d) => (
                <div key={d.iso} className={`cal-day-hd ${d.today ? 'today' : ''}`}>
                  <span className="dow">{d.dow}</span>
                  <span className="dom">{d.dom}</span>
                </div>
              ))}
            </div>

            <div className="cal-body">
              <div className="cal-hours">
                {[8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map((h) => (
                  <div key={h} className="cal-hour-lbl" style={{ top: (h - 8) * 60 + 8 }}>
                    {String(h).padStart(2, '0')}h
                  </div>
                ))}
              </div>

              {weekDays.map((d, dayIdx) => {
                const dayEvents = weekEvents.filter((e) => (e.dateIso ? e.dateIso === d.iso : e.day === dayIdx));
                return (
                  <div key={d.iso} className="cal-col">
                    {d.today && <div className="cal-now" style={{ top: (14.25 - 8) * 60 }} />}
                    {dayEvents.map((ev) => {
                      const dotColor = resolveEventDotColor(ev, subjects);
                      const top = Math.max(0, (ev.start - 8) * 60);
                      const height = Math.max(46, (ev.end - ev.start) * 60 - 4);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          className={`cal-event ${ev.status === 'cancelled' ? 'cancelled' : ''} ${selectedId === ev.id ? 'selected' : ''}`}
                          style={{ top, height }}
                          onClick={() => setSelectedId(ev.id)}
                        >
                          <div className="cal-ev-head">
                            <span className="sdot" style={{ ['--dot' as string]: dotColor }} />
                            <span className="cal-ev-title">{ev.title}</span>
                          </div>
                          <div className="cal-ev-meta">
                            {fmtH(ev.start)}–{fmtH(ev.end)} · {ev.room}
                          </div>
                          {ev.status && ev.status !== 'normal' && (
                            <span
                              className={`status-txt ${
                                ev.status === 'cancelled'
                                  ? 'is-err'
                                  : ev.status === 'moved'
                                    ? 'is-warn'
                                    : 'is-brand'
                              }`}
                              style={{ fontSize: 10.5 }}
                            >
                              <i />
                              {ev.status === 'moved'
                                ? 'Déplacé'
                                : ev.status === 'cancelled'
                                  ? 'Annulé'
                                  : 'Remplacé'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {selected && (
            <div className="panel">
              <div className="panel-head">
                <span style={{ fontWeight: 600, fontSize: 14 }}>Détail de la séance</span>
                <button type="button" className="btn-circle sm" onClick={() => setSelectedId(null)} aria-label="Fermer">
                  <X className="ic-sm" />
                </button>
              </div>
              <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="sdot" style={{ ['--dot' as string]: resolveEventDotColor(selected, subjects) }} />
                    <div style={{ fontSize: 16, fontWeight: 600 }}>{selected.title}</div>
                  </div>
                  <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
                    {resolveSubjectForEvent(selected, subjects)?.name ?? 'Cours'} · {selected.teacher}
                  </div>
                </div>
                <div className="mono" style={{ fontSize: 13 }}>
                  {fmtH(selected.start)}–{fmtH(selected.end)} · Salle {selected.room}
                </div>
                {selected.statusNote && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: selected.status === 'cancelled' ? 'var(--err-soft)' : 'var(--warn-soft)',
                      fontSize: 12.5,
                    }}
                  >
                    {selected.statusNote}
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {selected.mailId && (
                    <button
                      type="button"
                      className="btn btn-brand"
                      onClick={() => openMail(selected.mailId!)}
                    >
                      <Mail className="ic-sm" /> Voir le mail d’alerte
                    </button>
                  )}
                  {(() => {
                    const matchedSubj = resolveSubjectForEvent(selected, subjects);
                    return matchedSubj ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => jumpToCourseSubject(matchedSubj.id)}
                      >
                        Ouvrir les supports du cours
                      </button>
                    ) : null;
                  })()}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
