// Lesen und Ändern des Plans in der Datenbank. Jede Änderung wird sofort gespeichert.
import Dexie from 'dexie';
import { db, type Day, type Exercise, type PlanEntry, type Split } from '../db';
import { DAYS } from './schedule';
import { moveItem, normalizeName, sameName, type Targets } from './plan';

export interface PlanItem {
  entry: PlanEntry;
  exercise: Exercise;
  /** Die anderen Trainingstage, an denen die Übung auch steht, in Wochenreihenfolge */
  otherDays: Day[];
  /** Gibt es schon eingetragene Sätze zu dieser Übung? */
  trained: boolean;
}

/** Eine Übung von einem anderen Tag, die sich diesem Tag zuordnen lässt. */
export interface AddableExercise {
  exercise: Exercise;
  targets: Targets;
}

export type NameResult = 'ok' | 'empty' | 'duplicate';

function entriesOf(split: Split) {
  return db.planEntries
    .where('[split+order]')
    .between([split, Dexie.minKey], [split, Dexie.maxKey])
    .toArray();
}

function setCount(exerciseId: string) {
  return db.sets
    .where('[exerciseId+workoutId]')
    .between([exerciseId, Dexie.minKey], [exerciseId, Dexie.maxKey])
    .count();
}

function targetsOf(entry: PlanEntry): Targets {
  const { warmupSets, targetSets, targetRepsMin, targetRepsMax } = entry;
  return { warmupSets, targetSets, targetRepsMin, targetRepsMax };
}

/**
 * Die Übungen eines Trainingstags in ihrer Reihenfolge. Nimmt jeden `split`, auch „lower“, damit
 * alte Trainings ihre Auswertung behalten (deren Liste ist dann leer).
 */
export async function loadPlan(split: Split): Promise<PlanItem[]> {
  const entries = await entriesOf(split);
  const exercises = await db.exercises.bulkGet(entries.map((entry) => entry.exerciseId));
  const all = await db.planEntries.toArray();
  const daysOf = (exerciseId: string) =>
    DAYS.map((item) => item.day).filter(
      (day) => day !== split && all.some((e) => e.split === day && e.exerciseId === exerciseId),
    );
  const counts = await Promise.all(entries.map((entry) => setCount(entry.exerciseId)));
  return entries.flatMap((entry, i) => {
    const exercise = exercises[i];
    return exercise ? [{ entry, exercise, otherDays: daysOf(exercise.id), trained: counts[i] > 0 }] : [];
  });
}

/**
 * Die Übungen der anderen Tage, die an diesem Tag noch nicht stehen, jede nur einmal. Als Ziele
 * werden die vom ersten Tag in der Woche vorgeschlagen, an dem sie steht.
 */
export async function loadAddable(day: Day): Promise<AddableExercise[]> {
  const entries = await db.planEntries.toArray();
  const weekIndex = (split: Split) => DAYS.findIndex((item) => item.day === split);
  const inThisDay = new Set(entries.filter((e) => e.split === day).map((e) => e.exerciseId));
  const first = new Map<string, PlanEntry>();
  for (const entry of [...entries].sort((a, b) => weekIndex(a.split) - weekIndex(b.split) || a.order - b.order)) {
    if (entry.split === day || inThisDay.has(entry.exerciseId) || first.has(entry.exerciseId)) continue;
    first.set(entry.exerciseId, entry);
  }
  const others = [...first.values()];
  const exercises = await db.exercises.bulkGet(others.map((entry) => entry.exerciseId));
  return others
    .flatMap((entry, i) => {
      const exercise = exercises[i];
      return exercise ? [{ exercise, targets: targetsOf(entry) }] : [];
    })
    .sort((a, b) => a.exercise.name.localeCompare(b.exercise.name, 'de'));
}

/**
 * Hängt eine Übung ans Ende der Liste des Tages. Gibt es schon eine Übung mit diesem Namen
 * (an einem anderen Tag, oder gelöscht mit erhaltenem Verlauf), wird sie wiederverwendet.
 * So bleibt ihr Verlauf über alle Tage zusammen, statt dass zwei gleichnamige Übungen entstehen.
 */
export async function addExercise(
  split: Day,
  rawName: string,
  targets: Targets,
): Promise<NameResult> {
  const name = normalizeName(rawName);
  if (!name) return 'empty';

  return db.transaction('rw', db.exercises, db.planEntries, async () => {
    const entries = await entriesOf(split);
    const matches = (await db.exercises.toArray()).filter((exercise) => sameName(exercise.name, name));
    const existing = matches.find((exercise) => !exercise.archived) ?? matches[0];

    if (existing && entries.some((entry) => entry.exerciseId === existing.id)) return 'duplicate';

    let exerciseId: string;
    if (existing) {
      exerciseId = existing.id;
      if (existing.archived) await db.exercises.update(existing.id, { archived: false });
    } else {
      exerciseId = await db.exercises.add({ name, archived: false });
    }

    const order = entries.length ? entries[entries.length - 1].order + 1 : 0;
    await db.planEntries.add({ split, exerciseId, order, ...targets });
    return 'ok';
  });
}

/** Benennt die Übung um. Das gilt für alle Tage und alle bisherigen Trainings. */
export async function renameExercise(exerciseId: string, rawName: string): Promise<NameResult> {
  const name = normalizeName(rawName);
  if (!name) return 'empty';

  return db.transaction('rw', db.exercises, async () => {
    const taken = (await db.exercises.toArray()).some(
      (exercise) => exercise.id !== exerciseId && !exercise.archived && sameName(exercise.name, name),
    );
    if (taken) return 'duplicate';
    await db.exercises.update(exerciseId, { name });
    return 'ok';
  });
}

export async function setTargets(entryId: string, targets: Targets): Promise<void> {
  await db.planEntries.update(entryId, { ...targets });
}

/** Verschiebt einen Eintrag um eine Stelle nach oben (-1) oder unten (+1). */
export async function moveEntry(split: Day, entryId: string, direction: -1 | 1): Promise<void> {
  await db.transaction('rw', db.planEntries, async () => {
    const entries = await entriesOf(split);
    const moved = moveItem(
      entries,
      entries.findIndex((entry) => entry.id === entryId),
      direction,
    );
    if (!moved) return;
    await Promise.all(moved.map((entry, order) => db.planEntries.update(entry.id, { order })));
  });
}

/**
 * Löscht die Übung aus der Liste eines Tages.
 * - Steht sie auch an anderen Tagen, bleibt sie dort unverändert.
 * - Wurde sie noch nie trainiert, wird sie vollständig gelöscht.
 * - Wurde sie schon trainiert, verschwindet sie aus dem Plan, die Übung selbst und ihre
 *   eingetragenen Sätze bleiben aber für den Verlauf erhalten.
 */
export async function deleteFromPlan(entryId: string): Promise<void> {
  await db.transaction('rw', [db.exercises, db.planEntries, db.sets, db.segments], async () => {
    const entry = await db.planEntries.get(entryId);
    if (!entry) return;
    await db.planEntries.delete(entryId);

    const stillPlanned = await db.planEntries.where('exerciseId').equals(entry.exerciseId).count();
    if (stillPlanned > 0) return;

    if ((await setCount(entry.exerciseId)) === 0) {
      // Nie trainiert: Übung und ihre Zeitabschnitte (falls sie nur angesehen wurde) ganz entfernen.
      await db.segments.where('exerciseId').equals(entry.exerciseId).delete();
      await db.exercises.delete(entry.exerciseId);
    } else {
      await db.exercises.update(entry.exerciseId, { archived: true });
    }
  });
}
