import type {
  ApiSettings,
  AuditLogEntry,
  CourseFile,
  ExamItem,
  FeatureFlags,
  GlobalAnnouncement,
  GradeSubject,
  HomeworkItem,
  MailItem,
  ManagedUser,
  MobileStorageSettings,
  ParserHealthItem,
  ProjectItem,
  QcmPack,
  QcmQuestion,
  ReportedItem,
  ScheduleEvent,
  Subject,
  SupportSignature,
  TdChangeRequest,
  TdChannel,
  UserProfile,
} from '@/lib/types';
import { createChainedSignature, GENESIS_HASH } from '@/lib/petition';

export const BANNERS = [
  { id: 'pine', label: 'Pin carbone', a: '#101815', b: '#0b2d20' },
  { id: 'slate', label: 'Ardoise calme', a: '#12161c', b: '#1c2533' },
  { id: 'obsidian', label: 'Obsidienne', a: '#111314', b: '#1f2426' },
  { id: 'amber', label: 'Ambre nuit', a: '#1a1510', b: '#2f2314' },
  { id: 'indigo', label: 'Indigo studio', a: '#141320', b: '#1f1e3a' },
] as const;

export const RINGS = [
  { id: 'emerald', label: 'Émeraude', color: '#00dc82' },
  { id: 'ink', label: 'Neutre', color: '#7f8b85' },
  { id: 'sky', label: 'Cobalt', color: '#4da3ff' },
  { id: 'amber', label: 'Ambre', color: '#f0a83a' },
] as const;

export const PROMO_BADGES = ['Promo 2029', 'Semestre 3', 'ING2', 'Campus Eiffel', 'Parcours Data & IA'] as const;

export const LOCKED_GLYPS_ASSOS = [
  'Intelligence Lab',
  'BDE ECE',
  'ECEBORG',
  'Junior ECE',
  'ECE Sport',
] as const;

export const EMPTY_PROFILE: UserProfile = {
  email: '',
  firstName: 'Étudiant',
  lastName: 'ECE',
  pseudo: '',
  promo: '',
  semester: 'Semestre 1',
  tdGroup: '',
  tdVerified: false,
  authMethod: 'microsoft',
  role: 'student',
  bio: '',
  bannerId: 'pine',
  ringId: 'emerald',
  promoBadges: [],
  onboardingDone: false,
};

export const EMPTY_STORAGE_SETTINGS: MobileStorageSettings = {
  mobileShareEnabled: false,
  oneDriveScope: 'all',
  oneDriveSubjectIds: [],
  pwaAutoCache: true,
  pwaCachedFileIds: [],
  qrReceivedFileIds: [],
  lastOneDriveSync: null,
};

export const DEFAULT_PROFILE: UserProfile = {
  email: 'camille.durand@edu.ece.fr',
  firstName: 'Camille',
  lastName: 'Durand',
  pseudo: 'cam_dev',
  promo: 'Promo 2029',
  semester: 'Semestre 1',
  tdGroup: 'TD 04',
  tdVerified: true,
  authMethod: 'demo',
  role: 'dev',
  bio: 'Étudiant ECE · Révisions QCM, systèmes embarqués et ML.',
  bannerId: 'pine',
  ringId: 'emerald',
  promoBadges: ['Promo 2029', 'Semestre 1'],
  onboardingDone: true,
};

export const INITIAL_SUBJECTS: Subject[] = [
  { id: 'ml', name: 'Apprentissage automatique', shortName: 'ML', dot: '#34d399', space: 'courses', semesterTag: 'S1', pedagogicalProfile: 'sciences', coef: 5 },
  { id: 'emb', name: 'Systèmes embarqués', shortName: 'STM32', dot: '#60a5fa', space: 'courses', semesterTag: 'S1', pedagogicalProfile: 'code', coef: 5 },
  { id: 'alg', name: 'Algèbre linéaire avancée', shortName: 'Algèbre', dot: '#f59e0b', space: 'courses', semesterTag: 'S1', pedagogicalProfile: 'sciences', coef: 4 },
  { id: 'web', name: 'Architecture Web & API', shortName: 'Web & API', dot: '#a78bfa', space: 'courses', semesterTag: 'S2', pedagogicalProfile: 'code', coef: 4 },
  { id: 'law', name: 'Droit du numérique', shortName: 'Droit', dot: '#f472b6', space: 'courses', semesterTag: 'S2', pedagogicalProfile: 'theory', coef: 3 },
  { id: 'com', name: 'Communication technique', shortName: 'Comm.', dot: '#94a3b8', space: 'toolbox', semesterTag: 'toolbox', pedagogicalProfile: 'theory', coef: 3 },
];

