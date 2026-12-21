import { describe, expect, it } from 'vitest';
import { computeRequiredGradeForTarget, computeSemesterAverage, computeSubjectAverage, formatFrenchGrade } from './grades';
import { buildCorrectedIcs, convertIcsToScheduleEvents, getCurrentAcademicYear, parseIcsText } from './ics';
import { parseBulletinText } from './bulletin';
import { AiRearrangePlanSchema, cleanSubjectNameDeterministically, verifyHighlightInFile } from './aiClient';
import { isSupabaseConfigured, isValidEceEmail } from './supabaseClient';
import { detectDefaultDeviceName } from './passkeyClient';
import { probeOneDriveAccess } from './oneDriveClient';
import { buildStrict15Prompt, isEligibleForTdShare, parseBbqcmText } from './schemas';
import { createChainedSignature, deriveNameFromEmail, GENESIS_HASH, verifyLedgerIntegrity } from './petition';
import { searchWorkspace } from './search';
import { computeFsrsPlans } from './fsrs';
import {
  buildQrTransferPayload,
  decodeTransferToken,
  encodeTransferLink,
  resolveMobileFileSource,
} from './mobileTransfer';
import { INITIAL_EXAMS, INITIAL_FILES, INITIAL_GRADES, INITIAL_HOMEWORKS, INITIAL_MAILS, INITIAL_PACKS, INITIAL_SCHEDULE, INITIAL_STORAGE_SETTINGS, INITIAL_SUBJECTS } from '@/adapters/seedData';

describe('Mode B grades & target simulator', () => {
  it('computes weighted subject and semester averages accurately', () => {
    const mlAvg = computeSubjectAverage(INITIAL_GRADES[0].items);
    expect(mlAvg).toBeCloseTo(15.72, 2);

    const sem = computeSemesterAverage(INITIAL_GRADES);
    expect(sem.totalCoef).toBe(24);
    expect(sem.average).not.toBeNull();
    expect(formatFrenchGrade(15.09)).toBe('15,09/20');
  });

  it('calculates required exam grade for a target semester average', () => {
    const res = computeRequiredGradeForTarget({
      subjects: INITIAL_GRADES,
      targetSubjectId: 'alg',
      examWeight: 1.0,
      targetSemesterAverage: 15.5,
    });
    expect(res).not.toBeNull();
    expect(res!.achievable).toBe(true);
    expect(res!.requiredGrade).toBeGreaterThan(10);
    expect(res!.requiredGrade).toBeLessThanOrEqual(20);
  });
});

describe('Zod .bbqcm parser & TD tier rules', () => {
  it('parses markdown-wrapped JSON and filters out broken items cleanly', () => {
    const raw = `Voici tes questions :
\`\`\`json
{
  "format": "bbqcm",
  "version": 2,
  "title": "Chapitre test",
  "subject": "ML",
  "questions": [
    {
      "type": "qcm",
      "q": "Que contrôle le pas d'apprentissage alpha ?",
      "choices": ["La taille des mises à jour", "Le format PDF", "Le nom du prof", "Le port TCP"],
      "answer": 0,
      "explanation": "Alpha multiplie le gradient.",
      "page": 14,
      "highlight": "pas d'apprentissage"
    },
    {
      "q": "bad",
      "choices": ["only one"],
      "answer": 9
    }
  ]
}
\`\`\``;
    const res = parseBbqcmText(raw);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.pack.questions).toHaveLength(1);
      expect(res.rejectedCount).toBe(1);
    }
  });

  it('enforces 50/100/250/1000 TD sharing threshold and builds strict 15-item prompt', () => {
    expect(isEligibleForTdShare(15)).toBe(false);
    expect(isEligibleForTdShare(49)).toBe(false);
    expect(isEligibleForTdShare(50)).toBe(true);
    expect(buildStrict15Prompt('Algèbre linéaire', 'sciences')).toContain('15 QCM');
  });
});

