import type { CourseFile, HomeworkItem, MailItem, QcmPack, Subject } from './types';

export interface PdfSearchHit {
  fileId: string;
  fileTitle: string;
  subjectId: string;
  page: number;
  heading: string;
  snippet: string;
}

export interface GlobalSearchResults {
  pdfHits: PdfSearchHit[];
  packs: QcmPack[];
  homeworks: HomeworkItem[];
  mails: MailItem[];
  subjects: Subject[];
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Local full-text search across every cached PDF page + QCM packs + homeworks + mails + subjects.
 */
export function searchWorkspace(
  query: string,
  data: {
    files: CourseFile[];
    packs: QcmPack[];
    homeworks: HomeworkItem[];
    mails: MailItem[];
    subjects: Subject[];
  }
): GlobalSearchResults {
  const q = normalize(query.trim());
  if (!q) {
    return {
      pdfHits: [],
      packs: data.packs.slice(0, 3),
      homeworks: data.homeworks.filter((h) => !h.done).slice(0, 3),
      mails: data.mails.slice(0, 2),
      subjects: data.subjects.slice(0, 4),
    };
  }

  const pdfHits: PdfSearchHit[] = [];
  for (const file of data.files) {
    for (const p of file.contentPages) {
      const fullText = `${p.heading} ${p.paragraphs.join(' ')} ${p.highlight ?? ''}`;
      const norm = normalize(fullText);
      const idx = norm.indexOf(q);
      if (idx !== -1 || normalize(file.title).includes(q)) {
        const rawJoined = p.paragraphs.join(' ');
        const snippetStart = Math.max(0, idx - 36);
        const snippet =
          idx !== -1
            ? `${snippetStart > 0 ? '…' : ''}${rawJoined.slice(snippetStart, snippetStart + 115).trim()}…`
            : `${p.heading} — ${rawJoined.slice(0, 95)}…`;
        pdfHits.push({
          fileId: file.id,
          fileTitle: file.title,
          subjectId: file.subjectId,
          page: p.page,
          heading: p.heading,
          snippet,
        });
      }
    }
  }

  return {
    pdfHits: pdfHits.slice(0, 8),
    packs: data.packs.filter((p) => normalize(p.title).includes(q)).slice(0, 5),
    homeworks: data.homeworks.filter((h) => normalize(h.title).includes(q)).slice(0, 5),
    mails: data.mails
      .filter((m) => normalize(m.subject).includes(q) || normalize(m.sender).includes(q) || normalize(m.body).includes(q))
      .slice(0, 5),
    subjects: data.subjects.filter((s) => normalize(s.name).includes(q)).slice(0, 6),
  };
}
