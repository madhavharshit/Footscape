import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawPoster, titleLines } from '../src/utils/poster.js';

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
