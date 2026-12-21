import { z } from 'zod';
import { parseBbqcmText } from './schemas';
import type { ApiSettings, CourseFile, QcmPack, QcmQuestion, Subject } from './types';

export type ProviderId = ApiSettings['primaryProvider'];

const DEFAULT_MODELS: Record<ProviderId, string> = {
  gemini: 'gemini-2.5-flash',
  groq: 'llama-3.3-70b-versatile',
  github: 'gpt-4o-mini',
  mistral: 'mistral-small-latest',
  openrouter: 'openrouter/free',
  ollama: 'llama3.2',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
};

export function resolveModelName(provider: ProviderId, customModel?: string): string {
  const clean = customModel?.trim();
  return clean ? clean : DEFAULT_MODELS[provider];
}

export function hasConfiguredApiKey(settings: ApiSettings): boolean {
  if (settings.primaryProvider === 'ollama') {
    return Boolean(settings.ollamaUrl.trim());
  }
  return settings.primaryKey.trim().length >= 8;
}

async function callSingleProvider(params: {
  provider: ProviderId;
  apiKey: string;
  model: string;
  ollamaUrl: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  maxTokens?: number;
}): Promise<{ text: string; status: number }> {
  const { provider, apiKey, model, ollamaUrl, systemPrompt, userPrompt, jsonMode = false, maxTokens = 2400 } = params;

  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.25,
          maxOutputTokens: maxTokens,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw Object.assign(new Error(`Gemini HTTP ${res.status} : ${errText.slice(0, 140)}`), { status: res.status });
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    return { text, status: res.status };
  }

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw Object.assign(new Error(`Anthropic HTTP ${res.status} : ${errText.slice(0, 140)}`), { status: res.status });
    }
    const data = (await res.json()) as { content?: Array<{ text?: string }> };
    const text = data.content?.map((c) => c.text ?? '').join('') ?? '';
    return { text, status: res.status };
  }

  if (provider === 'ollama') {
    const base = (ollamaUrl || 'http://localhost:11434').replace(/\/$/, '');
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        ...(jsonMode ? { format: 'json' } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      throw Object.assign(new Error(`Ollama HTTP ${res.status} sur ${base}`), { status: res.status });
    }
    const data = (await res.json()) as { message?: { content?: string } };
    return { text: data.message?.content ?? '', status: res.status };
  }

  // OpenAI-compatible endpoints (Groq, GitHub Models, Mistral, OpenRouter, OpenAI)
  const endpointMap: Record<'groq' | 'github' | 'mistral' | 'openrouter' | 'openai', string> = {
    groq: 'https://api.groq.com/openai/v1/chat/completions',
    github: 'https://models.inference.ai.azure.com/chat/completions',
    mistral: 'https://api.mistral.ai/v1/chat/completions',
    openrouter: 'https://openrouter.ai/api/v1/chat/completions',
    openai: 'https://api.openai.com/v1/chat/completions',
  };

  const url = endpointMap[provider];
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://beauyolego.github.io/betterboostcamp/';
    headers['X-Title'] = 'BetterBoostcamp';
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.25,
      max_tokens: maxTokens,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw Object.assign(new Error(`${provider} HTTP ${res.status} : ${errText.slice(0, 140)}`), {
      status: res.status,
    });
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return { text: data.choices?.[0]?.message?.content ?? '', status: res.status };
}

/**
 * Calls the primary provider with automatic silent failover to backupKey on HTTP 429 (quota).
 */
async function callWithFailover(params: {
  settings: ApiSettings;
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  maxTokens?: number;
}): Promise<{ text: string; usedProvider: ProviderId; usedModel: string; failedOver: boolean }> {
  const { settings, systemPrompt, userPrompt, jsonMode, maxTokens } = params;
  const primaryModel = resolveModelName(settings.primaryProvider, settings.customModel);

  try {
    const res = await callSingleProvider({
      provider: settings.primaryProvider,
      apiKey: settings.primaryKey.trim(),
      model: primaryModel,
      ollamaUrl: settings.ollamaUrl,
      systemPrompt,
      userPrompt,
      jsonMode,
      maxTokens,
    });
    return { text: res.text, usedProvider: settings.primaryProvider, usedModel: primaryModel, failedOver: false };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 429 && settings.backupKey.trim().length >= 8) {
      const backupProvider: ProviderId =
        settings.backupProvider ||
        (settings.backupKey.trim().startsWith('gsk_')
          ? 'groq'
          : settings.backupKey.trim().startsWith('AIza')
            ? 'gemini'
            : 'github');
      const backupModel = resolveModelName(backupProvider);
      const res = await callSingleProvider({
        provider: backupProvider,
        apiKey: settings.backupKey.trim(),
        model: backupModel,
        ollamaUrl: settings.ollamaUrl,
        systemPrompt,
        userPrompt,
        jsonMode,
        maxTokens,
      });
      return { text: res.text, usedProvider: backupProvider, usedModel: backupModel, failedOver: true };
    }
    throw err;
  }
}

