import type { AirQualitySnapshot, HourlyAirPoint } from '../src/shared/types.ts';
import { calculateInversionRisk, pm25ToUsAqi } from '../src/shared/impactCalculator.ts';

const GEOCODING_API = 'https://geocoding-api.open-meteo.com/v1/search';
const AIR_QUALITY_API = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const WEATHER_API = 'https://api.open-meteo.com/v1/forecast';

interface GeocodingResult {
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
}

function formatHourLabel(isoTimestamp: string): string {
  const parts = isoTimestamp.split('T');
  const hourPart = parts[1]?.slice(0, 2);
  const hourNum = Number(hourPart);
  if (!Number.isFinite(hourNum)) return isoTimestamp;
  if (hourNum === 0) return '12 AM';
  if (hourNum < 12) return `${hourNum} AM`;
  if (hourNum === 12) return '12 PM';
  return `${hourNum - 12} PM`;
}

function computeBestVentilationWindow(hourly: HourlyAirPoint[]): AirQualitySnapshot['bestVentilationWindow'] {
  if (hourly.length < 3) {
    return {
      startLabel: '1 PM',
      endLabel: '3 PM',
      avgPm25: hourly[0]?.pm25 ?? 35,
      advisory: 'Briefly cross-ventilate during peak afternoon warmth when vertical air mixing is strongest.',
    };
  }

  let bestStartIdx = 0;
  let bestAvg = Number.POSITIVE_INFINITY;

  for (let i = 0; i <= hourly.length - 3; i++) {
    const avg = (hourly[i].pm25 + hourly[i + 1].pm25 + hourly[i + 2].pm25) / 3;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestStartIdx = i;
    }
  }

  const startLabel = hourly[bestStartIdx].hourLabel;
  const endLabel = hourly[Math.min(hourly.length - 1, bestStartIdx + 2)].hourLabel;
  const roundedAvg = Number(bestAvg.toFixed(1));

  const advisory =
    roundedAvg > 75
      ? `Even the cleanest 3-hour window (${startLabel}–${endLabel}) remains elevated at ${roundedAvg} µg/m³ PM2.5. Keep windows sealed and rely on indoor HEPA/MERV-13 filtration.`
      : roundedAvg > 35
        ? `Limit natural cross-ventilation to 10–15 minutes between ${startLabel} and ${endLabel} (${roundedAvg} µg/m³ PM2.5), then close windows and run indoor filtration.`
        : `Safest fresh-air window is ${startLabel}–${endLabel} (~${roundedAvg} µg/m³ PM2.5). Open opposite windows for 15–20 minutes to flush indoor CO2 and cooking fumes.`;

  return {
    startLabel,
    endLabel,
    avgPm25: roundedAvg,
    advisory,
  };
}

