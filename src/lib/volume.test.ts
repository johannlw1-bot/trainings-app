import { describe, expect, it } from 'vitest';
import { isoWeek } from './dates';
import {
  exerciseVolumes,
  fullTrainingWeeks,
  formatVolume,
  formatVolumeChange,
  formatVolumeShort,
  volumeBetween,
  weeklyBuckets,
  weeklyVolume,
  type VolumeSet,
} from './volume';

const set = (date: string, weightKg: number, reps: number, warmup = false, exerciseId?: number): VolumeSet => ({
  exerciseId: exerciseId === undefined ? undefined : `e${exerciseId}`,
  date,
  weightKg,
  reps,
  warmup,
});

describe('weeklyVolume', () => {
  // Donnerstag, KW 47 (Mo 16.11. bis So 22.11.)
  const today = '2026-11-19';

  it('rechnet Gewicht × Wiederholungen der aktuellen Kalenderwoche, Montag bis Sonntag', () => {
    const sets = [set('2026-11-16', 60, 10), set('2026-11-22', 50, 8), set('2026-11-15', 100, 10)];
    expect(weeklyVolume(sets, today).currentKg).toBe(600 + 400);
  });

  it('zählt Aufwärmsätze mit', () => {
    const sets = [set('2026-11-19', 40, 10, true), set('2026-11-19', 60, 10)];
    expect(weeklyVolume(sets, today).currentKg).toBe(400 + 600);
  });

  it('vergleicht mit der ganzen Vorwoche', () => {
    const sets = [
      set('2026-11-18', 50, 10),
      set('2026-11-15', 40, 10),
      set('2026-11-09', 20, 10),
      set('2026-11-08', 99, 99),
    ];
    expect(weeklyVolume(sets, today)).toEqual({ currentKg: 500, previousKg: 600, changeKg: -100 });
  });

  it('beginnt am Montag von vorn', () => {
    const sets = [set('2026-11-22', 50, 10), set('2026-11-23', 30, 10)];
    expect(weeklyVolume(sets, '2026-11-23')).toEqual({ currentKg: 300, previousKg: 500, changeKg: -200 });
  });

  it('ist ohne Sätze 0', () => {
    expect(weeklyVolume([], today)).toEqual({ currentKg: 0, previousKg: 0, changeKg: 0 });
  });

  it('zählt Übungen mit dem eigenen Körpergewicht (0 kg) als 0', () => {
    expect(volumeBetween([set('2026-11-19', 0, 15)], '2026-11-13', today)).toBe(0);
  });
});

describe('Anzeige des Volumens', () => {
  it('ganze Kilo mit Tausenderpunkt', () => {
    expect(formatVolume(3200.4)).toBe('3.200');
    expect(formatVolume(950)).toBe('950');
  });

  it('Vergleich mit Vorzeichen, ohne Bewertung', () => {
    expect(formatVolumeChange(450)).toBe('+450 kg');
    expect(formatVolumeChange(-1200)).toBe('−1.200 kg');
    expect(formatVolumeChange(0.3)).toBe('±0 kg');
  });

  it('kurz über den Balken: Tonnen ab 1000 kg', () => {
    expect(formatVolumeShort(0)).toBe('0');
    expect(formatVolumeShort(950)).toBe('950');
    expect(formatVolumeShort(32_400)).toBe('32,4 t');
    expect(formatVolumeShort(1_000)).toBe('1,0 t');
  });
});

describe('weeklyBuckets', () => {
  it('liefert 8 Kalenderwochen ab Montag, die aktuelle zuletzt', () => {
    const buckets = weeklyBuckets([], '2026-11-19');
    expect(buckets).toHaveLength(8);
    expect(buckets[7].weekStart).toBe('2026-11-16');
    expect(buckets[0].weekStart).toBe('2026-09-28');
  });

  it('ordnet Sätze ihrer Kalenderwoche zu, mit Aufwärmsätzen', () => {
    const sets = [
      set('2026-11-16', 50, 10),
      set('2026-11-22', 50, 10),
      set('2026-11-15', 40, 10),
      set('2026-11-17', 20, 10, true),
      set('2026-09-27', 99, 99),
    ];
    const buckets = weeklyBuckets(sets, '2026-11-19');
    expect(buckets[7].volumeKg).toBe(1200);
    expect(buckets[6].volumeKg).toBe(400);
    expect(buckets.reduce((sum, b) => sum + b.volumeKg, 0)).toBe(1600);
  });
});

describe('fullTrainingWeeks', () => {
  const weeks = weeklyBuckets([], '2026-12-02');

  it('lässt die Woche des ersten Trainings und alles davor weg', () => {
    // Erstes Training am Freitag, 20.11. (KW 47)
    const shown = fullTrainingWeeks(weeks, '2026-11-20');
    expect(shown.map((week) => week.weekStart)).toEqual(['2026-11-23', '2026-11-30']);
  });

  it('zeigt alle Wochen, wenn das erste Training lange zurückliegt', () => {
    expect(fullTrainingWeeks(weeks, '2026-01-05')).toHaveLength(8);
  });

  it('ist leer ohne Training oder in der ersten Trainingswoche', () => {
    expect(fullTrainingWeeks(weeks, undefined)).toEqual([]);
    expect(fullTrainingWeeks(weeks, '2026-11-30')).toEqual([]);
  });
});

describe('exerciseVolumes', () => {
  it('summiert pro Übung im Zeitraum und sortiert absteigend', () => {
    const sets = [
      set('2026-11-16', 40, 10, false, 1),
      set('2026-11-17', 100, 10, false, 2),
      set('2026-11-18', 40, 10, false, 1),
      set('2026-11-18', 20, 10, true, 3),
      set('2026-11-18', 20, 10, true, 1),
      set('2026-11-12', 500, 10, false, 1),
    ];
    expect(exerciseVolumes(sets, '2026-11-16', '2026-11-22')).toEqual([
      { exerciseId: 'e1', volumeKg: 1000 },
      { exerciseId: 'e2', volumeKg: 1000 },
      { exerciseId: 'e3', volumeKg: 200 },
    ]);
  });
});

describe('isoWeek', () => {
  it('rechnet Kalenderwochen nach ISO 8601', () => {
    expect(isoWeek('2026-11-19')).toBe(47);
    expect(isoWeek('2026-01-01')).toBe(1);
    expect(isoWeek('2027-01-01')).toBe(53);
    expect(isoWeek('2025-12-29')).toBe(1);
  });
});
