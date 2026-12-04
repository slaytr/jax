import { el } from '@shared/dom.js';
import { formatCompact, formatNumber } from '@shared/format.js';
import { iconFor } from '@shared/config.js';
import { tooltipContent } from '@/lib/tooltipDirective';

/** A skill's icon plus its gain — used both inline (top skill under the
 * headline value) and in the tooltip's per-skill breakdown grid. */
function skillGainNode(entry: { skill: any; gained: number }, className = 'skill-gain') {
  return el('span', { class: className }, [
    el('img', { src: iconFor(entry.skill), alt: '', width: 14, height: 14, decoding: 'async' }),
    el('span', { class: 'visually-hidden', text: `${entry.skill.name} ` }),
    el('span', { text: `+${formatCompact(entry.gained)}` }),
  ]);
}

function skillBreakdownExtra(bySkill: Array<{ skill: any; gained: number }>) {
  if (bySkill.length === 0) return null;
  return el('div', { class: 'tooltip-skills' }, [
    el('p', { class: 'tooltip-skills-label', text: 'Skills trained' }),
    el('div', { class: 'tooltip-skills-grid' }, bySkill.map((entry) => skillGainNode(entry))),
  ]);
}

export function skillGainTooltip(row: any, valueLabel: string) {
  return () => {
    const top = row.bySkill[0];
    return tooltipContent(
      row.player.name,
      [
        [valueLabel, formatNumber(row.total)],
        ['Skills trained', formatNumber(row.bySkill.length)],
        ['Top skill', top ? skillGainNode(top, 'skill-gain is-top') : '—'],
      ],
      row.player.colour,
      skillBreakdownExtra(row.bySkill),
    );
  };
}

export function questGainTooltip(row: any) {
  return () => tooltipContent(row.player.name, [['Quest points gained', formatNumber(row.gained)]], row.player.colour);
}
