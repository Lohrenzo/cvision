import { NextResponse } from "next/server"
import { prisma } from "@/prisma"

/*
 * Rate limiting, stored in Postgres (the rate_limits table).
 *
 * Fixed windows: "20 per day" resets at midnight UTC, "5 per 15 minutes" at :00, :15, :30
 * and :45. Each check is one atomic INSERT ... ON CONFLICT DO UPDATE, so simultaneous
 * requests can't slip past the limit together.
 *
 * Two ways to use it:
 * - consume(): counts every request (AI calls, uploads). Call before the expensive work;
 *   call refund() if the work fails, so an outage doesn't use up people's allowance.
 * - checkFailures() / recordFailure() / clearFailures(): counts only failed attempts
 *   (password checks), so people who type their password correctly never notice it.
 */

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

type Window = { max: number; ms: number }
type Rule = { windows: Window[]; action: string }

/** Every limit in one place. `action` finishes the sentence "You've ... ". */
export const RATE_LIMITS = {
  // Each rewrite makes up to 6 AI calls
  rewrite: { windows: [{ max: 5, ms: HOUR }, { max: 20, ms: DAY }], action: "rewritten your CV" },
  analyze: { windows: [{ max: 10, ms: HOUR }, { max: 40, ms: DAY }], action: "analysed CVs" },
  coverLetter: { windows: [{ max: 10, ms: HOUR }, { max: 30, ms: DAY }], action: "written cover letters" },
  transcribe: { windows: [{ max: 30, ms: HOUR }, { max: 100, ms: DAY }], action: "recorded voice notes" },
  // No AI, but rendering takes CPU; the preview re-renders on every template change
  export: { windows: [{ max: 120, ms: HOUR }], action: "created files" },
  parseFile: { windows: [{ max: 30, ms: HOUR }], action: "uploaded files" },
  // Failed attempts only
  signInEmail: { windows: [{ max: 5, ms: 15 * MINUTE }], action: "tried to sign in to this account" },
  signInIp: { windows: [{ max: 20, ms: 15 * MINUTE }], action: "tried to sign in" },
  passwordCheck: { windows: [{ max: 5, ms: 15 * MINUTE }], action: "entered an incorrect password" },
  // Every attempt
  signUpIp: { windows: [{ max: 5, ms: HOUR }], action: "created accounts" },
} satisfies Record<string, Rule>

export type RateLimitName = keyof typeof RATE_LIMITS

export type RateLimitResult =
  | { ok: true; refund: () => Promise<void> }
  | { ok: false; retryAfter: number; message: string }

const windowStart = (ms: number, now: number) => new Date(Math.floor(now / ms) * ms)
const keyFor = (name: RateLimitName, id: string, w: Window) => `${name}:${w.ms}:${id}`

/** Adds `by` to a counter and returns the new count (one atomic statement) */
async function bump(key: string, start: Date, ms: number, by: number) {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limits (key, window_start, count, expires_at)
    VALUES (${key}, ${start}, ${Math.max(by, 0)}, ${new Date(start.getTime() + ms)})
    ON CONFLICT (key, window_start)
    DO UPDATE SET count = GREATEST(rate_limits.count + ${by}, 0)
    RETURNING count`
  return Number(rows[0]?.count ?? 0)
}

async function current(key: string, start: Date) {
  const row = await prisma.rateLimit.findUnique({ where: { key_windowStart: { key, windowStart: start } }, select: { count: true } })
  return row?.count ?? 0
}

/** "in 12 minutes", "at midnight UTC", "in about 3 hours" */
function whenItResets(seconds: number, windowMs: number) {
  if (windowMs === DAY) return "at midnight UTC"
  const minutes = Math.ceil(seconds / 60)
  if (minutes < 2) return "in a minute"
  if (minutes < 60) return `in ${minutes} minutes`
  return `in about ${Math.round(minutes / 60)} hour${minutes >= 90 ? "s" : ""}`
}

function blocked(rule: Rule, w: Window, now: number): RateLimitResult {
  const retryAfter = Math.max(1, Math.ceil((windowStart(w.ms, now).getTime() + w.ms - now) / 1000))
  const period = w.ms === DAY ? "today" : w.ms === HOUR ? "in the last hour" : "recently"
  return {
    ok: false,
    retryAfter,
    message: `You've ${rule.action} ${w.max} times ${period}, which is the limit. Please try again ${whenItResets(retryAfter, w.ms)}.`,
  }
}

