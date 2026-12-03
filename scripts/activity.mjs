/**
 * Each player's single most recent Adventurer's Log event (a level-up, a
 * quest completion, a quest-points milestone) — from the Player Events API
 * (the replacement for the RuneMetrics profile endpoint, offline since
 * 10 Nov 2026). It returns the 20 newest events, newest first; only the
 * first is kept.
 *
 * Distinct from `player.activities` (scripts/hiscores.mjs), which is the
 * *hiscore feed's* activity leaderboard (RuneScore rank, clue scroll
 * counts) — an unrelated, differently-shaped thing that happens to share
 * the word "activity". This module's result lands on `player.latestActivity`
 * instead, singular, to keep the two apart.
 *
 * Same caveat as quests.mjs: an unknown/hidden player gets HTTP 404
 * {"error":"PLAYER_NOT_FOUND"} back. Normal outcome, not a bug.
 */

const ENDPOINT = 'https://secure.runescape.com/m=adventurers-log/api/v1/playerEvents';
const REQUEST_TIMEOUT_MS = 20000;
const USER_AGENT = 'jax-hiscores (github.com/slaytr/jax)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };

/**
 * Player Events reports ISO 8601 ("2025-01-13T18:42:32Z"). The legacy
 * RuneMetrics "02-Sep-2026 10:36" form (no timezone, treated as UTC) is
 * still accepted. Returns null (rather than throwing) for anything that
 * doesn't match, so one unexpected format degrades to "no date" instead of
 * taking the whole fetch down. Exported for testing.
 */
export function parseActivityDate(raw) {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(raw)) {
    const iso = new Date(raw);
    return Number.isNaN(iso.getTime()) ? null : iso.toISOString();
  }

  const match = /^(\d{2})-([A-Za-z]{3})-(\d{4}) (\d{2}):(\d{2})$/.exec(raw ?? '');
  if (!match) return null;
  const [, day, monthName, year, hour, minute] = match;
  const month = MONTHS[monthName];
  if (month === undefined) return null;

  const date = new Date(Date.UTC(Number(year), month, Number(day), Number(hour), Number(minute)));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Picks the first (most recent) entry out of a Player Events payload's
 * `events` list. Exported for testing. */
export function latestActivityFrom(payload) {
  if (payload?.error) return { ok: false, error: `Adventurer's Log: ${payload.error}` };
  if (!Array.isArray(payload?.events)) return { ok: false, error: "Adventurer's Log returned no event list" };
  if (payload.events.length === 0) return { ok: true, text: null, details: null, date: null };

  const [latest] = payload.events;
  return {
    ok: true,
    text: latest?.text ?? null,
    details: latest?.details ?? null,
    date: parseActivityDate(latest?.date),
  };
}

async function fetchOne(name) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${ENDPOINT}/${encodeURIComponent(name)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    });

    const body = await response.text();
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return { ok: false, error: response.ok ? "Adventurer's Log returned malformed JSON" : `HTTP ${response.status}` };
    }
    if (!response.ok && !payload?.error) return { ok: false, error: `HTTP ${response.status}` };
    return latestActivityFrom(payload);
  } catch (cause) {
    const reason = cause?.name === 'AbortError' ? `timed out after ${REQUEST_TIMEOUT_MS}ms` : String(cause?.message ?? cause);
    return { ok: false, error: reason };
  } finally {
    clearTimeout(timer);
  }
}

/** Sequential, like the hiscore and quest fetches — this API may rate-limit
 * bursts too. */
export async function fetchAllLatestActivity(players, log = () => {}) {
  const bySlug = {};

  for (const player of players) {
    const result = await fetchOne(player.name);
    bySlug[player.slug] = result;
    log(player, result);
    await sleep(300);
  }
  return bySlug;
}
