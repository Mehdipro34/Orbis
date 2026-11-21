
const WALL_JSON = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

function wallJson(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: WALL_JSON });
}

export async function handleWallProxy(request, env, url, ctx) {
  const isBoost = url.pathname === "/api/wall/boost";
  if (isBoost && request.method !== "POST") return wallJson({ ok: false, message: "Method not allowed." }, 405);
  if (!isBoost && !["GET", "POST"].includes(request.method)) return wallJson({ ok: false, message: "Method not allowed." }, 405);
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
    return wallJson({ ok: false, message: "Стена временно не настроена." }, 503);
  }

  const cacheKey = new Request(new URL("/api/wall", url.origin).toString(), { method: "GET" });
  const cache = caches.default;
  if (request.method === "GET") {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set("X-ORBIS-Wall-Cache", "HIT");
      return new Response(cached.body, { status: cached.status, headers });
    }
  }

  const upstreamUrl = env.SUPABASE_URL.replace(/\/$/, "") +
    "/functions/v1/orbis-wall" + (isBoost ? "/boost" : "");
  const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
  const headers = new Headers({
    apikey: env.SUPABASE_PUBLISHABLE_KEY,
    accept: "application/json"
  });
  if (request.method === "POST") {
    headers.set("content-type", "application/json");
    headers.set("x-client-id", request.headers.get("x-client-id") || "");
    headers.set("cf-connecting-ip", clientIp);
    headers.set("x-forwarded-for", clientIp);
  }

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      body: request.method === "POST" ? await request.text() : undefined,
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    return wallJson({ ok: false, message: "Стена пока не отвечает. Попробуй ещё раз." }, 503);
  }

  const outHeaders = new Headers(upstream.headers);
  outHeaders.set("content-type", "application/json; charset=utf-8");
  outHeaders.set("cache-control", request.method === "GET"
    ? "public, max-age=0, s-maxage=10, stale-while-revalidate=30"
    : "no-store");
  outHeaders.set("X-ORBIS-Wall-Cache", "MISS");
  const response = new Response(upstream.body, { status: upstream.status, headers: outHeaders });

  if (request.method === "GET" && upstream.ok && ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
  }
  if (request.method === "POST" && upstream.ok) {
    try { await cache.delete(cacheKey); } catch {}
  }
  return response;
}
