import { useState } from 'react';
import { Download, Mail, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { buildCorrectedIcs } from '@/lib/ics';

const DAYS = [
  { dow: 'Lun', dom: '14' },
  { dow: 'Mar', dom: '15' },
  { dow: 'Mer', dom: '16' },
  { dow: 'Jeu', dom: '17' },
  { dow: 'Ven', dom: '18', today: true },
];

function fmtH(v: number): string {
  const h = Math.floor(v);
  const m = Math.round((v - h) * 60);
  return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
}

export function CalendarView() {
  const schedule = useAppStore((s) => s.schedule);
  const subjects = useAppStore((s) => s.subjects);
  const openMail = useAppStore((s) => s.openMail);
  const jumpToCourseSubject = useAppStore((s) => s.jumpToCourseSubject);
  const showToast = useAppStore((s) => s.showToast);

  const [selectedId, setSelectedId] = useState<string | null>('ev6');
  const selected = schedule.find((e) => e.id === selectedId) ?? null;

  const downloadIcs = () => {
    const ics = buildCorrectedIcs(schedule, subjects);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'betterboostcamp-edt-corrige.ics';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Calendrier .ics corrigé (déplacements & annulations) téléchargé');
  };

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div className="page-head-left">
          <h1 className="page-h1">Emploi du temps</h1>
          <span className="muted" style={{ fontSize: 13 }}>
            Semaine du 14 au 18 décembre · Corrections automatiques depuis vos mails profs
          </span>
        </div>
        <div className="page-head-right">
          <button type="button" className="btn" onClick={downloadIcs}>
            <Download className="ic-sm" /> Exporter .ics corrigé
          </button>
        </div>
      </header>

      <div className={`cal-shell ${selected ? 'with-detail' : ''}`}>
        <div className="cal-wrap">
          <div className="cal-hd-row">
            <div />
            {DAYS.map((d, i) => (
              <div key={i} className={`cal-day-hd ${d.today ? 'today' : ''}`}>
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

            {DAYS.map((_, dayIdx) => {
              const dayEvents = schedule.filter((e) => e.day === dayIdx);
              return (
                <div key={dayIdx} className="cal-col">
                  {dayIdx === 4 && <div className="cal-now" style={{ top: (14.25 - 8) * 60 }} />}
                  {dayEvents.map((ev) => {
                    const subj = subjects.find((s) => s.id === ev.subjectId);
                    const top = (ev.start - 8) * 60;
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
                          <span className="sdot" style={{ ['--dot' as string]: subj?.dot }} />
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
                <div style={{ fontSize: 16, fontWeight: 600 }}>{selected.title}</div>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
                  {subjects.find((s) => s.id === selected.subjectId)?.name} · {selected.teacher}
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
                <button
                  type="button"
                  className="btn"
                  onClick={() => jumpToCourseSubject(selected.subjectId)}
                >
                  Ouvrir les supports du cours
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
