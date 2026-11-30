// Der feste Trainingsplan, der beim ersten Start eingetragen wird. Reine Funktionen, das Eintragen
// steht in cloud.ts (seedDefaultPlan).
import type { Day, Exercise, PlanEntry } from '../db';
import { sameName } from './plan';

export interface SeedExercise {
  name: string;
  warmupSets: number;
  sets: number;
  reps: [min: number, max: number];
}

/**
 * Der Plan seit 30.11.2026: vier Trainingstage. Steht eine Übung an mehreren Tagen, ist es dieselbe
 * Übung (gleicher Name). Aufwärmsätze gelten pro Tag. Die Namen sind die, die im Plan des Nutzers
 * stehen, damit beim Anmelden eines neuen Geräts keine gleichnamigen Übungen doppelt entstehen.
 */
export const DEFAULT_PLAN: Record<Day, SeedExercise[]> = {
  upper: [
    { name: 'Brustpresse', warmupSets: 1, sets: 4, reps: [8, 12] },
    { name: 'Rudern (Maschine)', warmupSets: 1, sets: 4, reps: [8, 12] },
    { name: 'Seitheben', warmupSets: 1, sets: 3, reps: [12, 15] },
    { name: 'Trizeps am Kabelturm', warmupSets: 0, sets: 3, reps: [10, 15] },
    { name: 'Single Arm Sulek Curls', warmupSets: 0, sets: 3, reps: [8, 12] },
  ],
  legs: [
    { name: 'Beinpresse', warmupSets: 1, sets: 4, reps: [8, 12] },
    { name: 'Beinbeuger', warmupSets: 1, sets: 4, reps: [10, 12] },
    { name: 'Beinstrecker', warmupSets: 0, sets: 4, reps: [10, 15] },
    { name: 'Waden an der Beinpresse', warmupSets: 1, sets: 4, reps: [12, 15] },
    { name: 'Bauch (Crunch-Maschine)', warmupSets: 0, sets: 3, reps: [12, 15] },
    { name: 'Abduktoren', warmupSets: 0, sets: 2, reps: [12, 15] },
    { name: 'Adduktoren', warmupSets: 0, sets: 2, reps: [12, 15] },
  ],
  push: [
    { name: 'Brustpresse', warmupSets: 1, sets: 4, reps: [8, 12] },
    { name: 'Schulterpresse', warmupSets: 0, sets: 3, reps: [8, 12] },
    { name: 'Butterfly', warmupSets: 0, sets: 3, reps: [10, 15] },
    { name: 'Seitheben', warmupSets: 0, sets: 3, reps: [12, 15] },
    { name: 'Trizeps am Kabelturm', warmupSets: 0, sets: 3, reps: [10, 15] },
  ],
  pull: [
    { name: 'Rudern (Maschine)', warmupSets: 1, sets: 4, reps: [8, 12] },
    { name: 'Latzug', warmupSets: 0, sets: 4, reps: [8, 12] },
    { name: 'FacePull', warmupSets: 0, sets: 3, reps: [12, 15] },
    { name: 'Bizeps am Kabelturm', warmupSets: 0, sets: 3, reps: [10, 15] },
    { name: 'Reverse Handgelenk-Curls am Kabel', warmupSets: 0, sets: 3, reps: [12, 20] },
  ],
};

export const PLAN_DAYS: readonly Day[] = ['upper', 'legs', 'push', 'pull'];

/** Präfixe der Schlüssel, die Dexie Cloud den Tabellen gibt (`db.cloud.schema[table].idPrefix`). */
export interface IdPrefixes {
  exercises: string;
  planEntries: string;
}

export interface PlanRows {
  exercises: Exercise[];
  planEntries: PlanEntry[];
}

const dayKey = (day: Day) => day[0].toUpperCase() + day.slice(1);

/**
 * Der feste Plan als Zeilen. Die Schlüssel sind fest und privat („#“ + Präfix der Tabelle, z. B.
 * „#exrPlan2Push0“). Tragen iPhone und Mac den Plan beide ein, bevor sie sich abgleichen, sind es
 * dieselben Zeilen und es entsteht beim Abgleich kein doppelter Plan. „Plan2“ trennt sie von den
 * Schlüsseln des alten Plans mit zwei Listen („PlanUpper0“), die anderes bedeuten.
 * Eine Übung an mehreren Tagen bekommt den Schlüssel ihres ersten Platzes.
 */
export function buildDefaultPlan(prefixes: IdPrefixes): PlanRows {
  const rows: PlanRows = { exercises: [], planEntries: [] };
  for (const day of PLAN_DAYS) {
    for (const [order, item] of DEFAULT_PLAN[day].entries()) {
      const key = `Plan2${dayKey(day)}${order}`;
      let exercise = rows.exercises.find((other) => sameName(other.name, item.name));
      if (!exercise) {
        exercise = { id: `#${prefixes.exercises}${key}`, name: item.name, archived: false };
        rows.exercises.push(exercise);
      }
      rows.planEntries.push({
        id: `#${prefixes.planEntries}${key}`,
        split: day,
        exerciseId: exercise.id,
        order,
        warmupSets: item.warmupSets,
        targetSets: item.sets,
        targetRepsMin: item.reps[0],
        targetRepsMax: item.reps[1],
      });
    }
  }
  return rows;
}

/** Inhalt eines Plans ohne Schlüssel, zum Vergleichen. */
function planContent({ exercises, planEntries }: PlanRows): string[] {
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const used = new Set(planEntries.map((entry) => entry.exerciseId));
  const lines = planEntries.map((entry) => {
    const exercise = byId.get(entry.exerciseId);
    return JSON.stringify([
      entry.split,
      entry.order,
      exercise?.name,
      exercise?.archived,
      exercise?.note ?? '',
      entry.warmupSets,
      entry.targetSets,
      entry.targetRepsMin,
      entry.targetRepsMax,
    ]);
  });
  // Übungen ohne Platz im Plan (gelöscht, aber schon trainiert) zählen als Änderung.
  for (const exercise of exercises) if (!used.has(exercise.id)) lines.push(`unplanned:${exercise.name}`);
  return lines.sort();
}

/**
 * Ist der Plan genau der feste Plan, unverändert? Die Schlüssel spielen dabei keine Rolle.
 * Dann kann er vor dem Anmelden weg: Er geht nicht verloren, er ist ja der feste Plan.
 */
export function isUntouchedDefaultPlan(rows: PlanRows): boolean {
  const expected = planContent(buildDefaultPlan({ exercises: '', planEntries: '' }));
  const actual = planContent(rows);
  return actual.length === expected.length && actual.every((line, i) => line === expected[i]);
}
