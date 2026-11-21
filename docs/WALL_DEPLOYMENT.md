# ORBIS anonymous wall — deployment and verification

## Public site

- Live URL: https://orbis-wall.vercel.app/wall/
- Vercel project: `orbis-wall`
- Production branch: `main`
- Project root: `wall-site/`
- Production alias: `orbis-wall.vercel.app`

The production site is already deployed and publicly accessible. Its SSO and password protection are disabled. The project is a separate Vercel project; the existing `orbis` Next.js project and its preview branch were not modified.

## What is configured

- Supabase project: existing Orbis project.
- Database migration: `orbis_anonymous_wall` is applied and recorded.
- Edge Function: `orbis-wall`, ACTIVE, version 2; verifies its publishable API key itself.
- Database: `orbis_wall_thoughts`, `orbis_wall_rate_limits`, `orbis_wall_boosts` with RLS and restricted service-role access.
- Vercel static UI: `wall-site/public/wall/`.
- Vercel API routes: `wall-site/api/wall.js` and `wall-site/api/wall/boost.js`.
- Vercel serverless proxy environment: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` set for production, preview and development.
- Main social pages, profiles, posts and `nextjs-v2` are not replaced.

## Live verification

- `/wall/` returned HTTP 200.
- `/api/wall` returned HTTP 200 with a valid posts/words snapshot.
- A too-short POST was rejected with HTTP 400 by the Edge Function validation.
- A valid smoke-test post was created with HTTP 201.
- A smoke-test boost was accepted with HTTP 200 and incremented the counter to 1.
- The smoke-test post was then deleted; the wall posts table returned to 0 rows.
- GitHub static checks passed: 12/12.

## Optional Cloudflare deployment

The repository also retains the Worker implementation at `src/index.js` and `src/wall-proxy.js`. It is optional; the Vercel site above does not depend on it. The GitHub Actions Cloudflare workflow will deploy only when repository secrets `CF_API_TOKEN` and `CF_ACCOUNT_ID` are configured. Keep the Cloudflare token in GitHub Secrets only, never in source code or chat.

## Optional AI moderation

Without an LLM secret, the Edge Function uses local link, contact, advertising, profanity, adult-content and political-content filters. For additional AI review, add `OPENAI_API_KEY` to the Supabase Edge Function secrets for `orbis-wall`; `OPENAI_MODEL` can optionally be set to `gpt-4o-mini`. Never put an API key in browser code or `wrangler.toml`.

Automated moderation is not perfect and is not a 100% guarantee.

## Scale limits

The wall uses a bounded initial snapshot, short caches, browser-side drag/zoom/filtering and batched boosts. No 10k/100k concurrency benchmark has been run, so no such capacity claim is made.