export async function testApiConnection(settings: ApiSettings): Promise<{
  ok: boolean;
  model: string;
  latencyMs: number;
  error?: string;
}> {
  if (!hasConfiguredApiKey(settings)) {
    return {
      ok: false,
      model: resolveModelName(settings.primaryProvider, settings.customModel),
      latencyMs: 0,
      error: 'Aucune clé API saisie.',
    };
  }
  const t0 = performance.now();
  const model = resolveModelName(settings.primaryProvider, settings.customModel);
  try {
    await callSingleProvider({
      provider: settings.primaryProvider,
      apiKey: settings.primaryKey.trim(),
      model,
      ollamaUrl: settings.ollamaUrl,
      systemPrompt: 'Réponds uniquement par "OK".',
      userPrompt: 'Ping',
      maxTokens: 16,
    });
    return { ok: true, model, latencyMs: Math.round(performance.now() - t0) };
  } catch (e) {
    return {
      ok: false,
      model,
      latencyMs: Math.round(performance.now() - t0),
      error: e instanceof Error ? e.message : 'Erreur réseau ou clé invalide.',
    };
  }
}

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Local grounding verifier: checks that the cited highlight actually appears in the PDF pages.
 */
export function verifyHighlightInFile(file: CourseFile, page: number, highlight: string): boolean {
  if (file.contentPages.length === 0) return true;
  const target = normalizeForMatch(highlight);
  if (target.length < 6) return false;
  const snippet = target.slice(0, 32);

  const exactPage = file.contentPages.find((p) => p.page === page);
  if (exactPage) {
    const joined = normalizeForMatch(`${exactPage.heading} ${exactPage.paragraphs.join(' ')}`);
    if (joined.includes(snippet)) return true;
  }
  // Fallback across all extracted pages
  return file.contentPages.some((p) =>
    normalizeForMatch(`${p.heading} ${p.paragraphs.join(' ')}`).includes(snippet)
  );
}

function buildContextSlice(file: CourseFile, startIdx: number, endIdx: number): string {
  const slice = file.contentPages.slice(startIdx, endIdx);
  const effective = slice.length > 0 ? slice : file.contentPages;
  return effective
    .map((p) => `[PAGE ${p.page}] ${p.heading}\n${p.paragraphs.join('\n')}`)
    .join('\n\n')
    .slice(0, 14_000);
}

/**
 * Strict 8 + 7 = 15 QCM generation pipeline with alreadyCovered anti-duplication & local citation checks.
 */
