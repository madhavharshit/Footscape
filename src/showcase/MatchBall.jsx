import { useEffect, useRef, useState } from 'react';
import { Rotate3d } from 'lucide-react';

export function MatchBall() {
  const canvas = useRef(null);
  const angle = useRef(0);
  const drag = useRef(null);
  const renderer = useRef(null);
  const [available, setAvailable] = useState(typeof Worker !== 'undefined');

  useEffect(() => () => renderer.current?.terminate(), []);

  function render(degrees, moving = false) {
    angle.current = (degrees % 360 + 360) % 360;
    const el = canvas.current;
    el.setAttribute('aria-valuenow', Math.floor(angle.current));
    const request = { angle: angle.current * Math.PI / 180, size: moving ? 320 : 900 };
    if (!renderer.current) {
      // Keep only the latest pointer position while the worker is painting.
      let worker;
      try {
        worker = new Worker(new URL('./football.worker.js', import.meta.url), { type: 'module' });
      } catch {
        setAvailable(false);
        return;
      }
      let busy = false;
      let pending;
      function draw(frame) {
        if (busy) pending = frame;
        else {
          busy = true;
          worker.postMessage(frame);
        }
      }
      worker.onmessage = ({ data: { pixels, size } }) => {
        el.width = el.height = size;
        el.getContext('2d').putImageData(new ImageData(pixels, size, size), 0, 0);
        busy = false;
        if (pending) {
          draw(pending);
          pending = null;
        }
      };
      worker.onerror = () => setAvailable(false);
      renderer.current = { draw, terminate: () => worker.terminate() };
    }
    renderer.current.draw(request);
  }

  function handleKey(event) {
    const turns = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, Home: -angle.current, End: 359-angle.current };
    if (!Object.hasOwn(turns, event.key)) return;
    event.preventDefault();
    render(Math.round(angle.current + turns[event.key]));
  }

  return <div className="fs-art">
    <svg className="fs-tactics" viewBox="0 0 700 600" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
      <g strokeWidth="2.5">
        <path d="M72 165l22 17m-20 3 17-23M591 442l20 14m-17 4 15-22" />
        <circle cx="99" cy="454" r="11" />
        <circle cx="564" cy="103" r="10" />
      </g>
      <g strokeWidth="1.7" strokeDasharray="7 9">
        <path d="M117 457 Q189 477 205 390 M447 354 C617 304 617 272 659 169" />
        <path d="M37 329 Q-4 169 186 101" />
      </g>
      <path d="M641 179l19-13 6 23M166 98l24 2-13 20" strokeWidth="2.4" />
    </svg>
    <div className="fs-ball">
      <img src="/brand/matchball.webp" alt="Black and lime Footscape football" width="1200" height="1200" fetchPriority="high" draggable="false" />
      {available && <canvas role="slider" tabIndex="0" ref={canvas} aria-label="Rotate football in degrees" aria-valuemin="0" aria-valuemax="359" aria-valuenow="0"
        onKeyDown={handleKey}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { start: event.clientX, angle: angle.current };
        }}
        onPointerMove={event => {
          if (!event.isPrimary || !drag.current) return;
          render(drag.current.angle + (event.clientX - drag.current.start) * 210 / event.currentTarget.clientWidth, true);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
          render(angle.current);
        }} />}
    </div>
    {available && <span className="fs-rotate"><Rotate3d size={18} /> Drag to rotate</span>}
  </div>;
}
