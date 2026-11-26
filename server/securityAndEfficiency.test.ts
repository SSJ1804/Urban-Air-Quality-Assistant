import { describe, expect, it } from 'vitest';
import { TtlCache } from './cache.ts';
import { normalizeActionPlan } from './gemini.ts';
import { createRateLimiter } from './rateLimit.ts';
import {
  advisorResponseStyleSchema,
  chatRequestSchema,
  cityQuerySchema,
  planRequestSchema,
  sanitizeUserText,
} from './validation.ts';
import type { ActionPlanResponse } from '../src/shared/types.ts';

describe('API validation & sanitization', () => {
  it('accepts valid international city names and rejects script/control payloads', () => {
    expect(cityQuerySchema.safeParse({ city: 'Kraków' }).success).toBe(true);
    expect(cityQuerySchema.safeParse({ city: 'Salt Lake City' }).success).toBe(true);
    expect(cityQuerySchema.safeParse({ city: 'A' }).success).toBe(false);
    expect(cityQuerySchema.safeParse({ city: '<script>alert(1)</script>' }).success).toBe(
      false
    );
  });

  it('strips non-printable ASCII control characters while preserving readable text', () => {
    expect(sanitizeUserText('  Hello\u0000\u0007\u001F World\u007F  ')).toBe('Hello World');
    expect(sanitizeUserText('Line 1\nLine 2')).toBe('Line 1\nLine 2');
  });

  it('validates household profile payloads and bounds household size', () => {
    const valid = planRequestSchema.safeParse({
      profile: {
        city: 'New Delhi',
        householdSize: 4,
        sensitivities: ['children', 'respiratory'],
        commuteMode: 'petrol_car',
        heatingFuel: 'natural_gas',
        homeType: 'apartment',
        budgetTier: 'moderate',
        communityRole: 'parent_school',
      },
    });
    expect(valid.success).toBe(true);

    const invalidSize = planRequestSchema.safeParse({
      profile: {
        city: 'New Delhi',
        householdSize: 999,
        sensitivities: [],
        commuteMode: 'petrol_car',
        heatingFuel: 'natural_gas',
        homeType: 'apartment',
        budgetTier: 'moderate',
        communityRole: 'household',
      },
    });
    expect(invalidSize.success).toBe(false);
  });

  it('validates advisor response styles and defaults safely to family_simple', () => {
    expect(advisorResponseStyleSchema.parse(undefined)).toBe('family_simple');
    expect(advisorResponseStyleSchema.parse('detailed')).toBe('detailed');
    expect(advisorResponseStyleSchema.parse('community_notice')).toBe('community_notice');
    expect(advisorResponseStyleSchema.safeParse('invalid_tone').success).toBe(false);
  });

  it('enforces chat message length and history bounds', () => {
    const tooLong = chatRequestSchema.safeParse({
      profile: {
        city: 'Milan',
        householdSize: 2,
        sensitivities: [],
        commuteMode: 'public_transit',
        heatingFuel: 'electric_heat_pump',
        homeType: 'apartment',
        budgetTier: 'zero_cost_diy',
        communityRole: 'household',
      },
      message: 'a'.repeat(1300),
      history: [],
    });
    expect(tooLong.success).toBe(false);
  });
});

