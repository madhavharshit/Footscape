import { Lineup } from './Lineup';
import { MatchPoster } from './MatchPoster';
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
  const { community, getPlayer, changeFixture, currentUser, setFixtureRsvp, setFixtureCapacity } = useApp();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const open = !fixture.lineupLocked && fixture.status === 'scheduled' && !fixture.startedAt;
  const canHost = canHostFixture(currentUser, fixture);

  const { capacity, rsvpIds, teams, waitlistIds = [] } = fixture;
  const side = ['A', 'B'].find(team => teams[team].includes(currentUser.id));
  const confirmed = rsvpIds.includes(currentUser.id);
  const position = waitlistIds.indexOf(currentUser.id) + 1;
  const status = side ? `You’re playing for Team ${side}.`
    : position ? `You’re #${position} on the waitlist.`
    : confirmed ? 'Your spot is reserved. Choose a side.'
    : 'Tap a + to join a position.';

  async function save(action) {
    setPending(true);
    setError('');
    try { await action(); }
    catch (failure) { setError(failure.message || 'Couldn’t save your changes. Please try again.'); }
    finally { setPending(false); }
  }

  return <section className="lineup-zone fixture-attendance" aria-labelledby="fixture-teams-heading">
    <header className="attendance-heading"><h3 id="fixture-teams-heading">Join the match</h3></header>
    <p className="attendance-status" role="status">{open ? status : 'Lineups confirmed · Team selection is closed.'}</p>
    <MatchPoster match={fixture} community={community?.name} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <Lineup match={fixture} busy={pending}
      onPick={open ? (team, slot) => save(() => setFixtureRsvp(fixture.id, team, slot)) : undefined}
      change={canHost ? data => save(() => changeFixture(fixture.id, 'lineup', { ...data, revision: fixture.revision })) : undefined} />
    {open && !confirmed && !position && <button className="btn btn-secondary" type="button" disabled={pending}
      onClick={() => save(() => setFixtureRsvp(fixture.id, 'waitlist'))}><Clock3 size={16} /> Join waitlist</button>}
    {open && (confirmed || position > 0) && <button className="btn btn-secondary attendance-clear" type="button" disabled={pending}
      onClick={() => save(() => setFixtureRsvp(fixture.id, 'clear'))}>{position ? 'Leave waitlist' : side ? 'Leave team' : 'Release my spot'}</button>}
    {open && position > 0 && <p className="attendance-hint">Open spots are filled in waitlist order.</p>}
    {(teams.A.length > 0 || teams.B.length > 0) && <details className="lineup-profiles">
      <summary>Player profiles</summary>
      {['A','B'].map(team => <div key={team}><strong>Team {team}</strong>
        {teams[team].map(id => getPlayer(id) && <CommunityPlayerLink key={id} player={getPlayer(id)} showChevron />)}
      </div>)}
    </details>}
    {waitlistIds.length > 0 && <RosterGroup title="Waitlist" ids={waitlistIds} />}
    {canHost && open && fixture.playersPerSide == null && <PlayerLimit capacity={capacity} confirmed={rsvpIds.length}
      key={capacity ?? 'unlimited'} disabled={pending} onSave={limit => save(() => setFixtureCapacity(fixture.id, limit))} />}
    {canHost && open && <button className="btn btn-secondary" type="button" onClick={onManageTeams}>Manage Teams</button>}
  </section>;
}