describe('Anti-tamper SHA-256 support petition ledger', () => {
  it('derives Prenom Nom without accent requirement and verifies intact vs tampered hash chains', async () => {
    expect(deriveNameFromEmail('thomas.renard@edu.ece.fr')).toEqual({
      firstName: 'Thomas',
      lastName: 'Renard',
    });

    const s1 = await createChainedSignature({
      email: 'alice.martin@edu.ece.fr',
      promo: 'Promo 2029',
      anonymous: false,
      prevHash: GENESIS_HASH,
      timestamp: '2026-12-20T10:00:00.000Z',
    });
    const s2 = await createChainedSignature({
      email: 'bob.leroy@edu.ece.fr',
      promo: 'Promo 2030',
      anonymous: true,
      prevHash: s1.chainHash,
      timestamp: '2026-12-20T10:05:00.000Z',
    });

    const okCheck = await verifyLedgerIntegrity([s1, s2]);
    expect(okCheck.valid).toBe(true);
    expect(s1.receiptCode).toMatch(/^BB-[0-9A-F]{4}-[0-9A-F]{4}$/);

    // Tampering a single field invalidates the chain immediately
    const tampered = { ...s1, promo: 'Promo 2099' };
    const badCheck = await verifyLedgerIntegrity([tampered, s2]);
    expect(badCheck.valid).toBe(false);
    expect(badCheck.brokenAtIndex).toBe(0);
  });
});

describe('Corrected .ics export, local PDF full-text search & FSRS plan', () => {
  it('omits cancelled classes by default and flags moved classes in ICS export', () => {
    const ics = buildCorrectedIcs(INITIAL_SCHEDULE, INITIAL_SUBJECTS);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('[DÉPLACÉ] TP Bus SPI / STM32');
    expect(ics).not.toContain('CM Droit du numérique');
  });

  it('finds exact page hits across local PDF contents in Ctrl+K search', () => {
    const hits = searchWorkspace('theoreme spectral', {
      files: INITIAL_FILES,
      packs: INITIAL_PACKS,
      homeworks: INITIAL_HOMEWORKS,
      mails: INITIAL_MAILS,
      subjects: INITIAL_SUBJECTS,
    });
    expect(hits.pdfHits.length).toBeGreaterThan(0);
    expect(hits.pdfHits[0].fileId).toBe('f4');
    expect(hits.pdfHits[0].page).toBe(11);
  });

  it('computes daily FSRS revision targets for upcoming exams within 14 days', () => {
    const plans = computeFsrsPlans(INITIAL_EXAMS, INITIAL_PACKS);
    expect(plans).toHaveLength(2);
    expect(plans[0].dailyTarget).toBeGreaterThanOrEqual(5);
  });
});

describe('Mobile document sharing (OneDrive opt-in, PWA cache, Direct QR)', () => {
  it('encodes and decodes QR transfer links safely with Zod validation', () => {
    const payload = buildQrTransferPayload({
      senderEmail: 'camille.durand@edu.ece.fr',
      fileIds: ['f1', 'f4'],
      packIds: ['p-ml'],
      code: 'BB-482-917',
    });
    const link = encodeTransferLink(payload, 'https://beauyolego.github.io/betterboostcamp/');
    expect(link).toContain('#/app?receive=');
    const token = link.split('receive=')[1];
    const decoded = decodeTransferToken(token);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.payload.code).toBe('BB-482-917');
      expect(decoded.payload.fileIds).toEqual(['f1', 'f4']);
    }
  });

  it('prioritizes QR > PWA cache > opt-in OneDrive > Boostcamp direct link', () => {
    const f1 = INITIAL_FILES[0];
    const f3 = INITIAL_FILES[2];

    expect(resolveMobileFileSource(f3, INITIAL_STORAGE_SETTINGS).mode).toBe('boostcamp');
    expect(
      resolveMobileFileSource(f3, { ...INITIAL_STORAGE_SETTINGS, mobileShareEnabled: true }).mode
    ).toBe('onedrive');
    expect(resolveMobileFileSource(f1, INITIAL_STORAGE_SETTINGS).mode).toBe('pwa');
    expect(
      resolveMobileFileSource(f1, { ...INITIAL_STORAGE_SETTINGS, qrReceivedFileIds: ['f1'] }).mode
    ).toBe('qr');
  });
});

