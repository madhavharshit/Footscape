import { useState } from 'react';
import { Clock3 } from 'lucide-react';
import { canHostFixture, useApp } from '../context/AppContext';
import { Avatar } from './shared';
import './FixtureAttendance.css';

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
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const open = fixture.status === 'scheduled' && !fixture.startedAt;
  const canHost = canHostFixture(currentUser, fixture);

  const { capacity, rsvpIds, teams, waitlistIds = [] } = fixture;
  const teamCapacity = fixture.teamCapacity ?? fixture.playersPerSide ?? (capacity == null ? null : Math.ceil(capacity / 2));
  const side = ['A', 'B'].find(team => teams[team].includes(currentUser.id));
  const confirmed = rsvpIds.includes(currentUser.id);
  const position = waitlistIds.indexOf(currentUser.id) + 1;
  const full = capacity != null && rsvpIds.length >= capacity;
  const status = side ? `You’re playing for Team ${side}.`
    : position ? `You’re #${position} on the waitlist.`
    : confirmed ? 'Your spot is reserved. Choose a side.'
    : 'Choose a side to play.';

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

  return <section className="card fixture-attendance" aria-labelledby="fixture-teams-heading">
    <header className="attendance-heading"><h3 id="fixture-teams-heading">Join the match</h3></header>
    <p className="attendance-status" role="status">{open ? status : 'Team selection is closed.'}</p>
    {open && <div className="attendance-options" role="group" aria-label="Choose a team">
      {['A', 'B'].map(team => {
        const teamFull = (full && !confirmed) || (teamCapacity != null && teams[team].length >= teamCapacity);
        return <button key={team} className={`btn attendance-option attendance-team-${team.toLowerCase()}`} type="button"
          aria-pressed={team === side} aria-label={`Team ${team}`} disabled={pending || (team !== side && teamFull)}
          onClick={() => team !== side && save(() => setFixtureRsvp(fixture.id, team))}>
          <strong>Team {team}</strong>
          <small>{team === side ? 'Your team' : teamFull ? 'Full' : teamCapacity == null
            ? `${teams[team].length} joined` : `${teams[team].length} / ${teamCapacity} players`}</small>
        </button>;
      })}
    </div>}
    {open && !confirmed && !position && <button className="btn btn-secondary" type="button" disabled={pending}
      onClick={() => save(() => setFixtureRsvp(fixture.id, 'waitlist'))}><Clock3 size={16} /> Join waitlist</button>}
    {open && (confirmed || position > 0) && <button className="btn btn-secondary attendance-clear" type="button" disabled={pending}
      onClick={() => save(() => setFixtureRsvp(fixture.id, 'clear'))}>{position ? 'Leave waitlist' : side ? 'Leave team' : 'Release my spot'}</button>}
    {open && position > 0 && <p className="attendance-hint">Open spots are filled in waitlist order.</p>}
    <div className="roster-grid">
      <RosterGroup title="Team A roster" ids={teams.A} limit={teamCapacity} />
      <RosterGroup title="Team B roster" ids={teams.B} limit={teamCapacity} />
      {waitlistIds.length > 0 && <RosterGroup title="Waitlist" ids={waitlistIds} ordered />}
    </div>
    {canHost && open && fixture.playersPerSide == null && <details className="roster-group attendance-limit">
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
    {canHost && open && <button className="btn btn-secondary" type="button" onClick={onManageTeams}>Manage Teams</button>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
