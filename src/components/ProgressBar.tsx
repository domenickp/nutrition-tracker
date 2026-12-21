import { progressState, type TargetKind } from './progress';

export interface ProgressBarProps {
  value: number;
  target: number;
  label: string;
  unit: string;
  /** Defaults to 'ceiling'. A 'floor' turns blue once reached instead of warning when passed. */
  kind?: TargetKind;
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

export function ProgressBar({ value, target, label, unit, kind = 'ceiling' }: ProgressBarProps) {
  const { remaining, over, met, fraction } = progressState(value, target, kind);
  const status = over ? 'over' : met ? 'above' : 'left';
  return (
    <div className={`progress${over ? ' progress--over' : ''}${met ? ' progress--met' : ''}`}>
      <div className="progress__row">
        <span className="progress__label">{label}</span>
        <span className="progress__remaining num">
          {fmt(Math.abs(remaining))}
          <small>{unit} {status}</small>
        </span>
      </div>
      <div
        className="progress__track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.round(value)}
      >
        <div className="progress__fill" style={{ width: `${fraction * 100}%` }} />
      </div>
      <span className="progress__detail num">{fmt(value)} of {fmt(target)} {unit}</span>
    </div>
  );
}
