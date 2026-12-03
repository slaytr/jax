/**
 * Quest points and completion state, from the Adventurer's Log Player Data API
 * (the replacement for the RuneMetrics quests endpoint, offline since 10 Nov 2026).
 *
 * The hiscore feed does not expose quests at all — its activities list carries
 * RuneScore and clue counts, but nothing about quests. Player Data does, as an
 * object keyed by numeric quest id, with a `status` of COMPLETED, STARTED, or
 * NOT_STARTED per quest. The point total is the top-level `qp` (the game's own
 * figure, which handles special cases a per-quest sum misses), falling back to
 * summing completed entries; the completed and started titles are kept as-is
 * for display — this is a current snapshot only, not tracked over time.
 *
 * An unknown/hidden player returns HTTP 404 {"error":"PLAYER_NOT_FOUND"}. That
 * is a normal outcome, not a bug, and is reported as such.
 */

const ENDPOINT = 'https://secure.runescape.com/m=adventurers-log/api/v1/playerData';
const REQUEST_TIMEOUT_MS = 20000;
const USER_AGENT = 'jax-hiscores (github.com/slaytr/jax)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Reads the Player Data quest map (keyed by quest id) into completed/started titles and points. Exported for testing. */
export function questPointsFrom(payload) {
  if (payload?.error) return { ok: false, error: `Adventurer's Log: ${payload.error}` };
  const map = payload?.quests;
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    return { ok: false, error: "Adventurer's Log returned no quest list" };
  }

  const quests = Object.values(map);
  const completed = quests.filter((quest) => quest?.status === 'COMPLETED');
  const started = quests.filter((quest) => quest?.status === 'STARTED');
  const summed = completed.reduce((sum, quest) => sum + (Number(quest.qp) || 0), 0);
  const points = Number.isFinite(payload.qp) ? payload.qp : summed;

  return {
    ok: true,
    questPoints: points,
    questsComplete: completed.length,
    questsTotal: quests.length,
    completedQuests: completed.map((quest) => quest.title),
    startedQuests: started.map((quest) => quest.title),
  };
}

async function fetchOne(name) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${ENDPOINT}/${encodeURIComponent(name)}?includeQuests=true`, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    });

    // Errors come back as a non-2xx status *with* a JSON {"error": CODE} body,
    // so parse first and only fall back to the bare status when there's no code.
    const body = await response.text();
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return { ok: false, error: response.ok ? "Adventurer's Log returned malformed JSON" : `HTTP ${response.status}` };
    }
    if (!response.ok && !payload?.error) return { ok: false, error: `HTTP ${response.status}` };
    return questPointsFrom(payload);
  } catch (cause) {
    const reason = cause?.name === 'AbortError' ? `timed out after ${REQUEST_TIMEOUT_MS}ms` : String(cause?.message ?? cause);
    return { ok: false, error: reason };
  } finally {
    clearTimeout(timer);
  }
}

/** Sequential, like the hiscore fetch — this API may rate-limit bursts too. */
export async function fetchAllQuestPoints(players, log = () => {}) {
  const byslug = {};

  for (const player of players) {
    const result = await fetchOne(player.name);
    byslug[player.slug] = result;
    log(player, result);
    await sleep(300);
  }
  return byslug;
}