export const INITIAL_FILES: CourseFile[] = [
  {
    id: 'f1',
    subjectId: 'ml',
    title: 'CM04 — Régression & Descente de gradient.pdf',
    ext: 'PDF',
    sizeLabel: '2,4 Mo',
    pages: 38,
    lastPage: 14,
    offline: true,
    isNew: true,
    folder: 'Cours magistraux',
    contentPages: [
      {
        page: 6,
        heading: 'Chapitre 2.3 — Régularisation L1 (Lasso) vs L2 (Ridge)',
        paragraphs: [
          'Pour limiter le surapprentissage sur un modèle linéaire à haute dimension, on ajoute un terme de pénalité à la fonction de coût empirique.',
          'La régularisation L2 (Ridge) ajoute $\\lambda \\|\\theta\\|_2^2$, ce qui réduit la norme des poids de façon lisse sans les annuler exactement, contrairement à la régularisation L1 (Lasso) qui induit une parcimonie stricte.',
          'En pratique, L2 stabilise l’inversion de la matrice $(X^T X + \\lambda I)$ lorsque des variables explicatives sont colinéaires.',
        ],
        highlight:
          'La régularisation L2 (Ridge) ajoute $\\lambda \\|\\theta\\|_2^2$, ce qui réduit la norme des poids de façon lisse sans les annuler exactement, contrairement à la régularisation L1 (Lasso) qui induit une parcimonie stricte.',
      },
      {
        page: 14,
        heading: 'Chapitre 4.2 — Taux d’apprentissage et convergence',
        paragraphs: [
          'La descente de gradient met à jour les paramètres selon la règle itérative $\\theta \\leftarrow \\theta - \\alpha \\nabla J(\\theta)$.',
          'Si le pas d’apprentissage $\\alpha$ (learning rate) est trop grand, les itérations oscillent autour du minimum et peuvent diverger.',
          'S’il est trop faible, la convergence reste garantie pour une fonction convexe mais demande un très grand nombre d’itérations.',
        ],
        highlight:
          'Si le pas d’apprentissage $\\alpha$ (learning rate) est trop grand, les itérations oscillent autour du minimum et peuvent diverger.',
      },
    ],
  },
  {
    id: 'f2',
    subjectId: 'ml',
    title: 'TP04 — Validation croisée & surapprentissage.ipynb',
    ext: 'IPYNB',
    sizeLabel: '480 Ko',
    pages: 8,
    lastPage: 3,
    offline: true,
    isNew: true,
    folder: 'Travaux pratiques',
    contentPages: [
      {
        page: 3,
        heading: 'Validation croisée k-fold (k = 5)',
        paragraphs: [
          'Le découpage en $k$ plis permet d’estimer l’erreur de généralisation sans sacrifier un jeu de validation fixe.',
          'La normalisation des variables doit impérativement être ajustée uniquement sur les plis d’entraînement pour éviter toute fuite de données (data leakage).',
        ],
        highlight:
          'La normalisation des variables doit impérativement être ajustée uniquement sur les plis d’entraînement pour éviter toute fuite de données (data leakage).',
      },
    ],
  },
  {
    id: 'f3',
    subjectId: 'emb',
    title: 'CM03 — Timers STM32, PWM & Interruptions.pdf',
    ext: 'PDF',
    sizeLabel: '3,1 Mo',
    pages: 42,
    lastPage: 19,
    offline: true,
    folder: 'Cours magistraux',
    contentPages: [
      {
        page: 19,
        heading: 'Configuration matérielle du timer TIM2 en mode PWM',
        paragraphs: [
          'La fréquence du signal PWM dépend de l’horloge interne $f_{CLK}$, du prédiviseur PSC et du registre d’auto-rechargement ARR.',
          'La fréquence de sortie vaut $f_{PWM} = \\frac{f_{CLK}}{(PSC + 1)(ARR + 1)}$ et le rapport cyclique est fixé par le rapport $\\frac{CCR}{ARR + 1}$.',
          'Pour éviter les glitches lors d’une mise à jour en vol, on active le préchargement (preload) sur CCRx.',
        ],
        highlight:
          'La fréquence de sortie vaut $f_{PWM} = \\frac{f_{CLK}}{(PSC + 1)(ARR + 1)}$ et le rapport cyclique est fixé par le rapport $\\frac{CCR}{ARR + 1}$.',
      },
    ],
  },
  {
    id: 'f4',
    subjectId: 'alg',
    title: 'CM05 — Théorème spectral & Diagonalisation.pdf',
    ext: 'PDF',
    sizeLabel: '1,9 Mo',
    pages: 29,
    lastPage: 11,
    offline: true,
    folder: 'Cours magistraux',
    contentPages: [
      {
        page: 11,
        heading: 'Théorème spectral réel',
        paragraphs: [
          'Toute matrice réelle symétrique $A = A^T \\in \\mathcal{M}_n(\\mathbb{R})$ est orthogonalement diagonalisable.',
          'Ses valeurs propres sont toutes réelles et ses sous-espaces propres associés à des valeurs propres distinctes sont deux à deux orthogonaux.',
        ],
        highlight:
          'Toute matrice réelle symétrique $A = A^T \\in \\mathcal{M}_n(\\mathbb{R})$ est orthogonalement diagonalisable.',
      },
    ],
  },
  {
    id: 'f5',
    subjectId: 'web',
    title: 'TD06 — Sécurité REST, JWT & CORS.pdf',
    ext: 'PDF',
    sizeLabel: '1,2 Mo',
    pages: 18,
    lastPage: 7,
    offline: false,
    folder: 'Travaux dirigés',
    contentPages: [
      {
        page: 7,
        heading: 'Mécanisme CORS et requêtes pré-vol (preflight)',
        paragraphs: [
          'La politique Same-Origin bloque la lecture de réponses cross-origin par défaut dans un navigateur Web.',
          'Une requête non simple (ex. en-tête Authorization ou JSON) déclenche une requête OPTIONS pré-vol validée par Access-Control-Allow-Origin côté serveur.',
        ],
        highlight:
          'Une requête non simple (ex. en-tête Authorization ou JSON) déclenche une requête OPTIONS pré-vol validée par Access-Control-Allow-Origin côté serveur.',
      },
    ],
  },
];

