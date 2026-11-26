import type { AirQualitySnapshot, FamilyProfile } from './types.ts';

export type DecisionSeverity = 'Safe' | 'Modify' | 'Action Required';

export interface ContextualDecision {
  id: 'commute' | 'ventilation' | 'heating_cooking' | 'community';
  domain: string;
  severity: DecisionSeverity;
  verdict: string;
  rationale: string;
  directImpact: string;
  actionLabel: string;
  targetTab: 'indoor' | 'impact' | 'assistant';
  assistantPrompt?: string;
}

export function evaluateHouseholdDecisions(
  profile: FamilyProfile,
  airQuality: AirQualitySnapshot
): ContextualDecision[] {
  const hasHighVulnerability =
    profile.sensitivities.includes('children') ||
    profile.sensitivities.includes('seniors') ||
    profile.sensitivities.includes('respiratory');

  // Sensitive households trigger stricter protective thresholds per EPA/WHO guidance
  const adjustedAqi = hasHighVulnerability ? airQuality.usAqi + 35 : airQuality.usAqi;

  // 1. Commute & Outdoor Exposure Decision
  let commuteDecision: ContextualDecision;
  if (adjustedAqi >= 185) {
    const isOpenAirCommute =
      profile.commuteMode === 'two_wheeler' || profile.commuteMode === 'walk_cycle';
    commuteDecision = {
      id: 'commute',
      domain: 'Commute & Outdoor Activity',
      severity: 'Action Required',
      verdict: isOpenAirCommute
        ? 'Shift off open-air travel; use sealed transit or remote work'
        : 'Avoid morning cold-start solo drives; wear N95 outdoors',
      rationale: hasHighVulnerability
        ? `US AQI ${airQuality.usAqi} (PM2.5 ${airQuality.pm25} µg/m³) poses elevated airway risk for your household sensitivities.`
        : `US AQI ${airQuality.usAqi} with ${airQuality.inversionRisk.level.toLowerCase()} inversion concentrates tailpipe soot along roads.`,
      directImpact:
        'Shifting a 10 km solo rush-hour trip to remote work or carpooling cuts inhaled roadside PM2.5 by up to 65% and removes ~2.2 kg CO₂e + cold-start NOₓ from today’s trapped air.',
      actionLabel: 'Plan low-emission commute swap',
      targetTab: 'impact',
    };
  } else if (adjustedAqi >= 115) {
    commuteDecision = {
      id: 'commute',
      domain: 'Commute & Outdoor Activity',
      severity: 'Modify',
      verdict: `Reschedule outdoor errands to ${airQuality.bestVentilationWindow.startLabel}–${airQuality.bestVentilationWindow.endLabel}`,
      rationale: `Particulates dip toward ${airQuality.bestVentilationWindow.avgPm25} µg/m³ midday as solar warmth weakens the morning inversion layer.`,
      directImpact:
        'Timing errands outside peak rush-hour inversions cuts personal PM2.5 inhalation by 30–45% and eliminates cold-engine warm-up idling.',
      actionLabel: 'Ask advisor for route tips',
      targetTab: 'assistant',
      assistantPrompt: `What is the lowest-exposure schedule and route strategy for our ${profile.commuteMode.replace(/_/g, ' ')} commute in ${airQuality.locationName} today (AQI ${airQuality.usAqi})?`,
    };
  } else {
    commuteDecision = {
      id: 'commute',
      domain: 'Commute & Outdoor Activity',
      severity: 'Safe',
      verdict: 'Outdoor walking, cycling, and transit are safe today',
      rationale: `Current US AQI (${airQuality.usAqi}) and wind flow (${airQuality.windSpeedKmh} km/h) keep roadside particulates dispersed.`,
      directImpact:
        'Choosing walking, cycling, or transit today prevents local winter smog precursors from building before evening temperatures drop.',
      actionLabel: 'Compare transport impact',
      targetTab: 'impact',
    };
  }

  // 2. Window Ventilation & Clean-Air Room Decision
  const bestPm = airQuality.bestVentilationWindow.avgPm25;
  let ventilationDecision: ContextualDecision;
  if (bestPm > 75 || airQuality.inversionRisk.level === 'Severe') {
    ventilationDecision = {
      id: 'ventilation',
      domain: 'Home Ventilation & Sealing',
      severity: 'Action Required',
      verdict: 'Keep windows sealed all day; run continuous indoor filtration',
      rationale: `Even the cleanest 3-hour window (${airQuality.bestVentilationWindow.startLabel}–${airQuality.bestVentilationWindow.endLabel}) stays at ${bestPm} µg/m³ PM2.5—over 5× the WHO 24-hour guideline.`,
      directImpact:
        'Sealing window drafts and maintaining 5 ACH indoor HEPA/MERV-13 filtration lowers bedroom PM2.5 by 70–85%.',
      actionLabel: 'Size clean-air room filter',
      targetTab: 'indoor',
    };
  } else if (bestPm > 35) {
    ventilationDecision = {
      id: 'ventilation',
      domain: 'Home Ventilation & Sealing',
      severity: 'Modify',
      verdict: `Brief 10–15 min cross-ventilation at ${airQuality.bestVentilationWindow.startLabel}–${airQuality.bestVentilationWindow.endLabel}`,
      rationale: `Opening opposite windows briefly midday flushes indoor CO₂ without pulling in peak morning or evening inversion smoke.`,
      directImpact:
        'Timed airing followed by 30 minutes of indoor filtration keeps indoor CO₂ low while holding fine PM2.5 near safe targets.',
      actionLabel: 'Check room CADR & hacks',
      targetTab: 'indoor',
    };
  } else {
    ventilationDecision = {
      id: 'ventilation',
      domain: 'Home Ventilation & Sealing',
      severity: 'Safe',
      verdict: `Open windows for fresh-air flush (${airQuality.bestVentilationWindow.startLabel}–${airQuality.bestVentilationWindow.endLabel})`,
      rationale: `Outdoor PM2.5 averages ${bestPm} µg/m³ during the midday window, making natural ventilation effective and zero-energy.`,
      directImpact:
        'Natural midday flushing dilutes indoor cooking NO₂ and VOCs with zero electricity demand.',
      actionLabel: 'Review indoor air checklist',
      targetTab: 'indoor',
    };
  }

  // 3. Heating & Cooking Indoor Source Decision
  let heatingDecision: ContextualDecision;
  if (profile.heatingFuel === 'wood_biomass' || profile.heatingFuel === 'oil_kerosene') {
    heatingDecision = {
      id: 'heating_cooking',
      domain: 'Heating & Cooking Emissions',
      severity: 'Action Required',
      verdict: 'Pause solid-fuel/oil burning during today’s inversion; switch to sealed electric heat',
      rationale: `${profile.heatingFuel === 'wood_biomass' ? 'Wood/biomass' : 'Oil/kerosene'} combustion releases concentrated fine soot indoors and directly into your block’s stagnant winter air.`,
      directImpact:
        'Avoiding a single evening of residential wood/biomass burning prevents up to 40–60 g of local PM2.5—comparable to hundreds of car trips.',
      actionLabel: 'See low-emission heating swaps',
      targetTab: 'impact',
    };
  } else if (profile.heatingFuel === 'natural_gas') {
    heatingDecision = {
      id: 'heating_cooking',
      domain: 'Heating & Cooking Emissions',
      severity: airQuality.usAqi >= 100 ? 'Modify' : 'Safe',
      verdict: 'Run kitchen exhaust hood on every burner cycle; favor electric kettle/cooker',
      rationale: `Sealed winter ${profile.homeType.replace(/_/g, ' ')} rooms trap indoor NO₂ from gas flames within 15 minutes when windows stay shut.`,
      directImpact:
        'Using an exhaust hood and electric pressure cooker/induction cuts indoor kitchen NO₂ peaks by 55–80% while saving ~215 kg CO₂/yr.',
      actionLabel: 'View kitchen air hacks',
      targetTab: 'indoor',
    };
  } else {
    heatingDecision = {
      id: 'heating_cooking',
      domain: 'Heating & Cooking Emissions',
      severity: 'Safe',
      verdict: 'Zero-combustion electric/heat-pump setup active—focus on draft sealing',
      rationale: 'Your heating and cooking fuel produces zero indoor combustion NO₂ or chimney PM2.5.',
      directImpact:
        'Adding weatherstripping and lowering night thermostat setbacks by 1–2°C trims peak winter grid demand and drafts simultaneously.',
      actionLabel: 'Inspect draft-sealing hacks',
      targetTab: 'indoor',
    };
  }

  // 4. Community & Neighborhood Action Trigger
  const isCommunityRole = profile.communityRole !== 'household';
  const communitySeverity: DecisionSeverity =
    airQuality.usAqi >= 150 ? 'Action Required' : airQuality.usAqi >= 100 ? 'Modify' : 'Safe';

  const communityPrompt =
    profile.communityRole === 'parent_school'
      ? `Draft a concise, friendly WhatsApp/email note for parents at our school in ${airQuality.locationName} (current US AQI ${airQuality.usAqi}) proposing a no-idling drop-off zone and 3-family carpool rotation this week, explaining the direct PM2.5 reduction for children.`
      : profile.communityRole === 'neighborhood_rwa'
        ? `Draft a practical resident association advisory for our apartment/neighborhood in ${airQuality.locationName} (US AQI ${airQuality.usAqi}) asking residents and staff to halt winter leaf/waste burning, share a DIY MERV-13 filter workshop, and curb backup generator idling.`
        : `Suggest 2 easy ways our household in ${airQuality.locationName} can coordinate with neighbors or nearby families to cut winter smog exposure and emissions this week.`;

  const communityDecision: ContextualDecision = {
    id: 'community',
    domain:
      profile.communityRole === 'parent_school'
        ? 'School & Parent Coordination'
        : profile.communityRole === 'neighborhood_rwa'
          ? 'Neighborhood & RWA Action'
          : 'Neighborhood Multiplier',
    severity: communitySeverity,
    verdict:
      profile.communityRole === 'parent_school'
        ? 'Trigger school gate zero-idling & carpool rotation alert'
        : profile.communityRole === 'neighborhood_rwa'
          ? 'Issue block-wide no-leaf-burning & clean-air room notice'
          : 'Share verified ventilation window & carpool invite with 2–3 neighbors',
    rationale: isCommunityRole
      ? `At US AQI ${airQuality.usAqi}, coordinated action across ${profile.communityRole === 'parent_school' ? 'school families' : 'residents'} delivers far larger airshed relief than isolated efforts.`
      : 'Collective adoption across even 15 nearby households removes kilograms of local winter PM2.5.',
    directImpact:
      'Every 15 families adopting zero-idling school runs and no-biomass burning prevents ~70+ kg of fine soot and >10 tonnes CO₂e per year locally.',
    actionLabel: isCommunityRole ? 'Draft community notice with AI' : 'Model community impact',
    targetTab: isCommunityRole ? 'assistant' : 'impact',
    assistantPrompt: isCommunityRole ? communityPrompt : undefined,
  };

  return [commuteDecision, ventilationDecision, heatingDecision, communityDecision];
}
