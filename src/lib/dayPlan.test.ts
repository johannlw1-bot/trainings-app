import { describe, expect, it } from 'vitest';
import type { Exercise, PlanEntry } from '../db';
import { findExercise, hasTwoListPlan, planForDays } from './dayPlan';

const ex = (id: string, name: string, archived = false): Exercise => ({ id, name, archived });

describe('findExercise', () => {
  const exercises = [
    ex('a', 'Seitheben (Maschine/Kabel)'),
    ex('b', 'Butterfly'),
    ex('c', 'Reverse Butterfly'),
    ex('d', 'Rudern (Maschine)'),
  ];

  it('nimmt zuerst den gleichen Namen', () => {
    expect(findExercise('butterfly', exercises)?.id).toBe('b');
  });

  it('findet leicht abweichende Namen', () => {
    expect(findExercise('Seitheben', exercises)?.id).toBe('a');
    expect(findExercise('Rudern', exercises)?.id).toBe('d');
  });

  it('nimmt keine Übung, die nur hinten gleich heißt', () => {
    expect(findExercise('Butterfly', exercises.filter((e) => e.id !== 'b'))).toBeUndefined();
  });

  it('nimmt keine Übung, die genau einem anderen Namen des Plans entspricht', () => {
    const withoutButterfly = exercises.filter((e) => e.id !== 'b');
    expect(findExercise('Reverse', withoutButterfly, ['Reverse', 'Reverse Butterfly'])).toBeUndefined();
  });

  it('findet nichts, wenn es keine passende Übung gibt', () => {
    expect(findExercise('Latzug', exercises)).toBeUndefined();
  });
});

describe('planForDays', () => {
  const entry = (id: string, split: PlanEntry['split'], exerciseId: string, order: number, reps: [number, number]): PlanEntry => ({
    id, split, exerciseId, order, warmupSets: 1, targetSets: 3, targetRepsMin: reps[0], targetRepsMax: reps[1],
  });
  const exercises = [ex('brust', 'Brustpresse'), ex('seit', 'Seitheben (Maschine/Kabel)'), ex('rb', 'Reverse Butterfly'), ex('bein', 'Beinpresse')];
  const entries = [
    entry('p1', 'upper', 'brust', 0, [6, 10]),
    entry('p2', 'upper', 'seit', 1, [12, 15]),
    entry('p3', 'upper', 'rb', 2, [12, 15]),
    entry('p4', 'lower', 'bein', 0, [8, 12]),
  ];
  const change = planForDays(exercises, entries);

  it('erkennt einen Plan mit zwei Listen', () => {
    expect(hasTwoListPlan(entries)).toBe(true);
    expect(hasTwoListPlan(entries.filter((e) => e.split !== 'lower'))).toBe(false);
  });

  it('nimmt eine Übung an mehreren Tagen als dieselbe Übung', () => {
    const brust = change.entries.filter((e) => e.exerciseId === 'brust');
    expect(brust.map((e) => e.day)).toEqual(['upper', 'push']);
  });

  it('übernimmt den Wiederholungsbereich, Sätze und Aufwärmsätze kommen pro Tag aus dem Plan', () => {
    const [mo, doPush] = change.entries.filter((e) => e.exerciseId === 'seit');
    expect(mo.targets).toEqual({ warmupSets: 1, targetSets: 3, targetRepsMin: 12, targetRepsMax: 15 });
    expect(doPush.targets.warmupSets).toBe(0);
    expect(change.entries.find((e) => e.exerciseId === 'brust')!.targets).toMatchObject({ targetSets: 4, targetRepsMin: 6, targetRepsMax: 10 });
  });

  it('lässt fehlende Übungen offen und meldet nicht mehr geplante', () => {
    expect(change.entries.find((e) => e.name === 'Latzug')!.exerciseId).toBeUndefined();
    expect(change.unusedExerciseIds).toEqual(['rb']);
  });
});
