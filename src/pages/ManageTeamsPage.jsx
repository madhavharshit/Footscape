import { useState } from 'react';
import { Lineup } from '../components/Lineup';
import { apiRequest } from '../services/api';
import { ArrowLeft, UserPlus } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { canHostFixture, useApp } from '../context/AppContext';
import { CommunityPlayerLink } from '../components/CommunityPlayer';
import '../components/FixtureAttendance.css';

const sides = ['A', 'B'];

function AttendanceList({ label, members, empty, hint, renderActions }) {
  return <section className="card team-management-panel" aria-label={label}>
    <h3>{label} <span>({members.length})</span></h3>
    {members.length && hint ? <p className="attendance-hint">{hint}</p> : null}
    {members.length ? <ul className="roster-players">
      {members.map(player => <li key={player.id}><CommunityPlayerLink player={player} showChevron={!renderActions} />{renderActions?.(player)}</li>)}
    </ul> : <p className="roster-empty">{empty}</p>}
  </section>;
}

export function ManageTeamsPage({ params }) {
  const { getFixture, changeFixture, selectCommunity, assignTeam, getPlayer, currentUser, players } = useApp();
  const fixture = getFixture(params.fixtureId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [side, setSide] = useState('A');
  if (!fixture) return null;
  const fixturePath = `/fixtures/${fixture.id}`;
  if (!canHostFixture(currentUser, fixture) || fixture.status !== 'scheduled' || (!fixture.startedAt && fixture.lineupLocked)) {
    return <Navigate to={fixturePath} replace />;
  }

  const { rsvpIds, waitlistIds = [], teams, capacity } = fixture;
  const teamCapacity = fixture.teamCapacity ?? fixture.playersPerSide ?? (capacity == null ? null : Math.ceil(capacity / 2));
  const confirmed = rsvpIds.map(getPlayer).filter(Boolean);
  const waiting = waitlistIds.map(getPlayer).filter(Boolean);
  const responded = new Set([...rsvpIds, ...waitlistIds]);
  const notJoined = players.filter(player => !responded.has(player.id) && (currentUser.isAdmin || player.isGuest));

  async function save(action) {
    setSaving(true);
    setError('');
    try { await action(); }
    catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }

  function addGuest(event) {
    event.preventDefault();
    save(async () => {
      await apiRequest(fixturePath + '/guests', { method: 'POST', body: JSON.stringify({ name, team: side }) });
      setName('');
      const result = await selectCommunity(fixture.communityId);
      if (!result.ok) setError('Player saved. Refresh to see the new roster.');
    });
  }

  function handleAssign(playerId, team) {
    const unassigning = teams[team].includes(playerId);
    save(() => assignTeam(fixture.id, playerId, unassigning ? null : team, unassigning ? team : undefined));
  }

  function renderAssignment(player, joining = false) {
    return <div className="team-assignment">
      {sides.map(side => {
        const selected = teams[side].includes(player.id);
        const sideFull = teamCapacity != null && teams[side].length >= teamCapacity;
        const matchFull = joining && capacity != null && rsvpIds.length >= capacity;
        return <button key={side} type="button" className={`attendance-team-${side.toLowerCase()}`}
          aria-label={joining ? `Add ${player.name} to Team ${side}` : `Team ${side} for ${player.name}`}
          aria-pressed={joining ? undefined : selected}
          disabled={saving || (!selected && (sideFull || matchFull))}
          onClick={() => handleAssign(player.id, side)}>{side}</button>;
      })}
    </div>;
  }

  return <>
    <header className="page-header">
      <Link className="back-btn" aria-label="Back to fixture" to={fixturePath}><ArrowLeft size={18} /></Link>
      <h1>Manage teams</h1>
    </header>
    <main className="page-content">
      <div className="team-management-counts">
        {sides.map(side => <div className={`attendance-team-${side.toLowerCase()}`} key={side}>
          <strong>Team {side}</strong>
          <span>{teams[side].length}{teamCapacity != null && ` / ${teamCapacity}`}</span>
        </div>)}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {fixture.startedAt && <Lineup busy={saving} match={fixture}
        change={data => save(() => changeFixture(fixture.id, 'lineup', { ...data, revision: fixture.revision }))} />}
      <form className="card player-tools" onSubmit={addGuest}>
        <h3><UserPlus size={17} /> Add a guest</h3>
        <small>Saved to this community for future matches. Check the player list before creating a new guest.</small>
        <div className="player-inputs">
          <input className="input-field" placeholder="Player name" aria-label="Guest name" required maxLength={80} value={name} onChange={e => setName(e.target.value)} />
          <select className="input-field" aria-label="Guest team" value={side} onChange={e => setSide(e.target.value)}>
            {sides.map(s => <option key={s} value={s}>Team {s}</option>)}
          </select>
          <button className="btn btn-primary" disabled={saving || !name.trim()}>Add</button>
        </div>
      </form>
      <AttendanceList label="Confirmed players" members={confirmed} empty="No players have joined this match yet."
        hint="Tap A or B to assign a player. Tap their current side again to remove them from the team."
        renderActions={renderAssignment} />
      {waiting.length > 0 && <AttendanceList label="Waitlist" members={waiting} />}
      <AttendanceList label={currentUser.isAdmin ? 'Not joined yet' : 'Available guests'} members={notJoined} empty="No available players."
        hint={currentUser.isAdmin ? 'Adding a player sends them a notification.' : undefined}
        renderActions={player => renderAssignment(player, true)} />
      {fixture.startedAt && <Link className="btn btn-primary" to={fixturePath + (fixture.liveTracking === false ? '/result' : '/live')}>Track Scores</Link>}
      <Link className="btn btn-secondary" to={fixturePath}>Done</Link>
    </main>
  </>;
}
