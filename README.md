# ClearWinter — GenAI Winter Smog & Urban Air Pollution Assistant

ClearWinter is a full-stack, GenAI-powered assistant that helps families and communities navigate severe winter smog and urban air pollution. It combines real-time local air quality telemetry, a deterministic context-aware decision engine, and server-side Google Gemini (`gemini-4-hydrogen`) reasoning to deliver low-emission daily routines, budget-matched indoor air quality hacks, and sustainable alternatives—always explaining the direct health and environmental impact of each choice.

---

## 1. Chosen Vertical & Problem Statement Alignment

- **Vertical**: Environmental Health, Urban Air Quality & Sustainable Community Living (Winter Smog Navigation).
- **Target Persona**: Urban families (including households with children, older adults, or respiratory sensitivities), parent-school groups, and neighborhood/resident welfare associations (RWAs) living in regions affected by winter thermal inversions and high PM2.5/NO₂ pollution (e.g., New Delhi, Lahore, Salt Lake City, Kraków, Beijing, Milan, or any custom city).
- **Problem Addressed**: During winter thermal inversions, cold dense surface air traps vehicle tailpipe exhaust, residential heating smoke, and waste burning near ground level. Generic "stay indoors" alerts fail to guide households on *when* to ventilate, *how* to purify rooms affordably, *which* daily routines cut exposure and emissions most, and *why* individual and neighborhood choices measurably alter local air quality.

---

## 2. Approach & Logical Decision Architecture

ClearWinter uses a **Hybrid Deterministic + GenAI Architecture** so critical safety thresholds and math remain transparent, reproducible, and testable, while personalized schedules, local advisories, and outreach drafts leverage generative AI:

1. **Live Environmental Context Layer (`server/airQuality.ts`)**:
   - Resolves any city via Open-Meteo Geocoding, Air Quality, and Weather APIs.
   - Extracts live US AQI, PM2.5, PM10, NO₂, O₃, ambient temperature, wind speed, and a 24-hour hourly PM2.5 forecast.
   - Computes **Winter Thermal Inversion Risk** (`Low` / `Elevated` / `High` / `Severe`) and scans the 24-hour curve to identify the **safest 3-hour ventilation window**.
2. **Deterministic Household Decision Engine (`src/shared/decisionEngine.ts`)**:
   - Evaluates the intersection of live telemetry and 7 household context variables (`city`, `householdSize`, `sensitivities`, `commuteMode`, `heatingFuel`, `homeType`, `budgetTier`, `communityRole`).
   - Escalates protective thresholds automatically for sensitive households (`children`, `seniors`, `respiratory`).
   - Outputs 4 immediate, explainable verdicts (**Commute & Outdoor Activity**, **Home Ventilation & Sealing**, **Heating & Cooking Emissions**, **Community Coordination**) with direct links into tools or AI notice drafting.
3. **Deterministic Engineering & Impact Math (`src/shared/impactCalculator.ts`)**:
   - **Indoor Clean-Air Room Calculator**: Computes room volume, Air Changes per Hour (`ACH = (CADR × 60) / Volume`), 5-ACH severe-smog CADR targets (including DIY Corsi-Rosenthal box fan benchmarks), and steady-state indoor PM2.5 drop estimates.
   - **Household-to-Community Impact Simulator**: Scales toggled winter lifestyle swaps from 1 family up to 500 households to quantify annual CO₂e avoided (kg/tonnes), local PM2.5 prevented (grams/kg), NOₓ avoided, car-km/tree equivalencies, and household fuel/energy savings.
4. **Server-Side GenAI Synthesis Layer (`server/gemini.ts`)**:
   - Powered by **`@google/genai`** using **`gemini-4-hydrogen`** strictly on the Express backend (`process.env.GEMINI_API_KEY`).

---

## 3. GenAI Services Utilized & Where

| Endpoint | GenAI Capability | Purpose in ClearWinter |
| --- | --- | --- |
| `POST /api/plan` | `ai.models.generateContent` (`gemini-4-hydrogen`) with strict `responseMimeType: "application/json"` & `responseSchema` | Generates a structured, tailored full-day low-emission routine, 5 budget-matched indoor air quality hacks, 4 sustainable alternatives, and 3 community initiatives—each with quantified impact explanations. |
| `POST /api/smog-brief` | `ai.models.generateContent` (`gemini-4-hydrogen`) with **Google Search Grounding** (`tools: [{ googleSearch: {} }]`) | Synthesizes live local winter smog drivers, regional advisories, and extracts verified web citation links from `groundingMetadata.groundingChunks`. |
| `POST /api/chat` | Multi-turn `ai.models.generateContent` (`gemini-4-hydrogen`) with profile context, live telemetry & **Google Search Grounding** | Powers the interactive Smog & Clean-Air Advisor for tailored family Q&A, DIY filter troubleshooting, and ready-to-share school/RWA community notices. |

---

## 4. How the Solution Works

1. **Configure Location & Household Profile**: Select a winter smog hotspot preset or enter any city, then specify household size, sensitivities, commute mode, heating/cooking fuel, home type, budget tier, and community role (persisted locally in `localStorage`).
2. **Daily Routine & Local Briefing (`Overview` tab)**:
   - View live US AQI, PM2.5/PM10/NO₂, winter inversion risk, a 24-hour PM2.5 ventilation SVG chart, and an architectural thermal inversion diagram.
   - Review 4 instant context-driven decisions and a web-grounded local smog brief with verified source links.
   - Filter and check off daily routine actions (`Morning`, `Midday`, `Evening`, `Night`) while tracking weekly CO₂e avoided and PM2.5 exposure reduction.
