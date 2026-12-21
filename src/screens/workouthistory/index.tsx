import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Layout, Spinner } from '../../components';
import { getProfile } from '../../data/api';
import { loadWorkoutData, mergeWorkoutSessions } from '../../data/workouts';
import { deviceTimeZone } from '../../lib/dates';
import { ROUTINE, routineDay } from '../../lib/routine';
import { formatSessionDate, sameLocalDate, type SessionSummary } from '../../lib/workoutSession';
import './workouthistory.css';

export default function WorkoutHistoryScreen() {
  const [recent, setRecent] = useState<SessionSummary[] | null>(null);
  const [tz, setTz] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [merging, setMerging] = useState(false);
  const [mergedId, setMergedId] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    setRecent(null);
    Promise.all([loadWorkoutData(), getProfile()])
      .then(([d, p]) => {
        setTz(p?.timezone);
        setRecent(d.recent);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load workouts'));
  }, []);
  useEffect(load, [load]);

  const chosen = (recent ?? []).filter((s) => selected.includes(s.id));
  const sameDay = sameLocalDate(chosen, tz ?? deviceTimeZone());
  const canMerge = chosen.length >= 2 && sameDay && !merging;

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const stopSelecting = () => {
    setSelecting(false);
    setSelected([]);
  };
  const merge = async () => {
    const n = chosen.length;
    if (!window.confirm(`Merge ${n} workouts into one? This can't be undone.`)) return;
    setMerging(true);
    setError(null);
    try {
      const out = await mergeWorkoutSessions(chosen.map((s) => s.id));
      stopSelecting();
      setMergedId(out.id);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not merge workouts');
    } finally {
      setMerging(false);
    }
  };

  return (
    <Layout title="Workout history">
      <nav className="wh-links" aria-label="Workout links">
        <Link className="wh-link" to="/workout">‹ Back to workout</Link>
        <Link className="wh-link" to="/workout/import">Import from FatherWorkout</Link>
        {recent && recent.length >= 2 && !selecting && (
          <Button variant="ghost" onClick={() => { setSelecting(true); setMergedId(null); }}>Select</Button>
        )}
      </nav>
      {mergedId && (
        <p className="wh-ok" role="status">
          Merged into one workout.{' '}
          <Link className="wh-link" to={`/workout/history/${encodeURIComponent(mergedId)}`}>View workout</Link>
        </p>
      )}
      {selecting && (
        <div className="wh-bar">
          <Button disabled={!canMerge} onClick={merge}>{`Merge ${chosen.length} ${chosen.length === 1 ? 'workout' : 'workouts'}`}</Button>
          <Button variant="secondary" onClick={stopSelecting}>Cancel</Button>
          {chosen.length >= 2 && !sameDay && (
            <p className="field__error">Only workouts from the same day can be merged.</p>
          )}
        </div>
      )}
      {error && (
        <div>
          <p className="field__error" role="alert">{error}</p>
          <Button onClick={load}>Retry</Button>
        </div>
      )}
      {!recent && !error && <Spinner />}
      {recent && recent.length === 0 && (
        <p className="muted">
          No workouts yet. Log one on the Workout tab, or import your FatherWorkout sessions.
        </p>
      )}
      {recent && recent.length > 0 && (
        <ul className="wh-list">
          {recent.map((s) => {
            const areas = routineDay(ROUTINE, s.day)?.areas;
            const date = formatSessionDate(s.startedAt, tz);
            const meta = `Day ${s.day}${areas ? ' · ' + areas : ''} · ${s.setsDone} ${s.setsDone === 1 ? 'set' : 'sets'}`;
            const tag = s.completedAt === null && <span className="wh-tag">unfinished</span>;
            if (selecting) {
              return (
                <li key={s.id}>
                  <label className="wh-select">
                    <input type="checkbox" checked={selected.includes(s.id)} onChange={() => toggle(s.id)} />
                    <span className="wh-select__text">
                      <span className="wh-row__date">{date}{tag}</span>
                      <span className="wh-row__meta">{meta}</span>
                    </span>
                  </label>
                </li>
              );
            }
            return (
              <li key={s.id}>
                <Link className="wh-row" to={`/workout/history/${encodeURIComponent(s.id)}`}>
                  <span className="wh-row__date">{date}{tag}</span>
                  <span className="wh-row__meta">{meta}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Layout>
  );
}
