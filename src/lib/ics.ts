import type { ScheduleEvent, Subject } from './types';

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function escapeIcs(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function unescapeIcs(s: string): string {
  return String(s || '')
    .replace(/\\n/gi, '\n')
    .replace(/\\([,;\\])/g, '$1');
}

/**
 * Returns the current university academic year string (e.g. "2026-2027").
 * Academic year rolls over every September 1st (2 semesters: S1 Sept-Jan, S2 Feb-Aug).
 */
export function getCurrentAcademicYear(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1..12
  return month >= 9 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}

export function getCurrentSemesterTag(now: Date = new Date()): 'S1' | 'S2' {
  const month = now.getMonth() + 1;
  return month >= 9 || month === 1 ? 'S1' : 'S2';
}

export function formatFrenchToday(now: Date = new Date()): string {
  const raw = now.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function getWeekStart(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function parseIcsDate(value: string, params = ''): Date | null {
  const m = value?.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, h = '00', mi = '00', sec = '00', z] = m;
  const numbers: [number, number, number, number, number, number] = [+y, +mo - 1, +d, +h, +mi, +sec];
  if (z) return new Date(Date.UTC(...numbers));
  const tz = params.match(/(?:^|;)TZID=([^;:]+)/i)?.[1]?.replace(/"/g, '');
  if (tz) {
    try {
      const target = Date.UTC(...numbers);
      let t = target;
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
      for (let i = 0; i < 3; i += 1) {
        const p = Object.fromEntries(fmt.formatToParts(t).map((x) => [x.type, x.value]));
        const actual = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
        t += target - actual;
      }
      return new Date(t);
    } catch {
      // Fallback to local time if TZID is unrecognized
    }
  }
  return new Date(...numbers);
}

export interface ParsedIcsEvent {
  uid: string;
  summary: string;
  location: string;
  description: string;
  start: Date;
  end: Date;
  cancelled: boolean;
}

/**
 * TypeScript port of legacy v5 calendar.js (Pronote / Campus iCal RFC 5545 parser).
 */
export function parseIcsText(raw: string): { events: ParsedIcsEvent[]; warnings: number } {
  if (!/BEGIN:VCALENDAR/i.test(raw)) {
    throw new Error('Fichier iCal (.ics) non reconnu.');
  }

  const events: ParsedIcsEvent[] = [];
  let current: {
    uid?: string;
    summary?: string;
    location?: string;
    description?: string;
    start?: Date | null;
    end?: Date | null;
    status?: string;
    rule?: string;
    recurrence?: string;
  } | null = null;
  let warnings = 0;

  // Unfold RFC 5545 folded lines
  const lines = raw.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current?.start) {
        if (current.rule || current.recurrence) warnings += 1;
        events.push({
          uid: current.uid || `ics-${events.length}-${current.start.getTime()}`,
          summary: (current.summary || 'Cours sans titre').trim(),
          location: (current.location || 'Salle non précisée').trim(),
          description: (current.description || '').trim(),
          start: current.start,
          end: current.end || new Date(current.start.getTime() + 3_600_000),
          cancelled: current.status === 'CANCELLED',
        });
      }
      current = null;
      continue;
    }
    if (!current) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const head = line.slice(0, idx);
    const val = line.slice(idx + 1);
    const key = head.split(';')[0].toUpperCase();

    if (key === 'DTSTART') current.start = parseIcsDate(val, head);
    else if (key === 'DTEND') current.end = parseIcsDate(val, head);
    else if (key === 'SUMMARY') current.summary = unescapeIcs(val);
    else if (key === 'LOCATION') current.location = unescapeIcs(val);
    else if (key === 'DESCRIPTION') current.description = unescapeIcs(val);
    else if (key === 'STATUS') current.status = val.trim().toUpperCase();
    else if (key === 'UID') current.uid = val.trim();
    else if (key === 'RRULE') current.rule = val;
    else if (key === 'RECURRENCE-ID') current.recurrence = val;
  }

  return { events, warnings };
}

function extractTeacherFromDesc(desc: string): string {
  const m = desc.match(/(?:Enseignant|Professeur|Intervenant)\s*:\s*([^\n·|]+)/i);
  if (m?.[1]) return m[1].trim();
  return 'Enseignant ECE';
}

const FALLBACK_EVENT_PALETTE = [
  '#10B981',
  '#3B82F6',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#EF4444',
  '#84CC16',
];

const STOPWORDS = new Set([
  'cours',
  'cm',
  'td',
  'tp',
  'amphi',
  'salle',
  'groupe',
  'semestre',
  'ing1',
  'ing2',
  'ing3',
  'ing4',
  'ing5',
  'paris',
  'ece',
  'projet',
  'examen',
  'partiel',
  'controle',
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'et',
  'en',
  'au',
  'aux',
  'pour',
  'avec',
]);