function buildAlg50Questions(): QcmQuestion[] {
  const templates: Array<{ q: string; choices: [string, string, string, string]; answer: 0 | 1 | 2 | 3; exp: string }> = [
    {
      q: 'Que garantit le théorème spectral pour toute matrice réelle symétrique $A = A^T$ ?',
      choices: [
        'Elle est orthogonalement diagonalisable à valeurs propres réelles',
        'Elle est nécessairement inversible',
        'Son déterminant vaut toujours 1',
        'Toutes ses valeurs propres sont strictement positives',
      ],
      answer: 0,
      exp: 'Toute matrice réelle symétrique possède des valeurs propres réelles et une base orthonormée de vecteurs propres.',
    },
    {
      q: 'Deux vecteurs propres d’une matrice symétrique réelle associés à des valeurs propres distinctes sont :',
      choices: ['Colinéaires', 'Orthogonaux', 'De norme égale à 1', 'Toujours conjugués'],
      answer: 1,
      exp: 'La symétrie entraîne $\\lambda_1 \\langle u, v \\rangle = \\lambda_2 \\langle u, v \\rangle$, d’où $\\langle u, v \\rangle = 0$.',
    },
    {
      q: 'Une matrice $A \\in \\mathcal{M}_n(\\mathbb{R})$ est diagonalisable sur $\\mathbb{R}$ si et seulement si :',
      choices: [
        'Son polynôme caractéristique est scindé et chaque multiplicité géométrique égale la multiplicité algébrique',
        'Sa trace est non nulle',
        'Elle est triangulaire supérieure',
        'Son rang est égal à $n$',
      ],
      answer: 0,
      exp: 'C’est le critère exact de diagonalisation : somme des dimensions des espaces propres égale à $n$.',
    },
    {
      q: 'Pour une matrice orthogonale $Q$ ($Q^T Q = I$), que vaut $|\\det(Q)|$ ?',
      choices: ['$0$', '$1$', '$n$', '$\\mathrm{Tr}(Q)$'],
      answer: 1,
      exp: '$\\det(Q^T Q) = (\\det Q)^2 = 1$, donc $\\det(Q) \\in \\{-1, 1\\}$.',
    },
    {
      q: 'Si $A$ est semblable à $B$ ($B = P^{-1} A P$), quel invariant est systématiquement conservé ?',
      choices: [
        'Les coefficients diagonaux individuels',
        'Le polynôme caractéristique, la trace et le déterminant',
        'La norme infinie ligne par ligne',
        'L’ensemble exact des vecteurs propres',
      ],
      answer: 1,
      exp: 'La similitude conserve le spectre, le polynôme caractéristique, la trace, le déterminant et le rang.',
    },
  ];

  return Array.from({ length: 50 }, (_, idx) => {
    const t = templates[idx % templates.length];
    return {
      id: `alg50-q${idx + 1}`,
      q: idx < 5 ? t.q : `[Lot ${Math.floor(idx / 15) + 1} · Q${idx + 1}] ${t.q}`,
      choices: t.choices,
      answer: t.answer,
      explanation: t.exp,
      page: 11,
      highlight:
        'Toute matrice réelle symétrique $A = A^T \\in \\mathcal{M}_n(\\mathbb{R})$ est orthogonalement diagonalisable.',
      fileId: 'f4',
    };
  });
}

