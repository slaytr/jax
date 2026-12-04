<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

/**
 * A number that counts/rolls from its old value to a new one instead of
 * just jumping — Standings' own headline totals, which now hold a stable
 * player reference across a reload (see useGroupData.ts's reconcile) and
 * so only actually re-render when that player's number really changed.
 * Skipped on first mount (nothing to animate from yet) unless `fromZero` asks
 * it to roll up from 0 as it appears, and for anyone with
 * prefers-reduced-motion set — `text` is just set straight to the
 * formatted value either way, so the template never has to branch on it.
 */
const props = withDefaults(
  defineProps<{
    value: number;
    format: (value: number) => string;
    duration?: number;
    /** Roll up from 0 to `value` when first mounted (e.g. a view just switched in). */
    fromZero?: boolean;
  }>(),
  { duration: 700, fromZero: false },
);

const reduceMotion =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

// The raw number the animation is currently at — not just whatever it last
// settled on — so a value that changes again mid-roll continues smoothly
// from there instead of snapping back to the previously committed number.
// With `fromZero` it starts at 0 so the final number never flashes first.
const startValue = props.fromZero && Number.isFinite(props.value) ? 0 : props.value;
const current = ref(startValue);
const text = ref(props.format(startValue));

let frame: number | undefined;

function animateTo(from: number, to: number) {
  if (frame !== undefined) cancelAnimationFrame(frame);

  if (reduceMotion || from === to) {
    current.value = to;
    text.value = props.format(to);
    return;
  }

  const start = performance.now();
  const step = (now: number) => {
    const elapsed = Math.min(1, (now - start) / props.duration);
    const eased = 1 - (1 - elapsed) ** 3;
    const value = from + (to - from) * eased;
    current.value = value;
    text.value = props.format(value);
    frame = elapsed < 1 ? requestAnimationFrame(step) : undefined;
  };
  frame = requestAnimationFrame(step);
}

watch(
  () => props.value,
  (next) => {
    if (!Number.isFinite(next)) return;
    animateTo(current.value, next);
  },
);

onMounted(() => {
  if (props.fromZero && Number.isFinite(props.value)) animateTo(0, props.value);
});

onBeforeUnmount(() => {
  if (frame !== undefined) cancelAnimationFrame(frame);
});
</script>

<template>
  <span class="odometer-value">{{ text }}</span>
</template>
