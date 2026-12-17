import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const players = [
  { id: 'one', name: 'Rajat', goals: 2, assists: 0, appearances: 1, team: 'A' },
  { id: 'two', name: 'Aryan', goals: 0, assists: 1, appearances: 1, team: 'B' },
];
const fixture = {
  status: 'completed', title: 'Sunday match', teams: { A: ['one'], B: ['two'] },
  stats: { one: { goals: 2 }, two: { assists: 1 } }, playersPerSide: 5, events: [],
};
const render = (path, element) => renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, element));

test('match and season profile navigation', async t => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => server.close());
  const { RecapDetails } = await server.ssrLoadModule('/src/components/RecapDetails.jsx');
  const { PitchLineup } = await server.ssrLoadModule('/src/components/Lineup.jsx');
  const { SeasonAwards } = await server.ssrLoadModule('/src/components/MatchAwards.jsx');
  const recap = (query, publicView = false) => render('/fixtures/game/summary' + query,
    h(RecapDetails, { fixture, performances: players, events: [], publicView,
      getPlayer: id => players.find(p => p.id === id) },
    h(PitchLineup, { match: fixture, players, displayOnly: true })));

  await t.test('a saved Stats URL restores the player list and a new visit starts on Lineup', () => {
    const stats = recap('?view=stats');
    assert.match(stats, /data-view="stats"/);
    assert.match(stats, /href="\/players\/one"/);
    assert.doesNotMatch(stats, /class="arena"/);
    assert.match(recap('?view=events'), /aria-label="Match timeline"/);
    for (const query of ['', '?view=unknown']) {
      const pitch = recap(query);
      assert.match(pitch, /data-view="lineup"/);
      assert.equal(pitch.match(/aria-haspopup="dialog"/g)?.length, 2);
    }
    assert.doesNotMatch(recap('?view=stats', true), /href="\/players\//);
  });

  await t.test('only final POTM winners get a labeled star alongside their contributions', () => {
    const pitch = potm => render('/fixtures/game/summary', h(PitchLineup, {
      players, displayOnly: true, match: { ...fixture, potm,
        stats: { one: { goals: 2, assists: 1 }, two: { goals: 4, assists: 2 } } },
    }));
    const open = { closesAt: '2099-01-01', counts: { two: 5 } };
    const closed = { ...open, closesAt: '2020-01-01' };
    const stars = html => (html.match(/aria-label="Player of the Match"/g) || []).length;
    const final = pitch({ ...open, winnerId: 'one', decidedAt: '2026-01-01' });
    assert.equal(stars(final), 1);
    assert.match(final, /aria-label="[^"]*Rajat · Player of the Match · 2 goals · 1 assist"/);
    assert.doesNotMatch(final, /Aryan · Player of the Match/);
    assert.match(final, /class="kit-tally goals"/);
    assert.match(final, /class="kit-tally assists"/);
    assert.equal(stars(pitch(open)), 0);
    assert.equal(stars(pitch(undefined)), 0);
    assert.equal(stars(pitch({ ...closed, counts: {} })), 0);
    assert.equal(stars(pitch({ ...closed, winnerId: 'removed' })), 0);
    assert.match(pitch(closed), /Aryan · Player of the Match/);
    assert.equal(stars(pitch({ ...closed, counts: { one: 2, two: 2 } })), 2);
  });

  await t.test('solo winners link directly and shared awards expose a chooser', () => {
    const html = render('/leaderboards?year=all', h(SeasonAwards, {
      results: [fixture], players, memberIds: new Set(players.map(p => p.id)), year: 'all',
    }));
    assert.match(html, /href="\/players\/one"/);
    assert.match(html, /href="\/players\/two"/);
    assert.match(html, /Ever-present · View all winners/);
    assert.equal(html.match(/class="award-action"/g)?.length, 3);
  });
});