3. **Indoor Air Hacks & CADR Sizing (`Indoor Air Hacks` tab)**:
   - Enter room dimensions and purifier CADR (or pick a DIY Corsi-Rosenthal Box preset) to verify whether filtration hits the 5 ACH severe-smog target.
   - Track budget-filtered indoor air quality hacks (`Zero Cost`, `Low Cost DIY`, `Upgrade`).
4. **Sustainable Alternatives & Community Impact (`Impact & Swaps` tab)**:
   - Toggle everyday winter swaps and slide community participation from 1 family to 500 households to visualize collective airshed and climate benefits, paired with location-tailored AI alternatives and neighborhood playbooks.
5. **Grounded Smog Advisor (`Smog Advisor` tab)**:
   - Ask follow-up questions or launch 1-click community notice drafts (with 1-click Copy to Clipboard for WhatsApp/email distribution) backed by web citations.

---

## 5. Evaluation Focus Areas

- **Code Quality**: Modular TypeScript across shared pure domain logic (`src/shared/`), Express backend services (`server/`), and focused React components (`src/components/`), wrapped with a React `ErrorBoundary` and zero TypeScript lint errors (`npm run lint`).
- **Security**:
  - `GEMINI_API_KEY` stays strictly server-side (`process.env.GEMINI_API_KEY`); never exposed to the browser bundle.
  - Strict Zod input validation on every API endpoint (`server/validation.ts`) with regex city checks, bounded lengths, 64 KB JSON body cap, and clean JSON error handling for malformed payloads.
  - Sliding-window per-IP rate limiting (`server/rateLimit.ts`) for general and AI endpoints.
  - SSRF-safe external calls (hardcoded Open-Meteo HTTPS URLs + `URLSearchParams` + 8-second timeouts).
  - Zero `dangerouslySetInnerHTML` usage; all web grounding URLs are validated via `isSafeHttpUrl` on both server and client to block `javascript:`/`data:` schemes, rendered with `rel="noopener noreferrer"`.
  - Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `x-powered-by` disabled).
- **Efficiency**:
  - Bounded in-memory LRU TTL caches (`server/cache.ts`) for live air quality (10-minute TTL) and profile-hashed AI plans/briefs (15-minute TTL, with explicit refresh bypass).
  - Exponential backoff retry logic for transient upstream 429/503 responses and `AbortController` request cancellation on rapid profile switches.
- **Testing**:
  - Automated **Vitest** suite (`npm test`) covering environmental math & EPA 2024 PM2.5-to-AQI breakpoints (`src/shared/impactCalculator.test.ts`), contextual decision logic (`src/shared/decisionEngine.test.ts`), validation/AI output normalization/caching/rate-limiting (`server/securityAndEfficiency.test.ts`), and live Express HTTP integration & security headers (`server/api.integration.test.ts`).
- **Accessibility (WCAG 2.1 AA)**:
  - Skip-to-main-content link, semantic landmarks (`<header>`, `<nav>`, `<aside>`, `<main>`), explicit `<label>` bindings, `aria-live="polite"` status updates, Escape-key and backdrop dialog dismissal, visible `:focus-visible` outlines, `prefers-reduced-motion` support, tabular numerals, and non-color-only severity signaling (text + icons paired with semantic color).
- **Edge-Case Resilience**:
  - Automatic US EPA 2024 PM2.5-to-AQI fallback if an upstream telemetry feed omits `us_aqi` while returning `pm2_5`.
  - Severity-calibrated GenAI prompts (proactive prevention on clean-air days `AQI ≤ 50`, emergency indoor sealing on severe days `AQI ≥ 200`) plus deterministic post-generation normalization (`normalizeActionPlan`) enforcing unique IDs and realistic engineering bounds.

---

## 6. Assumptions Made

- **Air Quality & Weather Telemetry**: Real-time pollutant concentrations and hourly forecasts rely on Open-Meteo’s global Air Quality and Weather APIs; in regions with sparse ground stations, modeled grid estimates provide directional guidance rather than hyperlocal street-corner readings.
- **Emission & Impact Estimates**: Per-household annual CO₂e, PM2.5, NOₓ, and fuel-savings factors in the Impact Simulator use representative urban winter averages (e.g., 0.192 kg CO₂/km petrol vehicle baseline, 21 kg CO₂/yr mature urban tree absorption, steady-state 0.6 ACH infiltration model) for educational comparison.
- **Persistence & Privacy**: Household profiles and adopted checklists are stored locally in the user’s browser (`localStorage`) with no account sign-up required, avoiding server-side storage of personal household data.
- **Health Disclaimer**: ClearWinter provides environmental and exposure-reduction guidance for informational purposes and does not replace professional medical advice for acute respiratory symptoms.

---

## 7. Running & Verifying Locally

### Prerequisites
- Node.js 20+ (or 22+)
- A Google Gemini API key set in `.env` (copy `.env.example` to `.env` and set `GEMINI_API_KEY`)

### Commands
```bash
# Install dependencies
npm install

# Run the full-stack Express + Vite app on http://localhost:3000
npm run dev

# Run TypeScript type-checking
npm run lint

# Run all unit and HTTP API integration tests
npm test

# Build for production
npm run build
```

### Pre-Submission Checklist
- Repository is **public**, contains a **single branch** (`main`), and stays well under **10 MB** (`.gitignore` excludes `node_modules/`, `dist/`, and `.env`).
- `npm run lint`, `npm test`, and `npm run build` all exit with code `0`.
- Live `/api/health` and `/api/air-quality` endpoints verified on deployment.
