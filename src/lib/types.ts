export type ThemeMode = 'dark' | 'light';
export type UserRole = 'student' | 'admin' | 'dev';

export type AppView =
  | 'home'
  | 'courses'
  | 'qcm'
  | 'calendar'
  | 'homework'
  | 'grades'
  | 'mail'
  | 'forum'
  | 'feedback'
  | 'td'
  | 'projects'
  | 'assos'
  | 'profile'
  | 'sync'
  | 'settings'
  | 'admin'
  | 'dev';

export type PromoLevel = 'ING1' | 'ING2' | 'ING3' | 'ING4' | 'ING5' | 'AUTRE';
export type CampusBuilding = 'Eiffel 1' | 'Eiffel 2' | 'Eiffel 3' | 'Eiffel 4' | 'Coeur Defense';
export type CampusAlertCategory = 'free_room' | 'study_crowd' | 'dining_crowd' | 'gear_loan';

export interface ForumReplyItem {
  id: string;
  postId: string;
  authorName: string;
  body: string;
  upvotes: number;
  createdAt: string;
}

export interface ForumPostItem {
  id: string;
  authorId?: string;
  authorName: string;
  promo: PromoLevel;
  subjectName: string;
  title: string;
  body: string;
  resolved: boolean;
  upvotes: number;
  createdAt: string;
  replies: ForumReplyItem[];
}

export interface CampusAlertItem {
  id: string;
  authorName: string;
  category: CampusAlertCategory;
  campus: CampusBuilding;
  locationLabel: string;
  crowdLevel: string;
  details: string;
  status: 'active' | 'occupied' | 'resolved';
  confirmations: number;
  expiresAt: string;
  createdAt: string;
}

export interface PromoQcmItem {
  id: string;
  authorName: string;
  promo: PromoLevel;
  subjectName: string;
  title: string;
  questionCount: number;
  pack: QcmPack;
  downloads: number;
  createdAt: string;
}

export interface UserFeedbackEntry {
  id: string;
  promo: string;
  q1Feeling: string;
  q2Sync: string;
  q3Useful: string;
  q4Missing: string;
  q5Comment: string;
  createdAt: string;
}

export type PublicRoute = 'landing' | 'app' | 'privacy' | 'support';

export interface UserProfile {
  email: string;
  firstName: string;
  lastName: string;
  pseudo: string;
  promo: string;
  semester: string;
  tdGroup: string;
  tdVerified: boolean;
  authMethod: 'microsoft' | 'otp' | 'demo';
  role: UserRole;
  bio: string;
  bannerId: string;
  ringId: string;
  promoBadges: string[];
  onboardingDone: boolean;
}

export interface Subject {
  id: string;
  name: string;
  shortName: string;
  dot: string;
  space: 'courses' | 'toolbox' | 'catalog';
  semesterTag?: 'S1' | 'S2' | 'toolbox';
  academicYear?: string;
  teachers?: string[];
  pedagogicalProfile?: 'sciences' | 'code' | 'theory';
  boostcampCourseId?: string;
  boostcampUrl?: string;
  pinned?: boolean;
  hidden?: boolean;
  coef: number;
}

export interface PdfPageContent {
  page: number;
  heading: string;
  paragraphs: string[];
  highlight?: string;
}

export interface CourseFile {
  id: string;
  subjectId: string;
  title: string;
  ext: 'PDF' | 'IPYNB' | 'C' | 'ZIP' | 'PPTX' | 'DOCX' | 'PY' | 'TXT' | 'IMG' | 'FILE';
  mimeType?: string;
  sizeLabel: string;
  pages: number;
  lastPage: number;
  offline: boolean;
  hasBinaryBlob?: boolean;
  sourceUrl?: string;
  boostcampId?: string;
  academicYear?: string;
  isNew?: boolean;
  folder: string;
  contentPages: PdfPageContent[];
}

export interface QcmQuestion {
  id: string;
  q: string;
  choices: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  explanation: string;
  page: number;
  highlight: string;
  fileId?: string;
  microPrompts?: {
    example: string;
    whyWrong: string;
    similar: string;
  };
  flaggedForReview?: boolean;
  reported?: boolean;
}

export interface QcmPack {
  id: string;
  title: string;
  subjectId: string;
  source: 'generated' | 'imported' | 'merged' | 'td';
  mastery: number;
  fileId?: string;
  sharedToTd?: boolean;
  questions: QcmQuestion[];
}

export interface ExamItem {
  id: string;
  subjectId: string;
  title: string;
  daysLeft: number;
  room: string;
}

export interface ScheduleEvent {
  id: string;
  subjectId: string;
  title: string;
  day: 0 | 1 | 2 | 3 | 4 | 5; // 0=Lun ... 5=Sam
  dateIso?: string; // YYYY-MM-DD for real multi-week iCal schedules
  start: number; // 9.5 = 09:30
  end: number;
  room: string;
  teacher: string;
  status?: 'normal' | 'moved' | 'cancelled' | 'replaced';
  statusNote?: string;
  mailId?: string;
}

export interface HomeworkItem {
  id: string;
  subjectId: string;
  title: string;
  dueLabel: string;
  urgency: 'late' | 'soon' | 'upcoming' | 'done';
  done: boolean;
}

