import { create } from 'zustand';
import {
  buildInitialSupportSignatures,
  EMPTY_PROFILE,
  EMPTY_STORAGE_SETTINGS,
  INITIAL_ANNOUNCEMENT,
  INITIAL_API_SETTINGS,
  INITIAL_AUDIT_LOG,
  INITIAL_EXAMS,
  INITIAL_FILES,
  INITIAL_FLAGS,
  INITIAL_GRADES,
  INITIAL_HOMEWORKS,
  INITIAL_MAILS,
  INITIAL_MANAGED_USERS,
  INITIAL_PACKS,
  INITIAL_PARSER_HEALTH,
  INITIAL_PROJECTS,
  INITIAL_REMOTE_SELECTORS,
  INITIAL_REPORTS,
  INITIAL_SCHEDULE,
  INITIAL_STORAGE_SETTINGS,
  INITIAL_SUBJECTS,
  INITIAL_TD_CHANNELS,
  INITIAL_TD_REQUESTS,
} from '@/adapters/seedData';
import {
  clearWorkspaceSnapshot,
  deleteFileBlob,
  loadWorkspaceSnapshot,
  purgePreviousAcademicYearBlobs,
  saveFileBlob,
  saveWorkspaceSnapshot,
} from '@/adapters/db';
import { createChainedSignature, deriveNameFromEmail, GENESIS_HASH } from '@/lib/petition';
import { convertIcsToScheduleEvents, getCurrentAcademicYear, getCurrentSemesterTag, parseIcsText } from '@/lib/ics';
import { extractPdfPages } from '@/lib/pdfEngine';
import { cleanSubjectNameDeterministically, type AiRearrangePlan } from '@/lib/aiClient';
import type { BulletinDraftRow } from '@/lib/bulletin';
import type {
  AiRearrangeBackup,
  ApiSettings,
  AppView,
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
  ThemeMode,
  UserProfile,
  UserRole,
} from '@/lib/types';

export interface ActiveQcmSession {
  packId: string;
  mode: 'train' | 'flashcards' | 'exam';
  index: number;
  answers: Record<string, number>;
  showPdf: boolean;
  activePdfFileId: string;
  activePdfPage: number;
  pulseStamp: number;
  activeMicroPrompt: Record<string, 'example' | 'whyWrong' | 'similar' | null>;
  completed: boolean;
}

interface RealWorkspaceSlice {
  subjects: Subject[];
  files: CourseFile[];
  exams: ExamItem[];
  schedule: ScheduleEvent[];
  homeworks: HomeworkItem[];
  grades: GradeSubject[];
  mails: MailItem[];
  packs: QcmPack[];
  tdChannels: TdChannel[];
  projects: ProjectItem[];
  boostcampSynced: boolean;
}

interface PersistedData extends RealWorkspaceSlice {
  theme: ThemeMode;
  academicYear: string;
  profile: UserProfile;
  demoMode: boolean;
  realBackupBeforeDemo: RealWorkspaceSlice | null;
  aiRearrangeBackup: AiRearrangeBackup | null;
  supportSignatures: SupportSignature[];
  mySignatureReceipt: string | null;
  announcement: GlobalAnnouncement;
  flags: FeatureFlags;
  managedUsers: ManagedUser[];
  auditLog: AuditLogEntry[];
  reports: ReportedItem[];
  tdRequests: TdChangeRequest[];
  remoteSelectors: string;
  apiSettings: ApiSettings;
  storageSettings: MobileStorageSettings;
  mobilePreLoginSeen: boolean;
  lastSyncLabel: string;
}

const SUBJECT_PALETTE = ['#34d399', '#60a5fa', '#f59e0b', '#a78bfa', '#f472b6', '#38bdf8', '#fb7185', '#94a3b8'];

function formatBytesLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

function detectFileExt(fileName: string): CourseFile['ext'] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'PDF';
  if (lower.endsWith('.ipynb')) return 'IPYNB';
  if (lower.endsWith('.c') || lower.endsWith('.h') || lower.endsWith('.cpp')) return 'C';
  if (lower.endsWith('.py')) return 'PY';
  if (lower.endsWith('.zip') || lower.endsWith('.tar') || lower.endsWith('.gz')) return 'ZIP';
  if (lower.endsWith('.pptx') || lower.endsWith('.ppt')) return 'PPTX';
  if (lower.endsWith('.docx') || lower.endsWith('.doc')) return 'DOCX';
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return 'TXT';
  if (/\.(png|jpe?g|webp|gif|svg)$/.test(lower)) return 'IMG';
  return 'FILE';
}

const EMPTY_REAL_SLICE: RealWorkspaceSlice = {
  subjects: [],
  files: [],
  exams: [],
  schedule: [],
  homeworks: [],
  grades: [],
  mails: [],
  packs: [],
  tdChannels: [],
  projects: [],
  boostcampSynced: false,
};

interface AppStore extends PersistedData {
  hydrated: boolean;
  view: AppView;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  cmdOpen: boolean;
  supportModalOpen: boolean;
  onboardingOpen: boolean;
  syncing: boolean;
  syncProgress: number | null;
  syncStatusText: string;
  toast: string | null;
  selectedMailId: string;
  selectedCourseSubjectId: string;
  activePdfModal: { fileId: string; page: number } | null;
  activeQcm: ActiveQcmSession | null;
  simulatedRole: UserRole | null;
  simulatedOffline: boolean;
  devMobilePreview: boolean;
  parserHealth: ParserHealthItem[];

  hydrate: () => Promise<void>;
  setTheme: (t: ThemeMode) => void;
  toggleTheme: () => void;
  setView: (v: AppView) => void;
  toggleSidebar: () => void;
  setMobileMenuOpen: (open: boolean) => void;
  setCmdOpen: (open: boolean) => void;
  setSupportModalOpen: (open: boolean) => void;
  setOnboardingOpen: (open: boolean) => void;
  showToast: (msg: string) => void;
  triggerSync: () => void;
  runBoostcampSyncFromHome: () => void;
  openMail: (mailId: string) => void;
  jumpToCourseSubject: (subjectId: string) => void;
  openPdfReader: (fileId: string, page?: number) => void;
  closePdfReader: () => void;

  // Subjects & Files (Local PC CRUD + PDF engine)
  addSubject: (name: string, semesterTag?: 'S1' | 'S2' | 'toolbox', coef?: number) => string;
  updateSubject: (id: string, patch: Partial<Subject>) => void;
  deleteSubject: (id: string) => void;
  uploadCourseFiles: (fileList: FileList | File[], subjectId?: string, folder?: string) => Promise<number>;
  deleteCourseFile: (fileId: string) => Promise<void>;
  updateFileLastPage: (fileId: string, page: number) => void;

  // Schedule & Exams
  importIcsSchedule: (icsText: string) => { count: number; warnings: number };
  clearSchedule: () => void;
  addExam: (title: string, subjectId: string, daysLeft: number, room?: string) => void;
  deleteExam: (examId: string) => void;

