# Blockers

The local build, typecheck, lint, and full end-to-end app verification passed, and the Git repository is initialized and committed on `main`. The following external CLI steps were skipped because the required CLIs/logins are not present on this machine:

1. **GitHub CLI (`gh`) missing / not logged in** — Could not create the public `smartqueue` GitHub repository or push `main`.
   - **One-line fix:** `winget install GitHub.cli && gh auth login && gh repo create smartqueue --public --source=. --remote=origin --push`

2. **Vercel CLI (`vercel`) missing / not logged in** — Could not deploy to Vercel production or set `STAFF_PIN` remotely.
   - **One-line fix:** `npm i -g vercel && vercel login && vercel --prod --yes` (then add `STAFF_PIN=2468` in Vercel Project Environment Variables and redeploy)

3. **Upstash Redis / Vercel KV not provisioned** — Without a logged-in Vercel CLI, the Redis integration could not be provisioned automatically. SmartQueue currently falls back to the in-memory store (`globalThis`) and displays a visible `"Demo data may reset"` notice.
   - **One-line fix:** `vercel integration add upstash-redis` (or set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Vercel Environment Variables)