export interface GradeItem {
  id: string;
  label: string;
  value: number;
  weight: number;
}

export interface GradeSubject {
  subjectId: string;
  coef: number;
  items: GradeItem[];
}

export interface MailItem {
  id: string;
  sender: string;
  subject: string;
  snippet: string;
  body: string;
  source: 'Outlook' | 'Boostcamp';
  priority: 'P1' | 'P2' | 'P3';
  at: string;
  read: boolean;
  subjectId?: string;
  scheduleImpact?: {
    eventId: string;
    badge: string;
    summary: string;
  };
}

export interface ChatMessage {
  id: string;
  author: string;
  at: string;
  text: string;
  sharedPackId?: string;
}

export interface TdChannel {
  id: string;
  name: string;
  unread: number;
  messages: ChatMessage[];
}

export interface ProjectTask {
  id: string;
  title: string;
  assignee: string;
  done: boolean;
}

export interface ProjectItem {
  id: string;
  name: string;
  subjectId: string;
  inviteCode: string;
  members: string[];
  tasks: ProjectTask[];
  messages: ChatMessage[];
}

export interface SupportSignature {
  id: string;
  emailHash: string;
  displayLabel: string;
  promo: string;
  anonymous: boolean;
  timestamp: string;
  prevHash: string;
  chainHash: string;
  receiptCode: string;
}

export interface ReportedItem {
  id: string;
  kind: 'message' | 'qcm';
  authorName: string;
  authorEmail: string;
  context: string;
  excerpt: string;
  strikes: number;
  resolved?: boolean;
}

export interface TdChangeRequest {
  id: string;
  studentName: string;
  studentEmail: string;
  fromTd: string;
  toTd: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface ParserHealthItem {
  id: string;
  name: string;
  rate: number;
  status: 'ok' | 'degraded' | 'offline';
  detail: string;
}

export interface GlobalAnnouncement {
  active: boolean;
  level: 'brand' | 'warn' | 'err';
  text: string;
  updatedBy: string;
}

export interface FeatureFlags {
  assosGlyps: boolean;
  canalTd: boolean;
  promoLibrary: boolean;
  maintenanceMode: boolean;
  geminiMultimodal: boolean;
}

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  tdGroup: string;
  role: UserRole;
}

export interface AuditLogEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
}

export interface ApiSettings {
  primaryProvider: 'gemini' | 'groq' | 'github' | 'mistral' | 'openrouter' | 'ollama' | 'openai' | 'anthropic';
  primaryKey: string;
  backupProvider: '' | 'gemini' | 'groq' | 'github';
  backupKey: string;
  customModel: string;
  ollamaUrl: string;
  lastTestedOk?: boolean;
  lastTestedAt?: string | null;
  lastTestedModel?: string | null;
}

export interface AiRearrangeBackup {
  appliedAt: string;
  subjects: Subject[];
  files: CourseFile[];
  exams: ExamItem[];
}

export interface MobileStorageSettings {
  mobileShareEnabled: boolean; // opt-in OFF par défaut pour conserver l'usage PC 100 % local
  oneDriveScope: 'all' | 'selected';
  oneDriveSubjectIds: string[];
  pwaAutoCache: boolean;
  pwaCachedFileIds: string[];
  qrReceivedFileIds: string[];
  lastOneDriveSync: string | null;
  personalPlanningUrl?: string;
}

export interface ExtensionBridgeStatus {
  connected: boolean;
  mode: 'none' | 'web-bridge' | 'extension-page';
  version: string;
  cachedCoursesCount: number;
  cachedFilesCount: number;
  cachedAnnouncementsCount: number;
  detectedTdGroup: string | null;
  legacyV5CoursesCount: number;
  lastBoostcampSyncAt: string | null;
}

export interface BoostcampResourceRaw {
  title: string;
  url: string;
  id?: string;
  kind?: 'file' | 'resource' | 'folder';
  filename?: string;
  section?: string;
  type?: string;
}

export interface BoostcampCourseRaw {
  id: string;
  title: string;
  url: string;
  space?: 'cours' | 'toolbox' | 'catalogue' | 'page';
  parentId?: string;
  teachers?: string[];
  resources: BoostcampResourceRaw[];
  updated?: number;
}

export interface RawExternalMessage {
  id?: string;
  sender: string;
  subject: string;
  body: string;
  source: 'Boostcamp' | 'Outlook';
  at?: string;
  courseTitle?: string;
}

export interface BoostcampHomeworkRaw {
  id?: string;
  title: string;
  dueLabel: string;
  dueIso?: string;
  courseId?: string;
  courseName?: string;
  actionUrl?: string;
}

export interface BoostcampGradeOverviewRaw {
  courseName: string;
  gradeText: string;
}

export interface BoostcampSyncPayload {
  syncedAt: string;
  courses: BoostcampCourseRaw[];
  announcements?: RawExternalMessage[];
  outlookMails?: RawExternalMessage[];
  homeworks?: BoostcampHomeworkRaw[];
  campusOnlineGradesUrl?: string | null;
  campusOnlineGradesHtml?: string | null;
  boostcampOverviewGrades?: BoostcampGradeOverviewRaw[];
  detectedTdGroup?: string | null;
  migratedFromV5?: boolean;
}
