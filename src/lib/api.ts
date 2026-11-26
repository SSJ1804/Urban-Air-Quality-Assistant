import type {
  ActionPlanResponse,
  AirQualitySnapshot,
  ChatTurn,
  FamilyProfile,
  GroundingSource,
  SmogBriefResponse,
} from '../shared/types';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Unexpected server response (${res.status}).`);
  }

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${res.status}.`;
    throw new Error(errMsg);
  }

  return data as T;
}

function summarizeAirQuality(aq?: AirQualitySnapshot | null) {
  if (!aq) return undefined;
  return {
    locationName: aq.locationName,
    country: aq.country,
    usAqi: aq.usAqi,
    pm25: aq.pm25,
    pm10: aq.pm10,
    no2: aq.no2,
    temperatureC: aq.temperatureC,
    windSpeedKmh: aq.windSpeedKmh,
    inversionRisk: aq.inversionRisk,
    bestVentilationWindow: aq.bestVentilationWindow,
  };
}

export async function fetchAirQualityApi(
  city: string,
  signal?: AbortSignal
): Promise<AirQualitySnapshot> {
  const params = new URLSearchParams({ city: city.trim() });
  const res = await fetch(`/api/air-quality?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  return parseJsonResponse<AirQualitySnapshot>(res);
}

export async function generatePlanApi(
  profile: FamilyProfile,
  airQuality?: AirQualitySnapshot | null,
  forceRefresh = false,
  signal?: AbortSignal
): Promise<ActionPlanResponse> {
  const res = await fetch('/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      profile,
      airQuality: summarizeAirQuality(airQuality),
      forceRefresh,
    }),
    signal,
  });
  return parseJsonResponse<ActionPlanResponse>(res);
}

export async function fetchSmogBriefApi(
  profile: FamilyProfile,
  airQuality?: AirQualitySnapshot | null,
  forceRefresh = false,
  signal?: AbortSignal
): Promise<SmogBriefResponse> {
  const res = await fetch('/api/smog-brief', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      city: profile.city,
      sensitivities: profile.sensitivities,
      airQuality: summarizeAirQuality(airQuality),
      forceRefresh,
    }),
    signal,
  });
  return parseJsonResponse<SmogBriefResponse>(res);
}

export async function sendAssistantMessageApi(
  profile: FamilyProfile,
  airQuality: AirQualitySnapshot | null,
  history: ChatTurn[],
  message: string,
  responseStyle: 'family_simple' | 'detailed' | 'community_notice' = 'family_simple',
  signal?: AbortSignal
): Promise<{ reply: string; sources: GroundingSource[] }> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      profile,
      airQuality: summarizeAirQuality(airQuality),
      responseStyle,
      history: history.slice(-12).map((turn) => ({
        role: turn.role,
        text: turn.text,
      })),
      message,
    }),
    signal,
  });
  return parseJsonResponse<{ reply: string; sources: GroundingSource[] }>(res);
}
