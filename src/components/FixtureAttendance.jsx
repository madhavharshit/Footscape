import { useEffect, useState } from 'react';
import { Check, Clock3, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Avatar } from './shared';
import './FixtureAttendance.css';

const choices = [
  { value: 'going', label: 'Going', icon: Check },
  { value: 'maybe', label: 'Maybe', icon: Clock3 },
  { value: 'out', label: 'Out', icon: X },
];

function RosterGroup({ title, ids, ordered = false, limit }) {
  const { getPlayer } = useApp();
  const List = ordered ? 'ol' : 'ul';
  return <details className="roster-group">
    <summary><span>{title}</span><strong>{ids.length}{limit != null && ` / ${limit}`}</strong></summary>
    {ids.length ? <List className="roster-players">
      {ids.map(id => {
        const player = getPlayer(id);
        return <li key={id}><Avatar initials={player?.initials || '?'} /><span>{player?.name || 'Former player'}</span></li>;
      })}
    </List> : <p className="roster-empty">No players here yet.</p>}
  </details>;
}

export function FixtureAttendance({ fixture, onManageTeams }) {
  const { currentUser, setFixtureRsvp, setFixtureCapacity } = useApp();
  const [now, setNow] = useState(Date.now);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const kickoff = new Date(fixture.dateTime).getTime();
  const open = fixture.status === 'scheduled' && kickoff > now;
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(Math.max(kickoff - Date.now(), 0), 2_147_483_647));
    return () => clearTimeout(timer);
  }, [kickoff, now, open]);

  const { capacity, rsvpIds, maybeIds = [], declinedIds = [], waitlistIds = [] } = fixture;
  const position = waitlistIds.indexOf(currentUser.id) + 1;
  const response = rsvpIds.includes(currentUser.id) || position ? 'going'
    : maybeIds.includes(currentUser.id) ? 'maybe'
    : declinedIds.includes(currentUser.id) ? 'out' : null;
  const spots = capacity == null ? null : Math.max(capacity - rsvpIds.length, 0);
  const status = position ? `You’re #${position} on the waitlist.`
    : response === 'going' ? 'You have a confirmed spot.'
    : response === 'maybe' ? 'You’re marked as Maybe.'
    : response === 'out' ? 'You’re marked as Out.' : 'Choose your availability.';

  async function save(action) {
    setPending(true);
    setError('');
    try { await action(); }
    catch (failure) { setError(failure.message || 'Couldn’t save your changes. Please try again.'); }
    finally { setPending(false); }
  }

  function saveCapacity(event) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('capacity');
    save(() => setFixtureCapacity(fixture.id, value === '' ? null : Number(value)));
  }

  return <section className="card fixture-attendance" aria-labelledby="fixture-rsvp-heading">
    <header className="attendance-heading">
      <h3 id="fixture-rsvp-heading">Match RSVP</h3>
      <span className="badge badge-upcoming">{spots == null ? `${rsvpIds.length} confirmed` : spots ? `${spots} ${spots === 1 ? 'spot' : 'spots'} left` : 'Full'}</span>
    </header>
    <p className="attendance-status" role="status">{open ? status : 'RSVPs are closed.'}</p>
    {open && <>
      <div className="attendance-options" role="group" aria-label="Your RSVP">
        {choices.map(({ value, label, icon: Icon }) => (
          <button key={value} className="btn btn-secondary attendance-option" type="button" aria-pressed={response === value} disabled={pending}
            onClick={() => save(() => setFixtureRsvp(fixture.id, value))}>
            <Icon size={16} aria-hidden="true" />{value === 'going' && spots === 0 && response !== 'going' ? 'Join waitlist' : label}
          </button>
        ))}
      </div>
      {spots === 0 && <p className="attendance-hint">When a spot opens, the first player on the waitlist is confirmed automatically.</p>}
      {response && <button className="btn-ghost attendance-clear" type="button" disabled={pending}
        onClick={() => save(() => setFixtureRsvp(fixture.id, 'clear'))}>Clear response</button>}
    </>}
    <div className="roster-grid">
      <RosterGroup title="Confirmed" ids={rsvpIds} limit={capacity} />
      {(capacity != null || waitlistIds.length > 0) && <RosterGroup title="Waitlist" ids={waitlistIds} ordered />}
      <RosterGroup title="Maybe" ids={maybeIds} />
      <RosterGroup title="Out" ids={declinedIds} />
    </div>
    {currentUser.isAdmin && open && <details className="roster-group attendance-limit">
      <summary>Change player limit</summary>
      <form className="limit-form" onSubmit={saveCapacity} key={capacity ?? 'unlimited'}>
        <label className="input-group">
          <span>Player limit</span>
          <input className="input-field" name="capacity" type="number" min={Math.max(rsvpIds.length, 1)} max={100} defaultValue={capacity ?? ''} placeholder="Unlimited" disabled={pending} />
        </label>
        <button className="btn btn-secondary" disabled={pending}>Save limit</button>
        <p className="attendance-hint">Leave blank for unlimited spots.</p>
      </form>
    </details>}
    {currentUser.isAdmin && fixture.status === 'scheduled' && <button className="btn btn-secondary" type="button" onClick={onManageTeams}>Manage Teams</button>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
