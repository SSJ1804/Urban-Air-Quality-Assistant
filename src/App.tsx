import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarCheck2,
  Home,
  Leaf,
  MapPin,
  Menu,
  MessageSquare,
  SlidersHorizontal,
  Wind,
  X,
} from 'lucide-react';
import type {
  ActionPlanResponse,
  AirQualitySnapshot,
  ChatTurn,
  FamilyProfile,
  SmogBriefResponse,
} from './shared/types';
import {
  fetchAirQualityApi,
  fetchSmogBriefApi,
  generatePlanApi,
  sendAssistantMessageApi,
} from './lib/api';
import { ProfileConfigModal } from './components/ProfileConfigModal';
import { RoutineView } from './components/RoutineView';
import { IndoorHacksView } from './components/IndoorHacksView';
import { ImpactExplorerView } from './components/ImpactExplorerView';
import { AssistantView } from './components/AssistantView';

type ActiveTab = 'overview' | 'indoor' | 'impact' | 'assistant';

const DEFAULT_PROFILE: FamilyProfile = {
  city: 'New Delhi',
  householdSize: 4,
  sensitivities: ['children', 'respiratory'],
  commuteMode: 'petrol_car',
  heatingFuel: 'natural_gas',
  homeType: 'apartment',
  budgetTier: 'moderate',
  communityRole: 'parent_school',
};

