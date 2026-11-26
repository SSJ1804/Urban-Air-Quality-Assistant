import { AlertTriangle, CheckCircle2, Info, RefreshCw, Wind } from 'lucide-react';
import type { AirQualitySnapshot } from '../shared/types';
import { classifyUsAqi, type AqiTone } from '../shared/impactCalculator';

interface AirQualityStripProps {
  airQuality: AirQualitySnapshot | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function getToneTextClass(tone: AqiTone): string {
  switch (tone) {
    case 'good':
      return 'text-emerald-700';
    case 'moderate':
      return 'text-amber-700';
    case 'sensitive':
      return 'text-orange-700';
    case 'unhealthy':
    case 'very-unhealthy':
    case 'hazardous':
      return 'text-red-700';
  }
}

function getToneBarFill(pm25: number): string {
  if (pm25 <= 12) return '#0f766e';
  if (pm25 <= 35.4) return '#d97706';
  if (pm25 <= 55.4) return '#ea580c';
  return '#dc2626';
}

export function AirQualityStrip({
  airQuality,
  loading,
  error,
  onRetry,
}: AirQualityStripProps) {
  if (loading && !airQuality) {
    return (
      <section
        aria-label="Loading local air quality metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-lg border border-slate-200 bg-white p-5"
          >
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-4 h-7 w-20 rounded bg-slate-200" />
            <div className="mt-3 h-3 w-36 rounded bg-slate-100" />
          </div>
        ))}
      </section>
    );
  }

  if (error && !airQuality) {
    return (
      <section
        role="alert"
        className="flex flex-col items-start justify-between gap-4 rounded-lg border border-red-200 bg-white p-5 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Live air quality lookup unavailable
            </h2>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry lookup
        </button>
      </section>
    );
  }

  if (!airQuality) return null;

  const aqiInfo = classifyUsAqi(airQuality.usAqi);
  const toneText = getToneTextClass(aqiInfo.tone);
  const maxHourlyPm = Math.max(
    50,
    ...airQuality.hourly.map((pt) => pt.pm25)
  );

  return (
    <section aria-label="Local air quality and winter inversion overview" className="space-y-6">
      {/* Primary 4-column KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>US Air Quality Index</span>
            <span className="font-mono tabular-nums text-slate-400">
              {airQuality.locationName}
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-3">
            <span className="font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {airQuality.usAqi}
            </span>
            <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${toneText}`}>
              {aqiInfo.tone === 'good' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              {aqiInfo.shortLabel}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {aqiInfo.maskGuidance}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Fine Particulates (PM2.5)</span>
            <span className="font-mono tabular-nums text-slate-400">WHO 24h: 15</span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {airQuality.pm25}
            </span>
            <span className="font-mono text-xs text-slate-500">µg/m³</span>
          </div>
          <p className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
            PM10 {airQuality.pm10} µg/m³ · NO₂ {airQuality.no2} µg/m³
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Winter Inversion Risk</span>
            <span className="font-mono tabular-nums text-slate-400">
              {airQuality.temperatureC}°C · {airQuality.windSpeedKmh} km/h
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`font-display text-2xl font-semibold ${
                airQuality.inversionRisk.level === 'Severe' ||
                airQuality.inversionRisk.level === 'High'
                  ? 'text-red-700'
                  : airQuality.inversionRisk.level === 'Elevated'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {airQuality.inversionRisk.level}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {airQuality.inversionRisk.reason}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Safest Ventilation Window</span>
            <Wind className="h-4 w-4 text-teal-700" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {airQuality.bestVentilationWindow.startLabel}–{airQuality.bestVentilationWindow.endLabel}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Avg <span className="font-mono tabular-nums">{airQuality.bestVentilationWindow.avgPm25} µg/m³</span> PM2.5 —{' '}
            {airQuality.bestVentilationWindow.avgPm25 > 75
              ? 'Keep sealed, filter indoors.'
              : 'Best window to flush indoor CO₂.'}
          </p>
        </div>
      </div>

      {/* 24-Hour PM2.5 Curve & Thermal Inversion Explainer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                24-Hour PM2.5 Forecast &amp; Ventilation Timing
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Hourly fine particulate profile (µg/m³) · Schedule outdoor errands &amp; home airing during lowest bars
              </p>
            </div>
            <span className="font-mono text-xs text-teal-700 tabular-nums">
              Best window: {airQuality.bestVentilationWindow.startLabel}–{airQuality.bestVentilationWindow.endLabel}
            </span>
          </div>

          <div className="mt-5">
            <svg
              viewBox="0 0 600 170"
              role="img"
              aria-label={`24-hour PM2.5 concentration chart for ${airQuality.locationName}. Safest window is ${airQuality.bestVentilationWindow.startLabel} to ${airQuality.bestVentilationWindow.endLabel} at ${airQuality.bestVentilationWindow.avgPm25} micrograms per cubic meter.`}
              className="h-44 w-full overflow-visible"
            >
              {/* WHO Guideline reference line (15 µg/m³) */}
              {(() => {
                const whoY = 138 - Math.min(118, (15 / maxHourlyPm) * 118);
                return (
                  <g>
                    <line
                      x1="0"
                      y1={whoY}
                      x2="600"
                      y2={whoY}
                      stroke="#94a3b8"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                    <text
                      x="600"
                      y={whoY - 5}
                      textAnchor="end"
                      className="fill-slate-500 font-mono text-[10px]"
                    >
                      WHO 24h limit (15 µg/m³)
                    </text>
                  </g>
                );
              })()}

              {airQuality.hourly.slice(0, 24).map((point, index) => {
                const barWidth = 17;
                const gap = 8;
                const x = index * (barWidth + gap) + 4;
                const barHeight = Math.max(6, (point.pm25 / maxHourlyPm) * 118);
                const y = 138 - barHeight;
                const isBestStart = point.hourLabel === airQuality.bestVentilationWindow.startLabel;
                return (
                  <g key={point.time}>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barHeight}
                      rx="3"
                      fill={getToneBarFill(point.pm25)}
                      opacity={isBestStart ? 1 : 0.82}
                    >
                      <title>{`${point.hourLabel}: ${point.pm25} µg/m³ PM2.5 (AQI ${point.usAqi})`}</title>
                    </rect>
                    {index % 4 === 0 && (
                      <text
                        x={x + barWidth / 2}
                        y="158"
                        textAnchor="middle"
                        className="fill-slate-500 font-mono text-[10px]"
                      >
                        {point.hourLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-600">
            {airQuality.bestVentilationWindow.advisory}
          </p>
        </div>

        {/* Architectural Winter Thermal Inversion Cross-Section */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Why Winter Choices Multiply Impact
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Thermal inversion traps street-level smoke beneath a warm air lid
              </p>
            </div>
            <Info className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          </div>

          <div className="mt-4">
            <svg
              viewBox="0 0 420 155"
              role="img"
              aria-label="Diagram showing how a warm winter air inversion layer acts like a ceiling trapping cold dense air, vehicle exhaust, and home heating smoke near ground level."
              className="h-40 w-full rounded border border-slate-100 bg-slate-50"
            >
              {/* Upper cool air */}
              <rect x="0" y="0" width="420" height="36" fill="#eff6ff" />
              <text x="14" y="22" className="fill-slate-500 font-mono text-[10px]">
                Cooler upper atmosphere
              </text>

              {/* Warm inversion lid */}
              <rect x="0" y="36" width="420" height="32" fill="#fef3c7" />
              <line x1="0" y1="68" x2="420" y2="68" stroke="#d97706" strokeWidth="1.5" strokeDasharray="5 3" />
              <text x="14" y="56" className="fill-amber-900 font-sans text-[11px] font-semibold">
                Warm Inversion Lid (blocks vertical smoke escape)
              </text>

              {/* Trapped smog zone */}
              <rect x="0" y="68" width="420" height="64" fill="#e2e8f0" />
              <text x="14" y="88" className="fill-slate-700 font-sans text-[11px] font-medium">
                Cold Trapped Surface Air ({airQuality.temperatureC}°C · {airQuality.windSpeedKmh} km/h wind)
              </text>

              {/* Simple crisp city silhouettes */}
              <rect x="26" y="102" width="38" height="30" fill="#475569" />
              <rect x="74" y="95" width="48" height="37" fill="#334155" />
              <rect x="134" y="108" width="34" height="24" fill="#475569" />
              <rect x="196" y="98" width="56" height="34" fill="#334155" />
              <rect x="274" y="104" width="44" height="28" fill="#475569" />
              <rect x="336" y="96" width="54" height="36" fill="#334155" />

              {/* Curved recirculation arrows showing trapped particulates */}
              <path
                d="M 100 94 C 100 76, 150 76, 152 98"
                fill="none"
                stroke="#b91c1c"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M 230 96 C 232 76, 282 76, 284 98"
                fill="none"
                stroke="#b91c1c"
                strokeWidth="1.5"
                strokeLinecap="round"
              />

              {/* Ground line */}
              <rect x="0" y="132" width="420" height="23" fill="#0f172a" />
              <text x="14" y="147" className="fill-slate-200 font-mono text-[10px]">
                Every avoided cold-start drive or wood fire removes smog right where families breathe.
              </text>
            </svg>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-600">
            In winter inversions, ground-level smoke cannot rise past the warm lid. Shifting heating, cooking, and short drives cuts neighborhood PM2.5 far more than in summer.
          </p>
        </div>
      </div>
    </section>
  );
}
