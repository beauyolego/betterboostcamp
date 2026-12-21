/**
 * BetterBoostcamp v6 — Lot 3 Boostcamp Parser, TD Detector & Legacy v5 Migrator
 * Universal (zero promo/ING1 bias): preserves truthful Boostcamp subject names,
 * reconciles duplicate course shells, detects S1/S2/Toolbox, extracts TD groups,
 * and converts legacy BetterBoostcamp v5 chrome.storage.local keys to v6 payloads.
 */
import type {
  BoostcampCourseRaw,
  BoostcampResourceRaw,
  BoostcampSyncPayload,
  CourseFile,
  Subject,
} from './types';
import { cleanSubjectNameDeterministically } from './aiClient';
import { getCurrentAcademicYear, getCurrentSemesterTag } from './ics';

function detectBoostcampFileExt(nameOrUrl: string): CourseFile['ext'] {
  const lower = String(nameOrUrl || '').toLowerCase();
  if (/\.pdf(?:\?|#|$)/.test(lower)) return 'PDF';
  if (/\.ipynb(?:\?|#|$)/.test(lower)) return 'IPYNB';
  if (/\.(?:c|h|cpp|hpp)(?:\?|#|$)/.test(lower)) return 'C';
  if (/\.py(?:\?|#|$)/.test(lower)) return 'PY';
  if (/\.(?:zip|tar|gz|7z|rar)(?:\?|#|$)/.test(lower)) return 'ZIP';
  if (/\.(?:pptx?|key)(?:\?|#|$)/.test(lower)) return 'PPTX';
  if (/\.(?:docx?|odt)(?:\?|#|$)/.test(lower)) return 'DOCX';
  if (/\.(?:txt|md|csv)(?:\?|#|$)/.test(lower)) return 'TXT';
  if (/\.(?:png|jpe?g|webp|gif|svg)(?:\?|#|$)/.test(lower)) return 'IMG';
  return 'PDF';
}

export const BOOSTCAMP_ORIGIN = 'https://boostcamp.omneseducation.com';
export const PLANNING_OMNES_BASE_URL = 'https://planning-paris.omneseducation.com/etudiant';

const SUBJECT_PALETTE = [
  '#10B981',
  '#3B82F6',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#EF4444',
  '#84CC16',
];

export function normalizeBoostcampText(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function isValidBoostcampFileUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.origin !== BOOSTCAMP_ORIGIN || u.username || u.password) return false;
    if (u.pathname === '/mod/resource/view.php') {
      return /^\d+$/.test(u.searchParams.get('id') || '');
    }
    if (u.pathname === '/mod/folder/view.php') return false;
    return (
      u.pathname === '/pluginfile.php' ||
      u.pathname.startsWith('/pluginfile.php/') ||
      u.pathname === '/webservice/pluginfile.php' ||
      u.pathname.startsWith('/webservice/pluginfile.php/')
    );
  } catch {
    return false;
  }
}

export function inferSemesterTagFromCourse(title: string, space?: string): 'S1' | 'S2' | 'toolbox' {
  const norm = normalizeBoostcampText(`${title} ${space || ''}`);
  if (
    space === 'toolbox' ||
    /\b(?:toolbox|boite a outils|scolarite|administration|tutorat|informations generales|vie etudiante|stages?|international|charte)\b/.test(
      norm
    )
  ) {
    return 'toolbox';
  }
  if (/\b(?:semestre\s*2|sem\s*2|s2)\b/.test(norm)) return 'S2';
  if (/\b(?:semestre\s*1|sem\s*1|s1)\b/.test(norm)) return 'S1';
  return getCurrentSemesterTag();
}

/**
 * Extracts a normalized ECE/Omnes TD group label (e.g. "TD 04") from profile/course HTML text.
 * Supports patterns like: "TD 04", "TD4", "ING1-TD04", "B3_TD12", "Groupe TD 7", "Gr. TD 03".
 */
export function extractTdGroupFromText(rawText: string): string | null {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!text) return null;

  const patterns = [
    /\b(?:ING\d|B\d|M\d|PGE\d|PREPA\d?)\s*[-_/ ]\s*TD\s*[-_ ]?0?(\d{1,2})\b/i,
    /\b(?:groupe|gr\.?|classe)\s*(?:de\s*)?TD\s*[-_:# ]?0?(\d{1,2})\b/i,
    /\bTD\s*[-_:# ]?0?(\d{1,2})\b/i,
  ];

  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const num = Number(m[1]);
      if (num >= 1 && num <= 40) {
        return `TD ${String(num).padStart(2, '0')}`;
      }
    }
  }
  return null;
}

export function isAllowedPlanningUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return false;
    return (
      u.hostname === 'planning-paris.omneseducation.com' ||
      u.hostname.endsWith('.omneseducation.com') ||
      u.hostname.endsWith('.ece.fr')
    );
  } catch {
    return false;
  }
}

/**
 * Reconciles raw Boostcamp courses (merging explicit parent-child links and deduplicating resources)
 * into clean BetterBoostcamp v6 Subject[] and CourseFile[] arrays while keeping truthful titles.
 */
export function reconcileBoostcampCourses(
  rawCourses: BoostcampCourseRaw[],
  existingSubjects: Subject[],
  existingFiles: CourseFile[],
  academicYear = getCurrentAcademicYear()
): {
  subjects: Subject[];
  files: CourseFile[];
  addedSubjects: number;
  addedFiles: number;
} {
  const subjects = [...existingSubjects];
  const files = [...existingFiles];
  let addedSubjects = 0;
  let addedFiles = 0;

  // Group child courses into their explicit parent when parentId is present
  const mergedMap = new Map<string, BoostcampCourseRaw>();
  for (const c of rawCourses) {
    if (!c || !c.id) continue;
    const targetId = c.parentId && rawCourses.some((p) => p.id === c.parentId) ? c.parentId : c.id;
    const prev = mergedMap.get(targetId);
    if (!prev) {
      mergedMap.set(targetId, {
        ...c,
        id: targetId,
        resources: [...(c.resources || [])],
      });
    } else {
      const resMap = new Map<string, BoostcampResourceRaw>();
      for (const r of [...prev.resources, ...(c.resources || [])]) {
        if (r?.url && isValidBoostcampFileUrl(r.url) && !resMap.has(r.url)) {
          resMap.set(r.url, r);
        }
      }
      mergedMap.set(targetId, {
        ...prev,
        title: prev.id === targetId ? prev.title : c.title,
        teachers: Array.from(new Set([...(prev.teachers || []), ...(c.teachers || [])])),
        resources: Array.from(resMap.values()),
      });
    }
  }

  for (const course of mergedMap.values()) {
    const cleanTitle = cleanSubjectNameDeterministically(course.title || `Cours ${course.id}`);
    const normTitle = normalizeBoostcampText(cleanTitle);

    let subj = subjects.find(
      (s) =>
        (s.boostcampCourseId && s.boostcampCourseId === course.id) ||
        normalizeBoostcampText(s.name) === normTitle
    );

    if (!subj) {
      const semesterTag = inferSemesterTagFromCourse(course.title, course.space);
      const id = `bc-${course.id}`;
      subj = {
        id,
        name: cleanTitle,
        shortName: cleanTitle.split(' ').slice(0, 2).join(' ').slice(0, 18) || cleanTitle.slice(0, 18),
        dot: SUBJECT_PALETTE[subjects.length % SUBJECT_PALETTE.length],
        space: semesterTag === 'toolbox' ? 'toolbox' : 'courses',
        semesterTag,
        academicYear,
        teachers: course.teachers?.length ? course.teachers : undefined,
        boostcampCourseId: course.id,
        boostcampUrl: course.url,
        coef: 3,
      };
      subjects.push(subj);
      addedSubjects += 1;
    } else {
      // Auto-heal polluted Boostcamp titles (colon subtitles / glued Omnes tags / academic years)
      const reCleaned = cleanSubjectNameDeterministically(subj.name);
      if (reCleaned !== subj.name) {
        subj.name = reCleaned;
        subj.shortName = reCleaned.split(' ').slice(0, 2).join(' ').slice(0, 18) || reCleaned.slice(0, 18);
      }
      subj.boostcampCourseId = subj.boostcampCourseId || course.id;
      subj.boostcampUrl = subj.boostcampUrl || course.url;
      if (course.teachers?.length && (!subj.teachers || subj.teachers.length === 0)) {
        subj.teachers = course.teachers;
      }
    }

    const validRes = (course.resources || []).filter((r) => r?.url && isValidBoostcampFileUrl(r.url));
    for (const r of validRes) {
      const existing = files.find(
        (f) => f.sourceUrl === r.url || (f.subjectId === subj!.id && normalizeBoostcampText(f.title) === normalizeBoostcampText(r.title))
      );
      if (existing) {
        if (!existing.sourceUrl) existing.sourceUrl = r.url;
        continue;
      }

      const fileNameForExt = r.filename || r.title || r.url;
      const ext = detectBoostcampFileExt(fileNameForExt);
      const safeId = `bcf-${course.id}-${hashUrlShort(r.url)}`;
      const folder = (r.section || 'Cours / CM').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Cours / CM';

      files.push({
        id: safeId,
        subjectId: subj.id,
        title: (r.title || r.filename || 'Document Boostcamp').trim(),
        ext,
        sizeLabel: 'Boostcamp · à charger',
        pages: 1,
        lastPage: 1,
        offline: false,
        hasBinaryBlob: false,
        sourceUrl: r.url,
        boostcampId: r.id || undefined,
        academicYear,
        isNew: true,
        folder,
        contentPages: [
          {
            page: 1,
            heading: (r.title || 'Document Boostcamp').trim(),
            paragraphs: [
              `Support indexé depuis Boostcamp (${subj.name} · ${folder}).`,
              'Clique sur « Ouvrir » ou « Synchroniser les fichiers hors ligne » sur PC avec l’extension pour stocker le PDF binaire définitivement dans le site.',
            ],
          },
        ],
      });
      addedFiles += 1;
    }
  }

  return { subjects, files, addedSubjects, addedFiles };
}

function hashUrlShort(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Converts legacy BetterBoostcamp v5 chrome.storage.local records (`course:*`, `page:*`)
 * into a clean Lot 3 BoostcampSyncPayload for seamless v5 -> v6 migration.
 */
export function convertLegacyV5StorageToLot3Payload(
  rawStorage: Record<string, unknown>
): BoostcampSyncPayload | null {
  const courses: BoostcampCourseRaw[] = [];
  let detectedTdGroup: string | null = null;

  for (const [key, value] of Object.entries(rawStorage || {})) {
    if (!value || typeof value !== 'object') continue;
    const obj = value as Record<string, unknown>;

    if (key === 'bbProfile' && typeof obj.tdGroup === 'string') {
      detectedTdGroup = extractTdGroupFromText(obj.tdGroup) || detectedTdGroup;
    }

    if (key.startsWith('course:') || key.startsWith('page:')) {
      const id = String(obj.id || key.replace(/^(?:course|page):/, ''));
      const title = String(obj.title || `Cours ${id}`);
      const url = String(obj.url || `${BOOSTCAMP_ORIGIN}/course/view.php?id=${id}`);
      const rawSpace = typeof obj.space === 'string' ? obj.space : key.startsWith('page:') ? 'page' : 'cours';
      const space: BoostcampCourseRaw['space'] =
        rawSpace === 'toolbox' || rawSpace === 'catalogue' || rawSpace === 'page' ? rawSpace : 'cours';
      const resources = Array.isArray(obj.resources)
        ? (obj.resources as BoostcampResourceRaw[]).filter((r) => r?.url && isValidBoostcampFileUrl(r.url))
        : [];
      courses.push({
        id,
        title,
        url,
        space,
        parentId: typeof obj.parentId === 'string' ? obj.parentId : undefined,
        resources,
        updated: typeof obj.updated === 'number' ? obj.updated : Date.now(),
      });
    }
  }

  if (courses.length === 0) return null;

  return {
    syncedAt: new Date().toISOString(),
    courses,
    detectedTdGroup,
    migratedFromV5: true,
  };
}
