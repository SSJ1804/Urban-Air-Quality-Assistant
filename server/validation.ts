import { z } from 'zod';

const safeCityRegex = /^[\p{L}\p{N}\s,.'-]{2,80}$/u;

/**
 * Strips non-printable ASCII control characters (preserving tabs/newlines where allowed)
 * to defend against control-character injection and log/prompt spoofing.
 */
export function sanitizeUserText(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

export const cityQuerySchema = z.object({
  city: z
    .string()
    .transform((v) => sanitizeUserText(v).replace(/\s+/g, ' '))
    .pipe(
      z
        .string()
        .min(2, 'Please enter a city name with at least 2 characters.')
        .max(80, 'City name must be 80 characters or fewer.')
        .regex(safeCityRegex, 'City name contains unsupported characters.')
    ),
});

export const familyProfileSchema = z.object({
  city: z
    .string()
    .transform((v) => sanitizeUserText(v).replace(/\s+/g, ' '))
    .pipe(
      z
        .string()
        .min(2)
        .max(80)
        .regex(safeCityRegex, 'City name contains unsupported characters.')
    ),
  householdSize: z.number().int().min(1).max(20),
  sensitivities: z
    .array(z.enum(['children', 'seniors', 'respiratory', 'outdoor_workers']))
    .max(4),
  commuteMode: z.enum([
    'petrol_car',
    'two_wheeler',
    'public_transit',
    'hybrid_wfh',
    'walk_cycle',
  ]),
  heatingFuel: z.enum([
    'wood_biomass',
    'natural_gas',
    'electric_heat_pump',
    'oil_kerosene',
  ]),
  homeType: z.enum(['apartment', 'detached_house', 'shared_multifamily']),
  budgetTier: z.enum(['zero_cost_diy', 'moderate', 'full_upgrade']),
  communityRole: z.enum(['household', 'parent_school', 'neighborhood_rwa']),
});

const airQualitySummarySchema = z
  .object({
    locationName: z.string().max(100),
    country: z.string().max(100),
    usAqi: z.number().min(0).max(1000),
    pm25: z.number().min(0).max(2000),
    pm10: z.number().min(0).max(4000),
    no2: z.number().min(0).max(2000),
    temperatureC: z.number().min(-60).max(60),
    windSpeedKmh: z.number().min(0).max(250),
    inversionRisk: z.object({
      level: z.enum(['Low', 'Elevated', 'High', 'Severe']),
      reason: z.string().max(400),
    }),
    bestVentilationWindow: z.object({
      startLabel: z.string().max(30),
      endLabel: z.string().max(30),
      avgPm25: z.number().min(0).max(2000),
      advisory: z.string().max(400),
    }),
  })
  .optional();

export const planRequestSchema = z.object({
  profile: familyProfileSchema,
  airQuality: airQualitySummarySchema,
  forceRefresh: z.boolean().optional(),
});

export const smogBriefRequestSchema = z.object({
  city: z
    .string()
    .transform((v) => sanitizeUserText(v).replace(/\s+/g, ' '))
    .pipe(
      z
        .string()
        .min(2)
        .max(80)
        .regex(safeCityRegex, 'City name contains unsupported characters.')
    ),
  sensitivities: z
    .array(z.enum(['children', 'seniors', 'respiratory', 'outdoor_workers']))
    .max(4)
    .default([]),
  airQuality: airQualitySummarySchema,
  forceRefresh: z.boolean().optional(),
});

export const advisorResponseStyleSchema = z
  .enum(['family_simple', 'detailed', 'community_notice'])
  .default('family_simple');

export type AdvisorResponseStyle = z.infer<typeof advisorResponseStyleSchema>;

export const chatRequestSchema = z.object({
  profile: familyProfileSchema,
  airQuality: airQualitySummarySchema,
  responseStyle: advisorResponseStyleSchema,
  message: z
    .string()
    .transform(sanitizeUserText)
    .pipe(
      z
        .string()
        .min(2, 'Please type a question or scenario.')
        .max(1200, 'Messages must be 1,200 characters or fewer.')
    ),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().transform(sanitizeUserText).pipe(z.string().max(3000)),
      })
    )
    .max(16)
    .default([]),
});
