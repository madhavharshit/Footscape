const wrap = angle => (angle % 360 + 360) % 360;
const cruise = 9; // degrees per second

export function createBallMotion() {
  let angle = 0, velocity = 0, drag = null;
  return {
    get angle() { return angle; },
    get dragging() { return !!drag; },
    start(x, time) {
      drag = { x, time };
      velocity = 0;
    },
    move(x, time, width) {
      if (!drag || !width) return;
      // Positive screen displacement rotates the front of the sphere to the right.
      const delta = (drag.x - x) * 175 / width;
      const speed = delta * 1000 / Math.max(8, time - drag.time);
      velocity = Math.max(-210, Math.min(210, .4 * velocity + .6 * speed));
      angle = wrap(angle + delta);
      drag = { x, time };
    },
    end(time, coast) {
      if (!drag || !coast || time - drag.time > 90) velocity = 0;
      drag = null;
    },
    seek(degrees) {
      angle = wrap(degrees);
      velocity = 0;
    },
    advance(seconds) {
      if (drag) return;
      // Integrate exponential easing so the same gesture feels consistent at any frame rate.
      const decay = Math.exp(-4 * seconds);
      angle = wrap(angle + cruise * seconds + (velocity - cruise) * (1 - decay) / 4);
      velocity = cruise + (velocity - cruise) * decay;
    },
  };
}
