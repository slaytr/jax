import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { questPointsFrom } from '../scripts/quests.mjs';
import { keepQuestPointsMonotonic, mergePlayers } from '../scripts/snapshots.mjs';

const quest = (title, status, qp) => ({ title, status, qp, difficulty: 0, members: false, eligible: true });
const byId = (...quests) => Object.fromEntries(quests.map((q, i) => [String(100 + i), q]));

describe('questPointsFrom', () => {
  it('sums points across completed quests only', () => {
    const result = questPointsFrom({
      quests: byId(
        quest('Cook\'s Assistant', 'COMPLETED', 1),
        quest('Dragon Slayer', 'COMPLETED', 2),
        quest('Lost City', 'STARTED', 3),
        quest('Monkey Madness', 'NOT_STARTED', 3),
      ),
    });

    assert.equal(result.ok, true);
    assert.equal(result.questPoints, 3);
    assert.equal(result.questsComplete, 2);
    assert.equal(result.questsTotal, 4);
    assert.deepEqual(result.completedQuests, ["Cook's Assistant", 'Dragon Slayer']);
    assert.deepEqual(result.startedQuests, ['Lost City']);
  });

  it('prefers the top-level qp, which handles special cases a per-quest sum misses', () => {
    const result = questPointsFrom({ qp: 235, qp_max: 476, quests: byId(quest('Sheep Shearer', 'COMPLETED', 1)) });

    assert.equal(result.questPoints, 235);
  });

  it('treats a missing qp value as zero rather than NaN', () => {
    const result = questPointsFrom({ quests: byId(quest('Odd One', 'COMPLETED', undefined)) });

    assert.equal(result.ok, true);
    assert.equal(result.questPoints, 0);
  });

  it('reports a private profile as a reason, not a crash', () => {
    const result = questPointsFrom({ error: 'PLAYER_NOT_FOUND' });

    assert.equal(result.ok, false);
    assert.match(result.error, /PLAYER_NOT_FOUND/);
  });

  it('rejects a payload with no quest list', () => {
    assert.equal(questPointsFrom({}).ok, false);
    assert.equal(questPointsFrom(null).ok, false);
    assert.equal(questPointsFrom({ quests: [] }).ok, false, 'the old array shape is no longer valid');
  });
});

describe('mergePlayers with quest points', () => {
  const roster = [{ slug: 'a', name: 'A', table: 'main' }];
  const hiscoreOk = {
    ok: true,
    slug: 'a',
    name: 'A',
    table: 'main',
    skills: [
      { id: 0, level: 10, xp: 500, rank: 1 },
      { id: 1, level: 5, xp: 100, rank: 2 },
    ],
    activities: [],
  };

  it('attaches quest points when the lookup succeeded', () => {
    const [player] = mergePlayers(roster, [hiscoreOk], [], {
      a: { ok: true, questPoints: 159, questsComplete: 107, completedQuests: ['Dragon Slayer'], startedQuests: ['Lost City'] },
    });

    assert.equal(player.questPoints, 159);
    assert.equal(player.questsComplete, 107);
    assert.deepEqual(player.completedQuests, ['Dragon Slayer']);
    assert.deepEqual(player.startedQuests, ['Lost City']);
    assert.equal(player.questsStale, false);
  });

  it('keeps the previous completed/started-quests lists when the profile turns private', () => {
    const previous = [
      { slug: 'a', name: 'A', questPoints: 159, questsComplete: 107, completedQuests: ['Dragon Slayer'], startedQuests: ['Lost City'] },
    ];
    const [player] = mergePlayers(roster, [hiscoreOk], previous, {
      a: { ok: false, error: "Adventurer's Log: PLAYER_NOT_FOUND" },
    });

    assert.equal(player.questPoints, 159, 'a private profile must not zero the column');
    assert.deepEqual(player.completedQuests, ['Dragon Slayer']);
    assert.deepEqual(player.startedQuests, ['Lost City']);
    assert.equal(player.questsStale, true);
  });

  it('reports null quest points and empty completed/started-quests lists when there is nothing to carry forward', () => {
    const [player] = mergePlayers(roster, [hiscoreOk], [], { a: { ok: false, error: 'boom' } });

    assert.equal(player.questPoints, null);
    assert.deepEqual(player.completedQuests, []);
    assert.deepEqual(player.startedQuests, []);
    assert.equal(player.questsStale, true);
  });

  it('still records quest points when the hiscore fetch itself failed', () => {
    const previous = [{ slug: 'a', name: 'A', total: { level: 10, xp: 500, rank: 1 }, skills: [] }];
    const [player] = mergePlayers(roster, [{ ok: false, slug: 'a', error: 'timeout' }], previous, {
      a: { ok: true, questPoints: 42, questsComplete: 20 },
    });

    assert.equal(player.stale, true, 'hiscore data is stale');
    assert.equal(player.questPoints, 42, 'but fresh quest points still land');
    assert.equal(player.questsStale, false);
  });
});

describe('keepQuestPointsMonotonic', () => {
  const previous = [
    { slug: 'a', questPoints: 159, questsComplete: 107, completedQuests: ['Dragon Slayer'], startedQuests: ['Lost City'] },
  ];

  it('keeps the previous quest data when the new read is lower (e.g. a transient 0)', () => {
    const fetched = { a: { ok: true, questPoints: 0, questsComplete: 0, completedQuests: [], startedQuests: [] } };
    const result = keepQuestPointsMonotonic(fetched, previous);

    assert.equal(result.a.ok, true);
    assert.equal(result.a.questPoints, 159);
    assert.equal(result.a.questsComplete, 107);
    assert.deepEqual(result.a.completedQuests, ['Dragon Slayer']);
    assert.deepEqual(result.a.startedQuests, ['Lost City']);
  });

  it('accepts an equal or higher read untouched', () => {
    const fetched = {
      a: { ok: true, questPoints: 161, questsComplete: 108, completedQuests: ['x'], startedQuests: [] },
    };
    assert.deepEqual(keepQuestPointsMonotonic(fetched, previous), fetched);
    assert.equal(keepQuestPointsMonotonic({ a: { ok: true, questPoints: 159 } }, previous).a.questPoints, 159);
  });

  it('leaves failed reads and players with no previous value alone', () => {
    const failed = { a: { ok: false, error: 'boom' }, b: { ok: true, questPoints: 0 } };
    assert.deepEqual(keepQuestPointsMonotonic(failed, previous), failed);
    assert.deepEqual(keepQuestPointsMonotonic({ a: { ok: true, questPoints: 3 } }, [{ slug: 'a', questPoints: null }]), {
      a: { ok: true, questPoints: 3 },
    });
  });

  it('does not mutate its inputs', () => {
    const frozen = Object.freeze({ a: Object.freeze({ ok: true, questPoints: 0 }) });
    const result = keepQuestPointsMonotonic(frozen, previous);
    assert.equal(frozen.a.questPoints, 0);
    assert.equal(result.a.questPoints, 159);
  });
});
