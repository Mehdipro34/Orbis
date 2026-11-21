"use strict";
const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "";
function getClientIp(req) {
  const raw = req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || "unknown";
  return String(Array.isArray(raw) ? raw[0] : raw).split(",")[0].trim().slice(0, 80) || "unknown";
}
function sendJson(res, status, body, cacheControl) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cacheControl || "no-store");
  return res.status(status).json(body);
}
async function proxyWall(req, res, action) {
  const allowed = action === "boost" ? ["POST"] : ["GET", "POST"];
  if (!allowed.includes(req.method || "")) {
    res.setHeader("Allow", allowed.join(", "));
    return sendJson(res, 405, { ok: false, message: "Method not allowed." });
  }
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    return sendJson(res, 503, { ok: false, message: "Сервер стены пока не настроен." });
  }
  const endpoint = SUPABASE_URL.replace(/\/+$/, "") + "/functions/v1/orbis-wall" + (action === "boost" ? "/boost" : "");
  const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, accept: "application/json" };
  let body;
  if (req.method === "POST") {
    headers["content-type"] = "application/json";
    headers["x-client-id"] = String(req.headers["x-client-id"] || "").slice(0, 80);
    headers["x-forwarded-for"] = getClientIp(req);
    const requestBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
    if (requestBody.length > 12000) return sendJson(res, 413, { ok: false, message: "Слишком большой запрос." });
    body = requestBody;
  }
  let upstream;
  try {
    upstream = await fetch(endpoint, { method: req.method, headers, body, signal: AbortSignal.timeout(10000) });
  } catch {
    return sendJson(res, 503, { ok: false, message: "Стена временно недоступна. Попробуй позже." });
  }
  let payload;
  try { payload = await upstream.json(); }
  catch { payload = { ok: false, message: "Сервис стены вернул некорректный ответ." }; }
  const cache = req.method === "GET" ? "public, max-age=0, s-maxage=10, stale-while-revalidate=30" : "no-store";
  return sendJson(res, upstream.status, payload, cache);
}
module.exports = { proxyWall };
