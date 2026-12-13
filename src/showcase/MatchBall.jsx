import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Rotate3d } from 'lucide-react';
import { createRenderer } from './ballRenderer';
import { createBallMotion } from './ballMotion';

export function MatchBall() {
  const canvas = useRef(null);
  const controls = useRef(null);
  const [paused, setPaused] = useState(false);
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const motion = createBallMotion();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let renderer, frame, lastTime, lastPaint = 0, lastDegree = 0;
    let visible = false, stopped = reduced.matches;
    let failed = false;

    function fail() {
      failed = true;
      cancelAnimationFrame(frame);
      setAvailable(false);
    }
    function paint(moving) {
      if (failed) return;
      try {
        renderer ??= createRenderer(el, fail);
        if (!renderer.software) {
          const size = Math.min(850, Math.ceil(el.clientWidth * window.devicePixelRatio));
          if (size && el.width !== size) el.width = el.height = size;
        }
        renderer.draw(motion.angle * Math.PI / 180, moving);
        const degree = Math.floor(motion.angle);
        if (degree !== lastDegree) {
          el.setAttribute('aria-valuenow', String(degree));
          lastDegree = degree;
        }
      } catch {
        fail();
      }
    }
    function tick(time) {
      if (failed) return;
      motion.advance(lastTime === undefined ? 0 : Math.min(.06, (time-lastTime)/1000));
      lastTime = time;
      if (time - lastPaint >= (renderer?.software ? 40 : 15)) {
        lastPaint = time;
        paint(true);
      }
      if (!failed) frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      lastTime = undefined;
      if (!visible || document.hidden || failed || motion.dragging) return;
      if (!stopped) frame = requestAnimationFrame(tick);
      else paint(false);
    }
    function pause(value) {
      stopped = value;
      setPaused(value);
      motion.seek(motion.angle);
      sync();
    }
    function preference() { pause(reduced.matches); }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(el);
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', preference);
    el.addEventListener('webglcontextlost', fail);
    controls.current = {
      toggle() { pause(!stopped); },
      start(event) {
        if (!event.isPrimary || event.button !== 0) return;
        el.setPointerCapture(event.pointerId);
        motion.start(event.clientX, event.timeStamp);
        sync();
      },
      move(event) {
        if (!event.isPrimary || !motion.dragging) return;
        motion.move(event.clientX, event.timeStamp, el.clientWidth);
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => paint(true));
      },
      end(event) {
        if (!event.isPrimary || !motion.dragging) return;
        motion.end(event.timeStamp, !stopped);
        sync();
      },
      key(event) {
        const turns = { ArrowRight: -15, ArrowUp: 15, ArrowLeft: 15, ArrowDown: -15, Home: -motion.angle, End: 359-motion.angle };
        if (!Object.hasOwn(turns, event.key)) return;
        event.preventDefault();
        motion.seek(Math.round(motion.angle + turns[event.key]));
        paint(false);
      },
    };
    // Publish the system preference after the initial render.
    const initial = requestAnimationFrame(() => setPaused(stopped));
    return () => {
      failed = true;
      observer.disconnect();
      cancelAnimationFrame(initial);
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', preference);
      el.removeEventListener('webglcontextlost', fail);
      renderer?.dispose();
      controls.current = null;
    };
  }, [available]);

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
        onKeyDown={event => controls.current?.key(event)}
        onPointerDown={event => controls.current?.start(event)}
        onPointerMove={event => controls.current?.move(event)}
        onLostPointerCapture={event => controls.current?.end(event)} />}
    </div>
    {available && <div className="fs-rotate">
      <Rotate3d size={18} /> Drag to rotate
      <button type="button" aria-label={paused ? 'Play automatic rotation' : 'Pause automatic rotation'}
        onClick={() => controls.current?.toggle()}>
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </button>
    </div>}
  </div>;
}
