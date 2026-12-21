/**
 * TypeScript port of legacy v5 bb-bulletin.js (Pronote PDF grade report parser — Mode B).
 * The source PDF is NEVER persisted: only validated subject rows are stored.
 */

export interface BulletinDraftRow {
  name: string;
  coef: number;
  average: number | null;
  evaluations: Array<{
    label: string;
    weight: number;
    note: number | null;
  }>;
}

const NOISE =
  /^(page\s*\d+|\d+\s*\/\s*\d+|bulletin|relev[ée]|notes?|semestre|ann[ée]e|scolarit[ée]|école|etudiant|étudiant|classe|moyenne (générale|de la classe)|appr[ée]ciation|absences?|signature|document non contractuel|généré le)/i;

function parseNum(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(',', '.').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function linesOf(text: string): string[] {
  return String(text || '')
    .replace(/\u00a0/g, ' ')
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1);
}

export function parseBulletinText(text: string): BulletinDraftRow[] {
  const out: BulletinDraftRow[] = [];

  for (const line of linesOf(text)) {
    if (NOISE.test(line)) continue;
    if (line.length < 4 || !/[a-zA-ZÀ-ÿ]{3}/.test(line)) continue;
    if (line.split(' ').length > 22) continue;

    const percents = [...line.matchAll(/(\d{1,3}(?:[.,]\d+)?)\s*%/g)]
      .map((m) => parseNum(m[1]))
      .filter((n): n is number => n !== null);
    const bare = line.replace(/(\d{1,3}(?:[.,]\d+)?)\s*%/g, ' ');
    const numbers = [...bare.matchAll(/(?<![\w.,])(\d{1,3}(?:[.,]\d{1,2})?)(?![\w])/g)]
      .map((m) => parseNum(m[1]))
      .filter((n): n is number => n !== null);

    const name = bare
      .replace(/(?<![\w.,])\d{1,3}(?:[.,]\d{1,2})?(?![\w])/g, ' ')
      .replace(/[|·:;–—]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (name.length < 3 || !/[a-zA-ZÀ-ÿ]{3}/.test(name)) continue;
    if (!numbers.length && !percents.length) continue;

    // Integer subject coefficient (1..20)
    const integer = numbers.find((n) => Number.isInteger(n) && n >= 1 && n <= 20);
    const grades = numbers.filter((n) => n >= 0 && n <= 20 && n !== integer);
    const avg = grades.length ? grades[grades.length - 1] : null;

    out.push({
      name,
      coef: integer || 1,
      average: avg,
      evaluations: percents.length
        ? percents.map((w, i) => ({
            label: `Évaluation ${i + 1}`,
            weight: w,
            note: grades[i] ?? null,
          }))
        : [],
    });
  }

  // Deduplicate by subject name, keeping the most informative row
  const seen = new Map<string, BulletinDraftRow>();
  for (const row of out) {
    const key = row.name.toLowerCase();
    const prev = seen.get(key);
    if (
      !prev ||
      (row.average != null && prev.average == null) ||
      row.evaluations.length > prev.evaluations.length
    ) {
      seen.set(key, row);
    }
  }

  return [...seen.values()].slice(0, 30);
}
