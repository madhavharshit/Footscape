import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBallMotion } from '../src/showcase/ballMotion.js';

function advance(ball, seconds, fps) {
  for (let i = 0; i < seconds * fps; i++) ball.advance(1 / fps);
}

test('auto rotation eases in, cruises at nine degrees per second and wraps at 360', () => {
  const ball = createBallMotion();
  ball.advance(.05);
  assert.ok(ball.angle > 0 && ball.angle < .45);
  advance(ball, 4, 60);
  const initial = ball.angle;
  advance(ball, 40, 60);
  assert.ok(Math.abs(initial - ball.angle) < .00001);
});

test('drag takes over immediately, preserves the release position, and smoothly resumes', () => {
  const ball = createBallMotion();
  ball.start(100, 10);
  ball.move(200, 110, 350);
  assert.equal(ball.angle, 310);
  advance(ball, 1, 60);
  assert.equal(ball.angle, 310);
  ball.end(115, true);
  assert.equal(ball.angle, 310);
  ball.advance(.05);
  assert.ok(ball.angle < 310);
  advance(ball, 3, 60);
  const previous = ball.angle;
  ball.advance(.05);
  assert.ok(ball.angle > previous);
});

test('motion is frame-rate independent and stopped gestures have no inertia', () => {
  const low = createBallMotion(), high = createBallMotion();
  for (const ball of [low, high]) {
    ball.start(180, 0);
    ball.move(100, 90, 450);
    ball.end(100, true);
  }
  advance(low, 3, 30);
  advance(high, 3, 120);
  assert.ok(Math.abs(low.angle-high.angle) < 1e-7);
  high.start(10, 1000);
  high.move(80, 1100, 350);
  high.end(1120, false);
  const stop = high.angle;
  high.advance(.01);
  assert.ok(Math.abs(high.angle-stop) < .01);
});
