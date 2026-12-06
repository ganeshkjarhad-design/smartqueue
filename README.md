# SmartQueue

**Live Demo:** https://smartqueue-plum.vercel.app

**No more waiting.** SmartQueue is a digital queue and live token tracking web application for hospitals, banks, and college offices. Visitors book a token online without creating an account, watch their personal glowing flower bloom in a 3D night valley as their turn nears, and receive audio + browser notifications when they are 3 tokens away and when called. Staff manage counters from a PIN-protected dashboard, and public lobby TV boards display live flip-digit updates.

---

## Features

- **Interactive 3D Night Valley (`/`)**: Built with original `three.js` GLSL shaders, procedural valley terrain along a closed `CatmullRomCurve3` camera path, additive-blended petal & leaf point sprites, cursor repulsion & glow, speed-reactive vignette, hover/focus particle dispersal, and a pure Web Audio API ambient drone synthesizer.
- **Live Services Directory (`/services`)**: Real-time counts, Now Serving code, and estimated wait time across Hospital OPD, City Bank, and College Office (polled every 3 seconds).
- **Online Token Booking (`/book/[service]`)**: Atomic unique token numbering per service, one active token per browser per service via `localStorage` browser ID, and instant cancellation.
- **Live Token Tracker (`/token/[id]`)**: Flip-style Now Serving digits, SVG progress ring, a dedicated 3D flower that blooms as your position nears the front, Web Audio chimes + optional Browser Notifications (at 3 tokens away and when called), confetti burst when called, and a scannable QR code linking back to the token.
- **Staff Console (`/staff`)**: PIN-protected (`STAFF_PIN` env var) dashboard with Call Next, Complete, Skip, Recall, Pause/Resume queue, Priority Token issuance, live waiting queue list, and daily analytics.
- **Public TV Board (`/display/[service]`)**: High-contrast flip-digit display with Next Up list and optional lobby chime.
- **Accessibility & Performance**: Keyboard navigation, skip link, ARIA live regions for Now Serving announcements, dark/light theme toggle, `prefers-reduced-motion` support, capped pixel ratio, tab-visibility render pause, and CSS-gradient WebGL fallback.

---

## Demo Staff PIN (Demo-Only)

- **PIN**: `2468` (configured via `STAFF_PIN` in `.env.local` / Vercel Environment Variables — change before production use).

---

## Running Locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

### Two-Browser-Tab Demo Walkthrough

1. **Tab 1 (Visitor)**: Visit `/`, scroll to **Live Counters** (or click **Book a token**), pick **Hospital OPD**, enter a name, and click **Confirm & book token**, then open the **Live token page** (`/token/[id]`).
2. **Tab 2 (Staff)**: Visit `/staff`, enter the demo PIN (`2468`), select **Hospital OPD**, and click **Call Next** until the Tab 1 token is 3 away and then called.
3. **Observe**: Tab 1 updates automatically every 3 seconds, the glowing flower blooms larger, a chime/notification triggers at 3 away, and confetti bursts when called. You can also open `/display/hospital-opd` in a third tab to watch the TV board flip in real time.

---

## Testing & CI

SmartQueue includes an offline Vitest unit, API route integration, and React Testing Library suite (`tests/`) plus a GitHub Actions workflow (`.github/workflows/ci.yml`):

```bash
npm test              # Run all 23 unit, integration, and UI component tests
npm run test:coverage # Run tests with v8 coverage thresholds (80%+ lines/statements/functions)
npm run typecheck     # TypeScript strict check
npm run lint          # ESLint check
```

---

## Limitations

- **Ephemeral Demo Storage Fallback**: When `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are not set, SmartQueue uses an in-memory store (`globalThis`), meaning demo queue data resets on server restart or serverless cold starts. A visible `"Demo data may reset"` badge is shown whenever the in-memory store is active.
- **Polling**: Live updates use 3-second HTTP polling rather than WebSockets.
