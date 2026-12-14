import { Lineup } from './Lineup';
import { MatchPoster } from './MatchPoster';
import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { canHostFixture, useApp } from '../context/AppContext';
import { CommunityPlayerLink } from './CommunityPlayer';
import './FixtureAttendance.css';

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
  async function save(action) {
    setPending(true);
    setError('');
    try { await action(); }
    catch (failure) { setError(failure.message || 'Couldn’t save your changes. Please try again.'); }
    finally { setPending(false); }
  }

  return <section className="lineup-zone fixture-attendance" aria-labelledby="fixture-teams-heading">
    <header className="attendance-heading"><h3 id="fixture-teams-heading">Join the match</h3></header>
    <MatchPoster match={fixture} community={community?.name} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <Lineup key={fixture.id} match={fixture}
      onWait={open && !confirmed ? () => save(() => setFixtureRsvp(fixture.id, position ? 'clear' : 'waitlist')) : undefined} busy={pending}
      onPick={open ? (team, slot) => save(() => setFixtureRsvp(fixture.id, team, slot)) : undefined}
      change={canHost ? data => save(() => changeFixture(fixture.id, 'lineup', { ...data, revision: fixture.revision })) : undefined} />
    {open && confirmed && <button className="btn btn-secondary attendance-clear" type="button" disabled={pending}
      onClick={() => save(() => setFixtureRsvp(fixture.id, 'clear'))}>{side ? 'Leave team' : 'Release my spot'}</button>}
    {(teams.A.length > 0 || teams.B.length > 0) && <details className="lineup-profiles">
      <summary>Player profiles</summary>
      {['A','B'].map(team => <div key={team}><strong>Team {team}</strong>
        {teams[team].map(id => getPlayer(id) && <CommunityPlayerLink key={id} player={getPlayer(id)} showChevron />)}
      </div>)}
    </details>}
    {canHost && open && fixture.playersPerSide == null && <PlayerLimit capacity={capacity} confirmed={rsvpIds.length}
      key={capacity ?? 'unlimited'} disabled={pending} onSave={limit => save(() => setFixtureCapacity(fixture.id, limit))} />}
    {canHost && open && <button className="btn btn-secondary" type="button" onClick={onManageTeams}>Manage Teams</button>}
  </section>;
}
