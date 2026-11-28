import { useEffect, useState } from 'react';
import BarChart from '../components/BarChart';
import { SubpageHeader } from '../components/PageHeader';
import { useDataVersion } from '../components/useDataVersion';
import { addDays, formatDayMonth, isoWeek, toLocalDate } from '../lib/dates';
import { weekStart } from '../lib/overview';
import {
  exerciseVolumes,
  formatVolume,
  formatVolumeChange,
  formatVolumeShort,
  fullTrainingWeeks,
  weeklyBuckets,
  weeklyVolume,
  type VolumeSet,
} from '../lib/volume';
import { loadExercises, loadFirstWorkoutDate, loadVolumeSets } from '../lib/workoutDb';

const WEEKS = 8;

interface Loaded {
  sets: VolumeSet[];
  names: Map<string, string>;
  firstDate?: string;
}

/**
 * Bewegtes Gewicht: diese Kalenderwoche, die letzten 8 vollen Trainingswochen und die Übungen
 * dieser Woche. Aufwärmsätze zählen mit.
 */
export default function Volumen() {
  const [today] = useState(() => toLocalDate(new Date()));
  const [data, setData] = useState<Loaded | null>(null);
  const thisWeek = weekStart(today);
  // Weit genug zurück für 8 Kalenderwochen, darin liegt auch die Vorwoche.
  const since = addDays(thisWeek, -7 * (WEEKS - 1));
  const dataVersion = useDataVersion();

  useEffect(() => {
    (async () => {
      const [sets, firstDate] = await Promise.all([loadVolumeSets(since), loadFirstWorkoutDate()]);
      const ids = [...new Set(sets.map((set) => set.exerciseId).filter((id) => id !== undefined))];
      const exercises = await loadExercises(ids);
      setData({ sets, firstDate, names: new Map(exercises.map((exercise) => [exercise.id, exercise.name])) });
    })();
  }, [since, dataVersion]);

  if (!data) return null;

  const volume = weeklyVolume(data.sets, today);
  const weeks = fullTrainingWeeks(weeklyBuckets(data.sets, today, WEEKS), data.firstDate);
  const perExercise = exerciseVolumes(data.sets, thisWeek, addDays(thisWeek, 6));

  return (
    <div className="vivid">
      <SubpageHeader label="Gewicht × Wiederholungen, mit Aufwärmsätzen" title="Bewegtes Gewicht" fallback="#/" />

      <div className="stack">
        <section className="volume-summary">
          <p className="label">Diese Woche</p>
          <p className="num num--xl">
            {formatVolume(volume.currentKg)}
            <span className="num__unit">kg</span>
          </p>
          <p className="muted">{formatVolumeChange(volume.changeKg)} zur Vorwoche</p>
        </section>

        {weeks.length > 0 && (
          <section className="section section--tight">
            <h2 className="heading">{weeks.length === 1 ? 'Pro Woche' : `Letzte ${weeks.length} Wochen`}</h2>
            <div className="chart-bleed">
              <BarChart
                label={`Bewegtes Gewicht pro Kalenderwoche, diese Woche ${formatVolume(volume.currentKg)} kg`}
                bars={weeks.map((week) => ({
                  key: week.weekStart,
                  value: week.volumeKg,
                  valueLabel: formatVolumeShort(week.volumeKg),
                  label: `KW ${isoWeek(week.weekStart)}`,
                  highlight: week.weekStart === thisWeek,
                }))}
              />
            </div>
          </section>
        )}

        <section className="section section--tight">
          <div>
            <h2 className="heading">Diese Woche</h2>
            <p className="label">Ab Montag, {formatDayMonth(thisWeek)}</p>
          </div>
          {perExercise.length === 0 ? (
            <p className="muted">In dieser Woche ist noch nichts eingetragen.</p>
          ) : (
            <ul className="item-list">
              {perExercise.map((entry) => (
                <li key={entry.exerciseId}>
                  <a className="item item--plain" href={`#/uebung/${encodeURIComponent(entry.exerciseId)}`}>
                    <span className="item__main">
                      <span className="item__title">{data.names.get(entry.exerciseId) ?? 'Übung'}</span>
                    </span>
                    <span className="num num--m">
                      {formatVolume(entry.volumeKg)}
                      <span className="num__unit">kg</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
