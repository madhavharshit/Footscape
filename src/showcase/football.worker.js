import { paintBall } from './football';

self.onmessage = ({ data: { angle, size } }) => {
  const pixels = new Uint8ClampedArray(size * size * 4);
  paintBall(pixels, size, angle);
  self.postMessage({ pixels, size }, [pixels.buffer]);
};
