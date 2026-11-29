# Compound / isolation exercise tags — design (short)

Issue: nt-aq3. Date: 2026-11-28. Size: small change.

## Intent

The owner trains to build muscle. The usual guidance is to do compound (multi-joint) lifts
first, heavier and for fewer reps, and then isolation (single-joint) work for more reps.
The plan in `config/workouts.yaml` should say which exercise is which, and should stay
compound-first as it is edited. The current plan also gets brought into line with the
guidance.

## Goals

- Each exercise can be tagged `compound` or `isolation`. The tag shows on the Workout card
  the same way the "warm-up" tag does.
- The plan check (build and test time) fails when an isolation exercise comes before a
  compound one on the same day.
- Tag the current plan, reorder Day 1, and rebalance reps and weights (table below).

## Non-goals

- Weekly volume per muscle, progression ("add weight") suggestions (nt-tpw), and macros
  around workouts (nt-6j4).
- Any change to saved sessions, history, import or export. The tag lives only in the plan.
- Inferring the kind from exercise names.

## Approaches

- **A. Optional `kind: compound | isolation` field; an out-of-order day is a validation
  error. Chosen by the owner.** It matches how the plan already works: mistakes fail the
  build before anything ships. To break the rule on purpose (for example a pre-exhaust day),
  leave that exercise untagged.
- B. Same field, but the order check only prints a build warning. Rejected: nobody reads
  build logs, so the rule would quietly stop being enforced.
- C. Merge `warmup` into `kind: warmup | compound | isolation`. Rejected: it changes an
  existing field the app and tests rely on, and stops a warm-up from also being compound.
- (Dropped) `compound: true` / `isolation: true` booleans: an exercise could be both.

## Decided

- YAML: optional `kind`, value `compound` or `isolation`. Omit it for untagged. Any other
  value is an error at `days[i].exercises[j].kind`.
- `RoutineExercise` gains `kind: 'compound' | 'isolation' | null` (default null). Update
  contracts §8.1/§8.7 and the field list in the YAML file's header comment.
- Order rule, per day: ignore warm-ups (`warmup: true`) and untagged exercises. Among the
  rest, no `compound` may follow an `isolation`. The error names the day and both
  exercises, for example
  `days[0].exercises[4].kind: compound "Push Ups" comes after isolation "Dumbbell Flys" (day 1)`.
  It is reported along with every other problem, as now.
- A warm-up may carry a `kind`. The card shows both tags. The current plan doesn't tag
  warm-ups.
- Card: a "compound" or "isolation" tag beside the "warm-up" tag, in the existing `wk-tag`
  style.
- Exercise ids do not change. Drafts and "last time" are keyed by id, so reordering is safe.

## Plan changes

Weights are starting proposals for the owner to adjust as they train. Rules used: main
compounds drop to 8 reps and secondary compounds to 10, each about 10–15% heavier,
rounded to 2.5 lb. The owner's dumbbells max out at 52.5 lb, so no weight goes above that; an
exercise already at or near the max keeps 15 reps instead of dropping. Isolation moves
from 12 to 15 reps at the same weight. Bodyweight and
core exercises are unchanged.

| Day | Exercise | Kind | Now | New |
|---|---|---|---|---|
| 1 | Dumbbell Press | compound | 3×12 @45 | 3×8 @50 |
| 1 | Incline Dumbbell Press | compound | 3×12 @40 | 3×10 @42.5 |
| 1 | Push Ups (moved up) | compound | 3×20 | unchanged |
| 1 | Diamond Push Ups (moved up) | compound | 3×22 | unchanged |
| 1 | Dumbbell Flys | isolation | 3×12 @25 | 3×15 @25 |
| 1 | Skullcrushers | isolation | 3×12 @20 | 3×15 @20 |
| 1 | Overhead Dumbbell Triceps Extension | isolation | 3×12 @30 | 3×15 @30 |
| 2 | Goblet Squat | compound | 3×12 @40 | 3×8 @45 |
| 2 | Dumbbell Romanian Deadlift | compound | 3×12 @40 | 3×8 @45 |
| 2 | Bulgarian Split Squat | compound | 3×12 @17.5 | 3×10 @20 |
| 2 | Dumbbell Lunge | compound | 3×12 @25 | 3×10 @27.5 |
| 2 | Hip Thrust | compound | 3×15 @50 | 3×15 @52.5 (at max) |
| 2 | Single-Leg Calf Raise | isolation | 3×15 @25 | unchanged |
| 3 | Pullups | compound | 3×12 | unchanged |
| 3 | Dumbbell Row | compound | 3×15 @52.5 | unchanged (at max) |
| 3 | Chest-Supported Incline Row | compound | 3×12 @35 | 3×10 @37.5 |
| 3 | Dumbbell Shrugs | isolation | 3×15 @52.5 | unchanged |
| 3 | Incline Dumbbell Curl | isolation | 3×12 @20 | 3×15 @20 |
| 3 | Preacher Hammer Curl | isolation | 3×12 @30 | 3×15 @30 |
| 3 | Dumbbell Curl | isolation | 3×12 @35 | 3×15 @35 |
| 3 | Dead Hangs | — | 3×60 s | unchanged |
| 4 | Seated Dumbbell Shoulder Press | compound | 3×12 @40 | 3×8 @45 |
| 4 | Arnold Press | compound | 3×12 @25 | 3×10 @27.5 |
| 4 | Lateral Raises | isolation | 3×12 @22.5 | 3×15 @22.5 |
| 4 | Bench Rear Delt Fly | isolation | 3×15 @12.5 | unchanged |
| 4 | Side-Lying External Rotation | isolation | 2×15 @5 | unchanged |
| 4 | Russian Twist, Ab Rollout, Leg Raises | — | | unchanged |

Day 1 new order: Dumbbell Press, Incline Dumbbell Press, Push Ups, Diamond Push Ups,
Dumbbell Flys, Skullcrushers, Overhead Dumbbell Triceps Extension (warm-ups first as now).

## Left to the builder

Test layout, error wording beyond the example above, and tag colour within the existing
card styles.
