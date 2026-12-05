import { useState } from 'react';
import { Clock3, SlidersHorizontal, UsersRound } from 'lucide-react';
import { canHostFixture, useApp } from '../context/AppContext';
import { CommunityPlayerLink } from './CommunityPlayer';
import './FixtureAttendance.css';

function RosterGroup({ title, ids, side, limit }) {
  const { getPlayer } = useApp();
  const List = side ? 'ul' : 'ol';
  const Icon = side ? UsersRound : Clock3;
  return <section className={`roster-panel ${side ? `attendance-team-${side.toLowerCase()}` : 'roster-waitlist'}`} aria-label={title}>
    <h4><Icon size={16} aria-hidden="true" />{title}<span>{ids.length}{limit != null && ` / ${limit}`}</span></h4>
    {ids.length ? <List className="roster-players">
      {ids.map(id => {
        const player = getPlayer(id);
        return <li key={id}>{player ? <CommunityPlayerLink player={player} showChevron /> : 'Former player'}</li>;
      })}
    </List> : <p className="roster-empty">No players yet</p>}
  </section>;
}

function PlayerLimit({ capacity, confirmed, disabled, onSave }) {
  const [value, setValue] = useState(String(capacity ?? ''));
  return <form className="limit-panel" onSubmit={event => {
    event.preventDefault();
    onSave(value === '' ? null : Number(value));
  }}>
    <label className="limit-label" htmlFor="roster-limit"><SlidersHorizontal size={17} aria-hidden="true" />
      <span><strong>Player limit</strong><small id="roster-limit-hint">Leave blank for unlimited spots.</small></span>
    </label>
    <div className="limit-fields">
      <input className="input-field" id="roster-limit" type="number" min={Math.max(confirmed, 1)} max={100}
        value={value} onChange={event => setValue(event.target.value)} placeholder="Unlimited"
        aria-describedby="roster-limit-hint" disabled={disabled} />
      <button className="btn btn-secondary" type="submit" disabled={disabled || value === String(capacity ?? '')}>Save limit</button>
    </div>
  </form>;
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
      <RosterGroup title="Team A roster" ids={teams.A} limit={teamCapacity} side="A" />
      <RosterGroup title="Team B roster" ids={teams.B} limit={teamCapacity} side="B" />
      {waitlistIds.length > 0 && <RosterGroup title="Waitlist" ids={waitlistIds} />}
    </div>
    {canHost && open && fixture.playersPerSide == null && <PlayerLimit capacity={capacity} confirmed={rsvpIds.length}
      key={capacity ?? 'unlimited'} disabled={pending} onSave={limit => save(() => setFixtureCapacity(fixture.id, limit))} />}
    {canHost && open && <button className="btn btn-secondary" type="button" onClick={onManageTeams}>Manage Teams</button>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
