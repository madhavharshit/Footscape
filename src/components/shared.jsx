import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, ChevronRight, Circle } from 'lucide-react';
import { useApp } from '../context/AppContext';

// ── Avatar helpers ─────────────────────────────────────────────
export function Avatar({ initials, size = 'sm' }) {
  return (
    <div className={`avatar ${size === 'lg' ? 'avatar-lg' : ''}`}>
      {initials}
    </div>
  );
}

export function AvatarStack({ playerIds, max = 5 }) {
  const { getPlayer } = useApp();
  const shown = playerIds.slice(0, max);
  const extra = playerIds.length - shown.length;
  return (
    <div className="avatar-stack">
      {shown.map(id => {
        const p = getPlayer(id);
        return p ? <Avatar key={id} initials={p.initials} /> : null;
      })}
      {extra > 0 && (
        <div className="avatar avatar-overflow">
          +{extra}
        </div>
      )}
    </div>
  );
}

// ── Status Badge ───────────────────────────────────────────────
export function StatusBadge({ status }) {
  const map = {
    recording: { cls: 'badge-upcoming', label: 'Recording' },
    live:      { cls: 'badge-live',     label: 'LIVE', icon: Circle },
    upcoming:  { cls: 'badge-upcoming', label: 'Upcoming' },
    past:      { cls: 'badge-past',     label: 'Past' },
    completed: { cls: 'badge-completed',label: 'Completed' },
    cancelled: { cls: 'badge-past', label: 'Cancelled' },
    abandoned: { cls: 'badge-past', label: 'Abandoned' },
  };
  const { cls, label, icon: Icon } = map[status] || map.past;
  return <span className={`badge ${cls}`}>{Icon && <Icon className="status-icon" size={8} fill="currentColor" />} {label}</span>;
}

// ── Fixture Tile ───────────────────────────────────────────────
export function FixtureTile({ fixture }) {
  const { getStatus, getScore } = useApp();
  const status = getStatus(fixture);
  const score = getScore(fixture);

  const date = new Date(fixture.dateTime);
  const dateStr = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const timeStr = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  return (
    <Link
      className="card fixture-tile"
      to={`/fixtures/${fixture.id}${status === 'past' ? '/summary' : ''}`}
    >
      <div className="fixture-main">
        <div>
          <StatusBadge status={status === 'past' ? fixture.status : status === 'live' && fixture.liveTracking === false ? 'recording' : status} />
          <small className="match-type">{fixture.category === 'friendly' ? 'Friendly' : 'Season match'}</small>
          <h4>{fixture.title}</h4>
          <span className="fixture-meta"><CalendarDays size={15} />{dateStr} · {timeStr}</span>
          {fixture.venue && <span className="fixture-meta"><MapPin size={15} />{fixture.venue}</span>}
        </div>
        {(fixture.status === 'completed' || (status === 'live' && (fixture.teams.A.length || fixture.teams.B.length))) ?
          <div className="tile-score">
            <strong key={score.a + '-' + score.b}>{score.a} – {score.b}</strong>
            <small>{fixture.shootout ? `Pens ${fixture.shootout.score.A}–${fixture.shootout.score.B}` : fixture.status === 'completed' ? 'Full time' : fixture.liveTracking === false ? 'Score' : 'Live score'}</small>
          </div> : null}
      </div>
      <div className="fixture-foot">
        {status === 'upcoming' && fixture.rsvpIds.length > 0 && <AvatarStack playerIds={fixture.rsvpIds} max={4} />}
        {status === 'upcoming' && (fixture.rsvpIds.length > 0 || fixture.capacity != null) ?
          <span>{fixture.rsvpIds.length}{fixture.capacity != null && `/${fixture.capacity}`} playing{fixture.waitlistIds?.length ? ` · ${fixture.waitlistIds.length} waiting` : ''}</span>
          : <span>{fixture.status === 'completed' ? 'Match recap' : 'View fixture'}</span>}
        <ChevronRight className="chevron-icon" size={17} />
      </div>
    </Link>
  );
}

// ── Player Row (for team builder & stats) ─────────────────────
export function PlayerRow({ player, children }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      padding: '10px 0',
      borderBottom: '1px solid var(--border-light)',
    }}>
      <div className="avatar">{player.initials}</div>
      <span style={{ flex: 1, fontSize: 14, fontWeight: 500 }}>{player.name}</span>
      {children}
    </div>
  );
}

// ── Stat Counter ───────────────────────────────────────────────
export function StatCounter({ label, value, onDecrement, onIncrement, disabled }) {
  return (
    <div className="stat-counter">
      <button aria-label={`Decrease ${label}`} onClick={onDecrement} disabled={disabled || value === 0}>−</button>
      <span>{value}</span>
      <button aria-label={`Increase ${label}`} onClick={onIncrement} disabled={disabled}>+</button>
    </div>
  );
}

// ── Empty State ────────────────────────────────────────────────
export function EmptyState({ icon, title, subtitle, action }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 12, padding: '48px 24px', textAlign: 'center',
    }}>
      <div style={{ fontSize: 48 }}>{icon}</div>
      <h3 style={{ color: 'var(--text-primary)' }}>{title}</h3>
      <p style={{ color: 'var(--text-secondary)', maxWidth: 240 }}>{subtitle}</p>
      {action}
    </div>
  );
}
