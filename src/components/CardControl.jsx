import { useEffect, useRef } from 'react';
import { CardMark } from './MatchCard';

const holdDelay = 600;

export function CardControl({ name, card, disabled, onBook, onRevoke }) {
  const press = useRef(null);
  const suppressClick = useRef(false);
  const eventId = card?.lastId;
  const booked = card?.type === 'yellow-card';
  const dismissed = !!card && !booked;
  const color = dismissed ? 'red' : booked ? 'yellow' : 'none';
  const action = dismissed ? 'Sent off' : booked ? 'Give second yellow card' : 'Give yellow card';
  const label = action + ' · ' + name + (card ? '. Hold or press Delete to revoke the latest card.' : '');

  // A hold must never revoke a replacement card synced while the finger is down.
  useEffect(() => {
    function cancel() {
      if (!press.current) return;
      clearTimeout(press.current.timer);
      press.current = null;
      suppressClick.current = true;
    }
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      cancel();
    };
  }, [eventId, disabled]);

  function start(event) {
    if (disabled || event.button !== 0 || !event.isPrimary) return;
    const { pointerId, clientX, clientY, currentTarget } = event;
    currentTarget.setPointerCapture(pointerId);
    suppressClick.current = false;
    const timer = setTimeout(() => {
      suppressClick.current = true;
      if (eventId) onRevoke(eventId);
    }, holdDelay);
    press.current = { pointerId, clientX, clientY, timer };
  }
  function stop(event, cancel) {
    if (press.current?.pointerId !== event.pointerId) return;
    clearTimeout(press.current.timer);
    press.current = null;
    if (cancel) suppressClick.current = true;
  }
  function move(event) {
    const p = press.current;
    if (p && Math.hypot(event.clientX - p.clientX, event.clientY - p.clientY) > 10) stop(event, true);
  }

  return <button type="button" className="card-control" data-card={color} disabled={disabled}
    aria-label={label} title={label} aria-keyshortcuts={eventId ? 'Delete Backspace' : undefined}
    onPointerDown={start} onPointerMove={move} onPointerUp={e => stop(e, false)}
    onPointerCancel={e => stop(e, true)} onLostPointerCapture={e => stop(e, true)}
    onContextMenu={e => e.preventDefault()}
    onKeyDown={event => {
      if (event.key === ' ' || event.key === 'Enter') suppressClick.current = false;
      if (eventId && ['Delete', 'Backspace'].includes(event.key)) {
        event.preventDefault();
        if (!event.repeat) onRevoke(eventId);
      }
    }}
    onClick={() => {
      if (suppressClick.current) {
        suppressClick.current = false;
        return;
      }
      if (!dismissed) onBook();
    }}>
    <CardMark type={color + '-card'} />
  </button>;
}
