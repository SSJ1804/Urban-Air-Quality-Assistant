import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MapPin, SlidersHorizontal, X } from 'lucide-react';
import type {
  BudgetTier,
  CommuteMode,
  CommunityRole,
  FamilyProfile,
  HeatingCookingFuel,
  HomeType,
  HouseholdSensitivity,
} from '../shared/types';

interface ProfileConfigModalProps {
  open: boolean;
  profile: FamilyProfile;
  onClose: () => void;
  onSave: (nextProfile: FamilyProfile) => void;
}

const PRESET_CITIES = [
  'New Delhi',
  'Lahore',
  'Salt Lake City',
  'Krakow',
  'Beijing',
  'Milan',
];

const SENSITIVITY_OPTIONS: Array<{ id: HouseholdSensitivity; label: string }> = [
  { id: 'children', label: 'Children under 10' },
  { id: 'seniors', label: 'Older adults (65+)' },
  { id: 'respiratory', label: 'Asthma / respiratory condition' },
  { id: 'outdoor_workers', label: 'Outdoor commuters or workers' },
];

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ProfileConfigModal({
  open,
  profile,
  onClose,
  onSave,
}: ProfileConfigModalProps) {
  const [draft, setDraft] = useState<FamilyProfile>(profile);
  const [validationError, setValidationError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cityInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    cityInputRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const toggleSensitivity = (item: HouseholdSensitivity) => {
    setDraft((prev) => ({
      ...prev,
      sensitivities: prev.sensitivities.includes(item)
        ? prev.sensitivities.filter((s) => s !== item)
        : [...prev.sensitivities, item],
    }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanedCity = draft.city.trim();
    if (cleanedCity.length < 2) {
      setValidationError('Please enter a valid city name (at least 2 characters).');
      return;
    }
    setValidationError(null);
    onSave({ ...draft, city: cleanedCity });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="flex h-full w-full max-w-lg flex-col bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h2 id="profile-modal-title" className="text-lg font-semibold text-slate-900">
              Household &amp; Location Profile
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile settings"
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          <div>
            <label htmlFor="profile-city" className="block text-sm font-semibold text-slate-900">
              City or Urban Region
            </label>
            <p className="mt-1 text-xs text-slate-500">
              Used for live AQI telemetry, 24-hour ventilation windows, and local winter smog guidance.
            </p>
            <div className="relative mt-2">
              <MapPin
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={cityInputRef}
                id="profile-city"
                type="text"
                value={draft.city}
                onChange={(e) => setDraft({ ...draft, city: e.target.value })}
                placeholder="e.g., New Delhi, Salt Lake City, Krakow"
                maxLength={80}
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
              />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Quick select winter smog cities">
              {PRESET_CITIES.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => setDraft({ ...draft, city })}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    draft.city.toLowerCase() === city.toLowerCase()
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {city}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-size" className="block text-sm font-semibold text-slate-900">
                Household Members
              </label>
              <input
                id="profile-size"
                type="number"
                min={1}
                max={20}
                value={draft.householdSize}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    householdSize: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                  })
                }
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-home" className="block text-sm font-semibold text-slate-900">
                Home Type
              </label>
              <select
                id="profile-home"
                value={draft.homeType}
                onChange={(e) => setDraft({ ...draft, homeType: e.target.value as HomeType })}
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="apartment">Apartment / Flat</option>
                <option value="detached_house">Detached House</option>
                <option value="shared_multifamily">Shared / Multi-Family Home</option>
              </select>
            </div>
          </div>

          <fieldset>
            <legend className="text-sm font-semibold text-slate-900">
              Household Health Sensitivities
            </legend>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SENSITIVITY_OPTIONS.map((opt) => {
                const checked = draft.sensitivities.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                      checked
                        ? 'border-teal-700 bg-teal-50/60 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSensitivity(opt.id)}
                      className="h-4 w-4 rounded border-slate-300 accent-teal-700"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-commute" className="block text-sm font-semibold text-slate-900">
                Primary Commute
              </label>
              <select
                id="profile-commute"
                value={draft.commuteMode}
                onChange={(e) =>
                  setDraft({ ...draft, commuteMode: e.target.value as CommuteMode })
                }
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="petrol_car">Petrol / Diesel Car</option>
                <option value="two_wheeler">Motorbike / Scooter</option>
                <option value="public_transit">Public Transit / Rail / Bus</option>
                <option value="hybrid_wfh">Hybrid / Work From Home</option>
                <option value="walk_cycle">Walking / Cycling</option>
              </select>
            </div>

            <div>
              <label htmlFor="profile-fuel" className="block text-sm font-semibold text-slate-900">
                Heating &amp; Cooking Fuel
              </label>
              <select
                id="profile-fuel"
                value={draft.heatingFuel}
                onChange={(e) =>
                  setDraft({ ...draft, heatingFuel: e.target.value as HeatingCookingFuel })
                }
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="natural_gas">Natural Gas / LPG</option>
                <option value="wood_biomass">Wood / Coal / Biomass</option>
                <option value="electric_heat_pump">Electric / Heat Pump</option>
                <option value="oil_kerosene">Heating Oil / Kerosene</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-budget" className="block text-sm font-semibold text-slate-900">
                Air-Quality Budget
              </label>
              <select
                id="profile-budget"
                value={draft.budgetTier}
                onChange={(e) => setDraft({ ...draft, budgetTier: e.target.value as BudgetTier })}
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="zero_cost_diy">Zero-Cost &amp; Low-Cost DIY</option>
                <option value="moderate">Moderate (HEPA + Seals)</option>
                <option value="full_upgrade">Full Clean-Air Upgrades</option>
              </select>
            </div>

            <div>
              <label htmlFor="profile-role" className="block text-sm font-semibold text-slate-900">
                Community Scope
              </label>
              <select
                id="profile-role"
                value={draft.communityRole}
                onChange={(e) =>
                  setDraft({ ...draft, communityRole: e.target.value as CommunityRole })
                }
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="household">Single Household</option>
                <option value="parent_school">School / Parent Group</option>
                <option value="neighborhood_rwa">Neighborhood / RWA Organizer</option>
              </select>
            </div>
          </div>

          {validationError && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {validationError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              Save &amp; Update Plan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
