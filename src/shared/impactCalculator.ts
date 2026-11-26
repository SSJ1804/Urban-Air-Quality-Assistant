export type AqiTone =
  | 'good'
  | 'moderate'
  | 'sensitive'
  | 'unhealthy'
  | 'very-unhealthy'
  | 'hazardous';

export interface AqiClassification {
  label: string;
  shortLabel: string;
  tone: AqiTone;
  outdoorAdvice: string;
  maskGuidance: string;
}

/**
 * Converts 24-hour PM2.5 (µg/m³) to US EPA AQI using 2024 EPA breakpoints.
 * Used as a reliable fallback if an upstream feed omits us_aqi while providing pm2_5.
 */
export function pm25ToUsAqi(pm25: number): number {
  if (!Number.isFinite(pm25) || pm25 <= 0) return 0;
  const c = Math.floor(pm25 * 10) / 10;
  const breakpoints: Array<[number, number, number, number]> = [
    [0.0, 9.0, 0, 50],
    [9.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 125.4, 151, 200],
    [125.5, 225.4, 201, 300],
    [225.5, 325.4, 301, 400],
    [325.5, 500.4, 401, 500],
  ];

  for (const [cLow, cHigh, iLow, iHigh] of breakpoints) {
    if (c <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (c - cLow) + iLow);
    }
  }
  return 500;
}

export function classifyUsAqi(aqi: number): AqiClassification {
  const safeAqi = Number.isFinite(aqi) ? Math.max(0, Math.round(aqi)) : 0;

  if (safeAqi <= 50) {
    return {
      label: 'Good',
      shortLabel: 'Good',
      tone: 'good',
      outdoorAdvice: 'Standard outdoor activity is safe. Cross-ventilate living spaces midday.',
      maskGuidance: 'No particulate respirator needed.',
    };
  }
  if (safeAqi <= 100) {
    return {
      label: 'Moderate',
      shortLabel: 'Moderate',
      tone: 'moderate',
      outdoorAdvice: 'Sensitive children and adults with asthma should shorten heavy outdoor exertion.',
      maskGuidance: 'Keep an N95/KF94 handy near busy traffic corridors.',
    };
  }
  if (safeAqi <= 150) {
    return {
      label: 'Unhealthy for Sensitive Groups',
      shortLabel: 'Sensitive Alert',
      tone: 'sensitive',
      outdoorAdvice: 'Shift kids’ sports indoors during morning and evening rush hours.',
      maskGuidance: 'Well-fitted N95/FFP2 recommended for children, seniors, and commuters.',
    };
  }
  if (safeAqi <= 200) {
    return {
      label: 'Unhealthy',
      shortLabel: 'Unhealthy',
      tone: 'unhealthy',
      outdoorAdvice: 'Keep windows closed during inversion hours; limit outdoor errands to early afternoon.',
      maskGuidance: 'Wear a sealed N95/FFP2 respirator for all outdoor travel.',
    };
  }
  if (safeAqi <= 300) {
    return {
      label: 'Very Unhealthy',
      shortLabel: 'Very Unhealthy',
      tone: 'very-unhealthy',
      outdoorAdvice: 'Move all family exercise indoors, run HEPA/MERV-13 filtration continuously, and avoid car idling.',
      maskGuidance: 'N95/FFP2 required outdoors; verify nose-bridge seal before leaving.',
    };
  }
  return {
    label: 'Hazardous',
    shortLabel: 'Hazardous',
    tone: 'hazardous',
    outdoorAdvice: 'Emergency smog conditions: stay indoors in a clean-air room and seal door/window drafts.',
    maskGuidance: 'Strict N95/FFP2 or P100 use for any unavoidable outdoor exposure.',
  };
}

export function calculateInversionRisk(
  pm25: number,
  pm10: number,
  temperatureC: number,
  windSpeedKmh: number
): { level: 'Low' | 'Elevated' | 'High' | 'Severe'; reason: string } {
  let score = 0;

  if (temperatureC <= 12) score += 2;
  else if (temperatureC <= 18) score += 1;

  if (windSpeedKmh <= 6) score += 3;
  else if (windSpeedKmh <= 12) score += 2;
  else if (windSpeedKmh <= 18) score += 1;

  if (pm25 >= 120 || pm10 >= 200) score += 3;
  else if (pm25 >= 55 || pm10 >= 100) score += 2;
  else if (pm25 >= 25) score += 1;

  if (score >= 7) {
    return {
      level: 'Severe',
      reason: `Cold surface air (${temperatureC.toFixed(1)}°C) and stagnant winds (${windSpeedKmh.toFixed(1)} km/h) are trapping combustion particulates near street level.`,
    };
  }
  if (score >= 5) {
    return {
      level: 'High',
      reason: `Low wind dispersion (${windSpeedKmh.toFixed(1)} km/h) is compressing morning and evening tailpipe and heating smoke into a shallow winter inversion lid.`,
    };
  }
  if (score >= 3) {
    return {
      level: 'Elevated',
      reason: `Cool air (${temperatureC.toFixed(1)}°C) slows vertical mixing after sunset; emissions accumulate rapidly during evening rush hour.`,
    };
  }
  return {
    level: 'Low',
    reason: `Adequate wind flow (${windSpeedKmh.toFixed(1)} km/h) is actively dispersing urban particulates through the boundary layer.`,
  };
}

