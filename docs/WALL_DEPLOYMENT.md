# ORBIS anonymous wall — deployment handoff

The wall has been added additively to the existing main branch.

## What is already configured

- Supabase project: existing Orbis project.
- Database migration: orbis_anonymous_wall is applied and recorded.
- Edge Function: orbis-wall, ACTIVE, version 2; the function validates the publishable API key itself.
- Cloudflare Worker source: src/index.js proxies /api/wall and /api/wall/boost to the Edge Function.
- Static client: public/wall/; route will be /wall/ after the Worker deployment.
- Existing social pages, profiles, posts, and the nextjs-v2 branch were not replaced.

## Finish Cloudflare deployment

The GitHub Actions workflow is already present at .github/workflows/deploy-cloudflare.yml. Its latest run passed static checks but skipped wrangler deploy because the required repository secrets were empty.

1. In Cloudflare, create an API token scoped to the ORBIS account with permission to deploy Workers.
2. In GitHub, open Mehdipro34/Orbis → Settings → Secrets and variables → Actions.
3. Add repository secret CF_API_TOKEN with that token.
4. Add repository secret CF_ACCOUNT_ID with the Cloudflare account ID.
5. Open Actions → Deploy ORBIS to Cloudflare Workers → Run workflow and run it on main.
6. Confirm the job ends successfully, then open https://<your-workers-domain>/wall/.

Never put the Cloudflare token in source code, an issue, or a chat message. The token must remain a GitHub Actions secret.

## Optional AI moderation

Without an LLM secret, the Edge Function uses its local link, phone, advertising, profanity, adult-content and political-content filters. For the additional AI review, add OPENAI_API_KEY to the Supabase Edge Function secrets for orbis-wall; OPENAI_MODEL can optionally be set to gpt-4o-mini. Do not add an API key to browser code or wrangler.toml.

Automated moderation is not perfect and is not represented as a 100% guarantee.

## Validation and scale

- GitHub Actions static checks: 12/12 passed for commit 3905ea9.
- Supabase schema, RLS and least-privilege checks were queried after migration.
- Cloudflare deployment has not yet completed because the two Cloudflare secrets are not configured.
- The public wall loads one initial snapshot; filtering and pan/zoom stay in the browser, and boosts are batched every 8 seconds.
- No 10k/100k concurrency benchmark has been run. Do not treat architecture or caching alone as proof of a capacity figure.