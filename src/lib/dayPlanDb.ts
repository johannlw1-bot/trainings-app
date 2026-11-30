// Stellt einen Plan mit zwei Listen auf die vier Trainingstage um (lib/dayPlan.ts).
import Dexie from 'dexie';
import { db, type Id } from '../db';
import { hasTwoListPlan, planForDays } from './dayPlan';

/**
 * Läuft beim Start, aber nur ohne Anmeldung: Angemeldet ist der Plan in der Cloud maßgeblich und
 * wurde dort einmal umgestellt. Würden iPhone und Mac ihn jeweils selbst umstellen, entstünde er
 * beim Abgleich doppelt.
 *
 * Normale Transaktion statt Dexie-upgrade (siehe db.ts). Trainings, Sätze und Zeiten bleiben
 * unberührt. Übungen, die im neuen Plan fehlen, verschwinden wie beim Löschen aus dem Plan:
 * schon trainierte bleiben archiviert erhalten, nie trainierte werden entfernt.
 */
export async function migrateToDays(loggedIn: boolean): Promise<boolean> {
  if (loggedIn) return false;
  return db.transaction('rw', [db.exercises, db.planEntries, db.sets, db.segments], async () => {
    const entries = await db.planEntries.toArray();
    if (!hasTwoListPlan(entries)) return false;
    const exercises = await db.exercises.toArray();
    const change = planForDays(exercises, entries);

    await db.planEntries.bulkDelete(entries.map((entry) => entry.id));
    const created = new Map<string, Id>();
    for (const item of change.entries) {
      let exerciseId = item.exerciseId ?? created.get(item.name);
      if (!exerciseId) {
        exerciseId = await db.exercises.add({ name: item.name, archived: false });
        created.set(item.name, exerciseId);
      } else {
        await db.exercises.update(exerciseId, { archived: false });
      }
      await db.planEntries.add({ split: item.day, exerciseId, order: item.order, ...item.targets });
    }

    for (const exerciseId of change.unusedExerciseIds) {
      const trained = await db.sets
        .where('[exerciseId+workoutId]')
        .between([exerciseId, Dexie.minKey], [exerciseId, Dexie.maxKey])
        .count();
      if (trained > 0) {
        await db.exercises.update(exerciseId, { archived: true });
      } else {
        await db.segments.where('exerciseId').equals(exerciseId).delete();
        await db.exercises.delete(exerciseId);
      }
    }
    return true;
  });
}
