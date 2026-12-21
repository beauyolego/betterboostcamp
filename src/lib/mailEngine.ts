/**
 * BetterBoostcamp v6 — Lot 3 Mail Intelligence & Schedule Diff Engine
 * - Deterministic P1 / P2 / P3 triage for Boostcamp announcements & Outlook emails
 * - Automatic schedule change detection (Déplacé / Annulé / Remplacé + room/time)
 * - Optional Microsoft Graph Mail.Read client (when Entra ID session has Mail.Read)
 */
import type { MailItem, RawExternalMessage, ScheduleEvent, Subject } from './types';
import { normalizeBoostcampText } from './boostcampParser';

const P1_REGEX =
  /\b(?:urgent|annul[ée]e?s?|annulation|d[ée]plac[ée]e?s?|report[ée]e?s?|remplac[ée]e?s?|changement de salle|nouvelle salle|partiel|examen|ds\b|contr[ôo]le|soutenance|absence|rattrapage|fermeture)\b/i;

const P2_REGEX =
  /\b(?:tp\b|td\b|cm\b|cours|support|slides?|diapos?|devoir|rendu|notebook|correction|corrig[ée]|note|bulletin|projet|enseignant|professeur|scolarit[ée]|boostcamp|deadline|remise)\b/i;

const P3_REGEX =
  /\b(?:bde|soir[ée]e|newsletter|association|asso\b|ski|voyage|forum entreprises|job dating|club|gala|afterwork|inscription sportive)\b/i;

export function classifyMailPriority(sender: string, subject: string, body: string): 'P1' | 'P2' | 'P3' {
  const combined = `${sender} ${subject} ${body}`;
  if (P1_REGEX.test(combined)) return 'P1';
  if (P3_REGEX.test(combined) && !P2_REGEX.test(subject)) return 'P3';
  if (P2_REGEX.test(combined)) return 'P2';
  return 'P3';
}

export interface DetectedScheduleChange {
  status: 'moved' | 'cancelled' | 'replaced';
  badge: string;
  summary: string;
  newRoom?: string;
  newTimeLabel?: string;
}

export function detectScheduleChangeInMessage(subject: string, body: string): DetectedScheduleChange | null {
  const text = `${subject}\n${body}`;
  const lower = normalizeBoostcampText(text);

  const isCancelled = /\b(?:annule|annulee|annules|annulation|supprime|supprimee|pas cours|absence de l enseignant)\b/.test(lower);
  const isMoved = /\b(?:deplace|deplacee|deplaces|reporte|reportee|decale|decalee|changement de salle|nouvelle salle|changement d horaire)\b/.test(lower);
  const isReplaced = /\b(?:remplace|remplacee|remplacement|seance de revisions|intervenant remplace)\b/.test(lower);

  if (!isCancelled && !isMoved && !isReplaced) return null;

  const roomMatch = text.match(/\b((?:Salle|Amphi|Labo(?:\s+[ÉE]lec)?|Atelier)\s+[A-Z0-9][A-Z0-9.\-]{0,12})\b/i);
  const timeMatch = text.match(/\b(\d{1,2}h\d{0,2}\s*(?:-|–|à|au)\s*\d{1,2}h\d{0,2})\b/i);

  const newRoom = roomMatch ? roomMatch[1].replace(/\s+/g, ' ').trim() : undefined;
  const newTimeLabel = timeMatch ? timeMatch[1].replace(/\s+/g, '').replace('à', '-') : undefined;

  if (isCancelled) {
    return {
      status: 'cancelled',
      badge: 'Annulé · rattrapage à venir',
      summary: 'Séance annulée détectée dans le message',
      newRoom,
      newTimeLabel,
    };
  }

  if (isMoved) {
    const details = [newTimeLabel, newRoom].filter(Boolean).join(' · ');
    return {
      status: 'moved',
      badge: details ? `Déplacé · ${details}` : 'Déplacé · voir le mail',
      summary: details ? `Séance déplacée (${details})` : 'Séance déplacée / changement de salle',
      newRoom,
      newTimeLabel,
    };
  }

  return {
    status: 'replaced',
    badge: newRoom ? `Remplacé · ${newRoom}` : 'Remplacé · voir le mail',
    summary: 'Séance remplacée détectée dans le message',
    newRoom,
    newTimeLabel,
  };
}

function findMatchingSubjectId(text: string, subjects: Subject[]): string | undefined {
  const norm = normalizeBoostcampText(text);
  for (const s of subjects) {
    const tokens = normalizeBoostcampText(s.name)
      .split(' ')
      .filter((t) => t.length >= 4);
    if (tokens.some((t) => norm.includes(t))) {
      return s.id;
    }
    if (s.teachers?.some((t) => t.length >= 4 && norm.includes(normalizeBoostcampText(t)))) {
      return s.id;
    }
  }
  return undefined;
}

