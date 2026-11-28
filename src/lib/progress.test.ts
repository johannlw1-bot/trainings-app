import { describe, expect, it } from 'vitest';
import { chartPoints, estimatedOneRepMax, progressSeries, visitValue, type ProgressSet } from './progress';

const set = (weightKg: number, reps: number, warmup = false): ProgressSet => ({ weightKg, reps, warmup });

describe('estimatedOneRepMax', () => {
  it('rechnet nach Epley', () => {
    expect(estimatedOneRepMax(100, 10)).toBeCloseTo(133.33, 2);
    expect(estimatedOneRepMax(60, 5)).toBe(70);
  });

  it('ist bei einer Wiederholung das Gewicht selbst', () => {
    expect(estimatedOneRepMax(120, 1)).toBe(120);
  });
});

describe('visitValue', () => {
  it('nimmt das schwerste Arbeitsgewicht, ohne Aufwärmsätze', () => {
    expect(visitValue([set(100, 3, true), set(80, 8), set(82.5, 6)], 'weight')).toBe(82.5);
  });

  it('nimmt beim 1RM den besten Satz, nicht unbedingt den schwersten', () => {
    // 80 × 10 → 106,7; 85 × 5 → 99,2
    expect(visitValue([set(85, 5), set(80, 10)], 'oneRepMax')).toBeCloseTo(106.67, 2);
  });

  it('ist ohne Arbeitssatz undefined', () => {
    expect(visitValue([set(40, 10, true)], 'weight')).toBeUndefined();
    expect(visitValue([], 'oneRepMax')).toBeUndefined();
  });
});

describe('progressSeries', () => {
  it('sortiert nach Datum und lässt Trainings ohne Arbeitssatz weg', () => {
    const series = progressSeries(
      [
        { date: '2026-11-26', sets: [set(85, 6)] },
        { date: '2026-11-19', sets: [set(80, 8)] },
        { date: '2026-11-23', sets: [set(40, 10, true)] },
      ],
      'weight',
    );
    expect(series).toEqual([
      { date: '2026-11-19', valueKg: 80 },
      { date: '2026-11-26', valueKg: 85 },
    ]);
  });

  it('fasst zwei Trainings am selben Tag zum besseren Wert zusammen', () => {
    const series = progressSeries(
      [
        { date: '2026-11-19', sets: [set(80, 8)] },
        { date: '2026-11-19', sets: [set(90, 2)] },
      ],
      'weight',
    );
    expect(series).toEqual([{ date: '2026-11-19', valueKg: 90 }]);
  });
});

describe('chartPoints', () => {
  it('zählt die Tage ab dem ersten Punkt', () => {
    expect(
      chartPoints([
        { date: '2026-11-19', valueKg: 80 },
        { date: '2026-11-26', valueKg: 85 },
      ]),
    ).toEqual([
      { x: 0, y: 80 },
      { x: 7, y: 85 },
    ]);
  });
});
