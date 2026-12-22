import { describe, expect, it } from 'vitest';
import { computeRequiredGradeForTarget, computeSemesterAverage, computeSubjectAverage, formatFrenchGrade } from './grades';
import { buildCorrectedIcs, convertIcsToScheduleEvents, getCurrentAcademicYear, parseIcsText, resolveEventDotColor } from './ics';
import { parseBulletinText } from './bulletin';
import { AiRearrangePlanSchema, cleanSubjectNameDeterministically, verifyHighlightInFile } from './aiClient';
import { isSupabaseConfigured, isValidEceEmail } from './supabaseClient';
import { detectDefaultDeviceName, shouldOfferPasskeyLogin } from './passkeyClient';
import { probeOneDriveAccess } from './oneDriveClient';
import {
  convertLegacyV5StorageToLot3Payload,
  extractTdGroupFromText,
  isAllowedPlanningUrl,
  isValidBoostcampFileUrl,
  reconcileBoostcampCourses,
} from './boostcampParser';
import { classifyMailPriority, extractHomeworksFromMessages, ingestMessagesAndApplyScheduleDiffs, mergeBoostcampHomeworks } from './mailEngine';
import { parseCampusOnlineGradesHtml } from './campusGrades';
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

describe('Lot 3 Boostcamp bridge, TD detector, v5 migration, Planning Omnes & Mail diff engine', () => {
  it('validates Boostcamp file URLs and Planning Omnes URLs strictly', () => {
    expect(isValidBoostcampFileUrl('https://boostcamp.omneseducation.com/pluginfile.php/1234/mod_resource/content/1/CM01.pdf')).toBe(true);
    expect(isValidBoostcampFileUrl('https://boostcamp.omneseducation.com/mod/resource/view.php?id=9876')).toBe(true);
    expect(isValidBoostcampFileUrl('https://boostcamp.omneseducation.com/mod/folder/view.php?id=123')).toBe(false);
    expect(isValidBoostcampFileUrl('https://evil.example.com/pluginfile.php/1.pdf')).toBe(false);

    expect(isAllowedPlanningUrl('https://planning-paris.omneseducation.com/etudiant')).toBe(true);
    expect(isAllowedPlanningUrl('http://planning-paris.omneseducation.com/etudiant')).toBe(false);
    expect(isAllowedPlanningUrl('https://random-site.org/cal.ics')).toBe(false);
  });

  it('extracts normalized TD groups from diverse ECE formats', () => {
    expect(extractTdGroupFromText('Inscrit dans ING1-TD04 · Semestre 1')).toBe('TD 04');
    expect(extractTdGroupFromText('Groupe TD 7 - Campus Paris')).toBe('TD 07');
    expect(extractTdGroupFromText('B3_TD12 Mathématiques')).toBe('TD 12');
    expect(extractTdGroupFromText('Cours général sans groupe')).toBeNull();
  });

  it('reconciles Boostcamp courses, preserves truthful names and migrates legacy v5 storage', () => {
    const legacy = convertLegacyV5StorageToLot3Payload({
      'course:42': {
        id: '42',
        title: '[2026-2027] Systèmes embarqués STM32 - Semestre 2',
        url: 'https://boostcamp.omneseducation.com/course/view.php?id=42',
        resources: [
          {
            title: 'TP01 Bus SPI.pdf',
            url: 'https://boostcamp.omneseducation.com/pluginfile.php/42/mod_resource/content/1/TP01.pdf',
            section: 'Semaine 3',
          },
        ],
      },
      'course:99': {
        id: '99',
        title: 'Toolbox Scolarité ECE',
        url: 'https://boostcamp.omneseducation.com/course/view.php?id=99',
        space: 'toolbox',
        resources: [],
      },
      bbProfile: { tdGroup: 'TD 4' },
    });

    expect(legacy).not.toBeNull();
    expect(legacy?.migratedFromV5).toBe(true);
    expect(legacy?.detectedTdGroup).toBe('TD 04');

    const rec = reconcileBoostcampCourses(legacy!.courses, [], [], '2026-2027');
    expect(rec.addedSubjects).toBe(2);
    expect(rec.addedFiles).toBe(1);
    expect(rec.subjects[0].name).toContain('Systèmes embarqués STM32');
    expect(rec.subjects[0].semesterTag).toBe('S2');
    expect(rec.subjects[1].semesterTag).toBe('toolbox');
    expect(rec.files[0].sourceUrl).toContain('pluginfile.php');
  });

  it('classifies mails in P1/P2/P3 and flags moved/cancelled courses on the schedule automatically', () => {
    expect(classifyMailPriority('M. Garnier', '[URGENT] TP STM32 déplacé — Salle Labo 02', 'Séance reportée à 15h45-17h45')).toBe('P1');
    expect(classifyMailPriority('Dr. Haddad', 'Nouveau support CM05 disponible', 'Les slides sont en ligne sur Boostcamp')).toBe('P2');
    expect(classifyMailPriority('BDE ECE', 'Soirée ski & newsletter campus', 'Inscriptions ouvertes')).toBe('P3');

    const baseSchedule = [
      {
        id: 'ev-stm32',
        subjectId: 's-emb',
        title: 'TP Bus SPI / STM32',
        day: 4 as const,
        start: 9,
        end: 11,
        room: 'Labo 04',
        teacher: 'M. Garnier',
      },
    ];
    const baseSubjects = [
      { id: 's-emb', name: 'Systèmes embarqués', shortName: 'Emb.', dot: '#10B981', space: 'courses' as const, coef: 4 },
    ];

    const res = ingestMessagesAndApplyScheduleDiffs(
      [
        {
          sender: 'M. Garnier',
          subject: 'TP STM32 déplacé',
          body: 'La séance STM32 est déplacée à 15h45-17h45 en Salle E401.',
          source: 'Outlook',
        },
        {
          sender: 'BDE ECE',
          subject: 'Soirée de fin de semestre',
          body: 'Venez nombreux au gala.',
          source: 'Outlook',
        },
      ],
      [],
      baseSchedule,
      baseSubjects
    );

    expect(res.addedMails).toBe(2);
    expect(res.mails[0].priority).toBe('P1');
    expect(res.mails[1].priority).toBe('P3');
    expect(res.updatedEvents).toBe(1);
    expect(res.schedule[0].status).toBe('moved');
    expect(res.schedule[0].room).toBe('Salle E401');
    expect(res.schedule[0].mailId).toBe(res.mails[0].id);
    expect(res.mails[0].scheduleImpact?.eventId).toBe('ev-stm32');
  });

  it('cleans Boostcamp glued Omnes tags, colon subtitles and academic years deterministically (zero AI)', () => {
    expect(
      cleanSubjectNameDeterministically(
        'SHIFT(s) 1 : Décoder pour agirSciences Politiques et Relations internationalesHumanitésResponsabilité sociétale des entreprises'
      )
    ).toBe('SHIFT(s) 1');
    expect(
      cleanSubjectNameDeterministically('Algorithmique et programmation structuréeSciences & Ingénierie')
    ).toBe('Algorithmique et programmation structurée');
    expect(cleanSubjectNameDeterministically('Electronique numériqueSciences & Ingénierie')).toBe(
      'Electronique numérique'
    );
    expect(cleanSubjectNameDeterministically('Analyse et AlgèbreSciences & Ingénierie')).toBe(
      'Analyse et Algèbre'
    );
    expect(cleanSubjectNameDeterministically('Informatique1_2026_2027')).toBe('Informatique 1');
    expect(cleanSubjectNameDeterministically('Développement JavaScript et PostgreSQL')).toBe(
      'Développement JavaScript et PostgreSQL'
    );
  });

  it('keeps Saturday events in ICS and aligns event dot colors with matching Cours subjects', () => {
    const satIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:sat-1@omnes',
      'DTSTART:20261219T090000',
      'DTEND:20261219T120000',
      'SUMMARY:DS Analyse et Algebre',
      'LOCATION:Amphi A',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const subjects = [
      { id: 'bc-1', name: 'Mécanique', shortName: 'Mécanique', dot: '#10B981', space: 'courses' as const, coef: 3 },
      { id: 'bc-2', name: 'Analyse et Algèbre', shortName: 'Analyse', dot: '#8B5CF6', space: 'courses' as const, coef: 6 },
    ];
    const parsed = parseIcsText(satIcs);
    const events = convertIcsToScheduleEvents(parsed.events, subjects);
    expect(events.length).toBe(1);
    expect(events[0].day).toBe(5); // Saturday!
    expect(events[0].subjectId).toBe('bc-2');
    expect(resolveEventDotColor(events[0], subjects)).toBe('#8B5CF6');
  });

  it('extracts homeworks deterministically without AI from Boostcamp upcoming and emails', () => {
    const subjects = [
      { id: 'bc-en', name: 'Electronique numérique', shortName: 'Elec', dot: '#3B82F6', space: 'courses' as const, coef: 4, boostcampCourseId: '473546' },
    ];
    const bcRes = mergeBoostcampHomeworks(
      [
        {
          id: 'hw-1',
          title: 'Compte-rendu TP 9 : GPIO et timers doit être rendu',
          dueLabel: 'dimanche 10 janvier 2027, 23:55',
          courseId: '473546',
          courseName: 'Electronique numérique',
        },
      ],
      [],
      subjects
    );
    expect(bcRes.added).toBe(1);
    expect(bcRes.homeworks[0].title).toBe('Compte-rendu TP 9 : GPIO et timers');
    expect(bcRes.homeworks[0].subjectId).toBe('bc-en');

    const mailRes = extractHomeworksFromMessages(
      [
        {
          id: 'm-hw',
          sender: 'M. Prof',
          subject: 'Rappel rendu rapport TP Electronique avant demain',
          snippet: 'Merci de déposer votre rapport avant demain 23h59.',
          body: 'Merci de déposer votre rapport d Electronique numérique avant demain 23h59.',
          source: 'Outlook',
          priority: 'P2',
          at: '10:00',
          read: false,
        },
      ],
      bcRes.homeworks,
      subjects
    );
    expect(mailRes.added).toBe(1);
    expect(mailRes.homeworks[0].urgency).toBe('soon');
    expect(mailRes.homeworks[0].subjectId).toBe('bc-en');
  });

  it('parses real CampusOnline releve_note HTML table into Mode B subjects, coefs and weighted grades', () => {
    const html = `
      <table class="releve_note">
        <tr><th>Cours et évaluations</th><th>Coef.</th><th>Pondération</th><th>Notes</th><th>Rattrapage</th></tr>
        <tr class="master"><td>ING1 2026/2027</td><td></td><td></td><td></td><td></td></tr>
        <tr class="slave master-1"><td>Analyse et Algèbre / Analysis et Algebra</td><td>6</td><td></td><td></td><td></td></tr>
        <tr class="slave master-1"><td>Contrôle continu</td><td></td><td>25%</td><td>13,00 (25%) - (25%) - (25%) - (25%)</td><td></td></tr>
        <tr class="slave master-1"><td>Examen</td><td></td><td>75%</td><td>15,00 (14.29%) - (42.86%) - (42.86%)</td><td></td></tr>
      </table>
    `;
    const parsed = parseCampusOnlineGradesHtml(html);
    expect(parsed.length).toBe(1);
    expect(parsed[0].subjectName).toBe('Analyse et Algèbre');
    expect(parsed[0].coef).toBe(6);
    expect(parsed[0].items.length).toBe(2);
    expect(parsed[0].items[0].value).toBe(13);
    expect(parsed[0].items[1].value).toBe(15);
  });

  it('strictly hides Passkey login for first-time users and always offers it for returning users', () => {
    // First-time user: NEVER show Passkey login
    expect(shouldOfferPasskeyLogin(false, 'signup', true)).toBe(false);
    expect(shouldOfferPasskeyLogin(false, 'login', true)).toBe(false);
    // Returning user on signup ("Autre compte") tab: hidden
    expect(shouldOfferPasskeyLogin(true, 'signup', true)).toBe(false);
    // Returning user on login tab with WebAuthn support: ALWAYS offered
    expect(shouldOfferPasskeyLogin(true, 'login', true)).toBe(true);
    // Returning user on browser without WebAuthn support: gracefully hidden
    expect(shouldOfferPasskeyLogin(true, 'login', false)).toBe(false);
  });
});