export const INITIAL_PACKS: QcmPack[] = [
  {
    id: 'p-ml',
    title: 'Descente de gradient & Régularisation',
    subjectId: 'ml',
    source: 'generated',
    mastery: 78,
    fileId: 'f1',
    questions: [
      {
        id: 'ml-q1',
        q: 'Dans la règle $\\theta \\leftarrow \\theta - \\alpha \\nabla J(\\theta)$, que provoque un pas d’apprentissage $\\alpha$ trop élevé ?',
        choices: [
          'Des oscillations autour du minimum pouvant conduire à la divergence',
          'Une réduction automatique du nombre de paramètres du modèle',
          'Une garantie de convergence en une seule itération',
          'Une baisse mécanique de la variance sur le jeu de test',
        ],
        answer: 0,
        explanation:
          'Un taux d’apprentissage trop élevé fait dépasser le minimum à chaque pas, générant oscillations puis divergence.',
        page: 14,
        highlight:
          'Si le pas d’apprentissage $\\alpha$ (learning rate) est trop grand, les itérations oscillent autour du minimum et peuvent diverger.',
        fileId: 'f1',
        microPrompts: {
          example:
            'Sur $J(\\theta) = \\theta^2$, $\\nabla J(\\theta) = 2\\theta$. Avec $\\alpha = 1{,}2$ et $\\theta_0 = 1$, on obtient $\\theta_1 = -1{,}4$, $\\theta_2 = 1{,}96$ : l’amplitude explose.',
          whyWrong:
            'Le pas $\\alpha$ ne change pas l’architecture du modèle (2), ne garantit pas une convergence en 1 étape sauf cas quadratique calibré (3) et ne réduit pas la variance (4).',
          similar:
            'Question similaire : Pour une fonction $L$-lisse et convexe, quelle borne sur $\\alpha$ garantit une décroissance monotone de $J(\\theta_t)$ ? (Réponse : $0 < \\alpha \\le 1/L$.)',
        },
      },
      {
        id: 'ml-q2',
        q: 'Quelle différence distingue la régularisation L2 (Ridge) de la régularisation L1 (Lasso) ?',
        choices: [
          'L2 réduit les poids de façon lisse sans les annuler exactement, tandis que L1 induit de la parcimonie',
          'L2 met systématiquement 50 % des poids à zéro',
          'L1 ne s’applique qu’aux réseaux de neurones convolutifs',
          'L2 empêche d’inverser la matrice $X^T X + \\lambda I$',
        ],
        answer: 0,
        explanation:
          'La pénalité quadratique L2 rétrécit les coefficients continûment et stabilise $(X^T X + \\lambda I)$, alors que la norme L1 annule exactement certains poids.',
        page: 6,
        highlight:
          'La régularisation L2 (Ridge) ajoute $\\lambda \\|\\theta\\|_2^2$, ce qui réduit la norme des poids de façon lisse sans les annuler exactement, contrairement à la régularisation L1 (Lasso) qui induit une parcimonie stricte.',
        fileId: 'f1',
        flaggedForReview: true,
        microPrompts: {
          example:
            'En géométrie, la boule L1 (losange) a des sommets sur les axes : les courbes de niveau y touchent un axe ($\\theta_j = 0$). La boule L2 (cercle) est lisse partout.',
          whyWrong:
            'L2 n’annule pas 50 % des poids (2), L1 fonctionne très bien en régression linéaire (3) et L2 rend justement $X^T X + \\lambda I$ définie positive donc inversible (4).',
          similar:
            'Question similaire : Pourquoi ElasticNet combine-t-il L1 et L2 lorsque des variables fortement corrélées sont présentes ?',
        },
      },
    ],
  },
  {
    id: 'p-emb',
    title: 'Timers STM32, PWM & Interruptions',
    subjectId: 'emb',
    source: 'imported',
    mastery: 75,
    fileId: 'f3',
    questions: [
      {
        id: 'emb-q1',
        q: 'Quelle formule donne la fréquence d’un signal PWM généré par un timer STM32 ?',
        choices: [
          '$f_{PWM} = \\frac{f_{CLK}}{(PSC + 1)(ARR + 1)}$',
          '$f_{PWM} = f_{CLK} \\times PSC \\times ARR$',
          '$f_{PWM} = \\frac{CCR}{PSC + 1}$',
          '$f_{PWM} = \\frac{ARR + 1}{f_{CLK}}$',
        ],
        answer: 0,
        explanation:
          'Le prédiviseur divise l’horloge par $(PSC + 1)$, puis le compteur compte $(ARR + 1)$ coups par période PWM.',
        page: 19,
        highlight:
          'La fréquence de sortie vaut $f_{PWM} = \\frac{f_{CLK}}{(PSC + 1)(ARR + 1)}$ et le rapport cyclique est fixé par le rapport $\\frac{CCR}{ARR + 1}$.',
        fileId: 'f3',
        flaggedForReview: true,
      },
    ],
  },
  {
    id: 'p-alg-50',
    title: 'Annales complètes — Algèbre linéaire S3',
    subjectId: 'alg',
    source: 'merged',
    mastery: 92,
    fileId: 'f4',
    sharedToTd: true,
    questions: buildAlg50Questions(),
  },
];

