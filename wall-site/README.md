# ORBIS Wall — standalone Vercel site

- Static experience: `public/wall/`
- API: `api/wall.js` and `api/wall/boost.js`
- Backend: the existing Supabase Edge Function `orbis-wall`
- Required project env vars: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`

The existing Orbis app is not changed by this separate project.
