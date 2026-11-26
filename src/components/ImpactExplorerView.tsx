import { useMemo, useState } from 'react';
import { ArrowRight, Check, Users } from 'lucide-react';
import type { ActionPlanResponse } from '../shared/types';
import {
  calculateCommunityImpact,
  LIFESTYLE_SWAP_PRESETS,
} from '../shared/impactCalculator';

interface ImpactExplorerViewProps {
  plan: ActionPlanResponse | null;
  planLoading: boolean;
}

const SCALE_PRESETS = [
  { label: '1 Family', count: 1 },
  { label: '15-Unit Apartment', count: 15 },
  { label: '60-Family School', count: 60 },
  { label: '250-Home Block', count: 250 },
];

export function ImpactExplorerView({ plan, planLoading }: ImpactExplorerViewProps) {
  const [selectedSwaps, setSelectedSwaps] = useState<string[]>([
    'school_carpool_transit',
    'induction_vented_cooking',
    'zero_idling_errands',
  ]);
  const [householdCount, setHouseholdCount] = useState<number>(15);

  const toggleSwap = (id: string) => {
    setSelectedSwaps((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const impact = useMemo(
    () => calculateCommunityImpact(selectedSwaps, householdCount),
    [selectedSwaps, householdCount]
  );

  return (
    <div className="space-y-8">
      {/* Interactive Household-to-Community Direct Impact Simulator */}
      <section
        aria-labelledby="impact-sim-heading"
        className="rounded-lg border border-slate-200 bg-white p-6"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Direct Impact Simulator · Local Winter Airshed &amp; Climate Outcomes
            </p>
            <h2 id="impact-sim-heading" className="mt-1 text-xl font-semibold text-slate-900">
              See How Everyday Swaps Scale Across Your Community
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Toggle sustainable winter alternatives below and scale adoption from one household to an entire school or apartment block.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4 text-xs">
              <label htmlFor="household-scale-slider" className="font-semibold text-slate-700">
                Participating households
              </label>
              <span className="font-mono text-sm font-semibold text-teal-800 tabular-nums">
                {householdCount} {householdCount === 1 ? 'family' : 'families'}
              </span>
            </div>
            <input
              id="household-scale-slider"
              type="range"
              min={1}
              max={500}
              step={1}
              value={householdCount}
              onChange={(e) => setHouseholdCount(Number(e.target.value))}
              className="w-full min-w-[240px] accent-teal-700"
            />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Community scale presets">
              {SCALE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setHouseholdCount(preset.count)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    householdCount === preset.count
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Quantified Direct Impact Readouts */}
        <div
          aria-live="polite"
          className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs text-slate-500">Annual CO₂e Avoided</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {impact.annualCo2SavedTonnes >= 1
                ? `${impact.annualCo2SavedTonnes} t`
                : `${impact.annualCo2SavedKg.toLocaleString()} kg`}
            </p>
            <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
              ≈ {impact.equivalentCarKmAvoided.toLocaleString()} petrol car km avoided
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs text-slate-500">Local PM2.5 Kept Out of Air</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-teal-800 tabular-nums">
              {impact.annualPm25AvoidedGrams >= 1000
                ? `${(impact.annualPm25AvoidedGrams / 1000).toFixed(2)} kg`
                : `${impact.annualPm25AvoidedGrams.toLocaleString()} g`}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Direct fine-soot cut in your neighborhood airshed
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs text-slate-500">Smog-Forming NOₓ Avoided</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {impact.annualNoxAvoidedGrams >= 1000
                ? `${(impact.annualNoxAvoidedGrams / 1000).toFixed(2)} kg`
                : `${impact.annualNoxAvoidedGrams.toLocaleString()} g`}
            </p>
            <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
              ≈ {impact.equivalentMatureTrees.toLocaleString()} mature urban trees (CO₂)
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs text-slate-500">Est. Fuel &amp; Energy Savings</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              ${impact.annualHouseholdSavingsUsd.toLocaleString()}
              <span className="text-xs font-normal text-slate-500"> /family/yr</span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Based on {impact.selectedSwapCount} active household swaps
            </p>
          </div>
        </div>

        {/* Toggleable Swap List */}
        <div className="mt-6 divide-y divide-slate-200 rounded-lg border border-slate-200">
          {LIFESTYLE_SWAP_PRESETS.map((swap) => {
            const active = selectedSwaps.includes(swap.id);
            return (
              <div
                key={swap.id}
                className={`flex items-start gap-4 p-4 transition-colors ${
                  active ? 'bg-teal-50/35' : 'bg-white'
                }`}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={active}
                  aria-label={`Include swap: ${swap.title}`}
                  onClick={() => toggleSwap(swap.id)}
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    active
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-300 bg-white text-transparent hover:border-teal-600'
                  }`}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>{swap.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-700 tabular-nums">
                      -{swap.annualCo2SavedKg} kg CO₂/yr per family
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-teal-800 tabular-nums">
                      -{swap.annualPm25AvoidedGrams} g PM2.5/yr
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">{swap.title}</h3>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                    <span className="line-through text-slate-400">{swap.fromHabit}</span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-teal-700" aria-hidden="true" />
                    <span className="font-medium text-slate-800">{swap.toHabit}</span>
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    <strong className="font-semibold text-slate-800">Why this matters in winter:</strong>{' '}
                    {swap.impactMechanism}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* AI-Tailored Location-Specific Sustainable Alternatives */}
      <section aria-labelledby="ai-alternatives-heading" className="space-y-4">
        <div>
          <h2 id="ai-alternatives-heading" className="text-xl font-semibold text-slate-900">
            Tailored Sustainable Alternatives for Your Location
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Generated specifically around your household’s commute, heating fuel, and local urban infrastructure.
          </p>
        </div>

        {planLoading && !plan ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-44 animate-pulse rounded-lg border border-slate-200 bg-white p-6"
              >
                <div className="h-3 w-28 rounded bg-slate-200" />
                <div className="mt-3 h-5 w-3/4 rounded bg-slate-200" />
                <div className="mt-3 h-3 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(plan?.alternatives ?? []).map((alt) => (
              <article
                key={alt.id}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-6"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>{alt.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-teal-800 tabular-nums">
                      {alt.annualCo2SavedKg} kg CO₂/yr
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-700 tabular-nums">
                      {alt.localPm25AvoidedGramsPerYear} g PM2.5/yr
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-slate-500">Current habit: {alt.currentHabit}</p>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">
                    {alt.sustainableSwap}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {alt.directImpactExplanation}
                  </p>
                </div>

                <p className="mt-4 border-t border-slate-100 pt-3 text-xs font-medium text-slate-600">
                  Cost &amp; access note: {alt.costNote}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Community & Neighborhood Playbooks */}
      <section aria-labelledby="community-actions-heading" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <h2 id="community-actions-heading" className="text-xl font-semibold text-slate-900">
            Community &amp; Neighborhood Actions
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {(plan?.communityActions ?? []).map((action) => (
            <article
              key={action.id}
              className="rounded-lg border border-slate-200 bg-white p-5"
            >
              <p className="text-xs font-medium text-slate-500">{action.audience}</p>
              <h3 className="mt-1.5 text-base font-semibold text-slate-900">{action.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                {action.actionSummary}
              </p>
              <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600">
                <strong className="font-semibold text-slate-800">Collective impact:</strong>{' '}
                {action.collectiveImpactExplanation}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