export const INITIAL_EXAMS: ExamItem[] = [
  { id: 'ex1', subjectId: 'alg', title: 'Partiel Algèbre', daysLeft: 6, room: 'E401' },
  { id: 'ex2', subjectId: 'ml', title: 'Contrôle ML', daysLeft: 11, room: 'Amphi B' },
];

export const INITIAL_SCHEDULE: ScheduleEvent[] = [
  { id: 'ev1', subjectId: 'ml', title: 'CM Descente de gradient', day: 0, start: 9, end: 11, room: 'Amphi A', teacher: 'Dr. Haddad', status: 'normal' },
  { id: 'ev2', subjectId: 'alg', title: 'TD Diagonalisation', day: 1, start: 10, end: 12, room: 'E204', teacher: 'M. Lemaire', status: 'normal' },
  { id: 'ev3', subjectId: 'law', title: 'CM Droit du numérique', day: 2, start: 14, end: 16, room: 'Amphi C', teacher: 'Me. Laurent', status: 'cancelled', statusNote: 'Annulé · rattrapage à venir', mailId: 'm2' },
  { id: 'ev4', subjectId: 'alg', title: 'Séance révisions Partiel', day: 3, start: 14, end: 16, room: 'E401', teacher: 'M. Vidal', status: 'replaced', statusNote: 'Remplacé par séance révisions · M. Vidal', mailId: 'm3' },
  { id: 'ev5', subjectId: 'web', title: 'Projet API & Revue', day: 4, start: 13.5, end: 15.5, room: 'E218', teacher: 'Mme Rossi', status: 'normal' },
  { id: 'ev6', subjectId: 'emb', title: 'TP Bus SPI / STM32', day: 4, start: 15.75, end: 17.75, room: 'Labo 02', teacher: 'M. Garnier', status: 'moved', statusNote: 'Déplacé 09h00 → 15h45 · Labo 02', mailId: 'm1' },
];

export const INITIAL_HOMEWORKS: HomeworkItem[] = [
  { id: 'hw1', subjectId: 'emb', title: 'Compte-rendu PWM & capture oscilloscope', dueLabel: 'En retard (1 j)', urgency: 'late', done: false },
  { id: 'hw2', subjectId: 'ml', title: 'Rendre le notebook TP04 (validation croisée)', dueLabel: 'Demain · 23h59', urgency: 'soon', done: false },
  { id: 'hw3', subjectId: 'web', title: 'Pull request endpoints d’authentification', dueLabel: 'Mar. 22 déc.', urgency: 'upcoming', done: false },
  { id: 'hw4', subjectId: 'alg', title: 'Exercices 3.4 à 3.8 (diagonalisation)', dueLabel: 'Mar. 29 déc.', urgency: 'upcoming', done: false },
  { id: 'hw5', subjectId: 'com', title: 'Slides architecture review (3 min)', dueLabel: '15 déc.', urgency: 'done', done: true },
];

