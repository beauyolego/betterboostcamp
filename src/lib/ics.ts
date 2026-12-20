import type { ScheduleEvent, Subject } from './types';

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function escapeIcs(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/**
 * Generates an RFC 5545 .ics calendar file already corrected with moved/cancelled/replaced mail diffs.
 * Cancelled courses are omitted (or marked STATUS:CANCELLED if includeCancelled=true).
 */
export function buildCorrectedIcs(
  events: ScheduleEvent[],
  subjects: Subject[],
  weekStartIso = '2026-12-14',
  includeCancelled = false
): string {
  const [y, m, d] = weekStartIso.split('-').map(Number);
  const monday = new Date(Date.UTC(y, m - 1, d));
  const subjMap = new Map(subjects.map((s) => [s.id, s]));

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BetterBoostcamp//ECE Schedule v6//FR',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:BetterBoostcamp — Emploi du temps corrigé',
  ];

  for (const ev of events) {
    if (ev.status === 'cancelled' && !includeCancelled) continue;

    const date = new Date(monday.getTime() + ev.day * 86_400_000);
    const yyyy = date.getUTCFullYear();
    const mm = pad2(date.getUTCMonth() + 1);
    const dd = pad2(date.getUTCDate());

    const startH = Math.floor(ev.start);
    const startM = Math.round((ev.start - startH) * 60);
    const endH = Math.floor(ev.end);
    const endM = Math.round((ev.end - endH) * 60);

    const subj = subjMap.get(ev.subjectId);
    const prefix =
      ev.status === 'moved'
        ? '[DÉPLACÉ] '
        : ev.status === 'replaced'
          ? '[REMPLACÉ] '
          : ev.status === 'cancelled'
            ? '[ANNULÉ] '
            : '';

    const summary = `${prefix}${ev.title}`;
    const descParts = [subj ? `Matière : ${subj.name}` : '', `Enseignant : ${ev.teacher}`];
    if (ev.statusNote) descParts.push(`Correction mail : ${ev.statusNote}`);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@betterboostcamp.local`);
    lines.push(`DTSTART:${yyyy}${mm}${dd}T${pad2(startH)}${pad2(startM)}00`);
    lines.push(`DTEND:${yyyy}${mm}${dd}T${pad2(endH)}${pad2(endM)}00`);
    lines.push(`SUMMARY:${escapeIcs(summary)}`);
    lines.push(`LOCATION:${escapeIcs(ev.room)}`);
    lines.push(`DESCRIPTION:${escapeIcs(descParts.filter(Boolean).join(' · '))}`);
    if (ev.status === 'cancelled') lines.push('STATUS:CANCELLED');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
