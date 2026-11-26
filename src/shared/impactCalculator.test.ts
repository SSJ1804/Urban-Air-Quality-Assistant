import { describe, expect, it } from 'vitest';
import {
  calculateCommunityImpact,
  calculateInversionRisk,
  calculateRoomAirFiltration,
  classifyUsAqi,
  isSafeHttpUrl,
  pm25ToUsAqi,
} from './impactCalculator';

describe('pm25ToUsAqi', () => {
  it('converts PM2.5 concentrations accurately across 2024 EPA breakpoints', () => {
    expect(pm25ToUsAqi(0)).toBe(0);
    expect(pm25ToUsAqi(9.0)).toBe(50);
    expect(pm25ToUsAqi(35.4)).toBe(100);
    expect(pm25ToUsAqi(55.4)).toBe(150);
    expect(pm25ToUsAqi(125.4)).toBe(200);
    expect(pm25ToUsAqi(225.4)).toBe(300);
    expect(pm25ToUsAqi(650)).toBe(500);
  });

  it('clamps invalid or negative PM2.5 inputs to 0', () => {
    expect(pm25ToUsAqi(-12)).toBe(0);
    expect(pm25ToUsAqi(Number.NaN)).toBe(0);
  });
});

describe('classifyUsAqi', () => {
  it('maps US AQI bands to explicit accessible labels and tones', () => {
    expect(classifyUsAqi(32).tone).toBe('good');
    expect(classifyUsAqi(78).tone).toBe('moderate');
    expect(classifyUsAqi(130).tone).toBe('sensitive');
    expect(classifyUsAqi(175).tone).toBe('unhealthy');
    expect(classifyUsAqi(245).tone).toBe('very-unhealthy');
    expect(classifyUsAqi(360).tone).toBe('hazardous');
    expect(classifyUsAqi(360).label).toBe('Hazardous');
  });

  it('handles negative or non-finite values safely', () => {
    expect(classifyUsAqi(-15).tone).toBe('good');
    expect(classifyUsAqi(Number.NaN).tone).toBe('good');
  });
});

describe('calculateInversionRisk', () => {
  it('flags severe winter inversion when cold, stagnant, and high PM2.5', () => {
    const result = calculateInversionRisk(185, 290, 6.5, 3.2);
    expect(result.level).toBe('Severe');
    expect(result.reason).toContain('6.5°C');
  });

  it('flags low risk when winds are strong and particulates are low', () => {
    const result = calculateInversionRisk(9, 18, 22, 24);
    expect(result.level).toBe('Low');
  });
});

describe('calculateRoomAirFiltration', () => {
  it('computes accurate ACH and recommended 5-ACH CADR', () => {
    // 200 sq ft * 9 ft = 1800 cu ft; 150 CFM => (150 * 60) / 1800 = 5.0 ACH
    const res = calculateRoomAirFiltration(200, 9, 150);
    expect(res.roomVolumeCuFt).toBe(1800);
    expect(res.ach).toBe(5);
    expect(res.recommendedCadrFor5Ach).toBe(150);
    expect(res.adequacyLabel).toBe('Optimal for Severe Smog');
  });

  it('marks undersized units clearly for large winter living rooms', () => {
    const res = calculateRoomAirFiltration(500, 10, 90);
    expect(res.ach).toBeLessThan(2);
    expect(res.adequacyLabel).toBe('Undersized');
    expect(res.recommendedCadrFor5Ach).toBeGreaterThan(400);
  });
});

describe('calculateCommunityImpact', () => {
  it('scales CO2e, PM2.5, and NOx reductions linearly by household count', () => {
    const single = calculateCommunityImpact(
      ['school_carpool_transit', 'no_wood_biomass_heating'],
      1
    );
    const community = calculateCommunityImpact(
      ['school_carpool_transit', 'no_wood_biomass_heating'],
      50
    );

    expect(single.selectedSwapCount).toBe(2);
    expect(community.annualCo2SavedKg).toBe(single.annualCo2SavedKg * 50);
    expect(community.annualPm25AvoidedGrams).toBe(single.annualPm25AvoidedGrams * 50);
    expect(community.annualNoxAvoidedGrams).toBe(single.annualNoxAvoidedGrams * 50);
    expect(community.annualHouseholdSavingsUsd).toBe(single.annualHouseholdSavingsUsd);
  });

  it('returns zero impact when no swaps are selected', () => {
    const res = calculateCommunityImpact([], 25);
    expect(res.annualCo2SavedKg).toBe(0);
    expect(res.annualPm25AvoidedGrams).toBe(0);
    expect(res.selectedSwapCount).toBe(0);
  });
});

describe('isSafeHttpUrl', () => {
  it('permits valid http and https URLs', () => {
    expect(isSafeHttpUrl('https://www.epa.gov/air-trends')).toBe(true);
    expect(isSafeHttpUrl('http://example.org/advisory')).toBe(true);
  });

  it('blocks javascript, data, file, and malformed URLs', () => {
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('file:///etc/passwd')).toBe(false);
    expect(isSafeHttpUrl('not-a-valid-url')).toBe(false);
    expect(isSafeHttpUrl('')).toBe(false);
  });
});