export async function generateStrict15Qcm(params: {
  file: CourseFile;
  subjectName: string;
  profile: 'sciences' | 'code' | 'theory';
  settings: ApiSettings;
  onProgress?: (msg: string) => void;
}): Promise<{ pack: QcmPack; failedOver: boolean; verifiedCount: number }> {
  const { file, subjectName, profile, settings, onProgress } = params;
  if (!hasConfiguredApiKey(settings)) {
    throw new Error('Configure d’abord une clé API gratuite dans Paramètres (ou utilise Importer .bbqcm).');
  }
  if (file.contentPages.length === 0) {
    throw new Error('Ce support ne contient aucun texte extrait. Importe un PDF lisible pour générer un QCM.');
  }

  const focus =
    profile === 'sciences'
      ? 'Privilégie les formules LaTeX ($...$), unités, ordres de grandeur et cas limites.'
      : profile === 'code'
        ? 'Privilégie les extraits de code courts, la complexité et les pièges d’implémentation.'
        : 'Privilégie les définitions précises, distinctions conceptuelles et cas d’application.';

  const mid = Math.max(1, Math.ceil(file.contentPages.length / 2));
  const ctx1 = buildContextSlice(file, 0, mid);
  const ctx2 = buildContextSlice(file, Math.min(mid, file.contentPages.length - 1), file.contentPages.length);

  const systemPrompt = `Tu es un enseignant-chercheur d'école d'ingénieurs (ECE Paris).
Tu génères des QCM strictement ancrés dans les extraits de cours fournis ([PAGE N]).
${focus}
Règles impératives :
- 4 choix homogènes en longueur et registre, exactement une bonne réponse (answer: 0..3).
- Équilibre la position de la bonne réponse entre 0, 1, 2 et 3.
- Chaque question cite le numéro de page exact ("page") et une phrase courte verbatim du cours ("highlight").
- Réponds UNIQUEMENT avec un objet JSON valide au format .bbqcm v2 :
{"format":"bbqcm","version":2,"title":"...","subject":"${subjectName}","questions":[{"type":"qcm","q":"...","choices":["A","B","C","D"],"answer":0,"explanation":"...","page":1,"highlight":"..."}]}`;

  onProgress?.('Lot 1/2 : génération des questions 1 à 8…');
  const call1 = await callWithFailover({
    settings,
    systemPrompt,
    jsonMode: true,
    userPrompt: `Génère exactement 8 QCM distincts à partir de la première partie du cours « ${file.title} » :\n\n${ctx1}`,
  });

  const parsed1 = parseBbqcmText(call1.text);
  if (!parsed1.ok) {
    throw new Error(`Lot 1/2 rejeté : ${parsed1.error}`);
  }

  const covered = parsed1.pack.questions.map((q) => q.q.slice(0, 80)).join(' ; ');

  onProgress?.('Lot 2/2 : génération des questions 9 à 15 + vérification locale des citations…');
  const call2 = await callWithFailover({
    settings,
    systemPrompt,
    jsonMode: true,
    userPrompt: `Génère exactement 7 nouveaux QCM (pour compléter un lot de 15) à partir de la seconde partie du cours « ${file.title} ».
Ne répète AUCUNE des notions déjà couvertes : ${covered}

Extraits :\n\n${ctx2}`,
  });

  const parsed2 = parseBbqcmText(call2.text);
  const rawAll = [
    ...parsed1.pack.questions,
    ...(parsed2.ok ? parsed2.pack.questions : []),
  ].slice(0, 15);

  let verifiedCount = 0;
  const questions: QcmQuestion[] = rawAll.map((item, idx) => {
    const grounded = verifyHighlightInFile(file, item.page, item.highlight);
    if (grounded) verifiedCount += 1;
    const fallbackPage = file.contentPages.find((p) => p.page === item.page) ?? file.contentPages[0];
    return {
      id: `gq-${Date.now()}-${idx}`,
      q: item.q,
      choices: item.choices,
      answer: item.answer,
      explanation: item.explanation,
      page: fallbackPage?.page ?? item.page,
      highlight: grounded ? item.highlight : (fallbackPage?.paragraphs[0]?.slice(0, 140) ?? item.highlight),
      fileId: file.id,
    };
  });

  const pack: QcmPack = {
    id: `p-gen-${Date.now()}`,
    title: `Lot ${questions.length} QCM — ${file.title.replace(/\.[^.]+$/, '')}`,
    subjectId: file.subjectId,
    source: 'generated',
    mastery: 0,
    fileId: file.id,
    questions,
  };

  return { pack, failedOver: call1.failedOver || call2.failedOver, verifiedCount };
}

/**
 * On-demand AI micro-prompt (Exemple concret / Pourquoi les autres sont faux / Question similaire).
 */
export async function runAiMicroPrompt(params: {
  question: QcmQuestion;
  kind: 'example' | 'whyWrong' | 'similar';
  contextText: string;
  settings: ApiSettings;
}): Promise<string> {
  const { question, kind, contextText, settings } = params;
  if (!hasConfiguredApiKey(settings)) {
    throw new Error('Clé API requise pour générer ce micro-prompt à la demande.');
  }

  const instruction =
    kind === 'example'
      ? 'Donne un exemple concret d’application (3–4 lignes max, clair et chiffré si pertinent).'
      : kind === 'whyWrong'
        ? 'Explique brièvement pourquoi chacune des 3 autres options est fausse (bullet points courts).'
        : 'Propose une question d’entraînement similaire avec sa réponse concise à la fin.';

  const res = await callWithFailover({
    settings,
    maxTokens: 550,
    systemPrompt:
      'Tu es un tuteur pédagogique ECE Paris. Réponds en français clair et concis, sans remplissage, en t’appuyant sur le cours.',
    userPrompt: `Question : ${question.q}
Options : ${question.choices.map((c, i) => `${i + 1}) ${c}`).join(' | ')}
Bonne réponse : ${question.answer + 1}) ${question.choices[question.answer]}
Explication : ${question.explanation}
Extrait cours : ${contextText.slice(0, 1800)}

Consigne : ${instruction}`,
  });

  return res.text.trim();
}

// ============================================================================
// PC FEATURE: "Réarranger ma page BetterBoostcamp" par IA (Cahier des charges v2.13)
// ============================================================================

