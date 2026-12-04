import { ref } from 'vue';

import { loadYearHistory } from '@shared/data.js';

/** A year of history, one snapshot per UTC day, loaded on demand.
 *
 * The page's own snapshots (useGroupData) only reach back about a month —
 * enough for Day/Week/Month, not for Year. Anything showing a Year figure
 * (the Gains section's Year period, the Account standings graph's Year
 * window) calls `ensureYearHistory()`, and HomeView feeds the result into
 * computeAllGains so every Year number reads from the same data.
 *
 * Module-singleton, same pattern as useGroupData: fetched once however many
 * components ask, and `refreshYearHistory()` re-pulls it after a data refresh. */
const yearSnapshots = ref<any[] | null>(null);
const status = ref<'idle' | 'loading' | 'error'>('idle');

async function fetchYear() {
  status.value = 'loading';
  try {
    yearSnapshots.value = await loadYearHistory();
    status.value = 'idle';
  } catch (cause) {
    console.error('Could not load a year of history:', cause);
    status.value = 'error';
  }
}

/** Loads the year once; a no-op if it's loaded or already loading. */
function ensureYearHistory() {
  if (yearSnapshots.value === null && status.value !== 'loading') return fetchYear();
  return Promise.resolve();
}

/** Re-pulls only if something has already loaded it. */
function refreshYearHistory() {
  return yearSnapshots.value === null ? Promise.resolve() : fetchYear();
}

/** Forces a fresh attempt — the retry button after an error. */
function retryYearHistory() {
  return fetchYear();
}

export function useYearHistory() {
  return { yearSnapshots, status, ensureYearHistory, refreshYearHistory, retryYearHistory };
}
