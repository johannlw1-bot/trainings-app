// Umstellung eines Plans mit zwei Listen (Oberkörper/Unterkörper) auf die vier Trainingstage.
// Reine Funktionen, das Schreiben steht in dayPlanDb.ts.
import type { Day, Exercise, Id, PlanEntry } from '../db';
import type { Targets } from './plan';
import { normalizeName, sameName } from './plan';
import { DEFAULT_PLAN, PLAN_DAYS } from './seed';

/** Hat der Plan noch Einträge aus der Zeit der zwei Listen? */
export function hasTwoListPlan(entries: PlanEntry[]): boolean {
  return entries.some((entry) => entry.split === 'lower');
}

const words = (name: string) =>
  normalizeName(name)
    .toLocaleLowerCase('de')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const startsWith = (long: string, short: string) => `${long} `.startsWith(`${short} `);

/**
 * Sucht die vorhandene Übung zu einem Namen des Plans. Erst der gleiche Name, sonst ein Name, der
 * mit dem anderen beginnt („Seitheben (Maschine/Kabel)“ zu „Seitheben“), der ähnlichste zuerst.
 * Nur der Anfang zählt, weil ein Wort davor die Übung ändert („Reverse Butterfly“).
 * Übungen, die genau einem anderen Namen des Plans entsprechen, kommen dafür nicht in Frage
 * („Reverse Butterfly“ ist nicht „Butterfly“, wenn es „Butterfly“ selbst gibt).
 */
export function findExercise(name: string, exercises: Exercise[], planNames: string[] = []): Exercise | undefined {
  const pick = (list: Exercise[]) => list.find((exercise) => !exercise.archived) ?? list[0];
  const exact = exercises.filter((exercise) => sameName(exercise.name, name));
  if (exact.length) return pick(exact);

  const target = words(name);
  const reserved = (exercise: Exercise) =>
    planNames.some((other) => !sameName(other, name) && sameName(other, exercise.name));
  const similar = exercises
    .filter((exercise) => !reserved(exercise))
    .filter((exercise) => {
      const candidate = words(exercise.name);
      return startsWith(candidate, target) || startsWith(target, candidate);
    })
    .sort((a, b) => Math.abs(a.name.length - name.length) - Math.abs(b.name.length - name.length));
  return pick(similar);
}

export interface DayEntry {
  day: Day;
  order: number;
  /** Name aus dem festen Plan */
  name: string;
  /** Die vorhandene Übung, oder undefined, wenn sie neu angelegt werden muss */
  exerciseId?: Id;
  targets: Targets;
}

export interface DayPlanChange {
  entries: DayEntry[];
  /** Übungen, die im neuen Plan nicht mehr vorkommen */
  unusedExerciseIds: Id[];
}

/**
 * Ordnet die Übungen des alten Plans den vier Tagen des festen Plans zu. Sätze und Aufwärmsätze
 * kommen aus dem festen Plan (sie gelten pro Tag), der Wiederholungsbereich einer vorhandenen
 * Übung bleibt, wie er war.
 */
export function planForDays(exercises: Exercise[], entries: PlanEntry[]): DayPlanChange {
  const planNames = PLAN_DAYS.flatMap((day) => DEFAULT_PLAN[day].map((item) => item.name));
  const result: DayEntry[] = [];
  const used = new Set<Id>();
  for (const day of PLAN_DAYS) {
    for (const [order, item] of DEFAULT_PLAN[day].entries()) {
      const exercise = findExercise(item.name, exercises, planNames);
      const old = exercise && entries.find((entry) => entry.exerciseId === exercise.id);
      if (exercise) used.add(exercise.id);
      result.push({
        day,
        order,
        name: item.name,
        exerciseId: exercise?.id,
        targets: {
          warmupSets: item.warmupSets,
          targetSets: item.sets,
          targetRepsMin: old ? old.targetRepsMin : item.reps[0],
          targetRepsMax: old ? old.targetRepsMax : item.reps[1],
        },
      });
    }
  }
  const planned = new Set(entries.map((entry) => entry.exerciseId));
  const unusedExerciseIds = exercises
    .filter((exercise) => planned.has(exercise.id) && !used.has(exercise.id))
    .map((exercise) => exercise.id);
  return { entries: result, unusedExerciseIds };
}
