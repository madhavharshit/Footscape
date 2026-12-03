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
        <div className="avatar" style={{ background: '#e5e7eb', color: '#6b7280' }}>
          +{extra}
        </div>
      )}
    </div>
  );
}

// ── Status Badge ───────────────────────────────────────────────
export function StatusBadge({ status }) {
  const map = {
    live:      { cls: 'badge-live',     label: 'LIVE', icon: Circle },
    upcoming:  { cls: 'badge-upcoming', label: 'Upcoming' },
    past:      { cls: 'badge-past',     label: 'Past' },
    completed: { cls: 'badge-completed',label: 'Completed' },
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
      style={{ padding: '16px', cursor: 'pointer' }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 }}>
        <div style={{ flex: 1 }}>
          <StatusBadge status={fixture.status === 'completed' ? 'completed' : status} />
          <h4 style={{ marginTop: 6, marginBottom: 4 }}>{fixture.title}</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5 }}>
              <CalendarDays className="meta-icon" size={14} /> {dateStr} · {timeStr}
            </span>
            {fixture.venue && (
              <span style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <MapPin className="meta-icon" size={14} /> {fixture.venue}
              </span>
            )}
          </div>
        </div>
        {(fixture.status === 'completed' || (status === 'live' && (fixture.teams.A.length || fixture.teams.B.length))) ? (
          <div style={{ textAlign: 'center', marginLeft: 12 }}>
            <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>
              {score.a} – {score.b}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{fixture.status === 'completed' ? 'Full time' : 'Live score'}</div>
          </div>
        ) : null}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {status === 'upcoming' && <AvatarStack playerIds={fixture.rsvpIds} max={5} />}
          {status === 'upcoming' && (fixture.rsvpIds.length > 0 || fixture.capacity != null) && (
            <span style={{ fontSize: 13, color: 'var(--green)', fontWeight: 600 }}>
              {fixture.rsvpIds.length}{status === 'upcoming' && fixture.capacity != null && `/${fixture.capacity}`} going{status === 'upcoming' && fixture.waitlistIds?.length ? ` · ${fixture.waitlistIds.length} waiting` : ''}
            </span>
          )}
        </div>
        {status === 'past' && <span className="fixture-tile-recap">{fixture.status === 'completed' ? 'Match recap' : fixture.status === 'abandoned' ? 'Abandoned' : 'Result pending'}</span>}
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
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <button
        aria-label={`Decrease ${label}`} onClick={onDecrement}
        disabled={disabled || value === 0}
        style={{
          width: 28, height: 28, borderRadius: '50%',
          border: '1.5px solid var(--border)',
          background: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 16, fontWeight: 600,
          color: (disabled || value === 0) ? 'var(--text-muted)' : 'var(--text-primary)',
        }}
      >−</button>
      <span style={{ minWidth: 20, textAlign: 'center', fontSize: 15, fontWeight: 600 }}>
        {value}
      </span>
      <button
        aria-label={`Increase ${label}`} onClick={onIncrement}
        disabled={disabled}
        style={{
          width: 28, height: 28, borderRadius: '50%',
          border: '1.5px solid var(--border)',
          background: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 16, fontWeight: 600,
          color: disabled ? 'var(--text-muted)' : 'var(--text-primary)',
        }}
      >+</button>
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
