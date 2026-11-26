import { Suspense, lazy, useEffect, useState } from 'react';
import {
  CalendarCheck2,
  Home,
  Leaf,
  MapPin,
  Menu,
  MessageSquare,
  SlidersHorizontal,
  WifiOff,
  Wind,
  X,
} from 'lucide-react';
import { useClearWinterWorkspace } from './hooks/useClearWinterWorkspace';
import { ProfileConfigModal } from './components/ProfileConfigModal';
import { RoutineView } from './components/RoutineView';

const IndoorHacksView = lazy(() =>
  import('./components/IndoorHacksView').then((m) => ({ default: m.IndoorHacksView }))
);
const ImpactExplorerView = lazy(() =>
  import('./components/ImpactExplorerView').then((m) => ({
    default: m.ImpactExplorerView,
  }))
);
const AssistantView = lazy(() =>
  import('./components/AssistantView').then((m) => ({ default: m.AssistantView }))
);

type ActiveTab = 'overview' | 'indoor' | 'impact' | 'assistant';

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

function TabLoadingFallback() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-live="polite"
      aria-label="Loading workspace view"
    >
      <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const {
    isOnline,
    profile,
    updateProfile,
    completedRoutineIds,
    toggleRoutine,
    completedHackIds,
    toggleHack,
    airQuality,
    aqLoading,
    aqError,
    reloadWorkspace,
    plan,
    planLoading,
    planError,
    refreshPlan,
    brief,
    briefLoading,
    briefError,
    refreshBrief,
    chatMessages,
    chatSending,
    chatError,
    responseStyle,
    setResponseStyle,
    sendMessage,
    clearChat,
  } = useClearWinterWorkspace();

  useEffect(() => {
    if (!mobileNavOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen]);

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

      <div role="status" aria-live="polite" className="sr-only">
        {`Active section: ${activeNavMeta.breadcrumb}`}
      </div>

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

          <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Workspace views">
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
                {profile.commuteMode.replace(/_/g, ' ')} ·{' '}
                {profile.heatingFuel.replace(/_/g, ' ')}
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
            id="mobile-nav-drawer"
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
              <nav className="flex-1 space-y-1 p-3" aria-label="Mobile workspace views">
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
                aria-expanded={mobileNavOpen}
                aria-controls="mobile-nav-drawer"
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

          {/* Offline Connectivity Banner */}
          {!isOnline && (
            <div
              role="status"
              aria-live="polite"
              className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 sm:px-8"
            >
              <div className="mx-auto flex max-w-6xl items-center gap-2">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  You appear to be offline. Saved household profile, checklists, CADR room
                  sizing, and the community impact simulator remain available; live AQI and AI
                  updates will resume once reconnected.
                </span>
              </div>
            </div>
          )}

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
                onRetryAq={reloadWorkspace}
                plan={plan}
                planLoading={planLoading}
                planError={planError}
                onRefreshPlan={() => void refreshPlan()}
                brief={brief}
                briefLoading={briefLoading}
                briefError={briefError}
                onRefreshBrief={() => void refreshBrief()}
                completedRoutineIds={completedRoutineIds}
                onToggleRoutine={toggleRoutine}
                onDecisionAction={(decision) => {
                  setActiveTab(decision.targetTab);
                  if (decision.targetTab === 'assistant' && decision.assistantPrompt) {
                    const preferredStyle =
                      decision.id === 'community' ? 'community_notice' : undefined;
                    void sendMessage(decision.assistantPrompt, preferredStyle);
                  }
                }}
                onEditProfile={() => setProfileModalOpen(true)}
              />
            )}

            {activeTab === 'indoor' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <IndoorHacksView
                  plan={plan}
                  planLoading={planLoading}
                  onRefreshPlan={() => void refreshPlan()}
                  completedHackIds={completedHackIds}
                  onToggleHack={toggleHack}
                />
              </Suspense>
            )}

            {activeTab === 'impact' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <ImpactExplorerView plan={plan} planLoading={planLoading} />
              </Suspense>
            )}

            {activeTab === 'assistant' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <AssistantView
                  profile={profile}
                  airQuality={airQuality}
                  messages={chatMessages}
                  sending={chatSending}
                  error={chatError}
                  responseStyle={responseStyle}
                  onChangeResponseStyle={setResponseStyle}
                  onSend={(text) => void sendMessage(text)}
                  onClear={clearChat}
                />
              </Suspense>
            )}
          </main>

          <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-500 sm:px-8">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
              <span>
                ClearWinter · Tailored winter smog protection &amp; low-emission living guidance
              </span>
              <span>
                Live telemetry via Open-Meteo · Guidance is informational and not a substitute
                for clinical care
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
        onSave={updateProfile}
      />
    </div>
  );
}