export interface RoomFiltrationResult {
  roomVolumeCuFt: number;
  ach: number;
  recommendedCadrFor5Ach: number;
  estimatedPm25DropPct: number;
  adequacyLabel: 'Undersized' | 'Adequate for Daily Smog' | 'Optimal for Severe Smog';
  explanation: string;
}

export function calculateRoomAirFiltration(
  areaSqFt: number,
  ceilingFt: number,
  cadrCfm: number
): RoomFiltrationResult {
  const safeArea = Math.max(40, Math.min(2500, Number.isFinite(areaSqFt) ? areaSqFt : 180));
  const safeCeiling = Math.max(7, Math.min(18, Number.isFinite(ceilingFt) ? ceilingFt : 9));
  const safeCadr = Math.max(20, Math.min(1200, Number.isFinite(cadrCfm) ? cadrCfm : 200));

  const roomVolumeCuFt = Math.round(safeArea * safeCeiling);
  // Air Changes per Hour = (CADR in CFM * 60) / room volume in cubic feet
  const ach = Number(((safeCadr * 60) / roomVolumeCuFt).toFixed(1));
  const recommendedCadrFor5Ach = Math.ceil((roomVolumeCuFt * 5) / 60);

  // Steady-state indoor particulate reduction assuming moderate winter infiltration (~0.6 ACH)
  const infiltrationAch = 0.6;
  const rawDrop = (ach / (ach + infiltrationAch + 0.35)) * 100;
  const estimatedPm25DropPct = Math.round(Math.max(15, Math.min(92, rawDrop)));

  let adequacyLabel: RoomFiltrationResult['adequacyLabel'] = 'Undersized';
  let explanation = `At ${ach} air changes per hour, fine particles infiltrate faster than they are cleared during severe winter smog. Target at least ${recommendedCadrFor5Ach} CFM CADR (or add a DIY Corsi-Rosenthal box fan filter) to reach 5 ACH.`;

  if (ach >= 4.8) {
    adequacyLabel = 'Optimal for Severe Smog';
    explanation = `At ${ach} air changes per hour, this setup scrubs room air every ${Math.max(2, Math.round(60 / ach))} minutes—meeting clean-room targets during severe winter inversions.`;
  } else if (ach >= 3.0) {
    adequacyLabel = 'Adequate for Daily Smog';
    explanation = `At ${ach} air changes per hour, indoor PM2.5 drops meaningfully for moderate smog. During hazardous spikes (AQI > 250), close interior doors to shrink the zone or boost CADR toward ${recommendedCadrFor5Ach} CFM.`;
  }

  return {
    roomVolumeCuFt,
    ach,
    recommendedCadrFor5Ach,
    estimatedPm25DropPct,
    adequacyLabel,
    explanation,
  };
}

export interface LifestyleSwapPreset {
  id: string;
  category: 'Mobility' | 'Heating & Cooking' | 'Waste & Neighborhood' | 'School & Work';
  title: string;
  fromHabit: string;
  toHabit: string;
  annualCo2SavedKg: number;
  annualPm25AvoidedGrams: number;
  annualNoxAvoidedGrams: number;
  annualCostDeltaUsd: number; // negative means savings
  impactMechanism: string;
}