export const INITIAL_GRADES: GradeSubject[] = [
  { subjectId: 'ml', coef: 5, items: [{ id: 'g1', label: 'TP01–TP03', value: 16.5, weight: 0.4 }, { id: 'g2', label: 'Contrôle continu 1', value: 15.2, weight: 0.6 }] },
  { subjectId: 'emb', coef: 5, items: [{ id: 'g3', label: 'TP STM32 GPIO/Timers', value: 15.8, weight: 0.5 }, { id: 'g4', label: 'QCM Bus & Interruptions', value: 14.4, weight: 0.5 }] },
  { subjectId: 'alg', coef: 4, items: [{ id: 'g5', label: 'Interrogation 1', value: 13.5, weight: 0.4 }, { id: 'g6', label: 'Devoir maison', value: 16.0, weight: 0.6 }] },
  { subjectId: 'web', coef: 4, items: [{ id: 'g7', label: 'Sprint 1 API REST', value: 17.0, weight: 1.0 }] },
  { subjectId: 'law', coef: 3, items: [{ id: 'g8', label: 'Étude de cas RGPD', value: 14.0, weight: 1.0 }] },
  { subjectId: 'com', coef: 3, items: [{ id: 'g9', label: 'Oral technique', value: 14.5, weight: 1.0 }] },
];

export const INITIAL_MAILS: MailItem[] = [
  {
    id: 'm1',
    sender: 'M. Garnier (Enseignant)',
    subject: '[URGENT] TP STM32 & Timers déplacé — nouvelle salle Labo 02',
    snippet: 'Bonjour au TD 04, la séance de vendredi matin 09h00 est déplacée à 15h45 en Labo 02…',
    body: 'Bonjour au TD 04,\n\nEn raison d’une maintenance sur les oscilloscopes du Labo 04, notre séance « TP Bus SPI / STM32 » initialement prévue vendredi 09h00–11h00 est déplacée au vendredi 15h45–17h45 en Labo Élec 02.\n\nPensez à apporter votre carte Nucleo.\n\nCordialement,\nM. Garnier',
    source: 'Outlook',
    priority: 'P1',
    at: '18:15',
    read: false,
    subjectId: 'emb',
    scheduleImpact: { eventId: 'ev6', badge: 'Déplacé · 15h45–17h45 · Labo 02', summary: 'Répercuté dans l’Emploi du temps' },
  },
  {
    id: 'm2',
    sender: 'Scolarité ECE Paris',
    subject: 'Annulation du CM Droit du numérique (Me. Laurent)',
    snippet: 'Le cours de Droit du numérique de mercredi 14h–16h en Amphi C est annulé…',
    body: 'Bonjour,\n\nLe cours magistral de Droit du numérique prévu mercredi 14h00–16h00 en Amphi C est annulé. Une date de rattrapage sera communiquée prochainement sur Boostcamp.\n\nLa Scolarité.',
    source: 'Outlook',
    priority: 'P1',
    at: '16:04',
    read: false,
    subjectId: 'law',
    scheduleImpact: { eventId: 'ev3', badge: 'Annulé · rattrapage à venir', summary: 'Séance barrée dans l’Emploi du temps' },
  },
  {
    id: 'm3',
    sender: 'M. Lemaire · Annonce Boostcamp',
    subject: 'Partiel Algèbre linéaire : programme exact & salle E401',
    snippet: 'Le partiel portera sur les chapitres 1 à 3 (diagonalisation incluse). Jeudi : séance de révisions…',
    body: 'Bonjour à toutes et tous,\n\nLe partiel d’Algèbre linéaire avancée aura lieu en salle E401 (sans calculatrice). Il couvre les chapitres 1 à 3, théorème spectral inclus.\n\nLa séance de jeudi 14h–16h est remplacée par une séance de révisions assurée par M. Vidal.',
    source: 'Boostcamp',
    priority: 'P1',
    at: 'Hier · 19:20',
    read: false,
    subjectId: 'alg',
    scheduleImpact: { eventId: 'ev4', badge: 'Remplacé par séance révisions · M. Vidal', summary: 'Créneau mis à jour jeudi 14h–16h' },
  },
  {
    id: 'm4',
    sender: 'Dr. Haddad · Annonce Boostcamp',
    subject: 'CM05 Rétropropagation en ligne + rappel rendu TP04',
    snippet: 'Les slides sont disponibles. Le dépôt du notebook TP04 ferme demain à 23h59.',
    body: 'Bonjour,\n\nLes supports du CM05 sont disponibles dans l’espace Boostcamp. N’oubliez pas le rendu du notebook TP04 demain avant 23h59.',
    source: 'Boostcamp',
    priority: 'P2',
    at: 'Hier · 14:10',
    read: true,
    subjectId: 'ml',
  },
  {
    id: 'm5',
    sender: 'Vie Associative & Campus',
    subject: 'Inscriptions événements associatifs — Portail Glyps',
    snippet: 'Retrouvez les cotisations et événements des associations sur ece.glyps.fr…',
    body: 'Retrouvez l’ensemble des associations étudiantes ECE et vos adhésions sur https://ece.glyps.fr/portal/home.',
    source: 'Outlook',
    priority: 'P3',
    at: '14 déc.',
    read: true,
  },
];

