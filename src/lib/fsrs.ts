import type { ExamItem, QcmPack } from './types';

export interface FsrsDailyPlan {
  examTitle: string;
  subjectId: string;
  daysLeft: number;
  totalQuestions: number;
  dailyTarget: number;
  currentMastery: number;
  status: 'calm' | 'focus' | 'urgent';
}

/**
 * Calcule la charge quotidienne de révision FSRS avant les partiels (dès J-14).
 */
export function computeFsrsPlans(exams: ExamItem[], packs: QcmPack[]): FsrsDailyPlan[] {
  return exams
    .filter((ex) => ex.daysLeft <= 14 && ex.daysLeft >= 1)
    .map((ex) => {
      const subjPacks = packs.filter((p) => p.subjectId === ex.subjectId);
      const totalQuestions = subjPacks.reduce((acc, p) => acc + p.questions.length, 0);
      const currentMastery =
        subjPacks.length > 0
          ? Math.round(subjPacks.reduce((acc, p) => acc + p.mastery, 0) / subjPacks.length)
          : 0;

      const remainingWeight = Math.max(0.25, (100 - currentMastery) / 100);
      const effectiveCards = Math.max(12, Math.round(totalQuestions * (1 + remainingWeight)));
      const dailyTarget = Math.max(5, Math.ceil(effectiveCards / ex.daysLeft));
      const status: FsrsDailyPlan['status'] =
        ex.daysLeft <= 4 ? 'urgent' : ex.daysLeft <= 8 ? 'focus' : 'calm';

      return {
        examTitle: ex.title,
        subjectId: ex.subjectId,
        daysLeft: ex.daysLeft,
        totalQuestions,
        dailyTarget,
        currentMastery,
        status,
      };
    });
}
