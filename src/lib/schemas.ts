import { z } from 'zod';

export const BbqcmQuestionSchema = z.object({
  id: z.string().min(1).optional(),
  type: z.enum(['qcm', 'flashcard', 'open']).default('qcm'),
  q: z.string().min(6, 'Question trop courte'),
  choices: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1), z.string().min(1)]),
  answer: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  explanation: z.string().min(4, 'Explication manquante'),
  page: z.number().int().min(1).default(1),
  highlight: z.string().min(2).default('Passage du cours'),
});

export const BbqcmPackSchema = z.object({
  format: z.literal('bbqcm').default('bbqcm'),
  version: z.number().int().min(1).default(2),
  batchSize: z.number().int().min(1).optional(),
  title: z.string().min(2, 'Titre du pack manquant'),
  subject: z.string().min(2).default('Matière générale'),
  questions: z.array(BbqcmQuestionSchema).min(1, 'Au moins 1 question requise'),
});

export type ParsedBbqcmPack = z.infer<typeof BbqcmPackSchema>;

export const TD_SHARE_TIERS = [50, 100, 250, 1000] as const;

export function isEligibleForTdShare(questionCount: number): boolean {
  return questionCount >= TD_SHARE_TIERS[0];
}

export function getNextTdTier(questionCount: number): number | null {
  for (const tier of TD_SHARE_TIERS) {
    if (questionCount < tier) return tier;
  }
  return null;
}

/**
 * Tolerant extractor: accepts raw JSON, Markdown ```json ... ``` blocks, or prose wrapping JSON.
 * Validates item-by-item so 1 malformed item never discards the entire batch.
 */
export function parseBbqcmText(rawInput: string): {
  ok: true;
  pack: ParsedBbqcmPack;
  rejectedCount: number;
} | {
  ok: false;
  error: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Contenu vide. Colle la réponse JSON du chatbot ou importe un fichier .bbqcm.' };
  }

  let candidate = trimmed;
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    candidate = fenceMatch[1].trim();
  } else {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidate = trimmed.slice(firstBrace, lastBrace + 1);
    }
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(candidate);
  } catch {
    return { ok: false, error: 'JSON invalide : vérifie que la réponse du chatbot n’a pas été coupée.' };
  }

  if (typeof parsedUnknown !== 'object' || parsedUnknown === null) {
    return { ok: false, error: 'Structure JSON attendue : objet { title, subject, questions: [...] }.' };
  }

  const obj = parsedUnknown as Record<string, unknown>;
  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
  if (rawQuestions.length === 0) {
    return { ok: false, error: 'Le champ "questions" est vide ou introuvable.' };
  }

  const validQuestions: z.infer<typeof BbqcmQuestionSchema>[] = [];
  let rejectedCount = 0;

  for (const item of rawQuestions) {
    const res = BbqcmQuestionSchema.safeParse(item);
    if (res.success) {
      validQuestions.push(res.data);
    } else {
      rejectedCount += 1;
    }
  }

  if (validQuestions.length === 0) {
    return { ok: false, error: 'Aucune question valide (chaque item doit avoir q, 4 choices, answer 0..3 et explanation).' };
  }

  const packResult = BbqcmPackSchema.safeParse({
    format: 'bbqcm',
    version: typeof obj.version === 'number' ? obj.version : 2,
    batchSize: validQuestions.length,
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Pack importé',
    subject: typeof obj.subject === 'string' && obj.subject.trim() ? obj.subject.trim() : 'Matière générale',
    questions: validQuestions,
  });

  if (!packResult.success) {
    return { ok: false, error: packResult.error.issues[0]?.message ?? 'Format .bbqcm invalide.' };
  }

  return { ok: true, pack: packResult.data, rejectedCount };
}

export function buildStrict15Prompt(subjectName: string, profile: 'sciences' | 'code' | 'theory'): string {
  const focus =
    profile === 'sciences'
      ? 'Privilégie les formules LaTeX ($...$), unités, ordres de grandeur et cas limites.'
      : profile === 'code'
        ? 'Privilégie les extraits de code courts, la complexité et les pièges d’implémentation.'
        : 'Privilégie les définitions précises, distinctions juridiques/conceptuelles et cas d’application.';

  return `Génère un lot strict de 15 QCM pour « ${subjectName} » basés EXCLUSIVEMENT sur le cours PDF joint.
${focus}
Règles impératives :
- 4 choix homogènes en longueur et registre, une seule bonne réponse (answer: 0..3).
- Chaque question cite le numéro de page exact ("page") et la phrase verbatim du PDF ("highlight").
- Réponds UNIQUEMENT en JSON .bbqcm v2 valide :
{
  "format": "bbqcm",
  "version": 2,
  "batchSize": 15,
  "title": "Titre du chapitre",
  "subject": "${subjectName}",
  "questions": [
    {
      "type": "qcm",
      "q": "Intitulé clair (LaTeX autorisé : $x^2$)",
      "choices": ["Option A", "Option B", "Option C", "Option D"],
      "answer": 0,
      "explanation": "Explication concise ancrée dans le cours.",
      "page": 4,
      "highlight": "Phrase exacte extraite de la page 4"
    }
  ]
}`;
}
