import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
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
  loadFileBlob,
  loadWorkspaceSnapshot,
  purgePreviousAcademicYearBlobs,
  saveFileBlob,
  saveWorkspaceSnapshot,
} from '@/adapters/db';
import { createChainedSignature, deriveNameFromEmail, GENESIS_HASH } from '@/lib/petition';
import { convertIcsToScheduleEvents, getCurrentAcademicYear, getCurrentSemesterTag, parseIcsText } from '@/lib/ics';
import { extractPdfPages } from '@/lib/pdfEngine';
import { cleanSubjectNameDeterministically, type AiRearrangePlan } from '@/lib/aiClient';
import {
  deleteCloudSupportSignature,
  fetchAuditLogCloud,
  fetchCloudSupportSignatures,
  fetchGlobalConfig,
  fetchManagedUsersCloud,
  fetchServerProfile,
  insertCloudSupportSignature,
  isSupabaseConfigured,
  lockVerifiedTdCloud,
  pullCloudWorkspace,
  pushCloudWorkspace,
  saveGlobalConfig,
  setUserRoleCloud,
  signOutCloud,
  supabase,
  updateServerProfile,
} from '@/lib/supabaseClient';
import {
  deleteMyPasskey,
  isPasskeySupported,
  listMyPasskeys,
  markDeviceSignedIn,
  registerDevicePasskey,
  verifyDevStepUpPasskey,
  type EnrolledPasskey,
} from '@/lib/passkeyClient';
import { probeOneDriveAccess, uploadFileToOneDrive } from '@/lib/oneDriveClient';
import {
  isAllowedPlanningUrl,
  reconcileBoostcampCourses,
} from '@/lib/boostcampParser';
import {
  extractHomeworksFromMessages,
  fetchOutlookGraphMails,
  ingestMessagesAndApplyScheduleDiffs,
  mergeBoostcampHomeworks,
} from '@/lib/mailEngine';
import {
  parseBoostcampOverviewGrades,
  parseCampusOnlineGradesHtml,
} from '@/lib/campusGrades';
import { matchSubjectForText } from '@/lib/ics';
import {
  EMPTY_BRIDGE_STATUS,
  fetchBoostcampBinaryViaBridge,
  fetchPlanningIcsViaBridge,
  pingExtensionBridge,
  pullExtensionSnapshot,
  requestBoostcampSyncViaBridge,
} from '@/lib/extensionBridge';
import type { BulletinDraftRow } from '@/lib/bulletin';
import type {
  AiRearrangeBackup,
  ApiSettings,
  AppView,
  AuditLogEntry,
  BoostcampSyncPayload,
  CourseFile,
  ExamItem,
  ExtensionBridgeStatus,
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
  cloudUserId: string | null;
  cloudConnected: boolean;
  microsoftProviderToken: string | null;
  enrolledPasskeys: EnrolledPasskey[];
  devPasskeyRequired: boolean;
  devPasskeyUnlockedUntil: number | null;
  view: AppView;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  cmdOpen: boolean;
  supportModalOpen: boolean;
  onboardingOpen: boolean;
  passkeySetupPromptOpen: boolean;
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
  extensionStatus: ExtensionBridgeStatus;
  parserHealth: ParserHealthItem[];

  hydrate: () => Promise<void>;
  refreshExtensionBridge: (autoPull?: boolean) => Promise<ExtensionBridgeStatus>;
  ingestBoostcampSyncPayload: (payload: BoostcampSyncPayload, silent?: boolean) => Promise<{
    addedSubjects: number;
    addedFiles: number;
    addedMails: number;
    updatedEvents: number;
  }>;
  downloadBoostcampFileOffline: (fileId: string) => Promise<boolean>;
  cacheAllBoostcampFilesOffline: (maxFiles?: number) => Promise<number>;
  syncPlanningOmnesFromUrl: (rawUrl?: string) => Promise<boolean>;
  syncMailsFromSources: () => Promise<number>;
  setTheme: (t: ThemeMode) => void;
  toggleTheme: () => void;
  setView: (v: AppView) => void;
  toggleSidebar: () => void;
  setMobileMenuOpen: (open: boolean) => void;
  setCmdOpen: (open: boolean) => void;
  setSupportModalOpen: (open: boolean) => void;
  setOnboardingOpen: (open: boolean) => void;
  setPasskeySetupPromptOpen: (open: boolean) => void;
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
  toggleSubjectPinned: (id: string) => void;
  toggleSubjectHidden: (id: string) => void;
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

  // Profile & Auth (Lot 2 Supabase + Passkeys)
  updateProfile: (patch: Partial<UserProfile>) => void;
  completeOnboarding: (email: string, pseudo: string, authMethod: UserProfile['authMethod'], tdGroup?: string) => void;
  syncFromSupabaseSession: (session: Session | null) => Promise<void>;
  registerPasskeyOnDevice: (deviceName?: string) => Promise<boolean>;
  removePasskey: (credentialId: string) => Promise<void>;
  toggleDevPasskeyLock: () => Promise<void>;
  verifyDevTouchId: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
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
let cloudPushTimer: ReturnType<typeof setTimeout> | null = null;
let authSubscribed = false;

function scheduleCloudPush(state: AppStore) {
  if (!isSupabaseConfigured || !state.cloudUserId || state.demoMode) return;
  if (cloudPushTimer) clearTimeout(cloudPushTimer);
  const userId = state.cloudUserId;
  const academicYear = state.academicYear;
  const slice: RealWorkspaceSlice = {
    subjects: state.subjects,
    files: state.files.map((f) => ({ ...f, contentPages: f.contentPages.slice(0, 6) })),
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
  cloudPushTimer = setTimeout(() => {
    void pushCloudWorkspace(userId, academicYear, slice);
  }, 1200);
}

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
  scheduleCloudPush(state);
}

export const useAppStore = create<AppStore>((set, get) => ({
  hydrated: false,
  cloudUserId: null,
  cloudConnected: false,
  microsoftProviderToken: null,
  enrolledPasskeys: [],
  devPasskeyRequired: false,
  devPasskeyUnlockedUntil: null,
  theme: 'dark',
  academicYear: getCurrentAcademicYear(),
  view: 'home',
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  cmdOpen: false,
  supportModalOpen: false,
  onboardingOpen: false,
  passkeySetupPromptOpen: false,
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
  extensionStatus: EMPTY_BRIDGE_STATUS,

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

    // Local ?dev=1 helper is STRICTLY disabled once Supabase server auth is configured
    const hashQuery = typeof window !== 'undefined' ? window.location.hash : '';
    const wantsDev =
      !isSupabaseConfigured &&
      (hashQuery.includes('dev=1') || (typeof window !== 'undefined' && window.location.search.includes('dev=1')));

    const loadedProfile: UserProfile = saved?.profile
      ? { ...EMPTY_PROFILE, ...saved.profile }
      : { ...EMPTY_PROFILE };

    if (isSupabaseConfigured) {
      loadedProfile.role = 'student'; // Role MUST come exclusively from server JWT/profiles in production
    } else if (wantsDev && loadedProfile.role !== 'dev') {
      loadedProfile.role = 'dev';
    }

    const shouldOpenOnboarding = !loadedProfile.onboardingDone && !saved?.demoMode;

    // Auto-clean any previously synced Boostcamp subjects with glued Omnes tags or ":" subtitles (zero AI)
    const healedSubjects = (saved?.subjects ?? []).map((s) => {
      if (saved?.demoMode) return s;
      const isBoostcamp = Boolean(s.boostcampCourseId) || s.id.startsWith('bc-') || /Sciences\s*&\s*Ing|Sciences\s+Politiques|Humanit[ée]s|20\d{2}\s+20\d{2}|:/i.test(s.name);
      if (!isBoostcamp) return s;
      const cleanedName = cleanSubjectNameDeterministically(s.name);
      if (cleanedName === s.name) return s;
      return {
        ...s,
        name: cleanedName,
        shortName: cleanedName.split(' ').slice(0, 2).join(' ').slice(0, 18) || cleanedName.slice(0, 18),
      };
    });

    set((prev) => ({
      ...prev,
      ...saved,
      subjects: saved?.subjects ? healedSubjects : prev.subjects,
      theme,
      academicYear: currentYear,
      profile: loadedProfile,
      files: savedFiles,
      onboardingOpen: shouldOpenOnboarding,
      selectedMailId: saved?.mails?.[0]?.id ?? '',
      hydrated: true,
    }));

    if (isSupabaseConfigured && supabase) {
      const [sessionRes, globalCfg, cloudSigs] = await Promise.all([
        supabase.auth.getSession(),
        fetchGlobalConfig(),
        fetchCloudSupportSignatures(),
      ]);

      if (globalCfg.announcement || globalCfg.flags || globalCfg.remoteSelectors || cloudSigs.length > 0) {
        set((s) => ({
          announcement: globalCfg.announcement ?? s.announcement,
          flags: globalCfg.flags ?? s.flags,
          remoteSelectors: globalCfg.remoteSelectors ?? s.remoteSelectors,
          supportSignatures: cloudSigs.length > 0 ? cloudSigs : s.supportSignatures,
        }));
      }

      if (sessionRes.data.session) {
        await get().syncFromSupabaseSession(sessionRes.data.session);
      }

      if (!authSubscribed) {
        authSubscribed = true;
        supabase.auth.onAuthStateChange((_event, nextSession) => {
          void get().syncFromSupabaseSession(nextSession);
        });
      }
    }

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
  setPasskeySetupPromptOpen: (passkeySetupPromptOpen) => set({ passkeySetupPromptOpen }),

  showToast: (msg) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = setTimeout(() => set({ toast: null }), 3000);
  },

  triggerSync: () => {
    void get().runBoostcampSyncFromHome();
  },

  refreshExtensionBridge: async (autoPull = true) => {
    const status = await pingExtensionBridge();
    set((s) => ({
      extensionStatus: status,
      parserHealth: s.parserHealth.map((item) => {
        if (item.id === 'ph-bc') {
          return status.connected
            ? {
                ...item,
                status: 'ok',
                rate: 100,
                detail: `Extension Chrome v${status.version} connectée · ${status.cachedCoursesCount} cours en cache`,
              }
            : {
                ...item,
                status: 'degraded',
                rate: 0,
                detail: 'Extension Chrome PC non détectée — import PDF local actif',
              };
        }
        return item;
      }),
    }));

    if (autoPull && status.connected && !get().demoMode && (status.cachedCoursesCount > 0 || status.cachedAnnouncementsCount > 0)) {
      const pulled = await pullExtensionSnapshot();
      if (pulled.ok && pulled.payload) {
        await get().ingestBoostcampSyncPayload(pulled.payload, true);
      }
    }
    return status;
  },

  ingestBoostcampSyncPayload: async (payload, silent = false) => {
    const state = get();
    const rec = reconcileBoostcampCourses(payload.courses || [], state.subjects, state.files, state.academicYear);
    const incomingMessages = [...(payload.announcements || []), ...(payload.outlookMails || [])];
    const mailRes = ingestMessagesAndApplyScheduleDiffs(
      incomingMessages,
      state.mails,
      state.schedule,
      rec.subjects
    );

    const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    // Merge Boostcamp upcoming assignments (/calendar/view.php?view=upcoming) + zero-AI mail homework detection
    const bcHw = mergeBoostcampHomeworks(payload.homeworks || [], state.homeworks, rec.subjects);
    const mailHw = extractHomeworksFromMessages(mailRes.mails, bcHw.homeworks, rec.subjects);
    const totalAddedHomeworks = bcHw.added + mailHw.added;

    // Merge CampusOnline Relevé de notes HTML + Boostcamp overview numeric grades
    const parsedCampusGrades = payload.campusOnlineGradesHtml
      ? parseCampusOnlineGradesHtml(payload.campusOnlineGradesHtml)
      : [];
    const parsedOverviewGrades =
      parsedCampusGrades.length === 0 && payload.boostcampOverviewGrades?.length
        ? parseBoostcampOverviewGrades(payload.boostcampOverviewGrades)
        : [];
    const incomingGrades = parsedCampusGrades.length > 0 ? parsedCampusGrades : parsedOverviewGrades;

    const nextSubjects = [...rec.subjects];
    const nextGrades: GradeSubject[] = [...state.grades];
    for (const s of nextSubjects) {
      if (!nextGrades.some((g) => g.subjectId === s.id)) {
        nextGrades.push({ subjectId: s.id, coef: s.coef, items: [] });
      }
    }

    let syncedGradeItemsCount = 0;
    for (const gSubj of incomingGrades) {
      const cleanName = cleanSubjectNameDeterministically(gSubj.subjectName);
      let matched = matchSubjectForText(cleanName, nextSubjects);
      if (!matched) {
        const newId = `subj-co-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}-${nextSubjects.length}`;
        matched = {
          id: newId,
          name: cleanName,
          shortName: cleanName.split(' ').slice(0, 2).join(' ').slice(0, 18),
          dot: SUBJECT_PALETTE[nextSubjects.length % SUBJECT_PALETTE.length],
          space: 'courses',
          academicYear: state.academicYear,
          coef: gSubj.coef,
        };
        nextSubjects.push(matched);
      } else if (gSubj.coef > 0) {
        matched.coef = gSubj.coef;
      }

      const existingIdx = nextGrades.findIndex((g) => g.subjectId === matched!.id);
      if (existingIdx === -1) {
        nextGrades.push({ subjectId: matched.id, coef: gSubj.coef, items: gSubj.items });
        syncedGradeItemsCount += gSubj.items.length;
      } else {
        const prevItems = nextGrades[existingIdx].items;
        // Keep manually added user items (non co-/bcg- prefix) and replace synced CampusOnline items cleanly
        const manualItems = prevItems.filter((it) => !it.id.startsWith('co-') && !it.id.startsWith('bcg-'));
        nextGrades[existingIdx] = {
          ...nextGrades[existingIdx],
          coef: gSubj.coef > 0 ? gSubj.coef : nextGrades[existingIdx].coef,
          items: gSubj.items.length > 0 ? [...gSubj.items, ...manualItems] : prevItems,
        };
        syncedGradeItemsCount += gSubj.items.length;
      }
    }

    let nextProfile = state.profile;
    const detectedTd = payload.detectedTdGroup?.trim() || null;
    if (detectedTd && !state.profile.tdVerified) {
      nextProfile = {
        ...state.profile,
        tdGroup: detectedTd,
        tdVerified: true,
      };
      if (state.cloudUserId) {
        void lockVerifiedTdCloud(detectedTd);
      }
    }

    set({
      subjects: nextSubjects,
      files: rec.files,
      grades: nextGrades,
      homeworks: mailHw.homeworks,
      mails: mailRes.mails,
      schedule: mailRes.schedule,
      profile: nextProfile,
      boostcampSynced: nextSubjects.length > 0 || state.boostcampSynced,
      lastSyncLabel: `Aujourd’hui · ${nowTime}`,
      syncStatusText: `${nextSubjects.length} matière(s) · ${rec.files.length} support(s) · ${mailHw.homeworks.filter((h) => !h.done).length} devoir(s)`,
    });
    persist(get());

    if (!silent) {
      const parts: string[] = [];
      if (rec.addedSubjects > 0) parts.push(`+${rec.addedSubjects} matière(s)`);
      if (rec.addedFiles > 0) parts.push(`+${rec.addedFiles} fichier(s)`);
      if (totalAddedHomeworks > 0) parts.push(`+${totalAddedHomeworks} devoir(s)`);
      if (syncedGradeItemsCount > 0) parts.push(`${syncedGradeItemsCount} note(s)`);
      if (mailRes.addedMails > 0) parts.push(`+${mailRes.addedMails} mail(s)`);
      if (mailRes.updatedEvents > 0) parts.push(`${mailRes.updatedEvents} cours EDT mis à jour`);
      if (payload.migratedFromV5) parts.push('migration v5 → v6');
      get().showToast(
        parts.length > 0
          ? `Boostcamp synchronisé : ${parts.join(' · ')}`
          : `Boostcamp à jour (${nextSubjects.length} matières, ${rec.files.length} supports)`
      );
    }

    return {
      addedSubjects: rec.addedSubjects,
      addedFiles: rec.addedFiles,
      addedMails: mailRes.addedMails,
      updatedEvents: mailRes.updatedEvents,
    };
  },

  downloadBoostcampFileOffline: async (fileId) => {
    const file = get().files.find((f) => f.id === fileId);
    if (!file || !file.sourceUrl) return false;
    if (file.hasBinaryBlob) return true;

    const fetched = await fetchBoostcampBinaryViaBridge(file.sourceUrl);
    if (!fetched.ok || !fetched.blob) {
      get().showToast(fetched.error || 'Téléchargement Boostcamp impossible (vérifie ta session Boostcamp).');
      return false;
    }

    const blob = fetched.blob;
    const isPdf = fetched.isPdf || file.ext === 'PDF';
    let pages = file.pages;
    let contentPages = file.contentPages;

    if (isPdf) {
      try {
        const extracted = await extractPdfPages(blob);
        pages = extracted.pageCount;
        contentPages = extracted.pages;
      } catch {
        pages = Math.max(1, pages);
      }
    }

    await saveFileBlob({
      fileId: file.id,
      mimeType: fetched.mimeType || blob.type || 'application/octet-stream',
      fileName: fetched.fileName || file.title,
      blob,
      academicYear: file.academicYear || get().academicYear,
    });

    set((s) => ({
      files: s.files.map((f) =>
        f.id === file.id
          ? {
              ...f,
              mimeType: fetched.mimeType || blob.type,
              sizeLabel: formatBytesLabel(blob.size),
              pages,
              offline: true,
              hasBinaryBlob: true,
              contentPages,
            }
          : f
      ),
    }));
    persist(get());
    return true;
  },

  cacheAllBoostcampFilesOffline: async (maxFiles = 20) => {
    const pending = get()
      .files.filter((f) => Boolean(f.sourceUrl) && !f.hasBinaryBlob)
      .slice(0, maxFiles);
    if (pending.length === 0) {
      get().showToast('Tous tes fichiers Boostcamp sont déjà enregistrés hors ligne dans le site.');
      return 0;
    }

    set({ syncing: true, syncProgress: 10, syncStatusText: `Mise en cache hors ligne (0/${pending.length})…` });
    let saved = 0;
    for (let i = 0; i < pending.length; i += 1) {
      const f = pending[i];
      set({
        syncProgress: Math.round(((i + 1) / pending.length) * 100),
        syncStatusText: `Enregistrement dans le site (${i + 1}/${pending.length}) : ${f.title}`,
      });
      const ok = await get().downloadBoostcampFileOffline(f.id);
      if (ok) saved += 1;
    }

    set({
      syncing: false,
      syncProgress: 100,
      syncStatusText: `${saved} fichier(s) enregistrés définitivement dans le site (IndexedDB)`,
    });
    get().showToast(`${saved} fichier(s) enregistrés hors ligne — lisibles même extension fermée`);
    setTimeout(() => set({ syncProgress: null }), 1400);
    return saved;
  },

  syncPlanningOmnesFromUrl: async (rawUrl) => {
    const url = (rawUrl ?? get().storageSettings.personalPlanningUrl ?? '').trim();
    if (!url) {
      get().showToast('Colle ton URL personnelle Planning Omnes ou importe un fichier .ics.');
      return false;
    }
    if (!isAllowedPlanningUrl(url)) {
      get().showToast('URL invalide : utilise une URL HTTPS Omnes Education (planning-paris.omneseducation.com).');
      return false;
    }

    get().updateStorageSettings({ personalPlanningUrl: url });
    const res = await fetchPlanningIcsViaBridge(url);
    if (!res.ok || !res.icsText) {
      get().showToast(res.error || 'Synchronisation Planning Omnes indisponible (importe ton fichier .ics en secours).');
      return false;
    }

    const imported = get().importIcsSchedule(res.icsText);
    // Re-apply existing mail schedule diffs onto freshly synced schedule
    const diffed = ingestMessagesAndApplyScheduleDiffs([], get().mails, get().schedule, get().subjects);
    set({ mails: diffed.mails, schedule: diffed.schedule });
    persist(get());
    return imported.count > 0;
  },

  syncMailsFromSources: async () => {
    const incoming: Array<{
      id?: string;
      sender: string;
      subject: string;
      body: string;
      source: 'Boostcamp' | 'Outlook';
      at?: string;
      courseTitle?: string;
    }> = [];

    const graphRes = await fetchOutlookGraphMails(get().microsoftProviderToken);
    if (graphRes.ok) {
      incoming.push(...graphRes.messages);
    }

    const extStatus = await get().refreshExtensionBridge(false);
    if (extStatus.connected) {
      const pulled = await pullExtensionSnapshot();
      if (pulled.ok && pulled.payload) {
        if (pulled.payload.announcements?.length) incoming.push(...pulled.payload.announcements);
        if (pulled.payload.outlookMails?.length) incoming.push(...pulled.payload.outlookMails);
      }
    }

    if (incoming.length === 0) {
      get().showToast(
        extStatus.connected
          ? 'Aucun nouveau mail détecté (ouvre Outlook Web ou Boostcamp dans Chrome pour capturer tes messages).'
          : graphRes.reason || 'Installe l’extension Chrome PC ou connecte Microsoft Entra ID pour synchroniser tes mails.'
      );
      return 0;
    }

    const res = ingestMessagesAndApplyScheduleDiffs(incoming, get().mails, get().schedule, get().subjects);
    const hwRes = extractHomeworksFromMessages(res.mails, get().homeworks, get().subjects);
    set({ mails: res.mails, schedule: res.schedule, homeworks: hwRes.homeworks });
    persist(get());
    get().showToast(
      `Boîte mail synchronisée : ${res.addedMails} nouveau(x) message(s)` +
        (hwRes.added > 0 ? ` · +${hwRes.added} devoir(s) détecté(s)` : '') +
        (res.updatedEvents > 0 ? ` · ${res.updatedEvents} cours EDT mis à jour` : '')
    );
    return res.addedMails;
  },

  runBoostcampSyncFromHome: async () => {
    if (get().simulatedOffline) {
      get().showToast('Mode hors ligne actif — lecture depuis le cache local');
      return;
    }
    if (get().syncing) return;

    set({
      syncing: true,
      syncProgress: 8,
      syncStatusText: 'Détection du pont Extension Chrome BetterBoostcamp v6…',
    });

    const bridge = await get().refreshExtensionBridge(false);

    if (!bridge.connected) {
      const hasCourses = get().files.length > 0 || get().subjects.length > 0;
      const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      if (get().demoMode) {
        set({
          syncing: false,
          syncProgress: 100,
          boostcampSynced: true,
          syncStatusText: `Mode Démo actif (${get().subjects.length} matières, ${get().files.length} supports)`,
          lastSyncLabel: `Aujourd’hui · ${nowTime}`,
        });
        setTimeout(() => set({ syncProgress: null }), 1000);
        return;
      }

      set({
        syncing: false,
        syncProgress: null,
        syncStatusText: hasCourses
          ? 'Extension Chrome PC non détectée — tes cours déjà enregistrés dans le site restent accessibles hors ligne.'
          : 'Extension Chrome v6 non détectée sur cet appareil. Charge l’extension dans Chrome (chrome://extensions) ou importe tes PDF manuellement.',
      });
      get().showToast('Extension Chrome PC requise pour aspirer Boostcamp (ou importe tes PDF localement)');
      return;
    }

    set({
      syncProgress: 20,
      syncStatusText: `Extension v${bridge.version} connectée — aspiration des cours Boostcamp & groupe TD…`,
    });

    const syncRes = await requestBoostcampSyncViaBridge({ openTabIfMissing: true });
    if (!syncRes.ok || !syncRes.payload) {
      // Fallback: ingest whatever was already cached in chrome.storage.local (including v5 migration)
      const fallback = await pullExtensionSnapshot();
      if (fallback.ok && fallback.payload && fallback.payload.courses.length > 0) {
        await get().ingestBoostcampSyncPayload(fallback.payload, false);
        set({ syncing: false, syncProgress: 100 });
        setTimeout(() => set({ syncProgress: null }), 1200);
        return;
      }
      set({
        syncing: false,
        syncProgress: null,
        syncStatusText:
          syncRes.error || 'Connecte-toi sur boostcamp.omneseducation.com dans Chrome puis relance la synchronisation.',
      });
      get().showToast(syncRes.error || 'Connecte-toi d’abord sur Boostcamp dans Chrome');
      return;
    }

    await get().ingestBoostcampSyncPayload(syncRes.payload, false);

    // Pre-cache up to 6 Boostcamp files immediately into IndexedDB so courses work even when extension is closed
    const toPreCache = get()
      .files.filter((f) => Boolean(f.sourceUrl) && !f.hasBinaryBlob && f.ext === 'PDF')
      .slice(0, 6);
    if (toPreCache.length > 0) {
      for (let i = 0; i < toPreCache.length; i += 1) {
        set({
          syncProgress: 75 + Math.round(((i + 1) / toPreCache.length) * 25),
          syncStatusText: `Stockage PDF dans le site (${i + 1}/${toPreCache.length}) : ${toPreCache[i].title}`,
        });
        await get().downloadBoostcampFileOffline(toPreCache[i].id);
      }
    }

    set({ syncing: false, syncProgress: 100 });
    setTimeout(() => set({ syncProgress: null }), 1200);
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
    // If this file was indexed from Boostcamp without its binary yet and extension is connected, fetch & cache it permanently into IndexedDB!
    if (f?.sourceUrl && !f.hasBinaryBlob && get().extensionStatus.connected) {
      void get().downloadBoostcampFileOffline(fileId);
    }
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

  toggleSubjectPinned: (id) => {
    set((s) => ({
      subjects: s.subjects.map((sub) => (sub.id === id ? { ...sub, pinned: !sub.pinned } : sub)),
    }));
    persist(get());
  },

  toggleSubjectHidden: (id) => {
    set((s) => ({
      subjects: s.subjects.map((sub) => (sub.id === id ? { ...sub, hidden: !sub.hidden } : sub)),
      selectedCourseSubjectId: s.selectedCourseSubjectId === id ? 'all' : s.selectedCourseSubjectId,
    }));
    persist(get());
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
    const diffed = ingestMessagesAndApplyScheduleDiffs([], get().mails, events, get().subjects);
    set({ schedule: diffed.schedule, mails: diffed.mails });
    persist(get());
    get().showToast(
      `${events.length} séance(s) importée(s) depuis Planning Omnes (.ics)` +
        (diffed.updatedEvents > 0 ? ` · ${diffed.updatedEvents} alerte(s) mail appliquée(s)` : '')
    );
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

  // ---------------- PROFILE & AUTH (LOT 2 SUPABASE + PASSKEYS) ----------------
  updateProfile: (patch) => {
    set((s) => ({ profile: { ...s.profile, ...patch } }));
    const uid = get().cloudUserId;
    if (uid) void updateServerProfile(uid, patch);
    persist(get());
  },

  completeOnboarding: (email, pseudo, authMethod, tdGroup) => {
    const cleanEmail = email.trim().toLowerCase();
    const { firstName, lastName } = deriveNameFromEmail(cleanEmail || 'etudiant.ece@edu.ece.fr');
    markDeviceSignedIn();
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
    const uid = get().cloudUserId;
    if (uid) {
      void updateServerProfile(uid, { pseudo: get().profile.pseudo });
    }
    persist(get());
    get().showToast(`Bienvenue ${firstName} · Lance la synchronisation Boostcamp sur Accueil`);
  },

  syncFromSupabaseSession: async (session) => {
    if (!session?.user) {
      set({
        cloudUserId: null,
        cloudConnected: false,
        microsoftProviderToken: null,
        enrolledPasskeys: [],
        devPasskeyUnlockedUntil: null,
      });
      return;
    }

    const uid = session.user.id;
    const providerToken = session.provider_token ?? null;
    const [serverProf, cloudWs, passkeys, cloudSigs] = await Promise.all([
      fetchServerProfile(uid),
      pullCloudWorkspace<Partial<RealWorkspaceSlice>>(uid),
      listMyPasskeys(uid),
      fetchCloudSupportSignatures(),
    ]);

    const email = serverProf?.email ?? session.user.email ?? '';
    const derived = deriveNameFromEmail(email || 'etudiant.ece@edu.ece.fr');
    const role: UserRole = serverProf?.role ?? 'student';

    const nextProfile: UserProfile = {
      ...get().profile,
      email,
      firstName: serverProf?.first_name || derived.firstName,
      lastName: serverProf?.last_name || derived.lastName,
      pseudo: serverProf?.pseudo || get().profile.pseudo || `${derived.firstName.toLowerCase()}_ece`,
      promo: serverProf?.promo || get().profile.promo,
      semester: serverProf?.semester || get().profile.semester || 'Semestre 1',
      tdGroup: serverProf?.td_group || '',
      tdVerified: Boolean(serverProf?.td_verified),
      authMethod: session.user.app_metadata?.provider === 'azure' ? 'microsoft' : 'otp',
      role, // Strictly server-verified role!
      bio: serverProf?.bio ?? get().profile.bio,
      bannerId: serverProf?.banner_id || get().profile.bannerId,
      ringId: serverProf?.ring_id || get().profile.ringId,
      promoBadges: serverProf?.promo_badges ?? get().profile.promoBadges,
      onboardingDone: true,
    };

    const wsPatch: Partial<RealWorkspaceSlice> =
      cloudWs?.payload && cloudWs.academicYear === get().academicYear && !get().demoMode
        ? {
            subjects: cloudWs.payload.subjects ?? get().subjects,
            files: cloudWs.payload.files ?? get().files,
            exams: cloudWs.payload.exams ?? get().exams,
            schedule: cloudWs.payload.schedule ?? get().schedule,
            homeworks: cloudWs.payload.homeworks ?? get().homeworks,
            grades: cloudWs.payload.grades ?? get().grades,
            mails: cloudWs.payload.mails ?? get().mails,
            packs: cloudWs.payload.packs ?? get().packs,
            boostcampSynced: cloudWs.payload.boostcampSynced ?? get().boostcampSynced,
          }
        : {};

    markDeviceSignedIn();
    const dismissedPrompt =
      typeof window !== 'undefined' && window.sessionStorage.getItem('bb_passkey_prompt_dismissed') === '1';
    const shouldPromptPasskeySetup = passkeys.length === 0 && isPasskeySupported() && !dismissedPrompt;

    set({
      cloudUserId: uid,
      cloudConnected: true,
      microsoftProviderToken: providerToken,
      enrolledPasskeys: passkeys,
      devPasskeyRequired: Boolean(serverProf?.dev_passkey_required),
      profile: nextProfile,
      onboardingOpen: false,
      passkeySetupPromptOpen: shouldPromptPasskeySetup,
      supportSignatures: cloudSigs.length > 0 ? cloudSigs : get().supportSignatures,
      ...wsPatch,
    });

    if (role === 'admin' || role === 'dev') {
      const [users, logs] = await Promise.all([fetchManagedUsersCloud(), fetchAuditLogCloud()]);
      set({ managedUsers: users, auditLog: logs });
    }

    persist(get());
  },

  registerPasskeyOnDevice: async (deviceName) => {
    const res = await registerDevicePasskey(deviceName);
    if (!res.ok) {
      get().showToast(res.error);
      return false;
    }
    const uid = get().cloudUserId;
    if (uid) {
      const next = await listMyPasskeys(uid);
      set({ enrolledPasskeys: next, passkeySetupPromptOpen: false });
    } else {
      set({ passkeySetupPromptOpen: false });
    }
    get().showToast('Passkey (Apple / Google / Microsoft) activée sur cet appareil');
    return true;
  },

  removePasskey: async (credentialId) => {
    const { error } = await deleteMyPasskey(credentialId);
    if (error) {
      get().showToast(error);
      return;
    }
    set((s) => ({
      enrolledPasskeys: s.enrolledPasskeys.filter((p) => p.id !== credentialId),
    }));
    get().showToast('Clé d’accès supprimée');
  },

  toggleDevPasskeyLock: async () => {
    const next = !get().devPasskeyRequired;
    const uid = get().cloudUserId;
    set({ devPasskeyRequired: next });
    if (uid) await updateServerProfile(uid, { devPasskeyRequired: next });
    get().showToast(
      next
        ? 'Double verrou Touch ID activé pour les actions critiques de Console Dev'
        : 'Double verrou Touch ID désactivé'
    );
  },

  verifyDevTouchId: async () => {
    const email = get().profile.email;
    const res = await verifyDevStepUpPasskey(email);
    if (!res.ok) {
      get().showToast(res.error);
      return false;
    }
    set({ devPasskeyUnlockedUntil: Date.now() + 15 * 60_000 });
    get().showToast('Console Dev déverrouillée par Touch ID (15 min)');
    return true;
  },

  signOutUser: async () => {
    await signOutCloud();
    set({
      cloudUserId: null,
      cloudConnected: false,
      microsoftProviderToken: null,
      enrolledPasskeys: [],
      devPasskeyUnlockedUntil: null,
      profile: EMPTY_PROFILE,
      onboardingOpen: true,
      view: 'home',
    });
    persist(get());
    get().showToast('Déconnecté de BetterBoostcamp');
  },

  unlockLocalDevRole: () => {
    if (isSupabaseConfigured) {
      get().showToast('En production, le rôle dev est attribué exclusivement côté serveur (Supabase).');
      return;
    }
    set((s) => ({
      profile: {
        ...s.profile,
        role: 'dev',
        onboardingDone: true,
      },
      onboardingOpen: false,
    }));
    persist(get());
    get().showToast('Accès Console Dev local activé (mode pré-Supabase)');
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
    const { profile, supportSignatures, mySignatureReceipt, cloudUserId } = get();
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
    if (cloudUserId && isSupabaseConfigured) {
      const { error } = await insertCloudSupportSignature(cloudUserId, sig);
      if (error) {
        get().showToast(`Signature déjà enregistrée ou refusée : ${error}`);
        return;
      }
    }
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
    const uid = get().cloudUserId;
    if (uid && isSupabaseConfigured) {
      void deleteCloudSupportSignature(uid);
    }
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
    const token = get().microsoftProviderToken;
    const nowLabel = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    if (!token) {
      set((s) => ({
        storageSettings: { ...s.storageSettings, lastOneDriveSync: `Prêt (${nowLabel})` },
      }));
      persist(get());
      get().showToast('Connecte-toi via Microsoft Entra ID (@edu.ece.fr) pour pousser les fichiers vers ton OneDrive 1 To');
      return;
    }
    void (async () => {
      const probe = await probeOneDriveAccess(token);
      if (!probe.ok) {
        get().showToast(probe.error ?? 'Accès OneDrive indisponible');
        return;
      }
      const { files, subjects, storageSettings } = get();
      const targetFiles =
        storageSettings.oneDriveScope === 'all'
          ? files
          : files.filter((f) => storageSettings.oneDriveSubjectIds.includes(f.subjectId));
      let uploaded = 0;
      for (const f of targetFiles) {
        const rec = await loadFileBlob(f.id);
        if (!rec?.blob) continue;
        const subjName = subjects.find((s) => s.id === f.subjectId)?.name ?? 'Cours';
        const res = await uploadFileToOneDrive({
          providerToken: token,
          subjectName: subjName,
          fileName: f.title,
          blob: rec.blob,
        });
        if (res.ok) uploaded += 1;
      }
      set((s) => ({
        storageSettings: { ...s.storageSettings, lastOneDriveSync: `Aujourd’hui · ${nowLabel}` },
      }));
      persist(get());
      get().showToast(`${uploaded} fichier(s) synchronisé(s) sur OneDrive ECE`);
    })();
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
    const nextAnn = { ...get().announcement, ...patch, updatedBy: actor };
    set((s) => ({
      announcement: nextAnn,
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
    if (isSupabaseConfigured && get().cloudUserId) {
      void saveGlobalConfig('announcement', nextAnn, actor);
    }
    persist(get());
    get().showToast('Bandeau d’annonce mis à jour');
  },

  toggleFeatureFlag: (flag) => {
    const actor = get().profile.email || 'dev@edu.ece.fr';
    const nextVal = !get().flags[flag];
    const nextFlags = { ...get().flags, [flag]: nextVal };
    set((s) => ({
      flags: nextFlags,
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
    if (isSupabaseConfigured && get().cloudUserId) {
      void saveGlobalConfig('feature_flags', nextFlags, actor);
    }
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
    if (isSupabaseConfigured && get().cloudUserId) {
      void setUserRoleCloud(userId, role).then(({ error }) => {
        if (error) {
          get().showToast(`Refus serveur : ${error}`);
          return;
        }
        set((s) => ({
          managedUsers: s.managedUsers.map((u) => (u.id === userId ? { ...u, role } : u)),
        }));
        get().showToast(`Rôle serveur mis à jour : ${role}`);
      });
      return;
    }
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
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(remoteSelectors);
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
    if (isSupabaseConfigured && get().cloudUserId) {
      void saveGlobalConfig('remote_selectors', parsedJson, actor);
    }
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
