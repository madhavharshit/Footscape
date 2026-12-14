import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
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
  const { getFixture, assignTeam, getPlayer, currentUser, players } = useApp();
  const fixture = getFixture(params.fixtureId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!fixture) return null;
  const fixturePath = `/fixtures/${fixture.id}`;
  if (!canHostFixture(currentUser, fixture) || fixture.status !== 'scheduled' || fixture.startedAt || fixture.lineupLocked) {
    return <Navigate to={fixturePath} replace />;
  }

  const { rsvpIds, waitlistIds = [], teams, capacity } = fixture;
  const teamCapacity = fixture.teamCapacity ?? fixture.playersPerSide ?? (capacity == null ? null : Math.ceil(capacity / 2));
  const confirmed = rsvpIds.map(getPlayer).filter(Boolean);
  const waiting = waitlistIds.map(getPlayer).filter(Boolean);
  const responded = new Set([...rsvpIds, ...waitlistIds]);
  const notJoined = players.filter(player => !responded.has(player.id));

  async function handleAssign(playerId, team) {
    setSaving(true);
    setError('');
    const unassigning = teams[team].includes(playerId);
    try { await assignTeam(fixture.id, playerId, unassigning ? null : team, unassigning ? team : undefined); }
    catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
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
      <AttendanceList label="Confirmed players" members={confirmed} empty="No players have joined this match yet."
        hint="Tap A or B to assign a player. Tap their current side again to remove them from the team."
        renderActions={renderAssignment} />
      {waiting.length > 0 && <AttendanceList label="Waitlist" members={waiting} />}
      <AttendanceList label="Not joined yet" members={notJoined} empty="Everyone has a spot or is on the waitlist."
        hint={currentUser.isAdmin ? 'Adding a player sends them a notification.' : undefined}
        renderActions={currentUser.isAdmin ? player => renderAssignment(player, true) : undefined} />
      <Link className="btn btn-primary" to={fixturePath}>Done</Link>
    </main>
  </>;
}
