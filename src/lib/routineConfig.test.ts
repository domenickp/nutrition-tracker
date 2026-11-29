import { describe, expect, it } from 'vitest';
import { parseRoutineConfig } from './routineConfig';

const ex = (o: Record<string, unknown> = {}) => ({ id: 'd1-a', name: 'A', ...o });
const day = (o: Record<string, unknown> = {}) => ({ day: 1, areas: 'Chest', exercises: [ex()], ...o });
const cfg = (o: Record<string, unknown> = {}) => ({ schemaVersion: 1, days: [day()], ...o });
const errorsOf = (data: unknown): string[] => {
  try { parseRoutineConfig(data); } catch (e) { return (e as Error).message.split('\n'); }
  throw new Error('expected parseRoutineConfig to throw');
};

describe('parseRoutineConfig', () => {
  it('fills defaults and orders keys as in contracts 8.1', () => {
    const r = parseRoutineConfig(cfg());
    expect(r).toEqual({
      schemaVersion: 1,
      days: [{ day: 1, areas: 'Chest', exercises: [{
        id: 'd1-a', name: 'A', warmup: false, kind: null, sets: null, reps: null, weightLb: null,
        timeMin: null, timeSec: null, rest: null, notes: null,
      }] }],
    });
    expect(Object.keys(r.days[0])).toEqual(['day', 'areas', 'exercises']);
    expect(Object.keys(r.days[0].exercises[0])).toEqual(
      ['id', 'name', 'warmup', 'kind', 'sets', 'reps', 'weightLb', 'timeMin', 'timeSec', 'rest', 'notes']);
  });
  it('keeps given values', () => {
    const r = parseRoutineConfig(cfg({ days: [day({ exercises: [ex({ warmup: true, sets: 3, rest: '2 min', reps: null })] })] }));
    expect(r.days[0].exercises[0]).toMatchObject({ warmup: true, sets: 3, rest: '2 min', reps: null });
  });
  it('keeps kind compound and isolation, and treats null as untagged', () => {
    const r = parseRoutineConfig(cfg({ days: [day({ exercises: [ex({ kind: 'compound' }), ex({ id: 'd1-b', kind: 'isolation' }), ex({ id: 'd1-c', kind: null })] })] }));
    expect(r.days[0].exercises.map((e) => e.kind)).toEqual(['compound', 'isolation', null]);
  });
  it('rejects other kind values', () => {
    for (const bad of ['Compound', 'compound ', true, 1]) {
      expect(errorsOf(cfg({ days: [day({ exercises: [ex({ kind: bad })] })] })))
        .toContain('days[0].exercises[0].kind: must be compound or isolation');
    }
  });
  const kd = (...xs: Array<[string, Record<string, unknown>]>) =>
    cfg({ days: [day({ exercises: xs.map(([name, o], i) => ex({ id: `d1-${i}`, name, ...o })) })] });
  it('rejects a compound after an isolation on the same day', () => {
    expect(errorsOf(kd(['A', { kind: 'compound' }], ['Flys', { kind: 'isolation' }], ['Push Ups', { kind: 'compound' }])))
      .toContain('days[0].exercises[2].kind: compound "Push Ups" comes after isolation "Flys" (day 1)');
  });
  it('ignores untagged exercises in the order check but does not let them hide a violation', () => {
    expect(errorsOf(kd(['A', { kind: 'compound' }], ['Flys', { kind: 'isolation' }], ['U', {}], ['Dips', { kind: 'compound' }])))
      .toContain('days[0].exercises[3].kind: compound "Dips" comes after isolation "Flys" (day 1)');
    expect(() => parseRoutineConfig(kd(['A', { kind: 'compound' }], ['U', {}], ['I', { kind: 'isolation' }]))).not.toThrow();
  });
  it('ignores warm-ups in the order check', () => {
    expect(() => parseRoutineConfig(kd(['W', { warmup: true, kind: 'isolation' }], ['C', { kind: 'compound' }]))).not.toThrow();
    expect(() => parseRoutineConfig(kd(['C', { kind: 'compound' }], ['I', { kind: 'isolation' }], ['W', { warmup: true, kind: 'compound' }]))).not.toThrow();
  });
  it('checks order per day', () => {
    expect(() => parseRoutineConfig(cfg({ days: [
      day({ exercises: [ex({ id: 'a', kind: 'isolation' })] }),
      day({ day: 2, exercises: [ex({ id: 'b', kind: 'compound' })] })] }))).not.toThrow();
  });
  it('reports every out-of-order compound with other errors', () => {
    const errs = errorsOf(kd(['Flys', { kind: 'isolation' }], ['P', { kind: 'compound' }], ['Q', { kind: 'compound' }], ['R', { reps: 'x' }]));
    expect(errs).toEqual(expect.arrayContaining([
      'days[0].exercises[1].kind: compound "P" comes after isolation "Flys" (day 1)',
      'days[0].exercises[2].kind: compound "Q" comes after isolation "Flys" (day 1)']));
    expect(errs.some((e) => e.startsWith('days[0].exercises[3].reps:'))).toBe(true);
  });
  it('rejects a non-object root', () => {
    for (const bad of [null, [], 'x', 3]) expect(errorsOf(bad)).toEqual(['(root): must be an object']);
  });
  it('rejects a wrong schemaVersion', () => {
    expect(errorsOf(cfg({ schemaVersion: 2 }))).toEqual(['schemaVersion: must be 1']);
  });
  it('rejects unknown keys at every level', () => {
    const errs = errorsOf({ ...cfg({ days: [day({ extra: 1, exercises: [ex({ colour: 'red' })] })] }), top: 1 });
    expect(errs).toEqual(expect.arrayContaining([
      'top: unknown key', 'days[0].extra: unknown key', 'days[0].exercises[0].colour: unknown key']));
  });
  it('rejects wrong types', () => {
    const errs = errorsOf(cfg({ days: [day({ day: 1.5, areas: 5, exercises: [ex({ id: 3, name: '', warmup: 'yes', sets: '3', reps: NaN, rest: 2, notes: [] })] })] }));
    for (const p of ['day', 'areas', 'exercises[0].id', 'exercises[0].name', 'exercises[0].warmup', 'exercises[0].sets', 'exercises[0].reps', 'exercises[0].rest', 'exercises[0].notes']) {
      expect(errs.some((e) => e.startsWith(`days[0].${p}:`)), p).toBe(true);
    }
  });
  it('rejects missing required fields', () => {
    const errs = errorsOf(cfg({ days: [{ exercises: [{}] }] }));
    expect(errs).toEqual(expect.arrayContaining([
      'days[0].day: must be a positive integer', 'days[0].areas: must be a non-empty string',
      'days[0].exercises[0].id: must be a non-empty string', 'days[0].exercises[0].name: must be a non-empty string']));
  });
  it('rejects empty days and exercises lists, and non-lists', () => {
    expect(errorsOf(cfg({ days: [] }))).toEqual(['days: must not be empty']);
    expect(errorsOf(cfg({ days: [day({ exercises: [] })] }))).toEqual(['days[0].exercises: must not be empty']);
    expect(errorsOf(cfg({ days: {} }))).toEqual(['days: must be a list']);
  });
  it('rejects duplicate day numbers', () => {
    expect(errorsOf(cfg({ days: [day(), day({ exercises: [ex({ id: 'd1-b' })] })] })))
      .toEqual(['days[1].day: duplicate day number 1']);
  });
  it('rejects duplicate exercise ids across days', () => {
    expect(errorsOf(cfg({ days: [day(), day({ day: 2 })] })))
      .toEqual(['days[1].exercises[0].id: duplicate id "d1-a"']);
  });
  it('collects all errors, one per line', () => {
    const errs = errorsOf(cfg({ schemaVersion: 0, days: [day({ areas: '' }), day({ exercises: [] })] }));
    expect(errs).toHaveLength(4);
  });
});
