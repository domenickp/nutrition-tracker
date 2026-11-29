// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { RoutineExercise } from '../../lib/routine';

const api = vi.hoisted(() => ({ getProfile: vi.fn() }));
const wk = vi.hoisted(() => ({ loadWorkoutData: vi.fn(), saveWorkoutSession: vi.fn() }));
vi.mock('../../data/api', () => api);
vi.mock('../../data/workouts', () => wk);

const ex = vi.hoisted(() => (id: string, name: string, over: Partial<RoutineExercise>): RoutineExercise => ({
  id, name, warmup: false, kind: null, sets: 3, reps: 10, weightLb: null,
  timeMin: null, timeSec: null, rest: null, notes: null, ...over,
}));

vi.mock('../../lib/routine', async (orig) => ({
  ...(await orig<typeof import('../../lib/routine')>()),
  ROUTINE: {
    schemaVersion: 1,
    days: [{
      day: 2, areas: 'Legs',
      exercises: [
        ex('warm-press', 'Warm Press', { warmup: true, kind: 'compound' }),
        ex('plank', 'Plank', {}),
        ex('squat', 'Squat', { kind: 'compound' }),
        ex('calf-raise', 'Calf Raise', { kind: 'isolation' }),
      ],
    }],
  },
}));

import WorkoutScreen from './index';

const data = {
  recent: [{ id: 'x', day: 1, startedAt: '2026-11-09T15:00:00Z', completedAt: '2026-11-09T16:00:00Z', exerciseCount: 1, setsDone: 1 }],
  lastByDay: { '1': null, '2': null, '3': null, '4': null },
};
const card = (name: string) => screen.getByRole('heading', { name }).closest('section') as HTMLElement;

beforeEach(() => {
  localStorage.clear();
  api.getProfile.mockReset().mockResolvedValue({ timezone: 'America/New_York' });
  wk.loadWorkoutData.mockReset().mockResolvedValue(data);
});
afterEach(cleanup);

describe('exercise kind tag', () => {
  it('shows compound/isolation and warm-up tags per card', async () => {
    render(<MemoryRouter><WorkoutScreen /></MemoryRouter>);
    await screen.findByText('Day 2 · Legs');
    const squat = within(card('Squat'));
    expect(squat.getByText('compound')).toBeTruthy();
    expect(squat.queryByText('isolation')).toBeNull();
    expect(within(card('Calf Raise')).getByText('isolation')).toBeTruthy();
    const warm = within(card('Warm Press'));
    expect(warm.getByText('warm-up')).toBeTruthy();
    expect(warm.getByText('compound')).toBeTruthy();
    const plank = within(card('Plank'));
    for (const t of ['warm-up', 'compound', 'isolation']) expect(plank.queryByText(t)).toBeNull();
  });
});
