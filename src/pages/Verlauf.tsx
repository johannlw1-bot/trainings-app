import { useEffect, useState } from 'react';
import Icon, { type IconName } from '../components/Icon';
import type { Split } from '../db';
import { SubpageHeader } from '../components/PageHeader';
import { useDataVersion } from '../components/useDataVersion';
import { formatShortDate } from '../lib/dates';
import { formatDurationShort, workoutDuration } from '../lib/duration';
import { splitLabel } from '../lib/schedule';
import { loadHistory, type HistoryEntry } from '../lib/workoutDb';

/** Jeder Trainingstag hat ein eigenes Symbol. Unterkörper gibt es nur bei alten Trainings. */
const SPLIT_ICONS: Record<Split, IconName> = {
  upper: 'upperBody',
  legs: 'lowerBody',
  push: 'push',
  pull: 'pull',
  lower: 'lowerBody',
};

/** Vergangene Trainings, neueste zuerst. Ein Tipp öffnet die Auswertung. */
export default function Verlauf() {
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);

  const dataVersion = useDataVersion();

  useEffect(() => {
    loadHistory().then(setHistory);
  }, [dataVersion]);

  return (
    <>
      <SubpageHeader label="Vergangene Trainings" title="Verlauf" />

      {history && (
        <>
          {history.length === 0 ? (
            <section className="card">
              <p className="muted">Noch keine Trainings.</p>
            </section>
          ) : (
            <ul className="item-list">
              {history.map(({ workout, setCount }) => {
                const duration = workoutDuration(workout);
                return (
                  <li key={workout.id}>
                    <a className="item" href={`#/auswertung/${encodeURIComponent(workout.id)}`}>
                      <span className="icon-tile">
                        <Icon name={SPLIT_ICONS[workout.split] ?? 'dumbbell'} />
                      </span>
                      <span className="item__main">
                        <span className="item__title">{formatShortDate(workout.date)}</span>
                        <span className="item__sub">
                          {splitLabel(workout.split)}
                          {duration !== undefined && ` · ${formatDurationShort(duration)}`}
                        </span>
                      </span>
                      <span className="num num--m">
                        {setCount}
                        <span className="num__unit">{setCount === 1 ? 'Satz' : 'Sätze'}</span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </>
  );
}
