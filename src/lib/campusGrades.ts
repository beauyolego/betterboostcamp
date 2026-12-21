/**
 * BetterBoostcamp v6 — Direct CampusOnline Relevé de notes & Boostcamp Grades Parser (Zero PDF!)
 * Parses:
 *   1. CampusOnline HTML `table.releve_note` (campusonline.inseec.net/note/note.php)
 *      -> Extracts official subjects, integer coefficients, evaluation weights (CC/Examen) & individual grades.
 *   2. Boostcamp `/grade/report/overview/index.php` summary table (Moodle numeric grades).
 */
import type { BoostcampGradeOverviewRaw, GradeItem } from './types';

export interface ParsedCampusGradeSubject {
  subjectName: string;
  coef: number;
  items: GradeItem[];
}

function stripTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&eacute;/gi, 'é')
    .replace(/&egrave;/gi, 'è')
    .replace(/&ecirc;/gi, 'ê')
    .replace(/&agrave;/gi, 'à')
    .replace(/&ccedil;/gi, 'ç')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanBilingualSubjectName(raw: string): string {
  // CampusOnline format: "Analyse et Algèbre / Analysis et Algebra" -> "Analyse et Algèbre"
  const parts = raw.split(/\s+\/\s+/);
  const primary = (parts[0] || raw).trim();
  return primary.replace(/\s{2,}/g, ' ').trim();
}

function parseFrenchNumber(raw: string): number | null {
  const cleaned = raw.replace(',', '.').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Extracts individual grades from a CampusOnline grade cell like:
 *   "13,00 (25%) - (25%) - (25%) - (25%)"
 *   "15,00 (14.29%) - 16,50 (42.86%) - (42.86%)"
 *   "14,25"
 */
function parseCampusGradeCell(
  cellText: string,
  evalLabel: string,
  evalWeightPct: number,
  subjectSlug: string
): GradeItem[] {
  const items: GradeItem[] = [];
  const text = cellText.trim();
  if (!text || text === '-' || /^abs$/i.test(text)) return items;

  // Match explicit `grade (subWeight%)` pairs
  const pairRegex = /(\d{1,2}(?:[.,]\d{1,2})?)\s*\((\d{1,3}(?:[.,]\d{1,2})?)\s*%\)/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pairRegex.exec(text)) !== null) {
    const val = parseFrenchNumber(match[1]);
    const subPct = parseFrenchNumber(match[2]);
    if (val !== null && val >= 0 && val <= 20) {
      idx += 1;
      const effectiveWeight =
        evalWeightPct > 0 && subPct && subPct > 0
          ? Number(((evalWeightPct / 100) * (subPct / 100)).toFixed(4))
          : subPct && subPct > 0
            ? Number((subPct / 100).toFixed(4))
            : evalWeightPct > 0
              ? Number((evalWeightPct / 100).toFixed(4))
              : 1;
      items.push({
        id: `co-${subjectSlug}-${idx}-${Math.round(val * 100)}`,
        label: idx > 1 ? `${evalLabel} #${idx}` : evalLabel,
        value: val,
        weight: Math.max(0.01, effectiveWeight),
      });
    }
  }

  if (items.length > 0) return items;

  // Fallback: standalone numeric grade without parentheses (e.g. "15,50")
  const soloMatch = text.match(/\b(\d{1,2}(?:[.,]\d{1,2})?)\b/);
  if (soloMatch) {
    const val = parseFrenchNumber(soloMatch[1]);
    if (val !== null && val >= 0 && val <= 20) {
      items.push({
        id: `co-${subjectSlug}-1-${Math.round(val * 100)}`,
        label: evalLabel,
        value: val,
        weight: evalWeightPct > 0 ? Number((evalWeightPct / 100).toFixed(4)) : 1,
      });
    }
  }

  return items;
}

/**
 * Pure regex/HTML parser (works in both Browser & Node/Vitest without DOMParser dependency)
 * for CampusOnline `table.releve_note` HTML pages.
 */
