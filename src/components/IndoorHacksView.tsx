import { useMemo, useState } from 'react';
import { Check, Filter, Home, RefreshCw } from 'lucide-react';
import type { ActionPlanResponse, IndoorHack } from '../shared/types';
import { calculateRoomAirFiltration } from '../shared/impactCalculator';

interface IndoorHacksViewProps {
  plan: ActionPlanResponse | null;
  planLoading: boolean;
  onRefreshPlan: () => void;
  completedHackIds: string[];
  onToggleHack: (id: string) => void;
}

const COST_FILTERS: Array<{ id: 'all' | IndoorHack['costTier']; label: string }> = [
  { id: 'all', label: 'All Tiers' },
  { id: 'Zero Cost', label: 'Zero Cost' },
  { id: 'Low Cost', label: 'Low Cost DIY' },
  { id: 'Upgrade', label: 'Upgrade' },
];

const CADR_PRESETS = [
  { label: 'Compact Bedroom HEPA (120 CFM)', cadr: 120 },
  { label: 'Mid-Size HEPA (220 CFM)', cadr: 220 },
  { label: 'DIY Corsi-Rosenthal Box (420 CFM)', cadr: 420 },
];

export function IndoorHacksView({
  plan,
  planLoading,
  onRefreshPlan,
  completedHackIds,
  onToggleHack,
}: IndoorHacksViewProps) {
  const [costFilter, setCostFilter] = useState<'all' | IndoorHack['costTier']>('all');
  const [roomAreaSqFt, setRoomAreaSqFt] = useState<number>(220);
  const [ceilingFt, setCeilingFt] = useState<number>(9);
  const [cadrCfm, setCadrCfm] = useState<number>(220);

  const filtration = useMemo(
    () => calculateRoomAirFiltration(roomAreaSqFt, ceilingFt, cadrCfm),
    [roomAreaSqFt, ceilingFt, cadrCfm]
  );

  const hacks = plan?.indoorHacks ?? [];
  const filteredHacks =
    costFilter === 'all' ? hacks : hacks.filter((hack) => hack.costTier === costFilter);

  return (
    <div className="space-y-8">
      {/* Interactive Clean-Air Room & CADR/ACH Calculator */}
      <section
        aria-labelledby="cadr-calc-heading"
        className="rounded-lg border border-slate-200 bg-white p-6"
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Clean-Air Room Sizing Tool · Target 5 Air Changes / Hour (ACH) during severe winter smog
              </p>
              <h2 id="cadr-calc-heading" className="mt-1 text-xl font-semibold text-slate-900">
                Indoor Filtration &amp; DIY Corsi-Rosenthal Calculator
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Verify whether your bedroom HEPA unit or a $65 four-filter DIY box fan scrubs fine PM2.5 fast enough to stay ahead of winter window leaks.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="room-area"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Room Area (sq ft)
                </label>
                <input
                  id="room-area"
                  type="number"
                  min={50}
                  max={2000}
                  step={10}
                  value={roomAreaSqFt}
                  onChange={(e) => setRoomAreaSqFt(Number(e.target.value) || 50)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ceiling-height"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Ceiling Height (ft)
                </label>
                <input
                  id="ceiling-height"
                  type="number"
                  min={7}
                  max={16}
                  step={0.5}
                  value={ceilingFt}
                  onChange={(e) => setCeilingFt(Number(e.target.value) || 8)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="purifier-cadr"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Filter CADR (CFM)
                </label>
                <input
                  id="purifier-cadr"
                  type="number"
                  min={30}
                  max={1000}
                  step={10}
                  value={cadrCfm}
                  onChange={(e) => setCadrCfm(Number(e.target.value) || 30)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter CADR presets">
              {CADR_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setCadrCfm(preset.cadr)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    cadrCfm === preset.cadr
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-5">
              <div>
                <p className="text-xs text-slate-500">Air Changes / Hour</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {filtration.ach} ACH
                </p>
                <p
                  className={`mt-0.5 text-xs font-semibold ${
                    filtration.adequacyLabel === 'Optimal for Severe Smog'
                      ? 'text-emerald-700'
                      : filtration.adequacyLabel === 'Adequate for Daily Smog'
                        ? 'text-amber-700'
                        : 'text-red-700'
                  }`}
                >
                  {filtration.adequacyLabel}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Est. Indoor PM2.5 Drop</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-teal-800 tabular-nums">
                  -{filtration.estimatedPm25DropPct}%
                </p>
                <p className="mt-0.5 text-xs text-slate-500">With sealed windows</p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Target CADR (5 ACH)</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {filtration.recommendedCadrFor5Ach} CFM
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                  {filtration.roomVolumeCuFt.toLocaleString()} cu ft room
                </p>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-slate-600">
              {filtration.explanation}
            </p>
          </div>

          {/* Architectural Clean-Room Airflow Schematic */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-100 bg-slate-50 p-5 lg:col-span-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              <span>Clean-Air Room Airflow Blueprint</span>
              <Home className="h-4 w-4 text-teal-700" aria-hidden="true" />
            </div>

            <svg
              viewBox="0 0 360 220"
              role="img"
              aria-label="Clean-air room diagram showing sealed window weatherstripping, wet-mopped floor to prevent dust resuspension, and central MERV-13 or HEPA air recirculation loop."
              className="my-4 h-48 w-full"
            >
              {/* Room walls */}
              <rect
                x="20"
                y="24"
                width="320"
                height="168"
                rx="6"
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
              {/* Sealed Window on left wall */}
              <rect x="16" y="64" width="8" height="72" fill="#0f766e" rx="2" />
              <text x="32" y="84" className="fill-slate-700 font-sans text-[10px] font-semibold">
                Draft-sealed window
              </text>
              <text x="32" y="98" className="fill-slate-500 font-sans text-[9px]">
                Cuts infiltration ~40%
              </text>

              {/* Door sweep on right wall */}
              <rect x="336" y="122" width="8" height="48" fill="#475569" rx="2" />
              <text
                x="328"
                y="144"
                textAnchor="end"
                className="fill-slate-700 font-sans text-[10px] font-semibold"
              >
                Door towel / sweep
              </text>

              {/* Central Purifier / Corsi-Rosenthal Cube */}
              <rect
                x="150"
                y="88"
                width="60"
                height="52"
                rx="6"
                fill="#f0fdfa"
                stroke="#0f766e"
                strokeWidth="2"
              />
              <text
                x="180"
                y="111"
                textAnchor="middle"
                className="fill-teal-900 font-mono text-[10px] font-semibold"
              >
                HEPA / CR
              </text>
              <text
                x="180"
                y="125"
                textAnchor="middle"
                className="fill-teal-700 font-mono text-[9px]"
              >
                {cadrCfm} CFM
              </text>

              {/* Clean air recirculation arcs */}
              <path
                d="M 180 84 C 180 42, 278 44, 278 96 C 278 136, 232 146, 214 128"
                fill="none"
                stroke="#0f766e"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <path
                d="M 180 84 C 180 42, 96 44, 96 106 C 96 144, 132 146, 146 128"
                fill="none"
                stroke="#0f766e"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />

              {/* Floor label */}
              <text
                x="180"
                y="178"
                textAnchor="middle"
                className="fill-slate-500 font-mono text-[10px]"
              >
                Wet-mop floor (no dry broom) · Keep humidity 40–50%
              </text>
            </svg>

            <p className="text-xs leading-relaxed text-slate-600">
              Place your air cleaner at least 2 feet from walls with clear vertical exhaust so clean air mixes across sleeping and study zones.
            </p>
          </div>
        </div>
      </section>

      {/* Personalized Indoor Air Quality Hacks List */}
      <section aria-labelledby="indoor-hacks-heading" className="space-y-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 id="indoor-hacks-heading" className="text-xl font-semibold text-slate-900">
              Tailored Indoor Air Quality Hacks
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Matched to your home type, heating &amp; cooking fuel, and budget tier.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Filter indoor air hacks by cost tier"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1"
            >
              {COST_FILTERS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCostFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    costFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onRefreshPlan}
              disabled={planLoading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${planLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh hacks
            </button>
          </div>
        </div>

        {planLoading && hacks.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-52 animate-pulse rounded-lg border border-slate-200 bg-white p-6"
              >
                <div className="h-3 w-36 rounded bg-slate-200" />
                <div className="mt-3 h-5 w-2/3 rounded bg-slate-200" />
                <div className="mt-4 h-3 w-full rounded bg-slate-100" />
                <div className="mt-2 h-3 w-5/6 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredHacks.map((hack) => {
              const checked = completedHackIds.includes(hack.id);
              return (
                <article
                  key={hack.id}
                  className={`flex flex-col justify-between rounded-lg border p-6 transition-colors ${
                    checked
                      ? 'border-teal-300 bg-teal-50/30'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span>{hack.roomFocus}</span>
                        <span aria-hidden="true">·</span>
                        <span>{hack.costTier}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-medium text-teal-800 tabular-nums">
                          Est. -{hack.estimatedIndoorPm25DropPct}% indoor PM2.5
                        </span>
                      </div>

                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        aria-label={`Mark "${hack.title}" as implemented`}
                        onClick={() => onToggleHack(hack.id)}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          checked
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-300 bg-white text-transparent hover:border-teal-600'
                        }`}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <h3 className="mt-2 text-base font-semibold text-slate-900">
                      {hack.title}
                    </h3>

                    <ol className="mt-3 space-y-1.5 text-sm text-slate-700">
                      {hack.steps.map((stepText, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono text-xs font-medium text-slate-400 tabular-nums mt-0.5">
                            {idx + 1}.
                          </span>
                          <span className="leading-relaxed">{stepText}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600">
                    <strong className="font-semibold text-slate-800">Why it works:</strong>{' '}
                    {hack.directImpactExplanation}
                  </p>
                </article>
              );
            })}

            {!planLoading && filteredHacks.length === 0 && (
              <div className="col-span-full rounded-lg border border-slate-200 bg-white p-8 text-center">
                <Filter className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                <p className="mt-2 text-sm text-slate-600">
                  No indoor air hacks match the selected cost tier.
                </p>
                <button
                  type="button"
                  onClick={() => setCostFilter('all')}
                  className="mt-3 text-sm font-medium text-teal-700 hover:underline"
                >
                  Show all indoor hacks
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