const STORAGE_PROFILE_KEY = 'clearwinter_profile_v1';
const STORAGE_ROUTINES_KEY = 'clearwinter_routines_v1';
const STORAGE_HACKS_KEY = 'clearwinter_hacks_v1';

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  breadcrumb: string;
  icon: typeof CalendarCheck2;
}> = [
  {
    id: 'overview',
    label: 'Daily Routine',
    breadcrumb: 'Overview & Daily Routine',
    icon: CalendarCheck2,
  },
  {
    id: 'indoor',
    label: 'Indoor Air Hacks',
    breadcrumb: 'Indoor Air Quality & CADR',
    icon: Home,
  },
  {
    id: 'impact',
    label: 'Impact & Swaps',
    breadcrumb: 'Sustainable Alternatives & Impact',
    icon: Leaf,
  },
  {
    id: 'assistant',
    label: 'Smog Advisor',
    breadcrumb: 'Grounded GenAI Advisor',
    icon: MessageSquare,
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const [profile, setProfile] = useState<FamilyProfile>(() =>
    loadStoredJson<FamilyProfile>(STORAGE_PROFILE_KEY, DEFAULT_PROFILE)
  );
  const [completedRoutineIds, setCompletedRoutineIds] = useState<string[]>(() =>
    loadStoredJson<string[]>(STORAGE_ROUTINES_KEY, [])
  );
  const [completedHackIds, setCompletedHackIds] = useState<string[]>(() =>
    loadStoredJson<string[]>(STORAGE_HACKS_KEY, [])
  );

  const [airQuality, setAirQuality] = useState<AirQualitySnapshot | null>(null);
  const [aqLoading, setAqLoading] = useState(false);
  const [aqError, setAqError] = useState<string | null>(null);

  const [plan, setPlan] = useState<ActionPlanResponse | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [brief, setBrief] = useState<SmogBriefResponse | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatTurn[]>([]);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const loadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage quota issues
    }
  }, [profile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_ROUTINES_KEY,
        JSON.stringify(completedRoutineIds)
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [completedRoutineIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_HACKS_KEY, JSON.stringify(completedHackIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [completedHackIds]);

  const loadWorkspaceData = useCallback(
    async (targetProfile: FamilyProfile, forceRefresh = false) => {
      loadAbortRef.current?.abort();
      const controller = new AbortController();
      loadAbortRef.current = controller;

      setAqLoading(true);
      setAqError(null);
      setPlanLoading(true);
      setPlanError(null);
      setBriefLoading(true);
      setBriefError(null);

      let latestAq: AirQualitySnapshot | null = null;
      try {
        latestAq = await fetchAirQualityApi(targetProfile.city, controller.signal);
        if (!controller.signal.aborted) {
          setAirQuality(latestAq);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setAqError(
            err instanceof Error
              ? err.message
              : 'Could not retrieve live air quality data.'
          );
          setAirQuality(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setAqLoading(false);
        }
      }

      if (controller.signal.aborted) return;

      // Launch structured plan and grounded local brief concurrently using live AQI context
      const planPromise = generatePlanApi(
        targetProfile,
        latestAq,
        forceRefresh,
        controller.signal
      )
        .then((result) => {
          if (!controller.signal.aborted) {
            setPlan(result);
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setPlanError(
              err instanceof Error
                ? err.message
                : 'Unable to generate your tailored plan.'
            );
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setPlanLoading(false);
          }
        });

      const briefPromise = fetchSmogBriefApi(
        targetProfile,
        latestAq,
        forceRefresh,
        controller.signal
      )
        .then((result) => {
          if (!controller.signal.aborted) {
            setBrief(result);
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setBriefError(
              err instanceof Error
                ? err.message
                : 'Unable to fetch the web-grounded smog briefing.'
            );
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setBriefLoading(false);
          }
        });

      await Promise.allSettled([planPromise, briefPromise]);
    },
    []
  );

  useEffect(() => {
    void loadWorkspaceData(profile, false);
    return () => {
      loadAbortRef.current?.abort();
    };
  }, [profile, loadWorkspaceData]);

  const handleRefreshPlan = async () => {
    setPlanLoading(true);
    setPlanError(null);
    try {
      const nextPlan = await generatePlanApi(profile, airQuality, true);
      setPlan(nextPlan);
    } catch (err) {
      setPlanError(
        err instanceof Error ? err.message : 'Unable to regenerate your tailored plan.'
      );
    } finally {
      setPlanLoading(false);
    }
  };

  const handleRefreshBrief = async () => {
    setBriefLoading(true);
    setBriefError(null);
    try {
      const nextBrief = await fetchSmogBriefApi(profile, airQuality, true);
      setBrief(nextBrief);
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : 'Unable to refresh local smog briefing.'
      );
    } finally {
      setBriefLoading(false);
    }
  };

  const handleSendMessage = async (text: string) => {
    const userTurn: ChatTurn = {
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...chatMessages, userTurn];
    setChatMessages(nextHistory);
    setChatSending(true);
    setChatError(null);

    try {
      const response = await sendAssistantMessageApi(
        profile,
        airQuality,
        chatMessages,
        text
      );
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: response.reply,
          sources: response.sources,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the advisor right now.'
      );
    } finally {
      setChatSending(false);
    }
  };

  const toggleRoutine = (id: string) => {
    setCompletedRoutineIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleHack = (id: string) => {
    setCompletedHackIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const handleSelectNav = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <div className="flex min-h-screen">
        {/* Desktop Sidebar Navigation (260px) */}
        <aside
          aria-label="Primary workspace navigation"
          className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex"
        >
          <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-6">
            <Wind className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              ClearWinter
            </span>
          </div>

          <nav className="flex-1 space-y-1 px-3 py-5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleSelectNav(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-teal-50 text-teal-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-teal-700' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact active household profile summary at sidebar base */}
          <div className="border-t border-slate-200 p-4">
            <div className="space-y-1 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <MapPin className="h-3.5 w-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                <span className="truncate">{profile.city}</span>
              </div>
              <p className="truncate">
                {profile.householdSize} {profile.householdSize === 1 ? 'person' : 'people'} ·{' '}
                {profile.homeType.replace(/_/g, ' ')}
              </p>
              <p className="truncate">
                {profile.commuteMode.replace(/_/g, ' ')} · {profile.heatingFuel.replace(/_/g, ' ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Edit household profile
            </button>
          </div>
        </aside>

        {/* Mobile Drawer Navigation */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-40 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
          >
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileNavOpen(false)}
              aria-hidden="true"
            />
            <div className="relative flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
              <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
                <span className="font-display text-lg font-bold text-slate-900">
                  ClearWinter
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 p-3">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleSelectNav(item.id)}
                      className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-3 text-sm font-medium ${
                        isActive
                          ? 'bg-teal-50 text-teal-900'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Right Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Single-row Top Header (strictly ≤ 56-64px height) */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:h-16 sm:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <span className="font-display font-semibold text-slate-900 lg:hidden whitespace-nowrap shrink-0">
                  ClearWinter
                </span>
                <span aria-hidden="true" className="text-slate-300 lg:hidden">
                  /
                </span>
                <h1 className="truncate font-display text-base font-semibold text-slate-900 sm:text-lg">
                  {activeNavMeta.breadcrumb}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 sm:text-sm whitespace-nowrap shrink-0"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span className="max-w-[140px] truncate">{profile.city}</span>
              </button>
            </div>
          </header>

          {/* Main Scrollable Viewport */}
          <main
            id="main-content"
            className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8"
          >
            {activeTab === 'overview' && (
              <RoutineView
                profile={profile}
                airQuality={airQuality}
                aqLoading={aqLoading}
                aqError={aqError}
                onRetryAq={() => void loadWorkspaceData(profile, false)}
                plan={plan}
                planLoading={planLoading}
                planError={planError}
                onRefreshPlan={() => void handleRefreshPlan()}
                brief={brief}
                briefLoading={briefLoading}
                briefError={briefError}
                onRefreshBrief={() => void handleRefreshBrief()}
                completedRoutineIds={completedRoutineIds}
                onToggleRoutine={toggleRoutine}
                onDecisionAction={(decision) => {
                  setActiveTab(decision.targetTab);
                  if (decision.targetTab === 'assistant' && decision.assistantPrompt) {
                    void handleSendMessage(decision.assistantPrompt);
                  }
                }}
                onEditProfile={() => setProfileModalOpen(true)}
              />
            )}

            {activeTab === 'indoor' && (
              <IndoorHacksView
                plan={plan}
                planLoading={planLoading}
                onRefreshPlan={() => void handleRefreshPlan()}
                completedHackIds={completedHackIds}
                onToggleHack={toggleHack}
              />
            )}

            {activeTab === 'impact' && (
              <ImpactExplorerView plan={plan} planLoading={planLoading} />
            )}

            {activeTab === 'assistant' && (
              <AssistantView
                profile={profile}
                airQuality={airQuality}
                messages={chatMessages}
                sending={chatSending}
                error={chatError}
                onSend={(text) => void handleSendMessage(text)}
                onClear={() => {
                  setChatMessages([]);
                  setChatError(null);
                }}
              />
            )}
          </main>

          <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-500 sm:px-8">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
              <span>
                ClearWinter · Tailored winter smog protection &amp; low-emission living guidance
              </span>
              <span>
                Live telemetry via Open-Meteo · Guidance is informational and not a substitute for clinical care
              </span>
            </div>
          </footer>
        </div>
      </div>

      <ProfileConfigModal
        key={profileModalOpen ? JSON.stringify(profile) : 'closed'}
        open={profileModalOpen}
        profile={profile}
        onClose={() => setProfileModalOpen(false)}
        onSave={(nextProfile) => {
          setProfile(nextProfile);
          setChatMessages([]);
        }}
      />
    </div>
  );
}