export const AiRearrangePlanSchema = z.object({
  subjects: z.array(
    z.object({
      id: z.string().min(1),
      sourceIds: z.array(z.string().min(1)).min(1),
      truthfulName: z.string().min(2),
      shortName: z.string().min(1).max(24),
      semesterTag: z.enum(['S1', 'S2', 'toolbox']),
      pedagogicalProfile: z.enum(['sciences', 'code', 'theory']),
      dot: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#34d399'),
      teachers: z.array(z.string()).default([]),
    })
  ),
  fileClassifications: z
    .array(
      z.object({
        fileId: z.string().min(1),
        targetSubjectId: z.string().min(1),
        folder: z.enum(['Cours / CM', 'TD', 'TP', 'Annales / Partiels', 'Corrections', 'Admin']),
      })
    )
    .default([]),
  detectedExams: z
    .array(
      z.object({
        subjectId: z.string().min(1),
        title: z.string().min(2),
        daysLeft: z.number().int().min(1).max(180),
        room: z.string().default('À confirmer'),
      })
    )
    .default([]),
});

export type AiRearrangePlan = z.infer<typeof AiRearrangePlanSchema>;

const PRESERVED_TECH_CAMEL = new Set([
  'JavaScript',
  'TypeScript',
  'PostgreSQL',
  'MySQL',
  'NoSQL',
  'PyTorch',
  'TensorFlow',
  'OpenGL',
  'WebGL',
  'GraphQL',
  'LaTeX',
  'FastAPI',
  'NextJS',
  'NodeJS',
  'PowerBI',
  'DevOps',
  'MicroPython',
  'AutoCAD',
  'SolidWorks',
  'MatLab',
  'SimuLink',
]);

/**
 * Deterministic zero-API subject name cleaner (universal across all Omnes/ECE programs):
 * 1. Keeps first meaningful line (drops card badges/percentages).
 * 2. Strips glued Omnes domain/category tags (e.g. "...structuréeSciences & Ingénierie").
 * 3. Drops subtitle after ":" (e.g. "SHIFT(s) 1 : Décoder pour agir" -> "SHIFT(s) 1").
 * 4. Strips promo prefixes, academic years & technical codes while strictly preserving the real subject name.
 */
export function cleanSubjectNameDeterministically(rawName: string): string {
  const firstLine =
    String(rawName || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0 && !/^\d{1,3}\s*%$/.test(l)) ?? String(rawName || '').trim();

  let s = firstLine
    .replace(/\s*\d{1,3}\s*%$/g, '')
    .replace(/^\[[^\]]*20\d{2}[^\]]*\]\s*/g, '');

  // Strip glued Omnes category/school tags concatenated without space by textContent
  s = s.replace(
    /([\p{L}\p{N})])(?:Sciences\s*&\s*Ing[ée]nierie|Sciences\s+Politiques|Humanit[ée]s|Responsabilit[ée]\s+soci[ée]tale|Relations\s+internationales|Management\s*&\s*Business|Finance\s*&\s*Banque|Communication\s*&\s*M[ée]dias|Digital\s*&\s*Tech).*$/iu,
    '$1'
  );

  // Generic glued-tag boundary cutoff: lowercase/accent directly followed by Capitalized 4+ letter word
  // (protects real CamelCase tech terms like JavaScript, PostgreSQL, PyTorch...)
  const gluedMatch = s.match(/^(.{3,}?[\p{Ll}\p{N})])([\p{Lu}][\p{Ll}]{3,}.*)$/u);
  if (gluedMatch) {
    const tailWord = gluedMatch[2].match(/^[\p{Lu}][\p{L}\p{N}]*/u)?.[0] ?? '';
    const fullToken = `${gluedMatch[1].match(/[\p{L}\p{N}]+$/u)?.[0] ?? ''}${tailWord}`;
    if (!PRESERVED_TECH_CAMEL.has(fullToken) && !PRESERVED_TECH_CAMEL.has(tailWord)) {
      s = gluedMatch[1];
    }
  }

  // Drop subtitle after ":" when the meaningful part before ":" has at least 3 chars
  const colonIdx = s.indexOf(':');
  if (colonIdx >= 3) {
    const beforeColon = s.slice(0, colonIdx).trim();
    if (beforeColon.length >= 3) {
      s = beforeColon;
    }
  }

  // Strip promo prefixes, semester tags, academic years & Moodle technical codes
  const cleaned = s
    .replace(/^(?:ING\d|B\d|M\d|PGE\d|PREPA\d?)[-_ ]+/i, '')
    .replace(/[_|]+/g, ' ')
    .replace(/(?:^|[-–—\s])Semestre\s*\d+\b/gi, ' ')
    .replace(/(?:^|[-_ ])S[1-9]\b/gi, ' ')
    .replace(/\b20\d{2}\s*[-/]\s*20\d{2}\b/g, ' ')
    .replace(/\b20\d{2}\s+20\d{2}\b/g, ' ')
    .replace(/\b[A-Z]{2,5}[-_]?\d{3,4}\b/g, ' ')
    .replace(/([\p{L}]{4,})(\d)\b/gu, '$1 $2')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[-–—\s]+|[-–—\s]+$/g, '')
    .trim();

  return cleaned.length >= 2 ? cleaned : firstLine.trim();
}

