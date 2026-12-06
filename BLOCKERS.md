# Blockers

Vercel production deployment succeeded at `https://smartqueue-plum.vercel.app` (with `STAFF_PIN` configured on Vercel). The following remaining steps were skipped because the required CLI logins or Marketplace billing authorizations are not available automatically:

1. **GitHub CLI (`gh`) missing / not logged in** — Could not create the public `smartqueue` GitHub repository or push `main`.
   - **One-line fix:** `winget install GitHub.cli && gh auth login && gh repo create smartqueue --public --source=. --remote=origin --push`

2. **Upstash Redis / Vercel KV not provisioned** — No Marketplace Redis integration is installed on the Vercel team, so SmartQueue currently falls back to the in-memory store (`globalThis`) and displays a visible `"Demo data may reset"` notice.
   - **One-line fix:** `vercel integration add upstash-redis` (or set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Vercel Environment Variables and redeploy)