export function parseCampusOnlineGradesHtml(html: string): ParsedCampusGradeSubject[] {
  if (!html || typeof html !== 'string') return [];

  const rowMatches = html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
  const results: ParsedCampusGradeSubject[] = [];
  let current: ParsedCampusGradeSubject | null = null;

  for (const rowHtml of rowMatches) {
    const cellMatches = rowHtml.match(/<t[dh]\b[^>]*>[\s\S]*?<\/t[dh]>/gi) || [];
    const cells = cellMatches.map(stripTags);
    if (cells.length < 4) continue;

    const col0 = cells[0];
    const col1 = cells[1]; // Coef.
    const col2 = cells[2]; // Pondération (e.g. "25%")
    const col3 = cells[3]; // Notes
    const col4 = cells[4] || ''; // Rattrapage

    if (!col0 || /^cours et [ée]valuations/i.test(col0)) continue;
    // Skip semester / UE group headers (no coef, no weight, no grade)
    const coefNum = parseFrenchNumber(col1);
    const weightMatch = col2.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*%/);
    const weightPct = weightMatch ? (parseFrenchNumber(weightMatch[1]) ?? 0) : 0;

    if (coefNum !== null && coefNum > 0 && !weightMatch) {
      // Subject header row!
      const subjectName = cleanBilingualSubjectName(col0);
      if (subjectName.length >= 2) {
        current = {
          subjectName,
          coef: Math.max(1, Math.round(coefNum)),
          items: [],
        };
        results.push(current);
      }
      continue;
    }

    // Evaluation row under current subject
    if (current && (weightMatch || col3 || col4)) {
      const slug = current.subjectName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 18);

      const evalLabel = col0.replace(/\s+/g, ' ').trim() || 'Évaluation';
      const parsedItems = parseCampusGradeCell(col3, evalLabel, weightPct, `${slug}-${current.items.length}`);
      current.items.push(...parsedItems);

      if (col4 && col4 !== '-') {
        const resitItems = parseCampusGradeCell(col4, `${evalLabel} (Rattrapage)`, weightPct, `${slug}-r-${current.items.length}`);
        current.items.push(...resitItems);
      }
    }
  }

  // Keep subjects that have either grades or valid coefficients
  return results.filter((r) => r.coef > 0);
}

/**
 * Parses numeric Boostcamp Moodle overview grades (`/grade/report/overview/index.php`)
 * ignoring empty "-" rows and non-academic tutorial courses.
 */
export function parseBoostcampOverviewGrades(rows: BoostcampGradeOverviewRaw[]): ParsedCampusGradeSubject[] {
  const out: ParsedCampusGradeSubject[] = [];
  for (const row of rows || []) {
    const name = (row.courseName || '').trim();
    const raw = (row.gradeText || '').trim();
    if (!name || !raw || raw === '-') continue;

    // Handle "15,50" or "85,00 %" (convert % to /20)
    const pctMatch = raw.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*%/);
    let val: number | null = null;
    if (pctMatch) {
      const pct = parseFrenchNumber(pctMatch[1]);
      if (pct !== null && pct >= 0 && pct <= 100) {
        val = Number(((pct / 100) * 20).toFixed(2));
      }
    } else {
      const numMatch = raw.match(/(\d{1,2}(?:[.,]\d{1,2})?)/);
      if (numMatch) {
        const n = parseFrenchNumber(numMatch[1]);
        if (n !== null && n >= 0 && n <= 20) val = n;
      }
    }

    if (val === null) continue;
    out.push({
      subjectName: cleanBilingualSubjectName(name),
      coef: 1,
      items: [
        {
          id: `bcg-${out.length}-${Math.round(val * 100)}`,
          label: 'Moyenne Boostcamp',
          value: val,
          weight: 1,
        },
      ],
    });
  }
  return out;
}
