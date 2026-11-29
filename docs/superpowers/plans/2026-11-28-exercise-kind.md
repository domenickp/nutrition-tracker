# Compound / Isolation Exercise Tags Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tag plan exercises as compound or isolation, show the tag on the Workout card, fail the plan check when an isolation exercise precedes a compound one on a day, and update the current plan to match.

**Architecture:** A new optional `kind` field flows through the existing build-time path: `config/workouts.yaml` → `parseRoutineConfig` (validation, now including the order rule) → `RoutineExercise.kind` → `ExerciseCard` tag. There are no data-layer, database or session changes.

**Tech Stack:** TypeScript, React, Vitest + Testing Library, `yaml` (build time only).

**Spec:** `docs/superpowers/specs/2026-11-28-exercise-kind-design.md`

## Global Constraints

- Branch `nt-aq3-exercise-kind`; never push to `main`; the owner merges the PR.
- YAML values are exactly `compound` or `isolation` (lowercase). Omitted or `null` means untagged.
- `RoutineExercise.kind: 'compound' | 'isolation' | null`, key placed directly after `warmup`.
- No YAML parser in the app bundle (unchanged rule, contracts §8.7).
- Exercise ids in `config/workouts.yaml` must not change.
- No proposed weight above 52.5 lb (the owner's heaviest dumbbell).
- Gates before PR: `npm run typecheck`, `npm test`, `npm run build` all pass.

## Review Focus

1. An untagged exercise sitting between an isolation and a later compound must not hide the violation: `[compound, isolation, untagged, compound]` errors on the last one.
2. Warm-ups are ignored even when tagged: a warm-up tagged `isolation` followed by a compound is fine.
3. Near-miss values (`Compound`, `compound `, `true`) are rejected at `…kind` with a clear message; `null` is accepted as untagged.
4. Days are independent: an isolation ending Day 1 doesn't affect a compound starting Day 2.
5. Several compounds after an isolation on one day: each one gets its own error line, alongside any other validation errors.

---

### Task 1: `kind` field and order rule in the plan validator

**Files:**
- Modify: `src/lib/routine.ts` (type)
- Modify: `src/lib/routineConfig.ts` (parse + order rule)
- Modify: `src/lib/routineConfig.test.ts`
- Modify: `src/lib/workoutSession.test.ts:157` and any other `RoutineExercise` literal that `npm run typecheck` flags (add `kind: null`)
- Modify: `docs/contracts.md` §8.1 and §8.7; the field list in the header comment of `config/workouts.yaml` (comment only in this task)

**Interfaces:**
- Produces: `export type ExerciseKind = 'compound' | 'isolation';` and `RoutineExercise.kind: ExerciseKind | null` in `src/lib/routine.ts`. `parseRoutineConfig` output has keys `['id','name','warmup','kind','sets','reps','weightLb','timeMin','timeSec','rest','notes']`.

- [ ] **Step 1: Write the failing tests** in `src/lib/routineConfig.test.ts`:
  - Update `fills defaults and orders keys as in contracts 8.1`: expected exercise gains `kind: null` after `warmup: false`; key list as in Interfaces.
  - `it('keeps kind compound and isolation, and treats null as untagged')`: exercises `ex({kind:'compound'})`, `ex({id:'d1-b',kind:'isolation'})`, `ex({id:'d1-c',kind:null})` parse to kinds `'compound'`, `'isolation'`, `null`.
  - `it('rejects other kind values')`: `kind` of `'Compound'`, `'compound '`, `true`, `1` each yields an error line `days[0].exercises[0].kind: must be compound or isolation`.
  - `it('rejects a compound after an isolation on the same day')`: day exercises `[a: compound, b "Flys": isolation, c "Push Ups": compound]` → errors include exactly `days[0].exercises[2].kind: compound "Push Ups" comes after isolation "Flys"`.
  - `it('ignores untagged exercises in the order check but does not let them hide a violation')`: `[compound, isolation "Flys", untagged, compound "Dips"]` → error at `exercises[3]` naming `"Dips"` and `"Flys"`; `[compound, untagged, isolation]` → parses.
  - `it('ignores warm-ups in the order check')`: `[warmup+isolation, compound]` parses; `[compound, isolation, warmup+compound]` parses.
  - `it('checks order per day')`: day 1 ends with isolation, day 2 starts with compound → parses.
  - `it('reports every out-of-order compound with other errors')`: `[isolation "Flys", compound "P", compound "Q", ex with reps:'x']` → errors contain the two order lines (each naming `"Flys"`) and the `reps` line.

- [ ] **Step 2: Run** `npx vitest run src/lib/routineConfig.test.ts` — expected FAIL (no `kind`).

- [ ] **Step 3: Implement.** Add `ExerciseKind` and `kind` to `RoutineExercise` in `src/lib/routine.ts`. In `routineConfig.ts`, add `'kind'` to `EXERCISE_KEYS` after `'warmup'`; validate `undefined|null → null`, `'compound'|'isolation'` kept, else the error above. After a day's exercises are parsed, run the order rule over that day: skip `warmup` and `kind === null`; remember the **first** isolation seen (name); every later compound adds `${dp}.exercises[${ei}].kind: compound "${name}" comes after isolation "${firstIsolationName}"` (use the exercise's index in the day's list, not the filtered list). Push `kind` into the built object right after `warmup`.

- [ ] **Step 4: Fix type fallout.** Run `npm run typecheck`; add `kind: null` to each flagged literal (at least `workoutSession.test.ts:157`).

- [ ] **Step 5: Docs.** contracts §8.1: add `kind: ExerciseKind | null` to the interface and the `ExerciseKind` type. contracts §8.7: add `kind: compound  # optional: compound | isolation; default null` to the YAML sample, and append to the "Rejects" list: "`kind` other than compound/isolation; a compound after an isolation on the same day (warm-ups and untagged exercises ignored)". `config/workouts.yaml` header: add a `kind` line after `warmup`, e.g. `kind      compound or isolation. Optional. On each day, every compound must come before every isolation (warm-ups and untagged exercises are skipped); the check fails the build otherwise.`

- [ ] **Step 6: Run** `npm run typecheck && npm test` — expected all PASS (the live YAML has no `kind` yet, so it still parses).

- [ ] **Step 7: Commit** `feat(nt-aq3): compound/isolation kind in plan validator with order check`.

### Task 2: Show the tag on the Workout card

**Files:**
- Modify: `src/screens/workout/index.tsx` (`ExerciseCard`, around line 410)
- Modify: `src/screens/workout/workout.css` (optional tag variant)
- Test: `src/screens/workout/index.test.tsx`

**Interfaces:**
- Consumes: `RoutineExercise.kind` from Task 1.

- [ ] **Step 1: Write the failing test** in a new file `src/screens/workout/tags.test.tsx` (`// @vitest-environment jsdom`). It must not depend on the owner's live plan, and Vitest mocks are per file, so this file mocks `../../lib/routine` as `async (orig) => ({ ...(await orig()), ROUTINE: fixture })` with a one-day fixture (day 2, areas `Legs`) containing: a warm-up tagged `compound` named `Warm Press`, an untagged `Plank`, a `compound` `Squat`, an `isolation` `Calf Raise`. Reuse the same `api`/`wk` mocks as `index.test.tsx` (`lastByDay` all null). Assertions, per card (`heading` → closest `section`):
  - `Squat` card contains text `compound`, not `isolation`.
  - `Calf Raise` card contains `isolation`.
  - `Warm Press` card contains both `warm-up` and `compound`.
  - `Plank` card contains none of `warm-up`, `compound`, `isolation`.

- [ ] **Step 2: Run** `npx vitest run src/screens/workout/tags.test.tsx` — expected FAIL.

- [ ] **Step 3: Implement.** In `ExerciseCard`, after the warm-up tag, render `{ex.kind && <span className={`wk-tag wk-tag--${ex.kind}`}>{ex.kind}</span>}`. Wrap the tags in a `<span className="wk-ex__tags">` (flex, `gap: var(--sp-1)`) so two tags sit together on the right. Give `wk-tag--compound` / `wk-tag--isolation` distinguishable styling from existing tokens (builder's choice; e.g. isolation as an outline using `--accent` border, transparent background, `--text` colour). Keep contrast readable in both themes.

- [ ] **Step 4: Run** `npm test` — expected all PASS.

- [ ] **Step 5: Commit** `feat(nt-aq3): show compound/isolation tag on workout cards`.

### Task 3: Update the plan

**Files:**
- Modify: `config/workouts.yaml` (data only; ids unchanged)

**Interfaces:**
- Consumes: Task 1's `kind` field and order rule (the build enforces the result).

- [ ] **Step 1: Apply the spec's "Plan changes" table exactly**: add `kind` to every row marked compound/isolation (none on warm-ups, none on Dead Hangs, Russian Twist, Ab Rollout, Leg Raises); set `reps`/`weightLb` to the "New" column; leave "unchanged" rows alone (Hip Thrust becomes `reps: 15`, `weightLb: 52.5`). Reorder Day 1 to: warm-ups (as now), Dumbbell Press, Incline Dumbbell Press, Push Ups, Diamond Push Ups, Dumbbell Flys, Skullcrushers, Overhead Dumbbell Triceps Extension — moving each exercise block whole (with its `notes`, `rest`, `id`).

- [ ] **Step 2: Verify ids unchanged and cap respected:**
  Run: `git diff main -- config/workouts.yaml | grep -E '^[-+]\s+- id:' | sed 's/^[-+]//' | sort | uniq -u`
  Expected: no output (ids only moved, none added/removed/renamed).
  Run: `grep -E 'weightLb: (5[3-9]|[6-9][0-9])' config/workouts.yaml`
  Expected: no output.

- [ ] **Step 3: Verify the order rule accepts the plan and the app builds:** `npm run typecheck && npm test && npm run build` — expected all PASS.

- [ ] **Step 4: Commit** `feat(nt-aq3): tag plan, compound-first Day 1, rebalance reps and weights`.

- [ ] **Step 5: Prove the check bites on the real file:** Temporarily move `d1-dumbbell-flys` above `d1-dumbbell-press`, run `npx vitest run src/lib/routine.test.ts`, and expect FAIL with `compound "Dumbbell Press" comes after isolation "Dumbbell Flys"`. Restore with `git checkout -- config/workouts.yaml` and re-run to PASS.

### Task 4: Close and open the PR (coordinator)

- [ ] `bd close nt-aq3`, commit (pre-commit hook exports `.beads/issues.jsonl`).
- [ ] `git push -u origin nt-aq3-exercise-kind`; `gh pr create --base main` with summary, verification (the three gates), and a note that weights are starting proposals for the owner to adjust; no migrations or secrets needed.
- [ ] `gh pr checks <n> --watch`; fix failures on the branch.