export async function rearrangeWorkspaceWithAi(params: {
  subjects: Subject[];
  files: CourseFile[];
  settings: ApiSettings;
}): Promise<AiRearrangePlan> {
  const { subjects, files, settings } = params;
  if (!hasConfiguredApiKey(settings)) {
    throw new Error('Entre d’abord une clé API fonctionnelle pour lancer le réarrangement IA.');
  }
  if (subjects.length === 0) {
    throw new Error('Aucune matière chargée à réarranger. Synchronise ou importe tes cours d’abord.');
  }

  const indexPayload = {
    subjects: subjects.map((s) => ({
      id: s.id,
      rawName: s.name,
      currentSpace: s.space,
      currentSemester: s.semesterTag ?? null,
      files: files
        .filter((f) => f.subjectId === s.id)
        .map((f) => ({ id: f.id, title: f.title, folder: f.folder })),
    })),
  };

  const systemPrompt = `Tu es l'assistant d'organisation académique de BetterBoostcamp (ECE Paris).
Tu reçois UNIQUEMENT l'index léger des cours d'un étudiant (jamais de gros PDF).
Cahier des charges STRICT :
1. NOM VÉRIDIQUE DES MATIÈRES : conserve absolument le nom réel et officiel de la matière étudiée par l'élève. Nettoie uniquement les codes promo/Moodle techniques (ex. "ING1-S2-2026-PHY104-TD04 — Électronique numérique" -> "Électronique numérique"). N'INVENTE JAMAIS un nom de matière différent de celui étudié.
2. FUSION : si deux entrées sont clairement le CM et le TD/TP de la MÊME matière, fusionne leurs sourceIds en une seule matière.
3. CLASSEMENT SEMESTRIEL STRICT (2 semestres par an) : classe chaque matière dans "S1", "S2", ou "toolbox" (uniquement pour les espaces administratifs/outils/méthodologie).
4. PROFIL PÉDAGOGIQUE : attribue "sciences", "code" ou "theory", plus une couleur hex lisible ("dot").
5. PROFESSEURS : extrais les noms de professeurs visibles dans les titres/dossiers ("teachers": []).
6. FICHIERS : classe chaque fichier dans exactement un dossier parmi "Cours / CM", "TD", "TP", "Annales / Partiels", "Corrections", "Admin".
7. EXAMENS : si des partiels/contrôles sont mentionnés dans les titres, ajoute-les dans "detectedExams".

Réponds UNIQUEMENT avec du JSON valide respectant ce schéma :
{
  "subjects": [{"id":"...","sourceIds":["..."],"truthfulName":"...","shortName":"...","semesterTag":"S1","pedagogicalProfile":"sciences","dot":"#34d399","teachers":["..."]}],
  "fileClassifications": [{"fileId":"...","targetSubjectId":"...","folder":"Cours / CM"}],
  "detectedExams": [{"subjectId":"...","title":"...","daysLeft":14,"room":"À confirmer"}]
}`;

  const res = await callWithFailover({
    settings,
    systemPrompt,
    jsonMode: true,
    maxTokens: 2000,
    userPrompt: `Index brut de l'étudiant à organiser :\n${JSON.stringify(indexPayload, null, 2)}`,
  });

  let candidate = res.text.trim();
  const fence = candidate.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) candidate = fence[1].trim();
  else {
    const a = candidate.indexOf('{');
    const b = candidate.lastIndexOf('}');
    if (a !== -1 && b > a) candidate = candidate.slice(a, b + 1);
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(candidate);
  } catch {
    throw new Error('Réponse IA invalide lors du réarrangement (JSON tronqué).');
  }

  const parsed = AiRearrangePlanSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new Error(`Plan IA invalide : ${parsed.error.issues[0]?.message ?? 'schéma non respecté'}`);
  }
  return parsed.data;
}
