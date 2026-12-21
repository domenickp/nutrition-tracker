/**
 * How a target is read. A ceiling (calories, carbs, fat) is a limit: going past it is
 * flagged as over. A floor (protein) is a minimum: reaching it is the goal, never a warning.
 */
export type TargetKind = 'ceiling' | 'floor';

export interface ProgressState {
  remaining: number;
  /** Ceiling only: value exceeds the target. Always false for a floor. */
  over: boolean;
  /** Floor only: value has reached the target (and the target is above zero). */
  met: boolean;
  /** Fill fraction clamped to 0..1. */
  fraction: number;
}

/** Remaining = target - value. A ceiling is over past the target; a floor is met at it. */
export function progressState(value: number, target: number, kind: TargetKind = 'ceiling'): ProgressState {
  const remaining = target - value;
  return {
    remaining,
    over: kind === 'ceiling' && remaining < 0,
    met: kind === 'floor' && target > 0 && remaining <= 0,
    fraction: target > 0 ? Math.min(1, Math.max(0, value / target)) : value > 0 ? 1 : 0,
  };
}