function normalizeTokens(text: string): string[] {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

export function matchSubjectForText(text: string, subjects: Subject[]): Subject | null {
  if (!text || subjects.length === 0) return null;
  const normText = String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const textTokens = normalizeTokens(text);

  let best: Subject | null = null;
  let bestScore = 0;

  for (const s of subjects) {
    const normSubj = s.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (!normSubj) continue;

    let score = 0;
    if (normSubj.length >= 4 && normText.includes(normSubj)) {
      score += 10;
    }

    const subjTokens = normalizeTokens(s.name);
    for (const st of subjTokens) {
      if (textTokens.some((tt) => tt === st)) {
        score += 4;
      } else if (st.length >= 5 && textTokens.some((tt) => tt.length >= 4 && (tt.startsWith(st.slice(0, 5)) || st.startsWith(tt.slice(0, 5))))) {
        score += 2;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }

  return bestScore >= 2 ? best : null;
}

/**
 * Resolves the matching Subject from `Cours` for any schedule event (even if the ICS was imported
 * before Boostcamp courses were synced) so the calendar dot matches the exact course color.
 */
export function resolveSubjectForEvent(ev: Pick<ScheduleEvent, 'subjectId' | 'title'>, subjects: Subject[]): Subject | null {
  const byTitle = matchSubjectForText(ev.title, subjects);
  if (byTitle) return byTitle;
  if (ev.subjectId && ev.subjectId !== 'general') {
    const byId = subjects.find((s) => s.id === ev.subjectId);
    if (byId) return byId;
  }
  return null;
}

export function resolveEventDotColor(ev: Pick<ScheduleEvent, 'subjectId' | 'title'>, subjects: Subject[]): string {
  const matched = resolveSubjectForEvent(ev, subjects);
  if (matched?.dot) return matched.dot;

  // Deterministic stable color per unmatched course title instead of one uniform green dot
  const key = normalizeTokens(ev.title).slice(0, 2).join(' ') || ev.title.toLowerCase();
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return FALLBACK_EVENT_PALETTE[(h >>> 0) % FALLBACK_EVENT_PALETTE.length];
}

function matchSubjectId(summary: string, subjects: Subject[]): string {
  return matchSubjectForText(summary, subjects)?.id ?? 'general';
}

export function convertIcsToScheduleEvents(
  parsed: ParsedIcsEvent[],
  subjects: Subject[]
): ScheduleEvent[] {
  const out: ScheduleEvent[] = [];
  for (const ev of parsed) {
    const jsDay = ev.start.getDay(); // 0=Sun, 1=Mon...5=Fri, 6=Sat
    if (jsDay === 0) continue; // Keep Monday through Saturday (1..6)
    const day = (jsDay - 1) as 0 | 1 | 2 | 3 | 4 | 5;
    const start = ev.start.getHours() + ev.start.getMinutes() / 60;
    const end = Math.max(start + 0.5, ev.end.getHours() + ev.end.getMinutes() / 60);

    out.push({
      id: ev.uid,
      subjectId: matchSubjectId(`${ev.summary} ${ev.description}`, subjects),
      title: ev.summary,
      day,
      dateIso: toIsoDate(ev.start),
      start,
      end,
      room: ev.location || 'Campus',
      teacher: extractTeacherFromDesc(ev.description),
      status: ev.cancelled ? 'cancelled' : 'normal',
    });
  }
  return out;
}

/**
 * Generates an RFC 5545 .ics calendar file already corrected with moved/cancelled/replaced mail diffs.
 * Cancelled courses are omitted (or marked STATUS:CANCELLED if includeCancelled=true).
 */
export function buildCorrectedIcs(
  events: ScheduleEvent[],
  subjects: Subject[],
  weekStartIso?: string,
  includeCancelled = false
): string {
  const fallbackMonday = weekStartIso
    ? (() => {
        const [y, m, d] = weekStartIso.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d));
      })()
    : getWeekStart(new Date());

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

    let yyyy: number;
    let mm: string;
    let dd: string;
    if (ev.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(ev.dateIso)) {
      const [y, m, d] = ev.dateIso.split('-');
      yyyy = Number(y);
      mm = m;
      dd = d;
    } else {
      const date = new Date(fallbackMonday.getTime() + ev.day * 86_400_000);
      yyyy = date.getUTCFullYear();
      mm = pad2(date.getUTCMonth() + 1);
      dd = pad2(date.getUTCDate());
    }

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
