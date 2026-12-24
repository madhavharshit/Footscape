import assert from 'node:assert/strict';
import { test } from 'node:test';
import { communityInviteUrl, encodeQR, isFinderModule } from '../src/utils/qr.js';

function assertFinder(modules, top, left) {
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const border = r === 0 || r === 6 || c === 0 || c === 6;
      const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      assert.equal(modules[top + r][left + c], border || core, `finder mismatch at (${top + r},${left + c})`);
    }
  }
}

test('encodes unique, deterministic QR matrices per community invite URL', () => {
  const urlA = communityInviteUrl('507f1f77bcf86cd799439011', 'SUN-4821', 'https://footscape-phi.vercel.app');
  const urlB = communityInviteUrl('507f1f77bcf86cd799439012', 'NIT-9032', 'https://footscape-phi.vercel.app');

  assert.equal(urlA, 'https://footscape-phi.vercel.app/join/507f1f77bcf86cd799439011/SUN-4821');
  assert.notEqual(urlA, urlB);

  const qrA1 = encodeQR(urlA, 'H');
  const qrA2 = encodeQR(urlA, 'H');
  const qrB = encodeQR(urlB, 'H');

  assert.deepEqual(qrA1, qrA2);
  assert.notDeepEqual(qrA1.modules, qrB.modules);
  assert.equal(qrA1.size, qrA1.version * 4 + 17);
  assert.equal(qrA1.ecLevel, 'H');
});

test('places valid finder patterns, timing patterns, and dark module', () => {
  const qr = encodeQR('https://footscape-phi.vercel.app/join/507f1f77bcf86cd799439011/SUN-4821', 'H');
  const { size, modules } = qr;

  assertFinder(modules, 0, 0);
  assertFinder(modules, 0, size - 7);
  assertFinder(modules, size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    assert.equal(modules[6][i], i % 2 === 0);
    assert.equal(modules[i][6], i % 2 === 0);
  }
  assert.equal(modules[size - 8][8], true);

  assert.equal(isFinderModule(0, 0, size), true);
  assert.equal(isFinderModule(0, size - 1, size), true);
  assert.equal(isFinderModule(size - 1, 0, size), true);
  assert.equal(isFinderModule(size - 1, size - 1, size), false);

  // Verify alignment pattern centered along the timing row on v7+ (regression guard)
  if (qr.version === 8) {
    for (const [cr, cc] of [[6, 24], [24, 6], [24, 24], [24, 42], [42, 24], [42, 42]]) {
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const want = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          assert.equal(modules[cr + dr][cc + dc], want, `alignment mismatch at (${cr + dr},${cc + dc})`);
        }
      }
    }
  }
});

test('rejects empty or oversized payloads cleanly', () => {
  assert.throws(() => encodeQR(''), /non-empty/);
  assert.throws(() => encodeQR('x'.repeat(300), 'H'), /too long/);
});
