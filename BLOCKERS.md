# Blockers

- **GitHub Repository:** Connected and pushed (`https://github.com/ganeshkjarhad-design/smartqueue`, branch `main`).
- **Vercel Production:** Deployed (`https://smartqueue-plum.vercel.app`) with `STAFF_PIN` configured.
- **Upstash Redis / Vercel KV (optional):** No Marketplace Redis integration is currently provisioned on the Vercel team, so SmartQueue uses the in-memory store fallback (`globalThis`) and displays a visible `"Demo data may reset"` notice.
  - **One-line fix:** `vercel integration add upstash-redis` (or set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Vercel Environment Variables and redeploy)
