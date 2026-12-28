import type { ActivityPart, DailyActivity, EverydayActivity, Goal, LiftingType, Profile, TargetResult, WorkoutHours } from './types';

export type { LiftingType };

const LB_PER_KG = 2.20462;
const ML_PER_FLOZ = 29.5735;
export const MET = { sedentary: 1.3, light: 4.0, strenuous: 8.0, lifting: 5.0 };
/** MET per done lifting set, by exercise type (contracts §11.1). MET.lifting stays for manual hours and untagged history. */
export const LIFTING_SET_MET: Record<LiftingType, number> = { warmup: 3.5, isolation: 4.5, compound: 6.0, untagged: 5.0 };
/** MET for waking hours not spent exercising, by everyday activity. */
export const BASELINE_MET: Record<EverydayActivity, number> = { sedentary: 1.3, moderate: 1.5, active: 1.7 };
export const WAKING_HOURS = 16;
const DIGESTION_FACTOR = 1.1;
const WATER_ML_PER_HALF_HOUR = 12 * ML_PER_FLOZ; // 354.882 ml per 0.5 h of exercise
const DEFAULT_WATER_ML_PER_KG = 0.5 * ML_PER_FLOZ * LB_PER_KG;

export const KCAL_ADJUST_PCT: Record<Goal, number> = { lose_fat: -20, maintain: 0, build_muscle: 10 };
export const PROTEIN_G_PER_LB: Record<Goal, number> = { lose_fat: 1.0, maintain: 0.8, build_muscle: 1.0 };
export const FAT_PCT: Record<Goal, number> = { lose_fat: 25, maintain: 30, build_muscle: 25 };

/** Whole years of age on `date` (YYYY-MM-DD); the birthday is the 1st of the birth month. */
export function ageOn(birthMonth: number, birthYear: number, date: string): number {
  const [y, m] = date.split('-').map(Number);
  return y - birthYear - (m < birthMonth ? 1 : 0);
}

export function computeTargets(input: {
  profile: Profile;
  weightKg: number;
  date: string;
  activity: DailyActivity | null;
  workouts: WorkoutHours[];
}): TargetResult {
  const { profile, weightKg, date, activity, workouts } = input;
  const age = ageOn(profile.birthMonth, profile.birthYear, date);
  const bmr =
    10 * weightKg + 6.25 * profile.heightCm - 5 * age + (profile.sex === 'male' ? 5 : -161);

  const direct = activity?.mode === 'direct';
  // Manual hours only apply in hours mode; workout hours count in both modes (for water).
  let light = direct || !activity ? 0 : activity.hours.lightCardioH;
  let strenuous = direct || !activity ? 0 : activity.hours.strenuousCardioH;
  const manualLiftingH = direct || !activity ? 0 : activity.hours.liftingH;
  let lifting = manualLiftingH;
  // Excess lifting energy above rest, in MET-hours: manual hours at MET.lifting, workouts at their own MET.
  let liftingMetH = (MET.lifting - 1) * manualLiftingH;
  for (const w of workouts) {
    light += w.lightCardioH;
    strenuous += w.strenuousCardioH;
    lifting += w.liftingH;
    liftingMetH += ((w.liftingMet ?? MET.lifting) - 1) * w.liftingH;
  }
  const exerciseH = light + strenuous + lifting;

  let activityKcal: number;
  let breakdown: TargetResult['breakdown'] = null;
  if (direct) {
    activityKcal = activity?.directKcal ?? 0;
  } else {
    // Sedentary is whatever is left of the waking day after all exercise (entered hours are ignored).
    const part = (hours: number, met: number): ActivityPart => ({
      hours,
      met,
      kcal: (met - 1) * weightKg * hours,
    });
    breakdown = {
      sedentary: part(Math.max(0, WAKING_HOURS - exerciseH), BASELINE_MET[activity?.everydayActivity ?? profile.everydayActivity ?? 'sedentary']),
      light: part(light, MET.light),
      strenuous: part(strenuous, MET.strenuous),
      lifting: {
        hours: lifting,
        met: lifting > 0 ? liftingMetH / lifting + 1 : MET.lifting,
        kcal: weightKg * liftingMetH,
      },
    };
    activityKcal =
      breakdown.sedentary.kcal + breakdown.light.kcal + breakdown.strenuous.kcal + breakdown.lifting.kcal;
  }

  const burn = bmr * DIGESTION_FACTOR + activityKcal;
  const adjustPct = profile.overrideKcalAdjustPct ?? KCAL_ADJUST_PCT[profile.goal];
  const kcal = burn * (1 + adjustPct / 100);
  const proteinG =
    (profile.overrideProteinGPerLb ?? PROTEIN_G_PER_LB[profile.goal]) * weightKg * LB_PER_KG;
  const fatG = (kcal * (profile.overrideFatPct ?? FAT_PCT[profile.goal])) / 100 / 9;
  const carbsG = Math.max(0, (kcal - proteinG * 4 - fatG * 9) / 4);
  const baseMlPerKg = profile.overrideWaterBaseMlPerKg ?? DEFAULT_WATER_ML_PER_KG;
  const waterMl = baseMlPerKg * weightKg + WATER_ML_PER_HALF_HOUR * (exerciseH / 0.5);

  return {
    targets: {
      kcal: Math.round(kcal),
      proteinG: Math.round(proteinG),
      carbsG: Math.round(carbsG),
      fatG: Math.round(fatG),
      waterMl: Math.round(waterMl),
    },
    bmr: Math.round(bmr),
    activityKcal: Math.round(activityKcal),
    breakdown,
    burn: Math.round(burn),
    exerciseH,
    countsWorkouts: !direct,
  };
}
