import "server-only";
import { createHash } from "node:crypto";

// Protects the Adaption credits and keeps the demo fast:
//  - per-IP rate limits and a global daily cap on AI calls
//  - a cache for model answers and grades (same input → instant, identical result)
// Uses Upstash Redis when its env vars are set (shared by all serverless instances),
// otherwise falls back to memory (per instance: best effort, fine for local dev).

const URL_ = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const DAILY_CAP = Number(process.env.DAILY_AI_CALL_CAP ?? 1500);

type Cmd = (string | number)[];

async function redis(cmds: Cmd[]): Promise<unknown[] | null> {
  if (!URL_ || !TOKEN) return null;
  try {
    const res = await fetch(`${URL_}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(cmds),
      signal: AbortSignal.timeout(2000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return ((await res.json()) as { result: unknown }[]).map((r) => r.result);
  } catch {
    return null; // never let the cache/limiter take the app down
  }
}

// ---------- in-memory fallback ----------
const MAX_MEM = 500;
const mem = new Map<string, { v: string; exp: number }>();
function memGet(k: string) {
  const e = mem.get(k);
  if (!e) return null;
  if (e.exp < Date.now()) { mem.delete(k); return null; }
  return e.v;
}
function memSet(k: string, v: string, ttlSec: number) {
  if (mem.size >= MAX_MEM) mem.delete(mem.keys().next().value!);
  mem.set(k, { v, exp: Date.now() + ttlSec * 1000 });
}
function memIncr(k: string, ttlSec: number) {
  const n = Number(memGet(k) ?? 0) + 1;
  const exp = mem.get(k)?.exp ?? Date.now() + ttlSec * 1000;
  mem.set(k, { v: String(n), exp });
  return n;
}

async function incr(k: string, ttlSec: number): Promise<number> {
  const r = await redis([["SET", k, 0, "EX", ttlSec, "NX"], ["INCR", k]]);
  return r ? Number(r[1]) : memIncr(k, ttlSec);
}

// ---------- rate limiting ----------
export const LIMITS = {
  "generate-paper": 15,
  answer: 60,
  grade: 150,
  "extract-paper": 40,
  "build-subject": 8,
} as const;

function clientIp(req: Request) {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}

/** Returns a 429 response when the caller is over the hourly limit or the app is over its daily cap; otherwise null. */
export async function limit(req: Request, route: keyof typeof LIMITS): Promise<Response | null> {
  const hour = Math.floor(Date.now() / 3_600_000);
  const day = new Date().toISOString().slice(0, 10);
  const [mine, all] = await Promise.all([
    incr(`rl:${route}:${clientIp(req)}:${hour}`, 3600),
    incr(`cap:${day}`, 86_400),
  ]);
  if (mine > LIMITS[route]) {
    return Response.json({ error: "You're going a bit fast. Please wait a few minutes and try again." }, { status: 429 });
  }
  if (all > DAILY_CAP) {
    return Response.json({ error: "ExamRadar has hit today's AI usage limit. Please try again tomorrow." }, { status: 429 });
  }
  return null;
}

// ---------- cache ----------
export const cacheKey = (ns: string, ...parts: unknown[]) =>
  `c:${ns}:${createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32)}`;

export async function cacheGet<T>(k: string): Promise<T | null> {
  const r = await redis([["GET", k]]);
  const raw = r ? (r[0] as string | null) : memGet(k);
  if (!raw) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}

export async function cacheSet(k: string, value: unknown, ttlSec = 7 * 86_400) {
  const raw = JSON.stringify(value);
  const r = await redis([["SET", k, raw, "EX", ttlSec]]);
  if (!r) memSet(k, raw, ttlSec);
}