describe('Lot 1 real local engines (Pronote iCal, Bulletin PDF, AI Rearrange & Annual purge)', () => {
  it('parses Pronote RFC 5545 .ics schedules and converts them to weekly events', () => {
    const sampleIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:ev-1@pronote',
      'DTSTART:20261214T093000',
      'DTEND:20261214T113000',
      'SUMMARY:CM Algèbre linéaire avancée',
      'LOCATION:Amphi E1',
      'DESCRIPTION:Enseignant : M. Lemaire',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:ev-2@pronote',
      'DTSTART:20261216T140000',
      'DTEND:20261216T160000',
      'SUMMARY:CM Droit du numérique',
      'LOCATION:Amphi C',
      'STATUS:CANCELLED',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const parsed = parseIcsText(sampleIcs);
    expect(parsed.events).toHaveLength(2);
    const converted = convertIcsToScheduleEvents(parsed.events, INITIAL_SUBJECTS);
    expect(converted).toHaveLength(2);
    expect(converted[0].day).toBe(0); // Monday
    expect(converted[0].start).toBe(9.5);
    expect(converted[0].subjectId).toBe('alg');
    expect(converted[0].teacher).toBe('M. Lemaire');
    expect(converted[1].status).toBe('cancelled');
  });

  it('parses Pronote bulletin PDF extracted text into Mode B integer-coef rows', () => {
    const sampleBulletin = `
Bulletin Semestre 1 — ECE Paris
Algèbre linéaire avancée   4   15,50
Systèmes embarqués         5   40% 60%   14,00 16,25
Page 1 / 1
Moyenne générale 15,20
`;
    const rows = parseBulletinText(sampleBulletin);
    expect(rows).toHaveLength(2);
    expect(rows[0].name).toBe('Algèbre linéaire avancée');
    expect(rows[0].coef).toBe(4);
    expect(rows[0].average).toBe(15.5);
    expect(rows[1].coef).toBe(5);
    expect(rows[1].evaluations).toHaveLength(2);
  });

  it('cleans Boostcamp technical codes while strictly preserving real subject names and validates AI rearrange schema', () => {
    expect(cleanSubjectNameDeterministically('ING1-S2-2026-2027-PHY104 — Électronique numérique')).toBe(
      'Électronique numérique'
    );
    expect(cleanSubjectNameDeterministically('Algèbre linéaire')).toBe('Algèbre linéaire');

    const plan = AiRearrangePlanSchema.safeParse({
      subjects: [
        {
          id: 'elec',
          sourceIds: ['s1', 's2'],
          truthfulName: 'Électronique numérique',
          shortName: 'Élec num.',
          semesterTag: 'S2',
          pedagogicalProfile: 'sciences',
          dot: '#34d399',
          teachers: ['M. Garnier'],
        },
      ],
      fileClassifications: [{ fileId: 'f1', targetSubjectId: 'elec', folder: 'Cours / CM' }],
      detectedExams: [{ subjectId: 'elec', title: 'Partiel Élec', daysLeft: 12, room: 'E204' }],
    });
    expect(plan.success).toBe(true);
  });

  it('verifies QCM citations locally against PDF pages and computes academic year boundaries', () => {
    expect(verifyHighlightInFile(INITIAL_FILES[0], 6, 'La régularisation L2 (Ridge) ajoute')).toBe(true);
    expect(verifyHighlightInFile(INITIAL_FILES[0], 6, 'Une phrase totalement inventée hors du cours')).toBe(false);
    expect(getCurrentAcademicYear(new Date(2026, 9, 10))).toBe('2026-2027'); // Oct 2026
    expect(getCurrentAcademicYear(new Date(2027, 2, 15))).toBe('2026-2027'); // Mar 2027
    expect(getCurrentAcademicYear(new Date(2027, 8, 5))).toBe('2027-2028');  // Sept 2027
  });
});

describe('Lot 2 cloud auth guards, Passkeys & OneDrive Graph helpers', () => {
  it('enforces @edu.ece.fr / @ece.fr email domain validation and safe unconfigured fallback', () => {
    expect(isValidEceEmail('camille.durand@edu.ece.fr')).toBe(true);
    expect(isValidEceEmail('prof.test@ece.fr')).toBe(true);
    expect(isValidEceEmail('random@gmail.com')).toBe(false);
    expect(isValidEceEmail('fake@edu.ece.fr.evil.com')).toBe(false);
    expect(typeof isSupabaseConfigured).toBe('boolean');
    expect(detectDefaultDeviceName().length).toBeGreaterThan(2);
  });

  it('gracefully rejects OneDrive Graph probe when no Azure provider token is present', async () => {
    const res = await probeOneDriveAccess('');
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
  });
});