export const INITIAL_TD_CHANNELS: TdChannel[] = [
  {
    id: 'td-gen',
    name: '#général',
    unread: 2,
    messages: [
      { id: 'tm1', author: 'Ines Kaci', at: '17:40', text: 'Est-ce que quelqu’un a bien noté le changement de salle pour le TP STM32 demain ? Labo 02 à 15h45.' },
      { id: 'tm2', author: 'Lucas Bernard', at: '17:44', text: 'Oui, confirmé dans la boîte mail et déjà mis à jour dans l’emploi du temps !' },
    ],
  },
  {
    id: 'td-alg',
    name: '#algèbre-linéaire',
    unread: 0,
    messages: [
      {
        id: 'tm3',
        author: 'Camille Durand',
        at: 'Hier · 21:05',
        text: 'J’ai fusionné nos 4 lots sur les chapitres 1 à 3 en un pack complet de 50 questions pour le partiel.',
        sharedPackId: 'p-alg-50',
      },
    ],
  },
  {
    id: 'td-ml',
    name: '#apprentissage-auto',
    unread: 0,
    messages: [
      { id: 'tm4', author: 'Sarah Morel', at: '15 déc.', text: 'Pensez à ne pas fit le StandardScaler avant le split k-fold sur le TP04.' },
    ],
  },
];

export const INITIAL_PROJECTS: ProjectItem[] = [
  {
    id: 'pr1',
    name: 'API REST Authentification & Campus',
    subjectId: 'web',
    inviteCode: 'ECE-WEB-4821',
    members: ['@cam_dev', '@ines_k', '@lulu_b'],
    tasks: [
      { id: 'pt1', title: 'Schéma Zod + validation JWT refresh', assignee: '@cam_dev', done: true },
      { id: 'pt2', title: 'Endpoints CRUD devoirs & tests Vitest', assignee: '@ines_k', done: false },
      { id: 'pt3', title: 'Documentation OpenAPI pour la soutenance', assignee: '@lulu_b', done: false },
    ],
    messages: [
      { id: 'pm1', author: '@ines_k', at: '16:20', text: 'J’ai poussé la branche auth-v2, dispo pour une revue rapide avant demain ?' },
      { id: 'pm2', author: '@cam_dev', at: '16:24', text: 'Je regarde ça juste après le TP STM32.' },
    ],
  },
];

export const INITIAL_REPORTS: ReportedItem[] = [
  {
    id: 'rep1',
    kind: 'message',
    authorName: 'Hugo Vallet',
    authorEmail: 'hugo.vallet@edu.ece.fr',
    context: '#général · TD 04 · 18:09',
    excerpt: '« Spam lien externe hors-sujet posté 4 fois. »',
    strikes: 1,
  },
  {
    id: 'rep2',
    kind: 'qcm',
    authorName: 'Bibliothèque promo (brouillon)',
    authorEmail: 'qcm@betterboostcamp.local',
    context: 'Algèbre linéaire · Q14 signalée 3 fois',
    excerpt: '« Signe inversé sur le déterminant de la matrice 2×2 dans la correction. »',
    strikes: 0,
  },
];

export const INITIAL_TD_REQUESTS: TdChangeRequest[] = [
  {
    id: 'tdr1',
    studentName: 'Manon Lefevre',
    studentEmail: 'manon.lefevre@edu.ece.fr',
    fromTd: 'TD 04',
    toTd: 'TD 07',
    reason: 'Changement officiel validé par la scolarité S3.',
    status: 'pending',
  },
];

export const INITIAL_PARSER_HEALTH: ParserHealthItem[] = [
  { id: 'ph-bc', name: 'Boostcamp (cours & profil TD)', rate: 99.4, status: 'ok', detail: 'Sélecteurs #region-main & /user/profile.php valides' },
  { id: 'ph-pr', name: 'Planning Omnes (iCal EDT)', rate: 100, status: 'ok', detail: 'Flux planning-paris.omneseducation.com synchronisé' },
  { id: 'ph-ol', name: 'Outlook / Microsoft Graph', rate: 96.2, status: 'ok', detail: 'Test consentement Entra ID en attente DSI' },
  { id: 'ph-gl', name: 'Glyps (cotisations & badges Assos)', rate: 0, status: 'offline', detail: 'Connecteur non activé — en attente repérage DOM' },
];

