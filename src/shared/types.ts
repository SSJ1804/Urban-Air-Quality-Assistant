export type CommuteMode =
  | 'petrol_car'
  | 'two_wheeler'
  | 'public_transit'
  | 'hybrid_wfh'
  | 'walk_cycle';

export type HeatingCookingFuel =
  | 'wood_biomass'
  | 'natural_gas'
  | 'electric_heat_pump'
  | 'oil_kerosene';

export type HomeType = 'apartment' | 'detached_house' | 'shared_multifamily';

export type BudgetTier = 'zero_cost_diy' | 'moderate' | 'full_upgrade';

export type CommunityRole = 'household' | 'parent_school' | 'neighborhood_rwa';

export type HouseholdSensitivity = 'children' | 'seniors' | 'respiratory' | 'outdoor_workers';

export interface FamilyProfile {
  city: string;
  householdSize: number;
  sensitivities: HouseholdSensitivity[];
  commuteMode: CommuteMode;
  heatingFuel: HeatingCookingFuel;
  homeType: HomeType;
  budgetTier: BudgetTier;
  communityRole: CommunityRole;
}

export interface HourlyAirPoint {
  time: string;
  hourLabel: string;
  pm25: number;
  usAqi: number;
}

export interface AirQualitySnapshot {
  locationName: string;
  country: string;
  latitude: number;
  longitude: number;
  observedAt: string;
  usAqi: number;
  pm25: number;
  pm10: number;
  no2: number;
  ozone: number;
  temperatureC: number;
  windSpeedKmh: number;
  inversionRisk: {
    level: 'Low' | 'Elevated' | 'High' | 'Severe';
    reason: string;
  };
  bestVentilationWindow: {
    startLabel: string;
    endLabel: string;
    avgPm25: number;
    advisory: string;
  };
  hourly: HourlyAirPoint[];
}

export type RoutinePeriod = 'morning' | 'midday' | 'evening' | 'night';

export interface RoutineStep {
  id: string;
  period: RoutinePeriod;
  timeWindow: string;
  title: string;
  action: string;
  directImpactExplanation: string;
  pm25ExposureReductionPct: number;
  weeklyCo2SavedKg: number;
  effortLevel: 'Low' | 'Medium' | 'High';
}

export interface IndoorHack {
  id: string;
  title: string;
  roomFocus: string;
  costTier: 'Zero Cost' | 'Low Cost' | 'Upgrade';
  steps: string[];
  directImpactExplanation: string;
  estimatedIndoorPm25DropPct: number;
}

export interface SustainableAlternative {
  id: string;
  category: 'Mobility' | 'Heating & Cooking' | 'Waste & Neighborhood' | 'School & Work';
  currentHabit: string;
  sustainableSwap: string;
  directImpactExplanation: string;
  annualCo2SavedKg: number;
  localPm25AvoidedGramsPerYear: number;
  costNote: string;
}

export interface CommunityAction {
  id: string;
  title: string;
  audience: string;
  actionSummary: string;
  collectiveImpactExplanation: string;
}

export interface ActionPlanResponse {
  generatedAt: string;
  locationSummary: string;
  headlineStrategy: string;
  routines: RoutineStep[];
  indoorHacks: IndoorHack[];
  alternatives: SustainableAlternative[];
  communityActions: CommunityAction[];
  cached?: boolean;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface SmogBriefResponse {
  location: string;
  generatedAt: string;
  summary: string;
  keyAdvisories: string[];
  sources: GroundingSource[];
  cached?: boolean;
}

export type AdvisorResponseStyle = 'family_simple' | 'detailed' | 'community_notice';

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
  sources?: GroundingSource[];
  timestamp?: string;
}
