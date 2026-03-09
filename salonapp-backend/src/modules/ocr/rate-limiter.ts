/**
 * In-memory rate limiter for Gemini free tier:
 *   - 5 requests per minute (RPM)
 *   - 20 requests per day  (RPD)
 *
 * Automatically waits (delays) if RPM is exceeded.
 * Throws hard error if RPD daily limit is reached.
 */

const RPM_LIMIT = parseInt(process.env.GEMINI_RPM ?? '5', 10);
const RPD_LIMIT = parseInt(process.env.GEMINI_RPD ?? '20', 10);
const MINUTE_MS = 60_000;
const DAY_MS    = 86_400_000;

// Timestamps of recent requests
const requestTimestamps: number[] = [];
let dailyResetAt = Date.now() + DAY_MS;
let dailyCount   = 0;

function pruneOldRequests(now: number): void {
  const cutoff = now - MINUTE_MS;
  while (requestTimestamps.length > 0 && requestTimestamps[0] < cutoff) {
    requestTimestamps.shift();
  }
}

function resetDailyIfNeeded(now: number): void {
  if (now >= dailyResetAt) {
    dailyCount   = 0;
    dailyResetAt = now + DAY_MS;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function acquireRateLimitSlot(): Promise<void> {
  const now = Date.now();

  // Daily limit check
  resetDailyIfNeeded(now);
  if (dailyCount >= RPD_LIMIT) {
    const resetIn = Math.ceil((dailyResetAt - now) / 3_600_000);
    throw new Error(
      `Gemini dzienny limit ${RPD_LIMIT} req/dzień wyczerpany. Reset za ~${resetIn}h.`
    );
  }

  // RPM – wait if needed
  let attempts = 0;
  while (true) {
    pruneOldRequests(Date.now());
    if (requestTimestamps.length < RPM_LIMIT) break;

    // Calculate how long until oldest request expires
    const waitMs = MINUTE_MS - (Date.now() - requestTimestamps[0]) + 100;
    const ts = () => new Date().toISOString();
    console.log(`[${ts()}] Gemini rate limit: czekam ${Math.round(waitMs / 1000)}s (${requestTimestamps.length}/${RPM_LIMIT} RPM)`);
    await sleep(waitMs);

    if (++attempts > 10) throw new Error('Gemini rate limiter: zbyt wiele prób oczekiwania.');
  }

  // Register request
  requestTimestamps.push(Date.now());
  dailyCount++;

  const ts = () => new Date().toISOString();
  console.log(`[${ts()}] Gemini request ${dailyCount}/${RPD_LIMIT} RPD · ${requestTimestamps.length}/${RPM_LIMIT} RPM`);
}

export function getRateLimitStatus(): { rpm_used: number; rpm_limit: number; rpd_used: number; rpd_limit: number } {
  pruneOldRequests(Date.now());
  resetDailyIfNeeded(Date.now());
  return {
    rpm_used:  requestTimestamps.length,
    rpm_limit: RPM_LIMIT,
    rpd_used:  dailyCount,
    rpd_limit: RPD_LIMIT,
  };
}