function findMatchingScheduleEvent(
  mail: MailItem,
  schedule: ScheduleEvent[],
  subjects: Subject[]
): ScheduleEvent | null {
  const norm = normalizeBoostcampText(`${mail.sender} ${mail.subject} ${mail.body}`);
  let best: ScheduleEvent | null = null;
  let bestScore = 0;

  for (const ev of schedule) {
    let score = 0;
    if (mail.subjectId && ev.subjectId === mail.subjectId) score += 4;
    const evTokens = normalizeBoostcampText(ev.title)
      .split(' ')
      .filter((t) => t.length >= 3);
    for (const tok of evTokens) {
      if (norm.includes(tok)) score += 2;
    }
    const teacherTokens = normalizeBoostcampText(ev.teacher)
      .split(' ')
      .filter((t) => t.length >= 4);
    for (const tok of teacherTokens) {
      if (norm.includes(tok)) score += 3;
    }
    const subj = subjects.find((s) => s.id === ev.subjectId);
    if (subj) {
      const sTokens = normalizeBoostcampText(subj.name)
        .split(' ')
        .filter((t) => t.length >= 4);
      for (const tok of sTokens) {
        if (norm.includes(tok)) score += 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = ev;
    }
  }

  return bestScore >= 2 ? best : null;
}

function formatMessageTime(isoOrLabel?: string): string {
  if (!isoOrLabel) {
    return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  const d = new Date(isoOrLabel);
  if (Number.isNaN(d.getTime())) return isoOrLabel.slice(0, 18);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function hashMailKey(sender: string, subject: string): string {
  const raw = normalizeBoostcampText(`${sender}|${subject}`);
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `m-${(h >>> 0).toString(36)}`;
}

/**
 * Ingests raw Boostcamp announcements & Outlook messages, deduplicates,
 * ranks by P1/P2/P3, and automatically flags impacted schedule events.
 */
export function ingestMessagesAndApplyScheduleDiffs(
  incoming: RawExternalMessage[],
  existingMails: MailItem[],
  schedule: ScheduleEvent[],
  subjects: Subject[]
): {
  mails: MailItem[];
  schedule: ScheduleEvent[];
  addedMails: number;
  updatedEvents: number;
} {
  const mailMap = new Map<string, MailItem>();
  for (const m of existingMails) {
    mailMap.set(m.id, m);
  }

  let addedMails = 0;

  for (const raw of incoming) {
    const sender = (raw.sender || (raw.source === 'Boostcamp' ? 'Annonce Boostcamp' : 'Outlook ECE')).trim();
    const subject = (raw.subject || 'Sans objet').trim();
    const body = (raw.body || subject).trim();
    const id = raw.id?.trim() || hashMailKey(sender, subject);

    if (mailMap.has(id)) continue;

    const priority = classifyMailPriority(sender, subject, body);
    const subjectId = findMatchingSubjectId(`${raw.courseTitle || ''} ${subject} ${body}`, subjects);
    const snippet = body.replace(/\s+/g, ' ').slice(0, 140);

    mailMap.set(id, {
      id,
      sender,
      subject,
      snippet,
      body,
      source: raw.source,
      priority,
      at: formatMessageTime(raw.at),
      read: false,
      subjectId,
    });
    addedMails += 1;
  }

  // Sort P1 -> P2 -> P3 while preserving insertion/recency order within each priority
  const prioRank: Record<MailItem['priority'], number> = { P1: 0, P2: 1, P3: 2 };
  const sortedMails = Array.from(mailMap.values()).sort(
    (a, b) => prioRank[a.priority] - prioRank[b.priority]
  );

  // Cross-reference schedule events for Déplacé / Annulé / Remplacé
  const nextSchedule = schedule.map((ev) => ({ ...ev }));
  let updatedEvents = 0;

  for (const mail of sortedMails) {
    const change = detectScheduleChangeInMessage(mail.subject, mail.body);
    if (!change) continue;

    const target = findMatchingScheduleEvent(mail, nextSchedule, subjects);
    if (target) {
      if (target.status !== change.status || target.mailId !== mail.id) {
        target.status = change.status;
        target.statusNote = change.badge;
        target.mailId = mail.id;
        if (change.newRoom) target.room = change.newRoom;
        updatedEvents += 1;
      }
      mail.scheduleImpact = {
        eventId: target.id,
        badge: change.badge,
        summary: change.summary,
      };
    } else if (!mail.scheduleImpact) {
      mail.scheduleImpact = {
        eventId: '',
        badge: change.badge,
        summary: change.summary,
      };
    }
  }

  return {
    mails: sortedMails,
    schedule: nextSchedule,
    addedMails,
    updatedEvents,
  };
}

/**
 * Fetches recent Outlook emails via Microsoft Graph (`Mail.Read`) when an Azure Entra ID
 * provider_token is present. Gracefully reports missing DSI consent without throwing.
 */
export async function fetchOutlookGraphMails(
  providerToken: string | null,
  top = 25
): Promise<{ ok: boolean; messages: RawExternalMessage[]; reason?: string }> {
  if (!providerToken) {
    return {
      ok: false,
      messages: [],
      reason: 'Jeton Microsoft absent (connecte-toi avec Microsoft Connect ou utilise l’extension sur Outlook Web).',
    };
  }

  try {
    const url = `https://graph.microsoft.com/v1.0/me/messages?$top=${Math.min(50, Math.max(5, top))}&$select=id,subject,from,bodyPreview,receivedDateTime&$orderby=receivedDateTime desc`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        messages: [],
        reason: 'Scope Mail.Read non autorisé par la DSI — utilise la lecture locale via l’extension sur Outlook Web.',
      };
    }
    if (!res.ok) {
      return { ok: false, messages: [], reason: `Microsoft Graph HTTP ${res.status}` };
    }

    const json = (await res.json()) as {
      value?: Array<{
        id?: string;
        subject?: string;
        bodyPreview?: string;
        receivedDateTime?: string;
        from?: { emailAddress?: { name?: string; address?: string } };
      }>;
    };

    const messages: RawExternalMessage[] = (json.value || []).map((m) => ({
      id: m.id ? `ol-${m.id.slice(-16)}` : undefined,
      sender: m.from?.emailAddress?.name || m.from?.emailAddress?.address || 'Outlook ECE',
      subject: m.subject || 'Sans objet',
      body: m.bodyPreview || m.subject || '',
      source: 'Outlook',
      at: m.receivedDateTime,
    }));

    return { ok: true, messages };
  } catch (err) {
    return { ok: false, messages: [], reason: String(err) };
  }
}
