import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ballPath, bootPath } from '../src/utils/contributionMarks.js';
import { lineup } from '../src/utils/lineup.js';
import { drawPoster, posterScorers, titleLines } from '../src/utils/poster.js';

test('titles wrap at word boundaries and long names stay inside the frame', () => {
  const fits = line => line.length <= 10;
  assert.deepEqual(titleLines('Five aside weekend round', fits), ['Five aside', 'weekend', 'round']);
  const long = 'United'.repeat(20);
  const lines = titleLines(long, fits);
  assert.ok(lines.every(fits));
  assert.equal(lines.join(''), long);
});

test('both formats include only poster details and show the correct local time or final score', () => {
  const match = { title: 'Club game', dateTime: '2026-12-31T19:30:00Z', category: 'friendly',
    duration: 60, venue: 'The park', description: 'private', inviteCode: 'hidden', myVote: 'private' };
  for (const story of [true, false]) {
    for (const score of [undefined, { a: 2, b: 0 }]) {
      const labels = [];
      const ctx = {
        createLinearGradient: () => ({ addColorStop() {} }),
        fillRect() {}, setLineDash() {}, beginPath() {}, moveTo() {}, quadraticCurveTo() {}, stroke() {}, arc() {}, fill() {},
        measureText: text => ({ width: text.length * 12 }),
        fillText(text, x, y) {
          assert.ok(x > 0 && x < 1080 && y > 0 && y < (story ? 1920 : 1350));
          labels.push(text);
        },
      };
      drawPoster(ctx, { match, community: 'Our club', story, score }, null, null);
      const text = labels.join(' ');
      assert.match(text, /OUR CLUB.*Club game.*The park.*FRIENDLY.*2027/);
      assert.doesNotMatch(text, /private|hidden/);
      assert.match(text, score ? /FULL TIME.*2 – 0/ : /MATCH DAY.*1:00\s*AM IST/);
    }
  }
});

test('scorers follow the side at the goal, ignore reversals and include older stats without events', () => {
  const players = [{ id: 'a', name: 'Aryan Rao' }, { id: 'b', name: 'Aryan Chopra' }, { id: 'c', name: 'Raj' }];
  const match = {
    teams: { A: ['b', 'c'], B: ['a'] },
    stats: { a: { goals: 2 }, b: { goals: 3 }, c: { goals: 0, assists: 2 } },
    events: [
      { playerId: 'a', team: 'B', type: 'goal', overturned: true },
      { playerId: 'a', team: 'A', type: 'goal' },
      { playerId: 'c', team: 'A', type: 'assist' },
      { playerId: 'a', team: 'B', type: 'goal' },
    ],
  };
  assert.deepEqual(posterScorers(match, players), [
    [{ name: 'ARYAN.C', count: 3 }, { name: 'ARYAN', count: 1 }],
    [{ name: 'ARYAN', count: 1 }],
  ]);
  assert.deepEqual(posterScorers({ ...match, events: [], stats: { b: { goals: 2 } } }, players),
    [[{ name: 'ARYAN.C', count: 2 }], []]);
  assert.deepEqual(posterScorers({ ...match, stats: {} }, players), [[], []]);
});

test('feed and story keep scorers above the divider and show goal and assist icons on the lineup', t => {
  const previous = globalThis.Path2D;
  globalThis.Path2D = class { constructor(path) { this.path = path; } };
  t.after(() => {
    if (previous) globalThis.Path2D = previous;
    else delete globalThis.Path2D;
  });
  const match = { title: 'Cup', dateTime: '2026-12-14', playersPerSide: 5,
    teams: { A: ['a'], B: ['b'] }, stats: { a: { goals: 2 }, b: { assists: 4 } } };
  const teams = lineup(match, [{ id: 'a', name: 'Rajat' }, { id: 'b', name: 'Tom' }]);
  for (const story of [false, true]) {
    const marks = [];
    const awards = [];
    const labels = [];
    let divider;
    const ctx = {
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      fillRect(x, y, w, h) { if (h === 5) divider = y; },
      save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setLineDash() {},
      beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, quadraticCurveTo() {}, stroke() {}, arc() {}, strokeRect() {},
      fill(shape) {
        if (shape) marks.push(shape.path);
        if (this.fillStyle === '#182013' || this.fillStyle === '#092832') awards.push(this.fillStyle);
      },
      measureText: text => ({ width: text.length * 10 }),
      fillText(text, x, y) { labels.push({ text, x, y }); },
    };
    const n = story ? 17 : 11;
    const scorers = ['A', 'B'].map(side => Array.from({ length: n }, (_, i) => ({ name: side + i, count: 1 })));
    drawPoster(ctx, { match, story, score: { a: n, b: n }, scorers });
    const names = labels.filter(l => /^[AB]\d+$/.test(l.text));
    assert.equal(names.length, n * 2);
    const scoreY = labels.find(l => l.text === n + ' – ' + n).y;
    for (const { text, x, y } of names) {
      assert.ok(y > scoreY && y < divider - 20);
      assert.equal(x < 540, text.startsWith('A'));
    }
    marks.length = labels.length = 0;
    drawPoster(ctx, { match, story, teams, score: { a: 2, b: 0 } });
    assert.deepEqual(marks, [ballPath, ballPath, bootPath]);
    assert.ok(labels.some(l => l.text === '4'));
    assert.ok(labels.some(l => l.text === 'FULL TIME'));
    assert.ok(!labels.some(l => l.text === 'PLAYER OF THE MATCH'));
    assert.deepEqual(awards, []);
    marks.length = labels.length = 0;
    drawPoster(ctx, { match, story, teams, score: { a: 2, b: 0 },
      winners: [{ id: 'a', name: 'RAJAT' }], mvp: { id: 'b', name: 'TOM' } });
    assert.deepEqual(marks, [ballPath, ballPath, bootPath]);
    assert.deepEqual(awards.slice(0, 2), ['#182013', '#092832']);
    assert.ok(labels.some(l => l.text === 'TEAM MVP'));
    assert.ok(labels.some(l => l.text === 'PLAYER OF THE MATCH'));
    for (const layout of [null, teams]) {
      labels.length = 0;
      const winners = [{ id: 'a', name: 'RAJAT' }, { id: 'b', name: 'TOM' }];
      drawPoster(ctx, { match, story, teams: layout, score: { a: 2, b: 0 }, scorers, winners });
      const award = labels.find(l => l.text === 'PLAYER OF THE MATCH');
      assert.ok(award && labels.some(l => l.text === 'RAJAT  ·  TOM'));
      assert.ok(labels.filter(l => /^[AB]\d+$/.test(l.text)).every(l => l.y < award.y - 42));
      assert.ok(labels.every(l => l.y > 0 && l.y < (story ? 1920 : 1350)));
    }
  }
});
