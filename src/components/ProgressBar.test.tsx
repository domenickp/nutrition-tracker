// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ProgressBar } from './ProgressBar';

afterEach(cleanup);

const bar = () => screen.getByRole('progressbar').closest('.progress')!;

describe('ProgressBar', () => {
  it('warns when a ceiling target is passed', () => {
    render(<ProgressBar label="Fat" unit="g" value={80} target={60} />);
    expect(bar().className).toContain('progress--over');
    expect(bar().className).not.toContain('progress--met');
    expect(screen.getByText(/g over/)).toBeTruthy();
  });

  it('marks a floor target as met, not over, once passed', () => {
    render(<ProgressBar label="Protein" unit="g" kind="floor" value={170} target={150} />);
    expect(bar().className).toContain('progress--met');
    expect(bar().className).not.toContain('progress--over');
    expect(screen.getByText(/g above/)).toBeTruthy();
  });

  it('shows a floor target below its goal as plain progress', () => {
    render(<ProgressBar label="Protein" unit="g" kind="floor" value={90} target={150} />);
    expect(bar().className).toBe('progress');
    expect(screen.getByText(/g left/)).toBeTruthy();
  });
});
