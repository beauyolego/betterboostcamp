import type { GradeItem, GradeSubject } from './types';

/**
 * Mode B strict (règle ECE validée) :
 * - Chaque matière possède un coefficient entier (coef)
 * - À l'intérieur d'une matière, chaque note a son poids décimal (weight)
 */
export function computeSubjectAverage(items: GradeItem[]): number | null {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const item of items) {
    if (Number.isFinite(item.value) && Number.isFinite(item.weight) && item.weight > 0) {
      weightedSum += item.value * item.weight;
      totalWeight += item.weight;
    }
  }
  if (totalWeight <= 0) return null;
  return weightedSum / totalWeight;
}

export function computeSemesterAverage(subjects: GradeSubject[]): {
  average: number | null;
  totalCoef: number;
  gradedCount: number;
} {
  let weightedSum = 0;
  let totalCoef = 0;
  let gradedCount = 0;

  for (const subj of subjects) {
    const avg = computeSubjectAverage(subj.items);
    if (avg !== null && subj.coef > 0) {
      weightedSum += avg * subj.coef;
      totalCoef += subj.coef;
      gradedCount += 1;
    }
  }

  return {
    average: totalCoef > 0 ? weightedSum / totalCoef : null,
    totalCoef,
    gradedCount,
  };
}

/**
 * Simulateur d'objectif de note (« Combien il me faut au partiel ? ») :
 * Calcule la note minimale requise sur une nouvelle épreuve (de poids `examWeight` dans la matière `targetSubjectId`)
 * pour atteindre `targetSemesterAverage` au semestre.
 */
export function computeRequiredGradeForTarget(params: {
  subjects: GradeSubject[];
  targetSubjectId: string;
  examWeight: number;
  targetSemesterAverage: number;
}): {
  requiredGrade: number;
  achievable: boolean;
  alreadyMet: boolean;
  newSubjectAverageNeeded: number;
} | null {
  const { subjects, targetSubjectId, examWeight, targetSemesterAverage } = params;
  if (examWeight <= 0) return null;

  const targetSubject = subjects.find((s) => s.subjectId === targetSubjectId);
  if (!targetSubject || targetSubject.coef <= 0) return null;

  let otherWeightedSum = 0;
  let totalCoef = targetSubject.coef;

  for (const s of subjects) {
    if (s.subjectId === targetSubjectId) continue;
    const avg = computeSubjectAverage(s.items);
    if (avg !== null && s.coef > 0) {
      otherWeightedSum += avg * s.coef;
      totalCoef += s.coef;
    }
  }

  // targetSemesterAverage * totalCoef = otherWeightedSum + newSubjectAvg * targetSubject.coef
  const newSubjectAverageNeeded =
    (targetSemesterAverage * totalCoef - otherWeightedSum) / targetSubject.coef;

  let existingWeightedSum = 0;
  let existingWeight = 0;
  for (const it of targetSubject.items) {
    if (it.weight > 0) {
      existingWeightedSum += it.value * it.weight;
      existingWeight += it.weight;
    }
  }

  const totalSubjectWeight = existingWeight + examWeight;
  const requiredGrade =
    (newSubjectAverageNeeded * totalSubjectWeight - existingWeightedSum) / examWeight;

  return {
    requiredGrade,
    achievable: requiredGrade <= 20,
    alreadyMet: requiredGrade <= 0,
    newSubjectAverageNeeded,
  };
}

export function formatFrenchGrade(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(2).replace('.', ',')}/20`;
}