export const LIFESTYLE_SWAP_PRESETS: LifestyleSwapPreset[] = [
  {
    id: 'school_carpool_transit',
    category: 'School & Work',
    title: 'Replace solo cold-start school runs with 3-family carpool or transit',
    fromHabit: 'Daily 10 km solo petrol car school drop-off',
    toHabit: 'Rotating 3-family carpool or electric bus',
    annualCo2SavedKg: 490,
    annualPm25AvoidedGrams: 118,
    annualNoxAvoidedGrams: 640,
    annualCostDeltaUsd: -320,
    impactMechanism:
      'Cold winter car engines run rich for the first 5 minutes before catalytic converters warm up, emitting up to 4x more NOx and fine soot right outside school gates.',
  },
  {
    id: 'no_wood_biomass_heating',
    category: 'Heating & Cooking',
    title: 'Retire open fireplace / biomass burning for sealed electric heating',
    fromHabit: 'Winter wood/coal space heater or decorative fireplace',
    toHabit: 'Draft-sealed room + efficient electric / heat-pump heating',
    annualCo2SavedKg: 820,
    annualPm25AvoidedGrams: 4600,
    annualNoxAvoidedGrams: 1450,
    annualCostDeltaUsd: -95,
    impactMechanism:
      'A single evening of residential wood burning can emit as much fine PM2.5 into a winter neighborhood inversion layer as hundreds of modern passenger vehicles.',
  },
  {
    id: 'induction_vented_cooking',
    category: 'Heating & Cooking',
    title: 'Shift stovetop simmering to induction / electric pressure cooker + exhaust hood',
    fromHabit: 'Unvented gas stove cooking with windows shut in winter',
    toHabit: 'Induction burner / electric pressure cooker with vented hood',
    annualCo2SavedKg: 215,
    annualPm25AvoidedGrams: 310,
    annualNoxAvoidedGrams: 980,
    annualCostDeltaUsd: -60,
    impactMechanism:
      'Unvented winter gas combustion spikes indoor NO2 above WHO health thresholds within 15 minutes; electric cooking cuts both indoor lung irritation and outdoor smog precursors.',
  },
  {
    id: 'zero_idling_errands',
    category: 'Mobility',
    title: 'Eliminate 10-min winter engine warm-up idling & batch errands midday',
    fromHabit: 'Daily driveway warm-up idling and separate evening errands',
    toHabit: '30-second warm-up + batched midday errand loop',
    annualCo2SavedKg: 280,
    annualPm25AvoidedGrams: 85,
    annualNoxAvoidedGrams: 420,
    annualCostDeltaUsd: -145,
    impactMechanism:
      'Idling a cold engine releases unburned hydrocarbons and NOx directly into stagnant morning inversions while burning fuel at zero miles per gallon.',
  },
  {
    id: 'compost_no_leaf_burning',
    category: 'Waste & Neighborhood',
    title: 'Compost winter yard trimmings instead of open waste or leaf burning',
    fromHabit: 'Seasonal backyard or curb-side leaf and dry-waste burning',
    toHabit: 'Municipal mulch pickup or neighborhood cold-compost bins',
    annualCo2SavedKg: 190,
    annualPm25AvoidedGrams: 2850,
    annualNoxAvoidedGrams: 510,
    annualCostDeltaUsd: -25,
    impactMechanism:
      'Smoldering damp winter leaves burn at low temperatures, releasing dense organic carbon PM2.5 and polycyclic aromatic hydrocarbons that linger for hours.',
  },
  {
    id: 'hybrid_high_aqi_days',
    category: 'School & Work',
    title: 'Shift 2 commute days/week to remote work during peak inversion months',
    fromHabit: '5-day rush-hour commute through winter smog corridors',
    toHabit: '3-day commute + 2 remote workdays on peak AQI days',
    annualCo2SavedKg: 610,
    annualPm25AvoidedGrams: 165,
    annualNoxAvoidedGrams: 890,
    annualCostDeltaUsd: -410,
    impactMechanism:
      'Removing peak-hour vehicles during 7–10 AM thermal inversions lowers curbside traffic congestion, preventing stop-and-go brake dust and tailpipe spikes.',
  },
];

export interface CommunityImpactCalculation {
  householdCount: number;
  selectedSwapCount: number;
  annualCo2SavedKg: number;
  annualCo2SavedTonnes: number;
  annualPm25AvoidedGrams: number;
  annualNoxAvoidedGrams: number;
  annualHouseholdSavingsUsd: number;
  equivalentCarKmAvoided: number;
  equivalentMatureTrees: number;
}

export function calculateCommunityImpact(
  selectedSwapIds: string[],
  householdCount: number
): CommunityImpactCalculation {
  const safeHouseholds = Math.max(1, Math.min(5000, Math.round(Number.isFinite(householdCount) ? householdCount : 1)));
  const activeSet = new Set(selectedSwapIds);
  const selected = LIFESTYLE_SWAP_PRESETS.filter((preset) => activeSet.has(preset.id));

  const perHouseholdCo2 = selected.reduce((sum, item) => sum + item.annualCo2SavedKg, 0);
  const perHouseholdPm25 = selected.reduce((sum, item) => sum + item.annualPm25AvoidedGrams, 0);
  const perHouseholdNox = selected.reduce((sum, item) => sum + item.annualNoxAvoidedGrams, 0);
  const perHouseholdSavings = selected.reduce(
    (sum, item) => sum + Math.max(0, -item.annualCostDeltaUsd),
    0
  );

  const annualCo2SavedKg = Math.round(perHouseholdCo2 * safeHouseholds);
  const annualCo2SavedTonnes = Number((annualCo2SavedKg / 1000).toFixed(2));
  const annualPm25AvoidedGrams = Math.round(perHouseholdPm25 * safeHouseholds);
  const annualNoxAvoidedGrams = Math.round(perHouseholdNox * safeHouseholds);
  // Average urban petrol car emits ~0.192 kg CO2 per km; mature urban tree absorbs ~21 kg CO2/yr
  const equivalentCarKmAvoided = Math.round(annualCo2SavedKg / 0.192);
  const equivalentMatureTrees = Math.round(annualCo2SavedKg / 21);

  return {
    householdCount: safeHouseholds,
    selectedSwapCount: selected.length,
    annualCo2SavedKg,
    annualCo2SavedTonnes,
    annualPm25AvoidedGrams,
    annualNoxAvoidedGrams,
    annualHouseholdSavingsUsd: Math.round(perHouseholdSavings),
    equivalentCarKmAvoided,
    equivalentMatureTrees,
  };
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
