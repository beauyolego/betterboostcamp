import { create } from 'zustand';
import {
  buildInitialSupportSignatures,
  DEFAULT_PROFILE,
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
import { clearWorkspaceSnapshot, loadWorkspaceSnapshot, saveWorkspaceSnapshot } from '@/adapters/db';
import { createChainedSignature, deriveNameFromEmail, GENESIS_HASH } from '@/lib/petition';
import type {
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

interface PersistedData {
  theme: ThemeMode;
  profile: UserProfile;
  homeworks: HomeworkItem[];
  grades: GradeSubject[];
  mails: MailItem[];
  packs: QcmPack[];
  tdChannels: TdChannel[];
  projects: ProjectItem[];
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
}

interface AppStore extends PersistedData {
  hydrated: boolean;
  view: AppView;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  cmdOpen: boolean;
  supportModalOpen: boolean;
  onboardingOpen: boolean;
  syncing: boolean;
  lastSyncLabel: string;
  toast: string | null;
  selectedMailId: string;
  selectedCourseSubjectId: string;
  activePdfModal: { fileId: string; page: number } | null;
  activeQcm: ActiveQcmSession | null;
  simulatedRole: UserRole | null;
  simulatedOffline: boolean;
  devMobilePreview: boolean;
  subjects: Subject[];
  files: CourseFile[];
  exams: ExamItem[];
  schedule: ScheduleEvent[];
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
  openMail: (mailId: string) => void;
  jumpToCourseSubject: (subjectId: string) => void;
  openPdfReader: (fileId: string, page?: number) => void;
  closePdfReader: () => void;

  // Data actions
  toggleHomework: (id: string) => void;
  addHomework: (title: string, subjectId: string, dueLabel: string) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  completeOnboarding: (email: string, pseudo: string, authMethod: UserProfile['authMethod']) => void;
  updateApiSettings: (patch: Partial<ApiSettings>) => void;
  setMailPriority: (mailId: string, p: MailItem['priority']) => void;
  toggleMailRead: (mailId: string) => void;
  addGradeItem: (subjectId: string, label: string, value: number, weight: number) => void;
  sendTdMessage: (channelId: string, text: string, sharedPackId?: string) => void;
  toggleProjectTask: (projectId: string, taskId: string) => void;
  addProjectTask: (projectId: string, title: string) => void;
  sendProjectMessage: (projectId: string, text: string) => void;

  // QCM actions
  startQcmSession: (packId: string, mode: ActiveQcmSession['mode']) => void;
  startQcmForSubject: (subjectId: string) => void;
  exitQcmSession: () => void;
  answerQcm: (questionId: string, choiceIdx: number) => void;
  nextQcmQuestion: () => void;
  prevQcmQuestion: () => void;
  toggleQcmPdf: () => void;
  pulseQcmCitation: (fileId: string, page: number) => void;
  setQcmMicroPrompt: (questionId: string, kind: 'example' | 'whyWrong' | 'similar' | null) => void;
  toggleQuestionReview: (packId: string, questionId: string) => void;
  reportQcmQuestion: (packId: string, questionId: string) => void;
  addQcmPack: (pack: QcmPack) => void;
  mergePacks: (packIds: string[], title: string) => void;
  sharePackToTd: (packId: string) => void;

  // Support Petition
  signSupportPetition: (anonymous: boolean) => Promise<void>;
  revokeSupportSignature: () => void;

  // Admin & Dev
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
    profile: state.profile,
    homeworks: state.homeworks,
    grades: state.grades,
    mails: state.mails,
    packs: state.packs,
    tdChannels: state.tdChannels,
    projects: state.projects,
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
  };
  void saveWorkspaceSnapshot(snapshot);
}

export const useAppStore = create<AppStore>((set, get) => ({
  hydrated: false,
  theme: 'dark',
  view: 'home',
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  cmdOpen: false,
  supportModalOpen: false,
  onboardingOpen: false,
  syncing: false,
  lastSyncLabel: 'il y a 4 min',
  toast: null,
  selectedMailId: 'm1',
  selectedCourseSubjectId: 'all',
  activePdfModal: null,
  activeQcm: null,
  simulatedRole: null,
  simulatedOffline: false,
  devMobilePreview: false,

  profile: DEFAULT_PROFILE,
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
  supportSignatures: [],
  mySignatureReceipt: null,
  announcement: INITIAL_ANNOUNCEMENT,
  flags: INITIAL_FLAGS,
  managedUsers: INITIAL_MANAGED_USERS,
  auditLog: INITIAL_AUDIT_LOG,
  reports: INITIAL_REPORTS,
  tdRequests: INITIAL_TD_REQUESTS,
  parserHealth: INITIAL_PARSER_HEALTH,
  remoteSelectors: INITIAL_REMOTE_SELECTORS,
  apiSettings: INITIAL_API_SETTINGS,
  storageSettings: INITIAL_STORAGE_SETTINGS,
  mobilePreLoginSeen: false,

  hydrate: async () => {
    const saved = await loadWorkspaceSnapshot<Partial<PersistedData>>();
    const seedSignatures = await buildInitialSupportSignatures();
    const theme = saved?.theme ?? 'dark';
    document.documentElement.dataset.theme = theme;
    set((prev) => ({
      ...prev,
      ...saved,
      theme,
      supportSignatures: saved?.supportSignatures?.length ? saved.supportSignatures : seedSignatures,
      hydrated: true,
    }));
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
    toastTimer = setTimeout(() => set({ toast: null }), 2600);
  },

  triggerSync: () => {
    if (get().simulatedOffline) {
      get().showToast('Mode hors ligne actif — lecture depuis le cache local');
      return;
    }
    set({ syncing: true });
    setTimeout(() => {
      set({ syncing: false, lastSyncLabel: 'à l’instant' });
      get().showToast('Synchronisation terminée (mode démo local)');
    }, 900);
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
      : (f?.contentPages[0]?.page ?? page);
    set({ activePdfModal: { fileId, page: targetPage } });
  },

  closePdfReader: () => set({ activePdfModal: null }),

  toggleHomework: (id) => {
    set((s) => ({
      homeworks: s.homeworks.map((h) =>
        h.id === id
          ? { ...h, done: !h.done, urgency: !h.done ? 'done' : 'upcoming' }
          : h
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

  updateProfile: (patch) => {
    set((s) => ({ profile: { ...s.profile, ...patch } }));
    persist(get());
  },

  completeOnboarding: (email, pseudo, authMethod) => {
    const { firstName, lastName } = deriveNameFromEmail(email);
    set((s) => ({
      profile: {
        ...s.profile,
        email: email.trim().toLowerCase(),
        firstName,
        lastName,
        pseudo: pseudo.trim().replace(/^@/, '') || s.profile.pseudo,
        authMethod,
        tdVerified: true,
        onboardingDone: true,
      },
      onboardingOpen: false,
      view: 'home',
    }));
    persist(get());
    get().showToast(`Bienvenue ${firstName} · Accès direct à Accueil`);
  },

  updateApiSettings: (patch) => {
    set((s) => ({ apiSettings: { ...s.apiSettings, ...patch } }));
    persist(get());
  },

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
    set((s) => ({
      grades: s.grades.map((g) =>
        g.subjectId === subjectId
          ? {
              ...g,
              items: [...g.items, { id: `g-${Date.now()}`, label: label.trim(), value, weight }],
            }
          : g
      ),
    }));
    persist(get());
    get().showToast('Note ajoutée au calcul Mode B');
  },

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
    const pseudo = `@${get().profile.pseudo}`;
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
    const pseudo = `@${get().profile.pseudo}`;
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
        showPdf: !isMob,
        activePdfFileId: firstQ.fileId ?? pack.fileId ?? 'f1',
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
          authorEmail: s.profile.email,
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
      email: profile.email,
      promo: profile.promo,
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
    get().showToast('Cours synchronisés vers OneDrive ECE / BetterBoostcamp-Cours');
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
    const actor = get().profile.email;
    set((s) => ({
      announcement: { ...s.announcement, ...patch, updatedBy: actor },
      auditLog: [
        {
          id: `au-${Date.now()}`,
          at: 'À l’instant',
          actor,
          action: patch.active === false ? 'Bandeau d’annonce désactivé' : `Bandeau global mis à jour`,
        },
        ...s.auditLog,
      ],
    }));
    persist(get());
    get().showToast('Bandeau d’annonce mis à jour');
  },

  toggleFeatureFlag: (flag) => {
    const actor = get().profile.email;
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
    const actor = get().profile.email;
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
    const actor = get().profile.email;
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
    const actor = get().profile.email;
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
    const actor = get().profile.email;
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
    const seedSignatures = await buildInitialSupportSignatures();
    set({
      profile: DEFAULT_PROFILE,
      homeworks: INITIAL_HOMEWORKS,
      grades: INITIAL_GRADES,
      mails: INITIAL_MAILS,
      packs: INITIAL_PACKS,
      tdChannels: INITIAL_TD_CHANNELS,
      projects: INITIAL_PROJECTS,
      supportSignatures: seedSignatures,
      mySignatureReceipt: null,
      announcement: INITIAL_ANNOUNCEMENT,
      flags: INITIAL_FLAGS,
      managedUsers: INITIAL_MANAGED_USERS,
      auditLog: INITIAL_AUDIT_LOG,
      reports: INITIAL_REPORTS,
      tdRequests: INITIAL_TD_REQUESTS,
      remoteSelectors: INITIAL_REMOTE_SELECTORS,
      apiSettings: INITIAL_API_SETTINGS,
      storageSettings: INITIAL_STORAGE_SETTINGS,
      mobilePreLoginSeen: false,
      simulatedRole: null,
      simulatedOffline: false,
      devMobilePreview: false,
    });
    get().showToast('Données locales effacées et réinitialisées');
  },
}));
