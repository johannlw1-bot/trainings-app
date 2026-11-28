import { useEffect, useState } from 'react';
import type { PageProps } from '../App';
import Icon from '../components/Icon';
import LineChart from '../components/LineChart';
import { SubpageHeader } from '../components/PageHeader';
import { useDataVersion } from '../components/useDataVersion';
import { db, type Exercise } from '../db';
import { formatKg1 } from '../lib/bodyWeight';
import { formatDayMonth, formatShortDate } from '../lib/dates';
import { formatTimer } from '../lib/duration';
import { formatKg } from '../lib/numbers';
import { chartPoints, progressSeries, type ProgressMode } from '../lib/progress';
import { loadExerciseVisits, type ExerciseVisit } from '../lib/workoutDb';

const VISIT_LIMIT = 10;

const MODES: { mode: ProgressMode; label: string; caption: string }[] = [
  { mode: 'weight', label: 'Gewicht', caption: 'Schwerstes Arbeitsgewicht' },
  { mode: 'oneRepMax', label: 'Geschätztes 1RM', caption: 'Geschätztes 1RM (nach Epley)' },
];

/**
 * Übungsseite (#/uebung/<id>): oben das Gewichtsdiagramm, darunter die letzten Trainings.
 * Ein Tipp auf ein Training klappt Sätze und Zeit auf. Von hier geht es nur zurück, nicht zur
 * Auswertung, damit Auswertung und Übungsseite nicht endlos hin und her springen.
 */
export default function ExerciseDetail({ param }: PageProps) {
  // undefined = wird geladen, null = nicht gefunden
  const [exercise, setExercise] = useState<Exercise | null | undefined>(undefined);
  const [visits, setVisits] = useState<ExerciseVisit[]>([]);
  const [mode, setMode] = useState<ProgressMode>('weight');
  const [openId, setOpenId] = useState<string | null>(null);

  const dataVersion = useDataVersion();

  useEffect(() => {
    let cancelled = false;
    const id = param;
    if (!id) {
      setExercise(null);
      return;
    }
    Promise.all([db.exercises.get(id), loadExerciseVisits(id)])
      .then(([found, loaded]) => {
        if (cancelled) return;
        setExercise(found ?? null);
        setVisits(loaded);
      })
      .catch(() => {
        if (!cancelled) setExercise(null);
      });
    return () => {
      cancelled = true;
    };
  }, [param, dataVersion]);

  if (exercise === undefined) {
    return <SubpageHeader label="Fortschritt" title="" />;
  }

  if (exercise === null) {
    return (
      <>
        <SubpageHeader label="Fortschritt" title="Übung" />
        <section className="card">
          <h2 className="heading">Nicht gefunden</h2>
          <p className="muted">Diese Übung gibt es nicht oder nicht mehr.</p>
        </section>
      </>
    );
  }

  const series = progressSeries(
    visits.map((visit) => ({ date: visit.workout.date, sets: visit.sets })),
    mode,
  );
  const points = chartPoints(series);
  const latest = series[series.length - 1];
  const hasWeight = series.some((point) => point.valueKg > 0);
  const caption = MODES.find((option) => option.mode === mode)!.caption;
  const formatValue = (value: number) => (mode === 'weight' ? formatKg(value) : formatKg1(value));
  const lastX = points[points.length - 1]?.x ?? 0;

  return (
    <>
      <SubpageHeader label="Fortschritt" title={exercise.name} />

      {visits.length === 0 ? (
        <section className="card">
          <h2 className="heading">Noch keine Trainings</h2>
          <p className="muted">
            Sobald du diese Übung trainiert hast, siehst du hier, wie sie sich entwickelt.
          </p>
        </section>
      ) : (
        <div className="stack">
          {latest && hasWeight && (
            <section className="section section--tight">
              <div className="volume-summary">
                <p className="label">{caption}</p>
                <p className="num num--l">
                  {formatValue(latest.valueKg)}
                  <span className="num__unit">kg</span>
                </p>
                <p className="muted">Zuletzt am {formatDayMonth(latest.date)}</p>
              </div>

              <div className="segmented" role="group" aria-label="Wert im Diagramm">
                {MODES.map((option) => (
                  <button
                    key={option.mode}
                    type="button"
                    className="segmented__option"
                    aria-pressed={mode === option.mode}
                    onClick={() => setMode(option.mode)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div className="chart-bleed">
                <LineChart
                  line={points}
                  xDomain={points.length > 1 ? [0, lastX] : [0, 0]}
                  xLabels={
                    series.length > 1
                      ? [
                          { x: 0, text: formatDayMonth(series[0].date) },
                          { x: lastX, text: formatDayMonth(latest.date) },
                        ]
                      : [{ x: 0, text: formatDayMonth(latest.date) }]
                  }
                  yFormat={(value) => formatKg(Math.round(value))}
                  tag={`${formatValue(latest.valueKg)} kg`}
                  label={`${caption} pro Training, zuletzt ${formatValue(latest.valueKg)} kg`}
                />
              </div>
            </section>
          )}

          <section className="section section--tight">
            <h2 className="heading">Letzte Trainings</h2>
            <ul className="item-list">
              {visits.slice(0, VISIT_LIMIT).map((visit) => (
                <VisitItem
                  key={visit.workout.id}
                  visit={visit}
                  open={openId === visit.workout.id}
                  onToggle={() => setOpenId(openId === visit.workout.id ? null : visit.workout.id)}
                />
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}

/** Ein Training in der Liste: zugeklappt Datum und Satzanzahl, aufgeklappt alle Sätze und die Zeit. */
function VisitItem({ visit, open, onToggle }: { visit: ExerciseVisit; open: boolean; onToggle: () => void }) {
  const { workout, workingSets, sets, timeMs } = visit;
  const detailsId = `visit-${workout.id}`;
  const heaviest = Math.max(0, ...sets.filter((set) => !set.warmup).map((set) => set.weightKg));

  return (
    <li className="visit">
      <button
        type="button"
        className="item item--plain visit__toggle"
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={onToggle}
      >
        <span className="item__main">
          <span className="item__title">{formatShortDate(workout.date)}</span>
          <span className="item__sub">
            {workingSets} {workingSets === 1 ? 'Satz' : 'Sätze'}
            {heaviest > 0 && ` · bis ${formatKg(heaviest)} kg`}
          </span>
        </span>
        <Icon name={open ? 'up' : 'down'} className="item__chevron" />
      </button>

      {open && (
        <div className="visit__details" id={detailsId}>
          {sets.length === 0 ? (
            <p className="muted">Kein Satz eingetragen.</p>
          ) : (
            <ol className="visit__sets">
              {sets.map((set) => (
                <li key={`${set.warmup}-${set.setNumber}`} className="visit__set">
                  <span className="visit__set-label">{set.warmup ? 'A' : set.setNumber}</span>
                  <span className="num">
                    {formatKg(set.weightKg)}
                    <span className="num__unit">kg</span>
                  </span>
                  <span className="num">
                    {set.reps}
                    <span className="num__unit">Wdh</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p className="visit__time">
            <span className="label">Zeit bei dieser Übung</span>
            <span className="num num--m timer">{timeMs !== undefined ? formatTimer(timeMs) : '–'}</span>
          </p>
        </div>
      )}
    </li>
  );
}
