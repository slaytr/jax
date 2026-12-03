<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';

import type { GainsPeriod } from '@/lib/gains';

/**
 * Day/Week/Month/Year — the active tab's highlight is a separate sliding block
 * rather than a background painted on each button, so switching periods
 * animates as a slide instead of an instant recolour. Ported from the old
 * leaderboards.js's periodToggle, including its two-rAF trick: the browser
 * needs to actually paint the "from" position before changing the
 * transform again will transition rather than collapse into one style
 * recalculation.
 */
const period = defineModel<GainsPeriod>({ required: true });

const LABELS: Record<GainsPeriod, string> = { day: 'Day', week: 'Week', month: 'Month', year: 'Year' };

/** Which tabs to offer, in order — all four by default; Account standings'
 * graph passes just month/year. The sliding indicator's width comes from
 * the matching .tabs-2up/.tabs-4up class. */
const props = withDefaults(defineProps<{ periods?: GainsPeriod[]; label?: string }>(), {
  periods: () => ['day', 'week', 'month', 'year'],
  label: 'Gains period',
});

const PERIODS = computed<Array<[GainsPeriod, string]>>(() => props.periods.map((value) => [value, LABELS[value]]));
const periodIndex = (value: GainsPeriod) => PERIODS.value.findIndex(([v]) => v === value);

const indicatorIndex = ref(periodIndex(period.value));

watch(period, async (value, previous) => {
  if (previous == null) return;
  // Two rAFs: the first lets the browser commit whatever's already
  // rendered, the second's write is what actually gets to transition.
  await nextTick();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      indicatorIndex.value = periodIndex(value);
    });
  });
});
</script>

<template>
  <div class="tabs" :class="periods.length === 2 ? 'tabs-2up' : 'tabs-4up'" role="tablist" :aria-label="label">
    <span class="tabs-indicator" aria-hidden="true" :style="{ transform: `translateX(${indicatorIndex * 100}%)` }" />
    <button
      v-for="[value, label] in PERIODS"
      :key="value"
      type="button"
      class="tab"
      :class="{ 'is-active': period === value }"
      role="tab"
      :aria-selected="period === value"
      @click="period = value"
    >
      {{ label }}
    </button>
  </div>
</template>
