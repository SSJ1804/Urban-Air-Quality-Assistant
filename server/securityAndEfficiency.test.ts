import { describe, expect, it } from 'vitest';
import { TtlCache } from './cache.ts';
import { normalizeActionPlan } from './gemini.ts';
import { createRateLimiter } from './rateLimit.ts';
import {
  chatRequestSchema,
  cityQuerySchema,
  planRequestSchema,
} from './validation.ts';

describe('API validation schemas', () => {
  it('accepts valid international city names and rejects script/control payloads', () => {
    expect(cityQuerySchema.safeParse({ city: 'Kraków' }).success).toBe(true);
    expect(cityQuerySchema.safeParse({ city: 'Salt Lake City' }).success).toBe(true);
    expect(cityQuerySchema.safeParse({ city: 'A' }).success).toBe(false);
    expect(cityQuerySchema.safeParse({ city: '<script>alert(1)</script>' }).success).toBe(
      false
    );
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

  it('expires entries after TTL elapses', async () => {
    const cache = new TtlCache<string>(10, 20);
    cache.set('ephemeral', 'value', 15);
    expect(cache.get('ephemeral')).toBe('value');
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(cache.get('ephemeral')).toBeUndefined();
  });
});

describe('createRateLimiter', () => {
  it('blocks requests above the sliding window limit and recovers after window passes', () => {
    const limiter = createRateLimiter({ windowMs: 1000, maxRequests: 2 });
    const t0 = 10_000;

    expect(limiter.checkAndRecord('127.0.0.1', t0).allowed).toBe(true);
    expect(limiter.checkAndRecord('127.0.0.1', t0 + 100).allowed).toBe(true);
    const blocked = limiter.checkAndRecord('127.0.0.1', t0 + 200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);

    // After sliding window expires
    expect(limiter.checkAndRecord('127.0.0.1', t0 + 1100).allowed).toBe(true);
  });
});
