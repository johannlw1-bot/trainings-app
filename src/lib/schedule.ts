import type { Day, Split } from '../db';

/** Index = Date.getDay(), also Sonntag = 0. Mi, Sa und So sind Ruhetage. */
const BY_WEEKDAY: (Day | null)[] = [null, 'upper', 'legs', null, 'push', 'pull', null];

/** Geplante Trainingstage pro Woche (derzeit 4). */
export const TRAININGS_PER_WEEK = BY_WEEKDAY.filter(Boolean).length;

/** Die Trainingstage in Wochenreihenfolge, für den Umschalter im Plan. */
export const DAYS: { day: Day; label: string; weekday: string }[] = [
  { day: 'upper', label: 'Oberkörper', weekday: 'Mo' },
  { day: 'legs', label: 'Beine', weekday: 'Di' },
  { day: 'push', label: 'Push', weekday: 'Do' },
  { day: 'pull', label: 'Pull', weekday: 'Fr' },
];

const LABELS: Record<Split, string> = {
  upper: 'Oberkörper',
  legs: 'Beine',
  push: 'Push',
  pull: 'Pull',
  // Nur alte Trainings aus dem Plan bis 30.11.2026
  lower: 'Unterkörper',
};

export function splitLabel(split: Split): string {
  return LABELS[split] ?? split;
}

export function isDay(split: string): split is Day {
  return DAYS.some((item) => item.day === split);
}

/** Welcher Trainingstag an diesem Tag dran ist, oder null an einem Ruhetag. */
export function splitForDate(date: Date): Day | null {
  return BY_WEEKDAY[date.getDay()];
}

/** Der nächste Trainingstag nach dem angegebenen Tag (der Tag selbst zählt nicht). */
export function nextTraining(after: Date): { date: Date; split: Day } {
  const date = new Date(after.getFullYear(), after.getMonth(), after.getDate());
  for (;;) {
    date.setDate(date.getDate() + 1);
    const split = splitForDate(date);
    if (split) return { date, split };
  }
}