export const INITIAL_ANNOUNCEMENT: GlobalAnnouncement = {
  active: false,
  level: 'brand',
  text: 'Version Web Démo v6.0 active — vos modifications sont enregistrées localement dans votre navigateur.',
  updatedBy: 'ines.kaci@edu.ece.fr',
};

export const INITIAL_FLAGS: FeatureFlags = {
  assosGlyps: false,
  canalTd: false,
  promoLibrary: false,
  maintenanceMode: false,
  geminiMultimodal: true,
};

export const INITIAL_MANAGED_USERS: ManagedUser[] = [
  { id: 'u1', name: 'Camille Durand', email: 'camille.durand@edu.ece.fr', tdGroup: 'TD 04', role: 'dev' },
  { id: 'u2', name: 'Ines Kaci', email: 'ines.kaci@edu.ece.fr', tdGroup: 'TD 04', role: 'admin' },
  { id: 'u3', name: 'Lucas Bernard', email: 'lucas.bernard@edu.ece.fr', tdGroup: 'TD 04', role: 'student' },
  { id: 'u4', name: 'Sarah Morel', email: 'sarah.morel@edu.ece.fr', tdGroup: 'TD 04', role: 'student' },
];

export const INITIAL_AUDIT_LOG: AuditLogEntry[] = [
  { id: 'au1', at: '14:10', actor: 'camille.durand@edu.ece.fr', action: 'Promotion admin → ines.kaci@edu.ece.fr' },
  { id: 'au2', at: 'Hier', actor: 'ines.kaci@edu.ece.fr', action: 'Mute 24 h (récidive #1) → hugo.vallet@edu.ece.fr' },
];

export const INITIAL_API_SETTINGS: ApiSettings = {
  primaryProvider: 'gemini',
  primaryKey: '',
  backupProvider: 'groq',
  backupKey: '',
  customModel: 'gemini-2.5-flash',
  ollamaUrl: 'http://localhost:11434',
};

export const INITIAL_STORAGE_SETTINGS: MobileStorageSettings = {
  mobileShareEnabled: false,
  oneDriveScope: 'all',
  oneDriveSubjectIds: ['ml', 'emb', 'alg'],
  pwaAutoCache: true,
  pwaCachedFileIds: ['f1', 'f4'],
  qrReceivedFileIds: [],
  lastOneDriveSync: null,
};

export const INITIAL_REMOTE_SELECTORS = JSON.stringify(
  {
    version: '2026.12.20',
    boostcamp: {
      courseList: '#region-main .course-listitem',
      profileTd: '.profile_tree dd, #region-main .group-badge',
      pdfLinks: '#region-main a[href*="mod/resource/view.php"]',
    },
    glyps: {
      portalUrl: 'https://ece.glyps.fr/portal/home',
      paidMemberships: 'PENDING_DOM_INSPECTION',
    },
  },
  null,
  2
);

export async function buildInitialSupportSignatures(): Promise<SupportSignature[]> {
  const seedEntries = [
    { email: 'ines.kaci@edu.ece.fr', promo: 'Promo 2029', anonymous: false, ts: '2026-12-18T10:12:00.000Z' },
    { email: 'lucas.bernard@edu.ece.fr', promo: 'Promo 2029', anonymous: true, ts: '2026-12-18T14:27:00.000Z' },
    { email: 'sarah.morel@edu.ece.fr', promo: 'Promo 2030', anonymous: false, ts: '2026-12-19T09:05:00.000Z' },
    { email: 'thomas.renard@edu.ece.fr', promo: 'Promo 2031', anonymous: true, ts: '2026-12-19T18:42:00.000Z' },
    { email: 'claire.dupont@edu.ece.fr', promo: 'Promo 2028', anonymous: false, ts: '2026-12-20T11:19:00.000Z' },
  ];

  const list: SupportSignature[] = [];
  let prev = GENESIS_HASH;
  for (const entry of seedEntries) {
    const sig = await createChainedSignature({
      email: entry.email,
      promo: entry.promo,
      anonymous: entry.anonymous,
      prevHash: prev,
      timestamp: entry.ts,
    });
    list.push(sig);
    prev = sig.chainHash;
  }
  return list;
}
