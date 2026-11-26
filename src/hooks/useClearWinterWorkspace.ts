import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActionPlanResponse,
  AdvisorResponseStyle,
  AirQualitySnapshot,
  ChatTurn,
  FamilyProfile,
  SmogBriefResponse,
} from '../shared/types';
import {
  fetchAirQualityApi,
  fetchSmogBriefApi,
  generatePlanApi,
  sendAssistantMessageApi,
} from '../lib/api';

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

function saveStoredJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

/**
 * Orchestrates ClearWinter's persisted household profile, offline detection,
 * AbortController-safe live air quality & GenAI queries, and advisor state.
 */
export function useClearWinterWorkspace() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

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
  const [responseStyle, setResponseStyle] =
    useState<AdvisorResponseStyle>('family_simple');

  const loadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    saveStoredJson(STORAGE_PROFILE_KEY, profile);
  }, [profile]);

  useEffect(() => {
    saveStoredJson(STORAGE_ROUTINES_KEY, completedRoutineIds);
  }, [completedRoutineIds]);

  useEffect(() => {
    saveStoredJson(STORAGE_HACKS_KEY, completedHackIds);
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

      const planPromise = generatePlanApi(
        targetProfile,
        latestAq,
        forceRefresh,
        controller.signal
      )
        .then((result) => {
          if (!controller.signal.aborted) setPlan(result);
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
          if (!controller.signal.aborted) setPlanLoading(false);
        });

      const briefPromise = fetchSmogBriefApi(
        targetProfile,
        latestAq,
        forceRefresh,
        controller.signal
      )
        .then((result) => {
          if (!controller.signal.aborted) setBrief(result);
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
          if (!controller.signal.aborted) setBriefLoading(false);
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

  const refreshPlan = useCallback(async () => {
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
  }, [profile, airQuality]);

  const refreshBrief = useCallback(async () => {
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
  }, [profile, airQuality]);

  const sendMessage = useCallback(
    async (text: string, overrideStyle?: AdvisorResponseStyle) => {
      const activeStyle = overrideStyle ?? responseStyle;
      if (overrideStyle) {
        setResponseStyle(overrideStyle);
      }

      const userTurn: ChatTurn = {
        role: 'user',
        text,
        timestamp: new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev, userTurn]);
      setChatSending(true);
      setChatError(null);

      try {
        const response = await sendAssistantMessageApi(
          profile,
          airQuality,
          chatMessages,
          text,
          activeStyle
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
          err instanceof Error ? err.message : 'Unable to reach the advisor right now.'
        );
      } finally {
        setChatSending(false);
      }
    },
    [profile, airQuality, chatMessages, responseStyle]
  );

  const toggleRoutine = useCallback((id: string) => {
    setCompletedRoutineIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const toggleHack = useCallback((id: string) => {
    setCompletedHackIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const updateProfile = useCallback((nextProfile: FamilyProfile) => {
    setProfile(nextProfile);
    setChatMessages([]);
    setChatError(null);
  }, []);

  const clearChat = useCallback(() => {
    setChatMessages([]);
    setChatError(null);
  }, []);

  return {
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
    reloadWorkspace: () => void loadWorkspaceData(profile, false),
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
  };
}