/** Deletes expired counters now and then (about 1 call in 100), so the table stays small */
async function maybeCleanUp() {
  if (Math.random() < 0.01) {
    await prisma.rateLimit.deleteMany({ where: { expiresAt: { lt: new Date() } } }).catch(() => {})
  }
}

/**
 * Counts one request for `id` (usually the user id). If any window is over its limit,
 * the request is refused and not counted.
 *
 * If the database can't be reached, the request is allowed: the app needs the database
 * for sign-in anyway, and a brief error shouldn't lock everyone out.
 */
export async function consume(name: RateLimitName, id: string): Promise<RateLimitResult> {
  const rule: Rule = RATE_LIMITS[name]
  const now = Date.now()
  const slots = rule.windows.map((w) => ({ w, key: keyFor(name, id, w), start: windowStart(w.ms, now) }))

  try {
    const counts = await Promise.all(slots.map(({ key, start, w }) => bump(key, start, w.ms, 1)))
    const over = slots.find((_, i) => counts[i] > slots[i].w.max)
    const refund = async () => {
      await Promise.all(slots.map(({ key, start, w }) => bump(key, start, w.ms, -1))).catch(() => {})
    }
    if (over) {
      // A refused request doesn't use up the other windows (e.g. the daily allowance)
      await refund()
      return blocked(rule, over.w, now)
    }
    await maybeCleanUp()
    return { ok: true, refund }
  } catch (error) {
    console.error(`Rate limit check failed (${name}):`, error)
    return { ok: true, refund: async () => {} }
  }
}

/** For failure-only limits: is `id` already locked out? Doesn't count anything. */
export async function checkFailures(name: RateLimitName, id: string): Promise<RateLimitResult> {
  const rule: Rule = RATE_LIMITS[name]
  const now = Date.now()
  try {
    for (const w of rule.windows) {
      if ((await current(keyFor(name, id, w), windowStart(w.ms, now))) >= w.max) return blocked(rule, w, now)
    }
  } catch (error) {
    console.error(`Rate limit check failed (${name}):`, error)
  }
  return { ok: true, refund: async () => {} }
}

/** Counts one failed attempt (e.g. a wrong password) */
export async function recordFailure(name: RateLimitName, id: string) {
  const now = Date.now()
  await Promise.all(
    RATE_LIMITS[name].windows.map((w: Window) => bump(keyFor(name, id, w), windowStart(w.ms, now), w.ms, 1))
  ).catch((error) => console.error(`Rate limit update failed (${name}):`, error))
  await maybeCleanUp()
}

/** Clears failed attempts after a success (e.g. the right password) */
export async function clearFailures(name: RateLimitName, id: string) {
  await prisma.rateLimit
    .deleteMany({ where: { key: { in: RATE_LIMITS[name].windows.map((w: Window) => keyFor(name, id, w)) } } })
    .catch(() => {})
}

/** The 429 response for a refused request */
export function tooManyRequests(result: Extract<RateLimitResult, { ok: false }>) {
  return NextResponse.json(
    { error: result.message },
    { status: 429, headers: { "Retry-After": String(result.retryAfter) } },
  )
}

/**
 * The visitor's IP address. On Vercel, x-real-ip is set by the platform and can't be
 * spoofed; x-forwarded-for's first entry is the fallback for other hosts.
 */
export function clientIp(headers: Headers) {
  return headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
}
