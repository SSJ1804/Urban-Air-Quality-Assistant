import { describe, expect, it } from 'vitest';
import { evaluateHouseholdDecisions } from './decisionEngine';
import type { AirQualitySnapshot, FamilyProfile } from './types';

function makeAirQuality(overrides: Partial<AirQualitySnapshot> = {}): AirQualitySnapshot {
  return {
    locationName: 'New Delhi',
    country: 'India',
    latitude: 28.62,
    longitude: 77.21,
    observedAt: '2026-11-25T12:00',
    usAqi: 170,
    pm25: 118,
    pm10: 195,
    no2: 64,
    ozone: 22,
    temperatureC: 11,
    windSpeedKmh: 4.5,
    inversionRisk: {
      level: 'Severe',
      reason: 'Cold surface air and stagnant winds trap emissions near ground level.',
    },
    bestVentilationWindow: {
      startLabel: '2 PM',
      endLabel: '4 PM',
      avgPm25: 88,
      advisory: 'Keep windows sealed and run HEPA filtration.',
    },
    hourly: [],
    ...overrides,
  };
}

function makeProfile(overrides: Partial<FamilyProfile> = {}): FamilyProfile {
  return {
    city: 'New Delhi',
    householdSize: 4,
    sensitivities: ['children'],
    commuteMode: 'petrol_car',
    heatingFuel: 'natural_gas',
    homeType: 'apartment',
    budgetTier: 'moderate',
    communityRole: 'parent_school',
    ...overrides,
  };
}

describe('evaluateHouseholdDecisions', () => {
  it('escalates commute risk for sensitive households at AQI 155+ while non-sensitive stays Modify', () => {
    const aq = makeAirQuality({
      usAqi: 155,
      inversionRisk: { level: 'High', reason: 'Stagnant winter air.' },
    });

    const sensitive = evaluateHouseholdDecisions(makeProfile({ sensitivities: ['children'] }), aq);
    const general = evaluateHouseholdDecisions(makeProfile({ sensitivities: [] }), aq);

    expect(sensitive.find((d) => d.id === 'commute')?.severity).toBe('Action Required');
    expect(general.find((d) => d.id === 'commute')?.severity).toBe('Modify');
  });

  it('flags wood/biomass heating as Action Required with high PM2.5 impact explanation', () => {
    const decisions = evaluateHouseholdDecisions(
      makeProfile({ heatingFuel: 'wood_biomass' }),
      makeAirQuality()
    );
    const heating = decisions.find((d) => d.id === 'heating_cooking');
    expect(heating?.severity).toBe('Action Required');
    expect(heating?.verdict).toMatch(/solid-fuel/i);
    expect(heating?.directImpact).toContain('PM2.5');
  });

  it('marks electric heat-pump homes as Safe for indoor combustion emissions', () => {
    const decisions = evaluateHouseholdDecisions(
      makeProfile({ heatingFuel: 'electric_heat_pump' }),
      makeAirQuality()
    );
    const heating = decisions.find((d) => d.id === 'heating_cooking');
    expect(heating?.severity).toBe('Safe');
    expect(heating?.verdict).toMatch(/zero-combustion/i);
  });

  it('recommends sealing windows during severe inversion and opening windows on clean days', () => {
    const severeDecisions = evaluateHouseholdDecisions(makeProfile(), makeAirQuality());
    expect(severeDecisions.find((d) => d.id === 'ventilation')?.severity).toBe('Action Required');

    const cleanAq = makeAirQuality({
      usAqi: 42,
      pm25: 10,
      inversionRisk: { level: 'Low', reason: 'Strong wind dispersion.' },
      bestVentilationWindow: {
        startLabel: '1 PM',
        endLabel: '3 PM',
        avgPm25: 11,
        advisory: 'Open windows for fresh-air flush.',
      },
    });
    const cleanDecisions = evaluateHouseholdDecisions(makeProfile({ sensitivities: [] }), cleanAq);
    expect(cleanDecisions.find((d) => d.id === 'ventilation')?.severity).toBe('Safe');
    expect(cleanDecisions.find((d) => d.id === 'commute')?.severity).toBe('Safe');
  });

  it('routes school/RWA organizers to AI community notice drafting with contextual prompt', () => {
    const schoolDecisions = evaluateHouseholdDecisions(
      makeProfile({ communityRole: 'parent_school' }),
      makeAirQuality({ usAqi: 190 })
    );
    const community = schoolDecisions.find((d) => d.id === 'community');
    expect(community?.severity).toBe('Action Required');
    expect(community?.targetTab).toBe('assistant');
    expect(community?.assistantPrompt).toContain('New Delhi');
    expect(community?.assistantPrompt).toContain('carpool');

    const singleHousehold = evaluateHouseholdDecisions(
      makeProfile({ communityRole: 'household' }),
      makeAirQuality({ usAqi: 190 })
    );
    expect(singleHousehold.find((d) => d.id === 'community')?.targetTab).toBe('impact');
  });

  it('flags open-air two-wheeler commutes during severe smog with sealed-transit guidance', () => {
    const decisions = evaluateHouseholdDecisions(
      makeProfile({ commuteMode: 'two_wheeler', sensitivities: [] }),
      makeAirQuality({ usAqi: 185 })
    );
    const commute = decisions.find((d) => d.id === 'commute');
    expect(commute?.severity).toBe('Action Required');
    expect(commute?.verdict).toMatch(/open-air|sealed transit/i);
  });

  it('tailors neighborhood RWA prompts around leaf/waste burning and generator anti-idling notices', () => {
    const decisions = evaluateHouseholdDecisions(
      makeProfile({ communityRole: 'neighborhood_rwa', heatingFuel: 'oil_kerosene' }),
      makeAirQuality({ usAqi: 165 })
    );
    const community = decisions.find((d) => d.id === 'community');
    const heating = decisions.find((d) => d.id === 'heating_cooking');
    expect(community?.targetTab).toBe('assistant');
    expect(community?.assistantPrompt).toMatch(/resident association|waste burning/i);
    expect(heating?.severity).toBe('Action Required');
  });
});