export async function fetchLiveAirQuality(city: string): Promise<AirQualitySnapshot> {
  const normalizedCity = city.trim().replace(/\s+/g, ' ');
  const geoUrl = new URL(GEOCODING_API);
  geoUrl.searchParams.set('name', normalizedCity);
  geoUrl.searchParams.set('count', '1');
  geoUrl.searchParams.set('language', 'en');
  geoUrl.searchParams.set('format', 'json');

  const geoRes = await fetch(geoUrl.toString(), {
    signal: AbortSignal.timeout(8000),
    headers: { Accept: 'application/json' },
  });

  if (!geoRes.ok) {
    throw new Error(`Location lookup service returned status ${geoRes.status}.`);
  }

  const geoData = (await geoRes.json()) as { results?: GeocodingResult[] };
  const place = geoData.results?.[0];
  if (!place) {
    throw new Error(`Could not find a matching city for "${normalizedCity}". Try a nearby major city name.`);
  }

  const aqUrl = new URL(AIR_QUALITY_API);
  aqUrl.searchParams.set('latitude', String(place.latitude));
  aqUrl.searchParams.set('longitude', String(place.longitude));
  aqUrl.searchParams.set('current', 'us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone');
  aqUrl.searchParams.set('hourly', 'pm2_5,us_aqi');
  aqUrl.searchParams.set('forecast_days', '1');
  aqUrl.searchParams.set('timezone', 'auto');

  const weatherUrl = new URL(WEATHER_API);
  weatherUrl.searchParams.set('latitude', String(place.latitude));
  weatherUrl.searchParams.set('longitude', String(place.longitude));
  weatherUrl.searchParams.set('current', 'temperature_2m,wind_speed_10m');
  weatherUrl.searchParams.set('timezone', 'auto');

  const [aqRes, weatherRes] = await Promise.all([
    fetch(aqUrl.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json' },
    }),
    fetch(weatherUrl.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json' },
    }),
  ]);

  if (!aqRes.ok) {
    throw new Error(`Air quality telemetry service returned status ${aqRes.status}.`);
  }

  const aqJson = (await aqRes.json()) as {
    current?: {
      time?: string;
      us_aqi?: number | null;
      pm2_5?: number | null;
      pm10?: number | null;
      nitrogen_dioxide?: number | null;
      ozone?: number | null;
    };
    hourly?: {
      time?: string[];
      pm2_5?: Array<number | null>;
      us_aqi?: Array<number | null>;
    };
  };

  const weatherJson = weatherRes.ok
    ? ((await weatherRes.json()) as {
        current?: { temperature_2m?: number; wind_speed_10m?: number };
      })
    : {};

  const current = aqJson.current ?? {};
  const pm25 = Number(Math.max(0, current.pm2_5 ?? 0).toFixed(1));
  const pm10 = Number(Math.max(0, current.pm10 ?? 0).toFixed(1));
  const no2 = Number(Math.max(0, current.nitrogen_dioxide ?? 0).toFixed(1));
  const ozone = Number(Math.max(0, current.ozone ?? 0).toFixed(1));
  const rawUsAqi = current.us_aqi;
  const usAqi =
    typeof rawUsAqi === 'number' && Number.isFinite(rawUsAqi) && (rawUsAqi > 0 || pm25 === 0)
      ? Math.round(rawUsAqi)
      : pm25ToUsAqi(pm25);
  const temperatureC = Number((weatherJson.current?.temperature_2m ?? 10).toFixed(1));
  const windSpeedKmh = Number(Math.max(0, weatherJson.current?.wind_speed_10m ?? 8).toFixed(1));

  const times = aqJson.hourly?.time ?? [];
  const hourlyPm25 = aqJson.hourly?.pm2_5 ?? [];
  const hourlyAqi = aqJson.hourly?.us_aqi ?? [];

  const hourly: HourlyAirPoint[] = times.slice(0, 24).map((timeStr, idx) => {
    const hPm = Number(Math.max(0, hourlyPm25[idx] ?? pm25).toFixed(1));
    const hRawAqi = hourlyAqi[idx];
    const hAqi =
      typeof hRawAqi === 'number' && Number.isFinite(hRawAqi) && (hRawAqi > 0 || hPm === 0)
        ? Math.round(hRawAqi)
        : pm25ToUsAqi(hPm);
    return {
      time: timeStr,
      hourLabel: formatHourLabel(timeStr),
      pm25: hPm,
      usAqi: hAqi,
    };
  });

  const inversionRisk = calculateInversionRisk(pm25, pm10, temperatureC, windSpeedKmh);
  const bestVentilationWindow = computeBestVentilationWindow(hourly);

  const locationLabel = place.admin1 && place.admin1 !== place.name
    ? `${place.name}, ${place.admin1}`
    : place.name;

  return {
    locationName: locationLabel,
    country: place.country ?? '',
    latitude: place.latitude,
    longitude: place.longitude,
    observedAt: current.time ?? new Date().toISOString(),
    usAqi,
    pm25,
    pm10,
    no2,
    ozone,
    temperatureC,
    windSpeedKmh,
    inversionRisk,
    bestVentilationWindow,
    hourly,
  };
}