describe('normalizeActionPlan', () => {
  it('deduplicates repeated IDs and clamps unrealistic negative or >100% metrics', () => {
    const raw: ActionPlanResponse = {
      generatedAt: '2026-11-26T00:00:00.000Z',
      locationSummary: '  Cold inversion traps exhaust overnight.  ',
      headlineStrategy: '  Winter Smog Plan  ',
      routines: [
        {
          id: 'dup-1',
          period: 'morning',
          timeWindow: '07:00–09:00',
          title: '  Action A  ',
          action: '  Shift commute  ',
          directImpactExplanation: '  Cuts tailpipe exposure  ',
          weeklyCo2SavedKg: -15,
          pm25ExposureReductionPct: 145,
          effortLevel: 'Low',
        },
        {
          id: 'dup-1',
          period: 'evening',
          timeWindow: '18:00–20:00',
          title: 'Action B',
          action: 'Run HEPA purifier',
          directImpactExplanation: 'Drops bedroom PM2.5',
          weeklyCo2SavedKg: 500,
          pm25ExposureReductionPct: -10,
          effortLevel: 'Medium',
        },
      ],
      indoorHacks: [
        {
          id: 'hack-1',
          title: '  Box Fan Filter  ',
          costTier: 'Low Cost',
          steps: ['  Tape 4 MERV-13 filters  ', ''],
          estimatedIndoorPm25DropPct: 120,
          directImpactExplanation: '  Captures fine particles  ',
          roomFocus: 'Bedroom',
        },
        {
          id: 'hack-1',
          title: 'Seal Gaps',
          costTier: 'Zero Cost',
          steps: ['Place damp towel'],
          estimatedIndoorPm25DropPct: -5,
          directImpactExplanation: 'Reduces infiltration',
          roomFocus: 'Living room',
        },
      ],
      alternatives: [
        {
          id: 'alt-1',
          category: 'Mobility',
          currentHabit: 'Solo driving',
          sustainableSwap: 'Metro transit',
          directImpactExplanation: 'Cuts tailpipe NOx',
          annualCo2SavedKg: 999999,
          localPm25AvoidedGramsPerYear: -50,
          costNote: 'Saves fuel each month',
        },
      ],
      communityActions: [
        {
          id: 'comm-1',
          title: 'School Carpool',
          audience: 'Parents',
          actionSummary: 'Coordinate 4-family rotation',
          collectiveImpactExplanation: 'Cuts pickup idle exhaust',
        },
      ],
    };

    const normalized = normalizeActionPlan(raw);
    expect(normalized.headlineStrategy).toBe('Winter Smog Plan');
    expect(normalized.locationSummary).toBe('Cold inversion traps exhaust overnight.');
    expect(normalized.routines[0].id).toBe('dup-1');
    expect(normalized.routines[1].id).toBe('dup-1-2');
    expect(normalized.routines[0].weeklyCo2SavedKg).toBe(0);
    expect(normalized.routines[0].pm25ExposureReductionPct).toBe(90);
    expect(normalized.routines[1].weeklyCo2SavedKg).toBe(150);
    expect(normalized.routines[1].pm25ExposureReductionPct).toBe(5);

    expect(normalized.indoorHacks[0].title).toBe('Box Fan Filter');
    expect(normalized.indoorHacks[0].steps).toEqual(['Tape 4 MERV-13 filters']);
    expect(normalized.indoorHacks[0].estimatedIndoorPm25DropPct).toBe(92);
    expect(normalized.indoorHacks[1].id).toBe('hack-1-2');
    expect(normalized.indoorHacks[1].estimatedIndoorPm25DropPct).toBe(5);

    expect(normalized.alternatives[0].annualCo2SavedKg).toBe(10000);
    expect(normalized.alternatives[0].localPm25AvoidedGramsPerYear).toBe(0);
  });
});

describe('TtlCache', () => {
  it('evicts least recently used items when maxEntries is exceeded', () => {
    const cache = new TtlCache<number>(2, 60_000);
    cache.set('a', 1);
    cache.set('b', 2);
    // Access 'a' so 'b' becomes least recently used
    expect(cache.get('a')).toBe(1);
    cache.set('c', 3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });

  it('expires entries after TTL elapses and prunes expired items', async () => {
    const cache = new TtlCache<string>(10, 20);
    cache.set('ephemeral', 'value', 15);
    expect(cache.get('ephemeral')).toBe('value');
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(cache.pruneExpired()).toBe(1);
    expect(cache.get('ephemeral')).toBeUndefined();
    expect(cache.size()).toBe(0);
  });

  it('coalesces concurrent getOrLoad calls into a single in-flight loader execution', async () => {
    const cache = new TtlCache<string>(10, 60_000);
    let executions = 0;

    const loader = async () => {
      executions += 1;
      await new Promise((resolve) => setTimeout(resolve, 25));
      return `result-${executions}`;
    };

    const [r1, r2, r3] = await Promise.all([
      cache.getOrLoad('shared-key', loader),
      cache.getOrLoad('shared-key', loader),
      cache.getOrLoad('shared-key', loader),
    ]);

    expect(executions).toBe(1);
    expect(r1).toEqual({ value: 'result-1', cached: false });
    expect(r2).toEqual({ value: 'result-1', cached: true });
    expect(r3).toEqual({ value: 'result-1', cached: true });

    // Cached hit does not invoke loader
    const r4 = await cache.getOrLoad('shared-key', loader);
    expect(executions).toBe(1);
    expect(r4).toEqual({ value: 'result-1', cached: true });

    // forceRefresh bypasses cache
    const r5 = await cache.getOrLoad('shared-key', loader, { forceRefresh: true });
    expect(executions).toBe(2);
    expect(r5).toEqual({ value: 'result-2', cached: false });
  });
});

describe('createRateLimiter', () => {
  it('blocks requests above the sliding window limit, tracks remaining quota, and prunes stale buckets', () => {
    const limiter = createRateLimiter({ windowMs: 1000, maxRequests: 2 });
    const t0 = 10_000;

    const first = limiter.checkAndRecord('127.0.0.1', t0);
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);

    const second = limiter.checkAndRecord('127.0.0.1', t0 + 100);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);

    const blocked = limiter.checkAndRecord('127.0.0.1', t0 + 200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);

    // After sliding window expires, stale buckets prune cleanly and quota resets
    limiter.pruneStaleBuckets(t0 + 2000);
    const recovered = limiter.checkAndRecord('127.0.0.1', t0 + 2100);
    expect(recovered.allowed).toBe(true);
    expect(recovered.remaining).toBe(1);
  });
});