  // Homework
  toggleHomework: (id: string) => void;
  addHomework: (title: string, subjectId: string, dueLabel: string) => void;
  deleteHomework: (id: string) => void;

  // Profile & Auth
  updateProfile: (patch: Partial<UserProfile>) => void;
  completeOnboarding: (email: string, pseudo: string, authMethod: UserProfile['authMethod'], tdGroup?: string) => void;
  unlockLocalDevRole: () => void;

  // API & AI Workspace Rearrangement
  updateApiSettings: (patch: Partial<ApiSettings>) => void;
  applyAiRearrangement: (plan: AiRearrangePlan) => void;
  cancelAiRearrangementIrreversible: () => void;

  // Mail & Grades
  setMailPriority: (mailId: string, p: MailItem['priority']) => void;
  toggleMailRead: (mailId: string) => void;
  addGradeItem: (subjectId: string, label: string, value: number, weight: number) => void;
  deleteGradeItem: (subjectId: string, itemId: string) => void;
  importBulletinRows: (rows: BulletinDraftRow[]) => void;

  // Collab (Demo / Future v6.1)
  sendTdMessage: (channelId: string, text: string, sharedPackId?: string) => void;
  toggleProjectTask: (projectId: string, taskId: string) => void;
  addProjectTask: (projectId: string, title: string) => void;
  sendProjectMessage: (projectId: string, text: string) => void;

  // QCM
  startQcmSession: (packId: string, mode: ActiveQcmSession['mode']) => void;
  startQcmForSubject: (subjectId: string) => void;
  exitQcmSession: () => void;
  answerQcm: (questionId: string, choiceIdx: number) => void;
  nextQcmQuestion: () => void;
  prevQcmQuestion: () => void;
  toggleQcmPdf: () => void;
  pulseQcmCitation: (fileId: string, page: number) => void;
  setQcmMicroPrompt: (questionId: string, kind: 'example' | 'whyWrong' | 'similar' | null) => void;
  cacheQuestionMicroPrompt: (packId: string, questionId: string, kind: 'example' | 'whyWrong' | 'similar', text: string) => void;
  toggleQuestionReview: (packId: string, questionId: string) => void;
  reportQcmQuestion: (packId: string, questionId: string) => void;
  addQcmPack: (pack: QcmPack) => void;
  deleteQcmPack: (packId: string) => void;
  mergePacks: (packIds: string[], title: string) => void;
  sharePackToTd: (packId: string) => void;

  // Support Petition
  signSupportPetition: (anonymous: boolean) => Promise<void>;
  revokeSupportSignature: () => void;

  // Admin & Dev (Console Dev only)
  setDemoMode: (enabled: boolean) => void;
  setSimulatedRole: (role: UserRole | null) => void;
  setSimulatedOffline: (offline: boolean) => void;
  setDevMobilePreview: (enabled: boolean) => void;
  setMobilePreLoginSeen: (seen: boolean) => void;
  updateStorageSettings: (patch: Partial<MobileStorageSettings>) => void;
  toggleOneDriveSubject: (subjectId: string) => void;
  triggerOneDriveSync: () => void;
  togglePwaFileCache: (fileId: string) => void;
  clearPwaCache: () => void;
  receiveQrTransfer: (fileIds: string[], senderLabel: string) => void;
  updateAnnouncement: (patch: Partial<GlobalAnnouncement>) => void;
  toggleFeatureFlag: (flag: keyof FeatureFlags) => void;
  resolveReport: (id: string, actionLabel: string) => void;
  handleTdRequest: (id: string, approved: boolean) => void;
  changeUserRole: (userId: string, role: UserRole) => void;
  saveRemoteSelectors: (jsonText: string) => void;
  resetAllLocalData: () => Promise<void>;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

function persist(state: AppStore) {
  const snapshot: PersistedData = {
    theme: state.theme,
    academicYear: state.academicYear,
    profile: state.profile,
    demoMode: state.demoMode,
    realBackupBeforeDemo: state.realBackupBeforeDemo,
    aiRearrangeBackup: state.aiRearrangeBackup,
    subjects: state.subjects,
    files: state.files,
    exams: state.exams,
    schedule: state.schedule,
    homeworks: state.homeworks,
    grades: state.grades,
    mails: state.mails,
    packs: state.packs,
    tdChannels: state.tdChannels,
    projects: state.projects,
    boostcampSynced: state.boostcampSynced,
    supportSignatures: state.supportSignatures,
    mySignatureReceipt: state.mySignatureReceipt,
    announcement: state.announcement,
    flags: state.flags,
    managedUsers: state.managedUsers,
    auditLog: state.auditLog,
    reports: state.reports,
    tdRequests: state.tdRequests,
    remoteSelectors: state.remoteSelectors,
    apiSettings: state.apiSettings,
    storageSettings: state.storageSettings,
    mobilePreLoginSeen: state.mobilePreLoginSeen,
    lastSyncLabel: state.lastSyncLabel,
  };
  void saveWorkspaceSnapshot(snapshot);
}

export const useAppStore = create<AppStore>((set, get) => ({
  hydrated: false,
  theme: 'dark',
  academicYear: getCurrentAcademicYear(),
  view: 'home',
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  cmdOpen: false,
  supportModalOpen: false,
  onboardingOpen: false,
  syncing: false,
  syncProgress: null,
  syncStatusText: '',
  lastSyncLabel: 'Jamais synchronisé',
  toast: null,
  selectedMailId: '',
  selectedCourseSubjectId: 'all',
  activePdfModal: null,
  activeQcm: null,
  simulatedRole: null,
  simulatedOffline: false,
  devMobilePreview: false,

  // ZERO FAKE DATA BY DEFAULT for real users
  profile: EMPTY_PROFILE,
  demoMode: false,
  realBackupBeforeDemo: null,
  aiRearrangeBackup: null,
  ...EMPTY_REAL_SLICE,
  supportSignatures: [],
  mySignatureReceipt: null,
  announcement: INITIAL_ANNOUNCEMENT,
  flags: INITIAL_FLAGS,
  managedUsers: [],
  auditLog: [],
  reports: [],
  tdRequests: [],
  parserHealth: INITIAL_PARSER_HEALTH,
  remoteSelectors: INITIAL_REMOTE_SELECTORS,
  apiSettings: INITIAL_API_SETTINGS,
  storageSettings: EMPTY_STORAGE_SETTINGS,
  mobilePreLoginSeen: false,

  hydrate: async () => {
    const currentYear = getCurrentAcademicYear();
    const saved = await loadWorkspaceSnapshot<Partial<PersistedData>>();
    const theme = saved?.theme ?? 'dark';
    document.documentElement.dataset.theme = theme;

    // Automatic annual purge of previous academic year binary blobs + files
    const purgedCount = await purgePreviousAcademicYearBlobs(currentYear);
    let savedFiles = saved?.files ?? [];
    if (saved?.academicYear && saved.academicYear !== currentYear && !saved.demoMode) {
      savedFiles = savedFiles.filter((f) => !f.academicYear || f.academicYear === currentYear);
    }

    // Check URL flag ?dev=1 for local dev access before Supabase Lot 2
    const hashQuery = typeof window !== 'undefined' ? window.location.hash : '';
    const wantsDev = hashQuery.includes('dev=1') || (typeof window !== 'undefined' && window.location.search.includes('dev=1'));

    const loadedProfile: UserProfile = saved?.profile
      ? { ...EMPTY_PROFILE, ...saved.profile }
      : { ...EMPTY_PROFILE };

    if (wantsDev && loadedProfile.role !== 'dev') {
      loadedProfile.role = 'dev';
    }

    const shouldOpenOnboarding = !loadedProfile.onboardingDone && !saved?.demoMode;

    set((prev) => ({
      ...prev,
      ...saved,
      theme,
      academicYear: currentYear,
      profile: loadedProfile,
      files: savedFiles,
      onboardingOpen: shouldOpenOnboarding,
      selectedMailId: saved?.mails?.[0]?.id ?? '',
      hydrated: true,
    }));

    if (purgedCount > 0) {
      get().showToast(`Nouvelle année ${currentYear} : ${purgedCount} ancien(s) fichier(s) purgé(s)`);
    }
  },

  setTheme: (theme) => {
    document.documentElement.dataset.theme = theme;
    set({ theme });
    persist(get());
  },

  toggleTheme: () => {
    const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },

  setView: (view) => {
    set({ view, mobileMenuOpen: false, activeQcm: view === 'qcm' ? get().activeQcm : null });
  },

  toggleSidebar: () => {
    set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed }));
  },

  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
  setCmdOpen: (cmdOpen) => set({ cmdOpen }),
  setSupportModalOpen: (supportModalOpen) => set({ supportModalOpen }),
  setOnboardingOpen: (onboardingOpen) => set({ onboardingOpen }),

