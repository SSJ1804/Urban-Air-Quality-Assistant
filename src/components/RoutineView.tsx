import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  RefreshCw,
} from 'lucide-react';
import type {
  ActionPlanResponse,
  AirQualitySnapshot,
  FamilyProfile,
  RoutinePeriod,
  SmogBriefResponse,
} from '../shared/types';
import { isSafeHttpUrl } from '../shared/impactCalculator';
import {
  evaluateHouseholdDecisions,
  type ContextualDecision,
} from '../shared/decisionEngine';
import { AirQualityStrip } from './AirQualityStrip';

interface RoutineViewProps {
  profile: FamilyProfile;
  airQuality: AirQualitySnapshot | null;
  aqLoading: boolean;
  aqError: string | null;
  onRetryAq: () => void;
  plan: ActionPlanResponse | null;
  planLoading: boolean;
  planError: string | null;
  onRefreshPlan: () => void;
  brief: SmogBriefResponse | null;
  briefLoading: boolean;
  briefError: string | null;
  onRefreshBrief: () => void;
  completedRoutineIds: string[];
  onToggleRoutine: (id: string) => void;
  onDecisionAction: (decision: ContextualDecision) => void;
  onEditProfile: () => void;
}

const PERIOD_FILTERS: Array<{ id: 'all' | RoutinePeriod; label: string }> = [
  { id: 'all', label: 'All Day' },
  { id: 'morning', label: 'Morning' },
  { id: 'midday', label: 'Midday' },
  { id: 'evening', label: 'Evening' },
  { id: 'night', label: 'Night' },
];

