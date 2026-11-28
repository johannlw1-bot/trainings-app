// Fortschritt einer Übung über die Zeit: schwerstes Arbeitsgewicht oder geschätztes 1RM pro Training.
// Aufwärmsätze zählen nicht mit.
import type { LocalDate } from '../db';
import { daysBetween } from './dates';

export interface ProgressSet {
  weightKg: number;
  reps: number;
  warmup: boolean;
}

export interface ProgressVisit {
  date: LocalDate;
  sets: readonly ProgressSet[];
}

export type ProgressMode = 'weight' | 'oneRepMax';

export interface ProgressPoint {
  date: LocalDate;
  valueKg: number;
}

/**
 * Geschätztes Maximalgewicht für eine Wiederholung nach Epley: Gewicht × (1 + Wdh / 30).
 * Bei einer Wiederholung ist es das Gewicht selbst.
 */
export function estimatedOneRepMax(weightKg: number, reps: number): number {
  if (reps <= 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

/** Wert eines Trainings: das Beste aller Arbeitssätze, oder undefined ohne Arbeitssatz. */
export function visitValue(sets: readonly ProgressSet[], mode: ProgressMode): number | undefined {
  const working = sets.filter((set) => !set.warmup);
  if (working.length === 0) return undefined;
  return Math.max(
    ...working.map((set) => (mode === 'weight' ? set.weightKg : estimatedOneRepMax(set.weightKg, set.reps))),
  );
}

/**
 * Ein Punkt pro Trainingstag, älteste zuerst. Trainings ohne Arbeitssatz fallen weg,
 * zwei Trainings am selben Tag ergeben einen Punkt mit dem besseren Wert.
 */
export function progressSeries(visits: readonly ProgressVisit[], mode: ProgressMode): ProgressPoint[] {
  const byDate = new Map<LocalDate, number>();
  for (const visit of visits) {
    const value = visitValue(visit.sets, mode);
    if (value === undefined) continue;
    byDate.set(visit.date, Math.max(value, byDate.get(visit.date) ?? -Infinity));
  }
  return [...byDate]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, valueKg]) => ({ date, valueKg }));
}

/** Punkte für das Liniendiagramm: x in Tagen ab dem ersten Punkt. */
export function chartPoints(series: readonly ProgressPoint[]): { x: number; y: number }[] {
  const first = series[0]?.date;
  return series.map((point) => ({ x: daysBetween(first, point.date), y: point.valueKg }));
}
