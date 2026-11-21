# ORBIS Wall — standalone Vercel production site

Public URL: https://orbis-wall.vercel.app/wall/

This folder is deployed as a separate production Vercel project.

- Static experience: `public/wall/`
- API: `api/wall.js` and `api/wall/boost.js`
- Shared API proxy: `lib/wall-proxy.js`
- Backend: the existing Supabase Edge Function `orbis-wall`
- Required project environment variables: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`
- Production branch: `main`

The existing Orbis social application and its Vercel project are not changed by this standalone site.
