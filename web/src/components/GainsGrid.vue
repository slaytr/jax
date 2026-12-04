<script setup lang="ts">
import { computed } from 'vue';

import { formatCompact, formatNumber } from '@shared/format.js';
import { iconFor, QUEST_POINTS_ICON } from '@shared/config.js';
import { questGainTooltip, skillGainTooltip } from '@/lib/gainsTooltips';
import { vTooltip } from '@/lib/tooltipDirective';
import OdometerValue from '@/components/OdometerValue.vue';

const props = defineProps<{
  levels: { rows: any[] };
  xp: { rows: any[] };
  quests: { rows: any[] };
  // The slug currently leading each band, if they're also beating their
  // own total from the equivalent previous period — see hotSlugFor
  // (lib/gains.ts) for what "hot" means. Optional/nullable so a caller
  // that doesn't compute this (this component's own tests included) just
  // gets no ribbon rather than a required-prop error.
  hotLevelsSlug?: string | null;
  hotXpSlug?: string | null;
  hotQuestsSlug?: string | null;
  selectedPlayer: string | null;
  // Which band's own metric the split view's chart is currently showing
  // (GainsSplitView.vue) — tints that one band so it's clear which row is
  // driving the chart. Left undefined by the plain grid view, where no
  // band is ever "active" in this sense.
  activeMetric?: 'levels' | 'xp' | 'quests' | null;
}>();

const emit = defineEmits<{ select: [slug: string, metric: 'levels' | 'xp' | 'quests'] }>();

const ORDINAL_SUFFIX = new Intl.PluralRules('en', { type: 'ordinal' });
const ORDINAL_SUFFIXES: Record<string, string> = { one: 'st', two: 'nd', few: 'rd', other: 'th' };
const ordinal = (n: number) => `${n}${ORDINAL_SUFFIXES[ORDINAL_SUFFIX.select(n)]}`;

/** Every row, ranked — a zero-gain row (`value <= 0`) still occupies its
 * column as a bare reserved slot (see the template's `v-else`) rather than
 * being omitted, so the grid's column count never reflows. */
const withPlace = (rows: any[], key: string) => rows.map((row, index) => ({ row, place: index + 1, value: row[key] }));

const levelRows = computed(() => withPlace(props.levels.rows, 'total'));
const xpRows = computed(() => withPlace(props.xp.rows, 'total'));
const questRows = computed(() => withPlace(props.quests.rows, 'gained'));
</script>

<template>
  <div class="lb-stack gains-grid">
    <div class="lb-band" :class="{ 'is-active-metric': activeMetric === 'levels' }">
      <div class="lb-band-head">
        <button v-if="activeMetric !== undefined" type="button" class="lb-band-label lb-band-label-button" @click="emit('select', '', 'levels')">Levels</button>
        <p v-else class="lb-band-label">Levels</p>
      </div>
      <div class="lb-row">
        <template v-for="{ row, place, value } in levelRows" :key="row.player.slug">
          <button
            v-if="value > 0"
            type="button"
            class="lb-entry"
            :class="{ 'is-selected': row.player.slug === selectedPlayer }"
            :style="{ '--accent': row.player.colour }"
            v-tooltip="skillGainTooltip(row, 'Levels gained')"
            @click="emit('select', row.player.slug, 'levels')"
          >
            <span v-if="row.player.slug === hotLevelsSlug" class="lb-ribbon">Hot</span>
            <span class="visually-hidden">{{ ordinal(place) }} place —</span>
            <span class="lb-name">
              <span class="swatch" :style="{ '--swatch': row.player.colour }" aria-hidden="true" />
              <span>{{ row.player.name }}</span>
            </span>
            <span class="lb-value">
              <span>+<OdometerValue :value="row.total" :format="formatNumber" /></span>
              <span v-if="row.bySkill[0]" class="lb-sub skill-gain">
                <img :src="iconFor(row.bySkill[0].skill)" alt="" width="14" height="14" decoding="async" />
                <span class="visually-hidden">{{ row.bySkill[0].skill.name }} </span>
                <span>+{{ formatCompact(row.bySkill[0].gained) }}</span>
              </span>
            </span>
          </button>
          <div v-else class="lb-entry lb-entry-empty" aria-hidden="true" />
        </template>
      </div>
    </div>

    <div class="lb-band" :class="{ 'is-active-metric': activeMetric === 'xp' }">
      <div class="lb-band-head">
        <button v-if="activeMetric !== undefined" type="button" class="lb-band-label lb-band-label-button" @click="emit('select', '', 'xp')">XP</button>
        <p v-else class="lb-band-label">XP</p>
      </div>
      <div class="lb-row">
        <template v-for="{ row, place, value } in xpRows" :key="row.player.slug">
          <button
            v-if="value > 0"
            type="button"
            class="lb-entry"
            :class="{ 'is-selected': row.player.slug === selectedPlayer }"
            :style="{ '--accent': row.player.colour }"
            v-tooltip="skillGainTooltip(row, 'XP gained')"
            @click="emit('select', row.player.slug, 'xp')"
          >
            <span v-if="row.player.slug === hotXpSlug" class="lb-ribbon">Hot</span>
            <span class="visually-hidden">{{ ordinal(place) }} place —</span>
            <span class="lb-name">
              <span class="swatch" :style="{ '--swatch': row.player.colour }" aria-hidden="true" />
              <span>{{ row.player.name }}</span>
            </span>
            <span class="lb-value">
              <span>+<OdometerValue :value="row.total" :format="formatCompact" /></span>
              <span v-if="row.bySkill[0]" class="lb-sub skill-gain">
                <img :src="iconFor(row.bySkill[0].skill)" alt="" width="14" height="14" decoding="async" />
                <span class="visually-hidden">{{ row.bySkill[0].skill.name }} </span>
                <span>+{{ formatCompact(row.bySkill[0].gained) }}</span>
              </span>
            </span>
          </button>
          <div v-else class="lb-entry lb-entry-empty" aria-hidden="true" />
        </template>
      </div>
    </div>

    <div class="lb-band" :class="{ 'is-active-metric': activeMetric === 'quests' }">
      <div class="lb-band-head">
        <button v-if="activeMetric !== undefined" type="button" class="lb-band-label lb-band-label-button" @click="emit('select', '', 'quests')">Quest points</button>
        <p v-else class="lb-band-label">Quest points</p>
      </div>
      <div class="lb-row">
        <template v-for="{ row, place, value } in questRows" :key="row.player.slug">
          <button
            v-if="value > 0"
            type="button"
            class="lb-entry"
            :class="{ 'is-selected': row.player.slug === selectedPlayer }"
            :style="{ '--accent': row.player.colour }"
            v-tooltip="questGainTooltip(row)"
            @click="emit('select', row.player.slug, 'quests')"
          >
            <span v-if="row.player.slug === hotQuestsSlug" class="lb-ribbon">Hot</span>
            <span class="visually-hidden">{{ ordinal(place) }} place —</span>
            <span class="lb-name">
              <span class="swatch" :style="{ '--swatch': row.player.colour }" aria-hidden="true" />
              <span>{{ row.player.name }}</span>
            </span>
            <span class="lb-value">
              <span>+<OdometerValue :value="row.gained" :format="formatNumber" /></span>
              <span class="lb-value-icon">
                <img :src="QUEST_POINTS_ICON" alt="" width="15" height="15" decoding="async" />
                <span class="visually-hidden">quest points</span>
              </span>
            </span>
          </button>
          <div v-else class="lb-entry lb-entry-empty" aria-hidden="true" />
        </template>
      </div>
    </div>
  </div>
</template>