export function RoutineView({
  profile,
  airQuality,
  aqLoading,
  aqError,
  onRetryAq,
  plan,
  planLoading,
  planError,
  onRefreshPlan,
  brief,
  briefLoading,
  briefError,
  onRefreshBrief,
  completedRoutineIds,
  onToggleRoutine,
  onDecisionAction,
  onEditProfile,
}: RoutineViewProps) {
  const [periodFilter, setPeriodFilter] = useState<'all' | RoutinePeriod>('all');
  const [planCopied, setPlanCopied] = useState(false);

  const decisions = useMemo(
    () => (airQuality ? evaluateHouseholdDecisions(profile, airQuality) : []),
    [profile, airQuality]
  );

  const routines = plan?.routines ?? [];
  const filteredRoutines =
    periodFilter === 'all'
      ? routines
      : routines.filter((item) => item.period === periodFilter);

  const completedRoutines = routines.filter((r) => completedRoutineIds.includes(r.id));
  const weeklyCo2Completed = completedRoutines.reduce(
    (sum, item) => sum + item.weeklyCo2SavedKg,
    0
  );
  const avgExposureCut =
    completedRoutines.length > 0
      ? Math.round(
          completedRoutines.reduce((sum, item) => sum + item.pm25ExposureReductionPct, 0) /
            completedRoutines.length
        )
      : 0;

  const handleCopyFamilyPlan = async () => {
    if (!plan) return;
    const lines = [
      `ClearWinter Daily Plan — ${airQuality?.locationName ?? profile.city}`,
      airQuality
        ? `Live Air Quality: US AQI ${airQuality.usAqi} | PM2.5 ${airQuality.pm25} µg/m³ | Safest Ventilation: ${airQuality.bestVentilationWindow.startLabel}–${airQuality.bestVentilationWindow.endLabel}`
        : '',
      '',
      `Strategy: ${plan.headlineStrategy}`,
      '',
      'Low-Emission Daily Routine:',
      ...plan.routines.map(
        (step) =>
          `- [${step.timeWindow}] ${step.title}: ${step.action} (Direct impact: ${step.directImpactExplanation})`
      ),
    ].filter((line) => line !== undefined);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setPlanCopied(true);
      window.setTimeout(() => setPlanCopied(false), 2200);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  return (
    <div className="space-y-8">
      {/* Quiet Active Household Context Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-slate-900">{profile.city}</span>
          <span aria-hidden="true">·</span>
          <span>
            {profile.householdSize} {profile.householdSize === 1 ? 'person' : 'people'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="capitalize">{profile.homeType.replace(/_/g, ' ')}</span>
          <span aria-hidden="true">·</span>
          <span className="capitalize">{profile.commuteMode.replace(/_/g, ' ')}</span>
          <span aria-hidden="true">·</span>
          <span className="capitalize">{profile.heatingFuel.replace(/_/g, ' ')}</span>
          {profile.sensitivities.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Priority care: {profile.sensitivities.map((s) => s.replace(/_/g, ' ')).join(', ')}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onEditProfile}
          className="font-semibold text-teal-700 underline-offset-2 hover:underline whitespace-nowrap shrink-0"
        >
          Change location &amp; lifestyle
        </button>
      </div>

      <AirQualityStrip
        airQuality={airQuality}
        loading={aqLoading}
        error={aqError}
        onRetry={onRetryAq}
      />

      {/* Deterministic Context-Driven Priority Decisions */}
      {decisions.length > 0 && (
        <section aria-labelledby="context-decisions-heading" className="space-y-4">
          <div>
            <h2 id="context-decisions-heading" className="text-lg font-semibold text-slate-900">
              Today’s Context-Based Household Decisions
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Evaluated immediately from live telemetry, your household sensitivities, heating fuel, commute, and community role
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {decisions.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-500">{item.domain}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        item.severity === 'Action Required'
                          ? 'text-red-700'
                          : item.severity === 'Modify'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {item.severity === 'Safe' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      {item.severity}
                    </span>
                  </div>

                  <h3 className="mt-2 text-sm font-semibold text-slate-900">
                    {item.verdict}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {item.rationale}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">
                    <strong className="font-semibold text-slate-900">Direct impact:</strong>{' '}
                    {item.directImpact}
                  </p>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => onDecisionAction(item)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 transition-colors hover:text-teal-900"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Web-Grounded Local Winter Smog Brief */}
      <section
        aria-labelledby="smog-brief-heading"
        className="rounded-lg border border-slate-200 bg-white p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Globe className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              <span>Web-grounded local briefing</span>
              {brief && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{brief.location}</span>
                </>
              )}
            </div>
            <h2 id="smog-brief-heading" className="mt-1 text-lg font-semibold text-slate-900">
              Current Local Smog Drivers &amp; Advisories
            </h2>
          </div>

          <button
            type="button"
            onClick={onRefreshBrief}
            disabled={briefLoading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${briefLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {briefLoading ? 'Updating brief...' : 'Refresh brief'}
          </button>
        </div>

        <div className="mt-4" aria-live="polite">
          {briefLoading && !brief && (
            <div className="space-y-2.5 animate-pulse">
              <div className="h-4 w-full rounded bg-slate-200" />
              <div className="h-4 w-5/6 rounded bg-slate-200" />
              <div className="h-3 w-2/3 rounded bg-slate-100" />
            </div>
          )}

          {briefError && (
            <div role="alert" className="flex items-start gap-2.5 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{briefError}</span>
            </div>
          )}

          {brief && (
            <div className="space-y-4">
              <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
                {brief.summary}
              </p>

              {brief.keyAdvisories.length > 0 && (
                <ul className="space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-700">
                  {brief.keyAdvisories.map((advisory, index) => (
                    <li key={index} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-700" aria-hidden="true" />
                      <span className="leading-relaxed">{advisory}</span>
                    </li>
                  ))}
                </ul>
              )}

              {brief.sources.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <p className="text-xs font-medium text-slate-500">Referenced web sources</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
                    {brief.sources
                      .filter((src) => isSafeHttpUrl(src.url))
                      .map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 underline-offset-2 hover:underline"
                        >
                          <span className="max-w-[240px] truncate">{src.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Low-Emission Daily Routine Section */}
      <section aria-labelledby="daily-routine-heading" className="space-y-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 id="daily-routine-heading" className="text-xl font-semibold text-slate-900">
              Tailored Low-Emission Daily Routine
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {plan?.headlineStrategy ||
                'Personalized schedule aligned with local thermal inversion hours and your household commute and heating profile.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Filter routine by time of day"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1"
            >
              {PERIOD_FILTERS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPeriodFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    periodFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {plan && (
              <button
                type="button"
                onClick={() => void handleCopyFamilyPlan()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {planCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    <span className="text-teal-800">Plan copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy family plan</span>
                  </>
                )}
              </button>
            )}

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
              {planLoading ? 'Regenerating...' : 'Regenerate plan'}
            </button>
          </div>
        </div>

        {/* Household adoption summary bar */}
        {routines.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-3.5 text-sm">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-slate-600">
              <span>
                Routine steps adopted:{' '}
                <strong className="font-mono text-slate-900 tabular-nums">
                  {completedRoutines.length} / {routines.length}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                Tracked weekly CO₂ avoided:{' '}
                <strong className="font-mono text-teal-800 tabular-nums">
                  {weeklyCo2Completed.toFixed(1)} kg
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                Avg PM2.5 exposure cut:{' '}
                <strong className="font-mono text-teal-800 tabular-nums">
                  {avgExposureCut}%
                </strong>
              </span>
            </div>
            <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
              <div
                className="h-full bg-teal-700 transition-transform duration-200 origin-left"
                style={{
                  transform: `scaleX(${routines.length > 0 ? completedRoutines.length / routines.length : 0})`,
                }}
              />
            </div>
          </div>
        )}

        {planError && (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-3 rounded-lg border border-red-200 bg-white p-5 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{planError}</span>
            </div>
            <button
              type="button"
              onClick={onRefreshPlan}
              className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Retry generation
            </button>
          </div>
        )}

        {planLoading && routines.length === 0 ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-lg border border-slate-200 bg-white p-5"
              >
                <div className="h-3 w-32 rounded bg-slate-200" />
                <div className="mt-3 h-5 w-1/2 rounded bg-slate-200" />
                <div className="mt-2 h-3 w-3/4 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
            {filteredRoutines.map((step) => {
              const checked = completedRoutineIds.includes(step.id);
              return (
                <article
                  key={step.id}
                  className={`p-5 transition-colors ${checked ? 'bg-teal-50/35' : 'bg-white'}`}
                >
                  <div className="flex items-start gap-4">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      aria-label={`Mark "${step.title}" as adopted`}
                      onClick={() => onToggleRoutine(step.id)}
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        checked
                          ? 'border-teal-700 bg-teal-700 text-white'
                          : 'border-slate-300 bg-white text-transparent hover:border-teal-600'
                      }`}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="font-mono font-medium text-slate-700 tabular-nums">
                          {step.timeWindow}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{step.period}</span>
                        <span aria-hidden="true">·</span>
                        <span>{step.effortLevel} effort</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-teal-800 tabular-nums">
                          -{step.pm25ExposureReductionPct}% PM2.5 exposure
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-700 tabular-nums">
                          {step.weeklyCo2SavedKg.toFixed(1)} kg CO₂/wk saved
                        </span>
                      </div>

                      <h3 className="mt-1.5 text-base font-semibold text-slate-900">
                        {step.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-700">
                        {step.action}
                      </p>
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                        <strong className="font-semibold text-slate-800">Direct impact:</strong>{' '}
                        {step.directImpactExplanation}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}

            {!planLoading && filteredRoutines.length === 0 && (
              <div className="p-8 text-center">
                <p className="text-sm text-slate-600">
                  No routine steps match the selected time window.
                </p>
                <button
                  type="button"
                  onClick={() => setPeriodFilter('all')}
                  className="mt-3 text-sm font-medium text-teal-700 hover:underline"
                >
                  Show full-day routine
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