  showToast: (msg) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = setTimeout(() => set({ toast: null }), 3000);
  },

  triggerSync: () => {
    get().runBoostcampSyncFromHome();
  },

  runBoostcampSyncFromHome: () => {
    if (get().simulatedOffline) {
      get().showToast('Mode hors ligne actif — lecture depuis le cache local');
      return;
    }
    if (get().syncing) return;

    set({
      syncing: true,
      syncProgress: 12,
      syncStatusText: 'Vérification du pont Extension Chrome BetterBoostcamp…',
    });

    const isExtensionEnv = typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:';

    setTimeout(() => {
      set({
        syncProgress: 52,
        syncStatusText: isExtensionEnv
          ? 'Lecture de la session Omnes Education / Boostcamp…'
          : 'Recherche de l’extension PC BetterBoostcamp sur cet ordinateur…',
      });

      setTimeout(() => {
        const hasCourses = get().files.length > 0 || get().subjects.length > 0;
        const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

        if (get().demoMode || hasCourses) {
          set({
            syncing: false,
            syncProgress: 100,
            boostcampSynced: true,
            syncStatusText: `Synchronisé (${get().subjects.length} matière(s), ${get().files.length} support(s))`,
            lastSyncLabel: `Aujourd’hui · ${nowTime}`,
          });
          persist(get());
          get().showToast('Synchronisation Boostcamp à jour');
          setTimeout(() => set({ syncProgress: null }), 1200);
        } else {
          set({
            syncing: false,
            syncProgress: null,
            syncStatusText:
              'Extension Chrome PC non détectée (pont Boostcamp livré en Lot 3) — tu peux déjà importer tes PDF et ton EDT (.ics) localement.',
          });
          get().showToast('Pont Extension Boostcamp requis sur PC (ou importe tes PDF localement)');
        }
      }, 650);
    }, 550);
  },

  openMail: (mailId) => {
    set((s) => ({
      view: 'mail',
      selectedMailId: mailId,
      mails: s.mails.map((m) => (m.id === mailId ? { ...m, read: true } : m)),
    }));
    persist(get());
  },

  jumpToCourseSubject: (subjectId) => {
    set({ view: 'courses', selectedCourseSubjectId: subjectId });
  },

  openPdfReader: (fileId, page = 1) => {
    const f = get().files.find((x) => x.id === fileId);
    const targetPage = f?.contentPages.some((p) => p.page === page)
      ? page
      : (f?.contentPages[0]?.page ?? Math.max(1, page));
    set({ activePdfModal: { fileId, page: targetPage } });
  },

  closePdfReader: () => set({ activePdfModal: null }),

  // ---------------- SUBJECTS & FILES (LOCAL CRUD + PDF ENGINE) ----------------
  addSubject: (name, semesterTag = getCurrentSemesterTag(), coef = 3) => {
    const clean = cleanSubjectNameDeterministically(name);
    const id = `subj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const dot = SUBJECT_PALETTE[get().subjects.length % SUBJECT_PALETTE.length];
    const shortName = clean.split(' ').slice(0, 2).join(' ').slice(0, 18);
    const subject: Subject = {
      id,
      name: clean,
      shortName,
      dot,
      space: semesterTag === 'toolbox' ? 'toolbox' : 'courses',
      semesterTag,
      academicYear: get().academicYear,
      coef: Math.max(1, Math.round(coef)),
    };
    set((s) => ({
      subjects: [...s.subjects, subject],
      grades: [...s.grades, { subjectId: id, coef: subject.coef, items: [] }],
      boostcampSynced: true,
    }));
    persist(get());
    get().showToast(`Matière « ${clean} » ajoutée`);
    return id;
  },

  updateSubject: (id, patch) => {
    set((s) => ({
      subjects: s.subjects.map((sub) => (sub.id === id ? { ...sub, ...patch } : sub)),
      grades:
        patch.coef !== undefined
          ? s.grades.map((g) => (g.subjectId === id ? { ...g, coef: Math.max(1, Math.round(patch.coef!)) } : g))
          : s.grades,
    }));
    persist(get());
  },

  deleteSubject: (id) => {
    const toDeleteFiles = get().files.filter((f) => f.subjectId === id);
    toDeleteFiles.forEach((f) => {
      void deleteFileBlob(f.id);
    });
    set((s) => ({
      subjects: s.subjects.filter((sub) => sub.id !== id),
      files: s.files.filter((f) => f.subjectId !== id),
      grades: s.grades.filter((g) => g.subjectId !== id),
      homeworks: s.homeworks.filter((h) => h.subjectId !== id),
      exams: s.exams.filter((e) => e.subjectId !== id),
      selectedCourseSubjectId: s.selectedCourseSubjectId === id ? 'all' : s.selectedCourseSubjectId,
    }));
    persist(get());
    get().showToast('Matière supprimée');
  },

  uploadCourseFiles: async (fileList, subjectId, folder = 'Cours / CM') => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return 0;

    let targetSubjectId = subjectId;
    if (!targetSubjectId || !get().subjects.some((s) => s.id === targetSubjectId)) {
      targetSubjectId = get().subjects[0]?.id ?? get().addSubject('Mes supports importés', getCurrentSemesterTag(), 3);
    }

    const currentYear = get().academicYear;
    const created: CourseFile[] = [];

    for (const file of arr) {
      const id = `f-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const ext = detectFileExt(file.name);
      let pages = 1;
      let contentPages: CourseFile['contentPages'] = [];

      if (ext === 'PDF') {
        try {
          const extracted = await extractPdfPages(file);
          pages = extracted.pageCount;
          contentPages = extracted.pages;
        } catch {
          pages = 1;
          contentPages = [
            {
              page: 1,
              heading: file.name,
              paragraphs: ['PDF binaire stocké localement (extraction texte indisponible — scan ou protégé).'],
            },
          ];
        }
      } else if (ext === 'TXT' || ext === 'C' || ext === 'PY') {
        try {
          const rawText = (await file.text()).slice(0, 20_000);
          contentPages = [
            {
              page: 1,
              heading: file.name,
              paragraphs: rawText.split(/\n{2,}/).slice(0, 25),
            },
          ];
        } catch {
          contentPages = [];
        }
      }

      await saveFileBlob({
        fileId: id,
        mimeType: file.type || 'application/octet-stream',
        fileName: file.name,
        blob: file,
        academicYear: currentYear,
      });

      created.push({
        id,
        subjectId: targetSubjectId,
        title: file.name,
        ext,
        mimeType: file.type || 'application/octet-stream',
        sizeLabel: formatBytesLabel(file.size),
        pages,
        lastPage: 1,
        offline: true,
        hasBinaryBlob: true,
        academicYear: currentYear,
        isNew: true,
        folder,
        contentPages,
      });
    }

    set((s) => ({
      files: [...created, ...s.files],
      boostcampSynced: true,
    }));
    persist(get());
    get().showToast(`${created.length} fichier(s) enregistré(s) localement dans IndexedDB`);
    return created.length;
  },

  deleteCourseFile: async (fileId) => {
    await deleteFileBlob(fileId);
    set((s) => ({
      files: s.files.filter((f) => f.id !== fileId),
      activePdfModal: s.activePdfModal?.fileId === fileId ? null : s.activePdfModal,
    }));
    persist(get());
    get().showToast('Support supprimé');
  },

  updateFileLastPage: (fileId, page) => {
    set((s) => ({
      files: s.files.map((f) => (f.id === fileId ? { ...f, lastPage: page } : f)),
    }));
    persist(get());
  },

  // ---------------- SCHEDULE & EXAMS ----------------
  importIcsSchedule: (icsText) => {
    const parsed = parseIcsText(icsText);
    const events = convertIcsToScheduleEvents(parsed.events, get().subjects);
    set({ schedule: events });
    persist(get());
    get().showToast(`${events.length} séance(s) importée(s) depuis Pronote (.ics)`);
    return { count: events.length, warnings: parsed.warnings };
  },

  clearSchedule: () => {
    set({ schedule: [] });
    persist(get());
    get().showToast('Emploi du temps vidé');
  },

  addExam: (title, subjectId, daysLeft, room = 'À confirmer') => {
    const clean = title.trim();
    if (!clean) return;
    const item: ExamItem = {
      id: `ex-${Date.now()}`,
      subjectId,
      title: clean,
      daysLeft: Math.max(0, Math.round(daysLeft)),
      room: room.trim() || 'À confirmer',
    };
    set((s) => ({
      exams: [...s.exams, item].sort((a, b) => a.daysLeft - b.daysLeft),
    }));
    persist(get());
    get().showToast(`Examen « ${clean} » ajouté (J-${item.daysLeft})`);
  },

  deleteExam: (examId) => {
    set((s) => ({ exams: s.exams.filter((e) => e.id !== examId) }));
    persist(get());
  },

  // ---------------- HOMEWORKS ----------------
  toggleHomework: (id) => {
    set((s) => ({
      homeworks: s.homeworks.map((h) =>
        h.id === id ? { ...h, done: !h.done, urgency: !h.done ? 'done' : 'upcoming' } : h
      ),
    }));
    persist(get());
  },

  addHomework: (title, subjectId, dueLabel) => {
    const clean = title.trim();
    if (!clean) return;
    const item: HomeworkItem = {
      id: `hw-${Date.now()}`,
      subjectId,
      title: clean,
      dueLabel: dueLabel.trim() || 'À venir',
      urgency: 'upcoming',
      done: false,
    };
    set((s) => ({ homeworks: [item, ...s.homeworks] }));
    persist(get());
    get().showToast('Devoir ajouté');
  },

  deleteHomework: (id) => {
    set((s) => ({ homeworks: s.homeworks.filter((h) => h.id !== id) }));
    persist(get());
    get().showToast('Devoir supprimé');
  },

  // ---------------- PROFILE & AUTH ----------------
  updateProfile: (patch) => {
    set((s) => ({ profile: { ...s.profile, ...patch } }));
    persist(get());
  },

  completeOnboarding: (email, pseudo, authMethod, tdGroup) => {
    const cleanEmail = email.trim().toLowerCase();
    const { firstName, lastName } = deriveNameFromEmail(cleanEmail || 'etudiant.ece@edu.ece.fr');
    set((s) => ({
      profile: {
        ...s.profile,
        email: cleanEmail,
        firstName,
        lastName,
        pseudo: pseudo.trim().replace(/^@/, '') || `${firstName.toLowerCase()}_ece`,
        tdGroup: tdGroup?.trim() || s.profile.tdGroup || 'TD en attente',
        authMethod,
        tdVerified: false,
        onboardingDone: true,
      },
      onboardingOpen: false,
      view: 'home',
    }));
    persist(get());
    get().showToast(`Bienvenue ${firstName} · Lance la synchronisation Boostcamp sur Accueil`);
  },

  unlockLocalDevRole: () => {
    set((s) => ({
      profile: {
        ...s.profile,
        role: 'dev',
        onboardingDone: true,
      },
      onboardingOpen: false,
    }));
    persist(get());
    get().showToast('Accès Console Dev local activé (mode développeur)');
  },

  // ---------------- API & AI WORKSPACE REARRANGEMENT ----------------
  updateApiSettings: (patch) => {
    set((s) => ({ apiSettings: { ...s.apiSettings, ...patch } }));
    persist(get());
  },

  applyAiRearrangement: (plan) => {
    const state = get();
    // Save pre-AI backup ONLY if none exists yet (so "Annuler" always returns to the user's pre-AI layout)
    const backup: AiRearrangeBackup = state.aiRearrangeBackup ?? {
      appliedAt: new Date().toISOString(),
      subjects: state.subjects,
      files: state.files,
      exams: state.exams,
    };

    const sourceToNewId = new Map<string, string>();
    const newSubjects: Subject[] = plan.subjects.map((ps, idx) => {
      const firstOriginal = state.subjects.find((s) => ps.sourceIds.includes(s.id));
      for (const oldId of ps.sourceIds) {
        sourceToNewId.set(oldId, ps.id);
      }
      return {
        id: ps.id,
        name: ps.truthfulName,
        shortName: ps.shortName,
        dot: ps.dot || firstOriginal?.dot || SUBJECT_PALETTE[idx % SUBJECT_PALETTE.length],
        space: ps.semesterTag === 'toolbox' ? 'toolbox' : 'courses',
        semesterTag: ps.semesterTag,
        academicYear: state.academicYear,
        teachers: ps.teachers,
        pedagogicalProfile: ps.pedagogicalProfile,
        coef: firstOriginal?.coef ?? 3,
      };
    });

    // Keep any untouched subjects so nothing is ever lost
    for (const orig of state.subjects) {
      if (!sourceToNewId.has(orig.id)) {
        sourceToNewId.set(orig.id, orig.id);
        newSubjects.push(orig);
      }
    }

    const fileClassMap = new Map(plan.fileClassifications.map((fc) => [fc.fileId, fc]));
    const newFiles: CourseFile[] = state.files.map((f) => {
      const cls = fileClassMap.get(f.id);
      const mappedSubjectId = cls?.targetSubjectId ?? sourceToNewId.get(f.subjectId) ?? f.subjectId;
      return {
        ...f,
        subjectId: mappedSubjectId,
        folder: cls?.folder ?? f.folder,
      };
    });

    const newExams: ExamItem[] = [
      ...state.exams,
      ...plan.detectedExams
        .filter((de) => !state.exams.some((ex) => ex.title.toLowerCase() === de.title.toLowerCase()))
        .map((de, i) => ({
          id: `ex-ai-${Date.now()}-${i}`,
          subjectId: de.subjectId,
          title: de.title,
          daysLeft: de.daysLeft,
          room: de.room,
        })),
    ].sort((a, b) => a.daysLeft - b.daysLeft);

    set({
      aiRearrangeBackup: backup,
      subjects: newSubjects,
      files: newFiles,
      exams: newExams,
    });
    persist(get());
    get().showToast(`Page réarrangée par IA (${newSubjects.length} matières classées S1/S2/Toolbox)`);
  },

  cancelAiRearrangementIrreversible: () => {
    const backup = get().aiRearrangeBackup;
    if (!backup) return;
    set({
      subjects: backup.subjects,
      files: backup.files,
      exams: backup.exams,
      aiRearrangeBackup: null, // Irreversible: no backup of the AI arrangement is kept
    });
    persist(get());
    get().showToast('Réarrangement IA annulé définitivement — retour à ta configuration manuelle');
  },

  // ---------------- MAIL & GRADES ----------------
  setMailPriority: (mailId, priority) => {
    set((s) => ({
      mails: s.mails.map((m) => (m.id === mailId ? { ...m, priority } : m)),
    }));
    persist(get());
  },

  toggleMailRead: (mailId) => {
    set((s) => ({
      mails: s.mails.map((m) => (m.id === mailId ? { ...m, read: !m.read } : m)),
    }));
    persist(get());
  },

  addGradeItem: (subjectId, label, value, weight) => {
    if (!label.trim() || !Number.isFinite(value) || value < 0 || value > 20 || weight <= 0) return;
    set((s) => {
      const exists = s.grades.some((g) => g.subjectId === subjectId);
      const subj = s.subjects.find((x) => x.id === subjectId);
      const nextGrades = exists
        ? s.grades.map((g) =>
            g.subjectId === subjectId
              ? { ...g, items: [...g.items, { id: `g-${Date.now()}`, label: label.trim(), value, weight }] }
              : g
          )
        : [
            ...s.grades,
            {
              subjectId,
              coef: subj?.coef ?? 3,
              items: [{ id: `g-${Date.now()}`, label: label.trim(), value, weight }],
            },
          ];
      return { grades: nextGrades };
    });
    persist(get());
    get().showToast('Note ajoutée au calcul Mode B');
  },

  deleteGradeItem: (subjectId, itemId) => {
    set((s) => ({
      grades: s.grades.map((g) =>
        g.subjectId === subjectId ? { ...g, items: g.items.filter((it) => it.id !== itemId) } : g
      ),
    }));
    persist(get());
    get().showToast('Note supprimée');
  },

  importBulletinRows: (rows) => {
    const currentYear = get().academicYear;
    const semesterTag = getCurrentSemesterTag();
    const existingSubjects = [...get().subjects];
    const nextGrades: GradeSubject[] = [];

    for (const row of rows) {
      const cleanName = row.name.trim();
      if (!cleanName) continue;
      let subj = existingSubjects.find((s) => s.name.toLowerCase() === cleanName.toLowerCase());
      if (!subj) {
        const id = `subj-bul-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        subj = {
          id,
          name: cleanName,
          shortName: cleanName.slice(0, 18),
          dot: SUBJECT_PALETTE[existingSubjects.length % SUBJECT_PALETTE.length],
          space: 'courses',
          semesterTag,
          academicYear: currentYear,
          coef: Math.max(1, Math.round(row.coef || 1)),
        };
        existingSubjects.push(subj);
      }

      const items =
        row.evaluations.length > 0 && row.evaluations.some((e) => e.note != null)
          ? row.evaluations
              .filter((e) => e.note != null)
              .map((e, i) => ({
                id: `bul-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
                label: e.label,
                value: e.note!,
                weight: Math.max(0.05, Math.round((e.weight / 100) * 100) / 100),
              }))
          : row.average != null
            ? [
                {
                  id: `bul-avg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  label: 'Moyenne bulletin',
                  value: row.average,
                  weight: 1,
                },
              ]
            : [];

      nextGrades.push({
        subjectId: subj.id,
        coef: Math.max(1, Math.round(row.coef || subj.coef || 1)),
        items,
      });
    }

    set({ subjects: existingSubjects, grades: nextGrades });
    persist(get());
    get().showToast(`Bulletin importé (${nextGrades.length} matière(s) · PDF non conservé)`);
  },

  // ---------------- COLLAB ----------------
  sendTdMessage: (channelId, text, sharedPackId) => {
    const clean = text.trim();
    if (!clean && !sharedPackId) return;
    const { firstName, lastName } = get().profile;
    set((s) => ({
      tdChannels: s.tdChannels.map((c) =>
        c.id === channelId
          ? {
              ...c,
              messages: [
                ...c.messages,
                {
                  id: `tm-${Date.now()}`,
                  author: `${firstName} ${lastName}`,
                  at: 'À l’instant',
                  text: clean,
                  sharedPackId,
                },
              ],
            }
          : c
      ),
    }));
    persist(get());
  },

  toggleProjectTask: (projectId, taskId) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
            }
          : p
      ),
    }));
    persist(get());
  },

  addProjectTask: (projectId, title) => {
    const clean = title.trim();
    if (!clean) return;
    const pseudo = `@${get().profile.pseudo || 'etudiant'}`;
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              tasks: [...p.tasks, { id: `pt-${Date.now()}`, title: clean, assignee: pseudo, done: false }],
            }
          : p
      ),
    }));
    persist(get());
  },

  sendProjectMessage: (projectId, text) => {
    const clean = text.trim();
    if (!clean) return;
    const pseudo = `@${get().profile.pseudo || 'etudiant'}`;
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              messages: [...p.messages, { id: `pm-${Date.now()}`, author: pseudo, at: 'À l’instant', text: clean }],
            }
          : p
      ),
    }));
    persist(get());
  },

  // ---------------- QCM ----------------
  startQcmSession: (packId, mode) => {
    const pack = get().packs.find((p) => p.id === packId);
    if (!pack || pack.questions.length === 0) return;
    const firstQ = pack.questions[0];
    const isMob =
      get().devMobilePreview ||
      (typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches);
    set({
      view: 'qcm',
      sidebarCollapsed: !isMob,
      activeQcm: {
        packId,
        mode,
        index: 0,
        answers: {},
        showPdf: !isMob && Boolean(firstQ.fileId || pack.fileId),
        activePdfFileId: firstQ.fileId ?? pack.fileId ?? '',
        activePdfPage: firstQ.page,
        pulseStamp: 0,
        activeMicroPrompt: {},
        completed: false,
      },
    });
  },

  startQcmForSubject: (subjectId) => {
    const pack = get().packs.find((p) => p.subjectId === subjectId) ?? get().packs[0];
    if (pack) get().startQcmSession(pack.id, 'train');
    else get().setView('qcm');
  },

  exitQcmSession: () => {
    set({ activeQcm: null, sidebarCollapsed: false });
  },

  answerQcm: (questionId, choiceIdx) => {
    const sess = get().activeQcm;
    if (!sess) return;
    if (sess.mode === 'train' && sess.answers[questionId] !== undefined) return;
    set({
      activeQcm: {
        ...sess,
        answers: { ...sess.answers, [questionId]: choiceIdx },
      },
    });
  },

  nextQcmQuestion: () => {
    const sess = get().activeQcm;
    if (!sess) return;
    const pack = get().packs.find((p) => p.id === sess.packId);
    if (!pack) return;
    if (sess.index + 1 >= pack.questions.length) {
      let ok = 0;
      for (const q of pack.questions) {
        if (sess.answers[q.id] === q.answer) ok += 1;
      }
      const scorePct = Math.round((ok / pack.questions.length) * 100);
      set((s) => ({
        activeQcm: { ...sess, completed: true },
        packs: s.packs.map((p) => (p.id === pack.id ? { ...p, mastery: scorePct } : p)),
      }));
      persist(get());
      return;
    }
    const nextQ = pack.questions[sess.index + 1];
    set({
      activeQcm: {
        ...sess,
        index: sess.index + 1,
        activePdfFileId: nextQ.fileId ?? pack.fileId ?? sess.activePdfFileId,
        activePdfPage: nextQ.page,
      },
    });
  },

  prevQcmQuestion: () => {
    const sess = get().activeQcm;
    if (!sess || sess.index === 0) return;
    const pack = get().packs.find((p) => p.id === sess.packId);
    if (!pack) return;
    const prevQ = pack.questions[sess.index - 1];
    set({
      activeQcm: {
        ...sess,
        index: sess.index - 1,
        activePdfFileId: prevQ.fileId ?? pack.fileId ?? sess.activePdfFileId,
        activePdfPage: prevQ.page,
      },
    });
  },

  toggleQcmPdf: () => {
    const sess = get().activeQcm;
    if (!sess) return;
    set({ activeQcm: { ...sess, showPdf: !sess.showPdf } });
  },

  pulseQcmCitation: (fileId, page) => {
    const sess = get().activeQcm;
    if (!sess) return;
    set({
      activeQcm: {
        ...sess,
        showPdf: true,
        activePdfFileId: fileId,
        activePdfPage: page,
        pulseStamp: Date.now(),
      },
    });
  },

  setQcmMicroPrompt: (questionId, kind) => {
    const sess = get().activeQcm;
    if (!sess) return;
    set({
      activeQcm: {
        ...sess,
        activeMicroPrompt: {
          ...sess.activeMicroPrompt,
          [questionId]: sess.activeMicroPrompt[questionId] === kind ? null : kind,
        },
      },
    });
  },

  cacheQuestionMicroPrompt: (packId, questionId, kind, text) => {
    set((s) => ({
      packs: s.packs.map((p) =>
        p.id === packId
          ? {
              ...p,
              questions: p.questions.map((q) =>
                q.id === questionId
                  ? {
                      ...q,
                      microPrompts: {
                        example: q.microPrompts?.example ?? '',
                        whyWrong: q.microPrompts?.whyWrong ?? '',
                        similar: q.microPrompts?.similar ?? '',
                        [kind]: text,
                      },
                    }
                  : q
              ),
            }
          : p
      ),
    }));
    persist(get());
  },

  toggleQuestionReview: (packId, questionId) => {
    set((s) => ({
      packs: s.packs.map((p) =>
        p.id === packId
          ? {
              ...p,
              questions: p.questions.map((q) =>
                q.id === questionId ? { ...q, flaggedForReview: !q.flaggedForReview } : q
              ),
            }
          : p
      ),
    }));
    persist(get());
  },

  reportQcmQuestion: (packId, questionId) => {
    const pack = get().packs.find((p) => p.id === packId);
    const q = pack?.questions.find((x) => x.id === questionId);
    if (!pack || !q) return;
    set((s) => ({
      packs: s.packs.map((p) =>
        p.id === packId
          ? {
              ...p,
              questions: p.questions.map((x) => (x.id === questionId ? { ...x, reported: true } : x)),
            }
          : p
      ),
      reports: [
        {
          id: `rep-${Date.now()}`,
          kind: 'qcm',
          authorName: pack.title,
          authorEmail: s.profile.email || 'etudiant@edu.ece.fr',
          context: `QCM signalé · p. ${q.page}`,
          excerpt: `« ${q.q.slice(0, 95)} »`,
          strikes: 0,
        },
        ...s.reports,
      ],
    }));
    persist(get());
    get().showToast('Question signalée à la modération');
  },

  addQcmPack: (pack) => {
    set((s) => ({ packs: [pack, ...s.packs] }));
    persist(get());
    get().showToast(`Pack « ${pack.title} » ajouté (${pack.questions.length} q.)`);
  },

  deleteQcmPack: (packId) => {
    set((s) => ({
      packs: s.packs.filter((p) => p.id !== packId),
      activeQcm: s.activeQcm?.packId === packId ? null : s.activeQcm,
    }));
    persist(get());
    get().showToast('Pack QCM supprimé');
  },

  mergePacks: (packIds, title) => {
    const selected = get().packs.filter((p) => packIds.includes(p.id));
    if (selected.length < 2) return;
    const mergedQuestions: QcmQuestion[] = selected.flatMap((p, idx) =>
      p.questions.map((q, qIdx) => ({ ...q, id: `m-${Date.now()}-${idx}-${qIdx}` }))
    );
    const newPack: QcmPack = {
      id: `p-merged-${Date.now()}`,
      title: title.trim() || `Fusion (${mergedQuestions.length} q.)`,
      subjectId: selected[0].subjectId,
      source: 'merged',
      mastery: 0,
      fileId: selected[0].fileId,
      questions: mergedQuestions,
    };
    set((s) => ({ packs: [newPack, ...s.packs] }));
    persist(get());
    get().showToast(`Pack fusionné créé (${mergedQuestions.length} questions)`);
  },

  sharePackToTd: (packId) => {
    if (!get().demoMode && !get().flags.canalTd) {
      get().showToast('Canal TD bientôt connecté (Lot 2 / v6.1 Supabase)');
      return;
    }
    const pack = get().packs.find((p) => p.id === packId);
    if (!pack) return;
    if (pack.questions.length < 50) {
      get().showToast('Partage TD réservé aux paliers 50 / 100 / 250 / 1 000 questions');
      return;
    }
    set((s) => ({
      packs: s.packs.map((p) => (p.id === packId ? { ...p, sharedToTd: true } : p)),
    }));
    get().sendTdMessage(
      'td-gen',
      `Pack complet partagé avec le ${get().profile.tdGroup} (${pack.questions.length} questions) : ${pack.title}`,
      packId
    );
    get().showToast(`Pack partagé dans le Canal ${get().profile.tdGroup}`);
  },

  // ---------------- SUPPORT PETITION ----------------
  signSupportPetition: async (anonymous) => {
    const { profile, supportSignatures, mySignatureReceipt } = get();
    if (mySignatureReceipt) {
      get().showToast('Tu as déjà signé la feuille de soutien');
      return;
    }
    const prevHash =
      supportSignatures.length > 0
        ? supportSignatures[supportSignatures.length - 1].chainHash
        : GENESIS_HASH;
    const sig = await createChainedSignature({
      email: profile.email || 'etudiant@edu.ece.fr',
      promo: profile.promo || 'Étudiant ECE',
      anonymous,
      prevHash,
    });
    set({
      supportSignatures: [...supportSignatures, sig],
      mySignatureReceipt: sig.receiptCode,
    });
    persist(get());
    get().showToast(`Soutien signé · Reçu ${sig.receiptCode}`);
  },

  revokeSupportSignature: () => {
    const receipt = get().mySignatureReceipt;
    if (!receipt) return;
    set((s) => ({
      supportSignatures: s.supportSignatures.filter((x) => x.receiptCode !== receipt),
      mySignatureReceipt: null,
    }));
    persist(get());
    get().showToast('Signature révoquée (RGPD)');
  },

  // ---------------- DEV & ADMIN (DEMO MODE + MOBILE PREVIEW ONLY IN CONSOLE DEV) ----------------
  setDemoMode: (enabled) => {
    const state = get();
    if (enabled === state.demoMode) return;

    if (enabled) {
      const backup: RealWorkspaceSlice = {
        subjects: state.subjects,
        files: state.files,
        exams: state.exams,
        schedule: state.schedule,
        homeworks: state.homeworks,
        grades: state.grades,
        mails: state.mails,
        packs: state.packs,
        tdChannels: state.tdChannels,
        projects: state.projects,
        boostcampSynced: state.boostcampSynced,
      };
      void buildInitialSupportSignatures().then((seedSigs) => {
        set((s) => ({
          supportSignatures: s.supportSignatures.length > 0 ? s.supportSignatures : seedSigs,
        }));
      });
      set({
        demoMode: true,
        realBackupBeforeDemo: backup,
        subjects: INITIAL_SUBJECTS,
        files: INITIAL_FILES,
        exams: INITIAL_EXAMS,
        schedule: INITIAL_SCHEDULE,
        homeworks: INITIAL_HOMEWORKS,
        grades: INITIAL_GRADES,
        mails: INITIAL_MAILS,
        packs: INITIAL_PACKS,
        tdChannels: INITIAL_TD_CHANNELS,
        projects: INITIAL_PROJECTS,
        managedUsers: state.managedUsers.length ? state.managedUsers : INITIAL_MANAGED_USERS,
        auditLog: state.auditLog.length ? state.auditLog : INITIAL_AUDIT_LOG,
        reports: state.reports.length ? state.reports : INITIAL_REPORTS,
        tdRequests: state.tdRequests.length ? state.tdRequests : INITIAL_TD_REQUESTS,
        storageSettings: INITIAL_STORAGE_SETTINGS,
        boostcampSynced: true,
        selectedMailId: INITIAL_MAILS[0]?.id ?? '',
        lastSyncLabel: 'Mode Démo actif',
      });
      persist(get());
      get().showToast('Mode Démo activé (données fictives pour test Dev)');
    } else {
      const restore = state.realBackupBeforeDemo ?? EMPTY_REAL_SLICE;
      set({
        demoMode: false,
        realBackupBeforeDemo: null,
        ...restore,
        storageSettings: EMPTY_STORAGE_SETTINGS,
        selectedMailId: restore.mails[0]?.id ?? '',
        lastSyncLabel: restore.boostcampSynced ? 'Synchronisé' : 'Jamais synchronisé',
      });
      persist(get());
      get().showToast('Mode Démo désactivé — retour à tes données réelles');
    }
  },

  setSimulatedRole: (simulatedRole) => {
    set({ simulatedRole });
    get().showToast(simulatedRole ? `Mode aperçu : ${simulatedRole}` : 'Retour à ton rôle réel');
  },

  setSimulatedOffline: (simulatedOffline) => {
    set({ simulatedOffline });
    get().showToast(simulatedOffline ? 'Simulation hors ligne activée' : 'Connexion rétablie');
  },

  setDevMobilePreview: (devMobilePreview) => {
    set({ devMobilePreview, mobileMenuOpen: false });
    get().showToast(
      devMobilePreview
        ? 'Mode Mobile sur PC activé (cadre interactif 390 px)'
        : 'Retour à la vue Desktop'
    );
  },

  setMobilePreLoginSeen: (mobilePreLoginSeen) => {
    set({ mobilePreLoginSeen });
    persist(get());
  },

  updateStorageSettings: (patch) => {
    set((s) => ({ storageSettings: { ...s.storageSettings, ...patch } }));
    persist(get());
    if (patch.mobileShareEnabled === true) {
      get().showToast('Partage mobile OneDrive ECE activé (opt-in)');
    } else if (patch.mobileShareEnabled === false) {
      get().showToast('Partage mobile désactivé — fonctionnement 100 % local PC');
    }
  },

  toggleOneDriveSubject: (subjectId) => {
    set((s) => {
      const curr = s.storageSettings.oneDriveSubjectIds;
      const next = curr.includes(subjectId) ? curr.filter((x) => x !== subjectId) : [...curr, subjectId];
      return { storageSettings: { ...s.storageSettings, oneDriveSubjectIds: next } };
    });
    persist(get());
  },

  triggerOneDriveSync: () => {
    const nowLabel = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    set((s) => ({
      storageSettings: { ...s.storageSettings, lastOneDriveSync: `Aujourd’hui · ${nowLabel}` },
    }));
    persist(get());
    get().showToast('Synchronisation OneDrive ECE préparée (connecteur Entra ID en Lot 2)');
  },

  togglePwaFileCache: (fileId) => {
    set((s) => {
      const curr = s.storageSettings.pwaCachedFileIds;
      const exists = curr.includes(fileId);
      const next = exists ? curr.filter((x) => x !== fileId) : [...curr, fileId];
      return { storageSettings: { ...s.storageSettings, pwaCachedFileIds: next } };
    });
    persist(get());
    get().showToast('Cache hors ligne PWA mis à jour');
  },

  clearPwaCache: () => {
    set((s) => ({
      storageSettings: { ...s.storageSettings, pwaCachedFileIds: [], qrReceivedFileIds: [] },
    }));
    persist(get());
    get().showToast('Cache hors ligne PWA vidé');
  },

  receiveQrTransfer: (fileIds, senderLabel) => {
    set((s) => {
      const mergedQr = Array.from(new Set([...s.storageSettings.qrReceivedFileIds, ...fileIds]));
      const mergedPwa = Array.from(new Set([...s.storageSettings.pwaCachedFileIds, ...fileIds]));
      return {
        storageSettings: {
          ...s.storageSettings,
          qrReceivedFileIds: mergedQr,
          pwaCachedFileIds: mergedPwa,
        },
      };
    });
    persist(get());
    get().showToast(`${fileIds.length} support(s) reçus de ${senderLabel} et mis hors ligne`);
  },

  updateAnnouncement: (patch) => {
    const actor = get().profile.email || 'admin@edu.ece.fr';
    set((s) => ({
      announcement: { ...s.announcement, ...patch, updatedBy: actor },
      auditLog: [
        {
          id: `au-${Date.now()}`,
          at: 'À l’instant',
          actor,
          action: patch.active === false ? 'Bandeau d’annonce désactivé' : 'Bandeau global mis à jour',
        },
        ...s.auditLog,
      ],
    }));
    persist(get());
    get().showToast('Bandeau d’annonce mis à jour');
  },

  toggleFeatureFlag: (flag) => {
    const actor = get().profile.email || 'dev@edu.ece.fr';
    const nextVal = !get().flags[flag];
    set((s) => ({
      flags: { ...s.flags, [flag]: nextVal },
      auditLog: [
        {
          id: `au-${Date.now()}`,
          at: 'À l’instant',
          actor,
          action: `Feature Flag ${flag} → ${nextVal ? 'ON' : 'OFF'}`,
        },
        ...s.auditLog,
      ],
    }));
    persist(get());
  },

  resolveReport: (id, actionLabel) => {
    const rep = get().reports.find((r) => r.id === id);
    const actor = get().profile.email || 'admin@edu.ece.fr';
    set((s) => ({
      reports: s.reports.map((r) => (r.id === id ? { ...r, resolved: true } : r)),
      auditLog: [
        {
          id: `au-${Date.now()}`,
          at: 'À l’instant',
          actor,
          action: `${actionLabel} → ${rep?.authorEmail ?? id}`,
        },
        ...s.auditLog,
      ],
    }));
    persist(get());
    get().showToast(`Action appliquée : ${actionLabel}`);
  },

  handleTdRequest: (id, approved) => {
    const req = get().tdRequests.find((r) => r.id === id);
    const actor = get().profile.email || 'admin@edu.ece.fr';
    set((s) => ({
      tdRequests: s.tdRequests.map((r) =>
        r.id === id ? { ...r, status: approved ? 'approved' : 'rejected' } : r
      ),
      auditLog: [
        {
          id: `au-${Date.now()}`,
          at: 'À l’instant',
          actor,
          action: `Changement TD ${approved ? 'approuvé' : 'refusé'} → ${req?.studentEmail ?? id}`,
        },
        ...s.auditLog,
      ],
    }));
    persist(get());
    get().showToast(approved ? 'Changement de TD approuvé' : 'Demande refusée');
  },

  changeUserRole: (userId, role) => {
    const target = get().managedUsers.find((u) => u.id === userId);
    const actor = get().profile.email || 'dev@edu.ece.fr';
    set((s) => ({
      managedUsers: s.managedUsers.map((u) => (u.id === userId ? { ...u, role } : u)),
      auditLog: [
        {
          id: `au-${Date.now()}`,
          at: 'À l’instant',
          actor,
          action: `Rôle ${role} attribué → ${target?.email ?? userId}`,
        },
        ...s.auditLog,
      ],
    }));
    persist(get());
    get().showToast(`Rôle mis à jour : ${role}`);
  },

  saveRemoteSelectors: (remoteSelectors) => {
    const actor = get().profile.email || 'dev@edu.ece.fr';
    try {
      JSON.parse(remoteSelectors);
    } catch {
      get().showToast('JSON invalide — configuration non enregistrée');
      return;
    }
    set((s) => ({
      remoteSelectors,
      auditLog: [
        {
          id: `au-${Date.now()}`,
          at: 'À l’instant',
          actor,
          action: 'Remote Config sélecteurs CSS publié (MV3 JSON)',
        },
        ...s.auditLog,
      ],
    }));
    persist(get());
    get().showToast('Remote Config sélecteurs enregistré');
  },

  resetAllLocalData: async () => {
    await clearWorkspaceSnapshot();
    set({
      profile: EMPTY_PROFILE,
      demoMode: false,
      realBackupBeforeDemo: null,
      aiRearrangeBackup: null,
      ...EMPTY_REAL_SLICE,
      supportSignatures: [],
      mySignatureReceipt: null,
      announcement: INITIAL_ANNOUNCEMENT,
      flags: INITIAL_FLAGS,
      managedUsers: [],
      auditLog: [],
      reports: [],
      tdRequests: [],
      remoteSelectors: INITIAL_REMOTE_SELECTORS,
      apiSettings: INITIAL_API_SETTINGS,
      storageSettings: EMPTY_STORAGE_SETTINGS,
      mobilePreLoginSeen: false,
      onboardingOpen: true,
      simulatedRole: null,
      simulatedOffline: false,
      devMobilePreview: false,
      lastSyncLabel: 'Jamais synchronisé',
      selectedMailId: '',
      view: 'home',
    });
    get().showToast('Données locales effacées — retour à l’état vierge');
  },
}));
