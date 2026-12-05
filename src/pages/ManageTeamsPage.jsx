import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { canHostFixture, useApp } from '../context/AppContext';
import { CommunityPlayerLink } from '../components/CommunityPlayer';
import '../components/FixtureAttendance.css';

const sides = ['A', 'B'];

function AttendanceList({ label, members, empty }) {
  return <section className="card team-management-panel" aria-label={label}>
    <h3>{label} <span>({members.length})</span></h3>
    {members.length ? <ul className="roster-players">
      {members.map(player => <li key={player.id}><CommunityPlayerLink player={player} showChevron /></li>)}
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
  if (!canHostFixture(currentUser, fixture) || fixture.status !== 'scheduled' || fixture.startedAt) {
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
    try { await assignTeam(fixture.id, playerId, teams[team].includes(playerId) ? null : team); }
    catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  }

  return <>
    <header className="page-header">
      <Link className="back-btn" aria-label="Back to fixture" to={fixturePath}><ArrowLeft size={18} /></Link>
      <h1>Manage Teams</h1>
    </header>
    <main className="page-content">
      <div className="team-management-counts">
        {sides.map(side => <div className={`attendance-team-${side.toLowerCase()}`} key={side}>
          <strong>Team {side}</strong>
          <span>{teams[side].length}{teamCapacity != null && ` / ${teamCapacity}`}</span>
        </div>)}
      </div>
      <section className="card team-management-panel" aria-label="Confirmed players" aria-busy={saving}>
        <h3>Confirmed players <span>({confirmed.length})</span></h3>
        {confirmed.length ? <>
          <p className="attendance-hint">Tap A or B to assign a player. Tap the selected side again to unassign them.</p>
          <ul className="roster-players">
            {confirmed.map(player => <li key={player.id}>
              <CommunityPlayerLink player={player} />
              <div className="team-assignment">
                {sides.map(side => {
                  const selected = teams[side].includes(player.id);
                  return <button key={side} type="button" className={`attendance-team-${side.toLowerCase()}`}
                    aria-label={`Team ${side} for ${player.name}`} aria-pressed={selected}
                    disabled={saving || (!selected && teamCapacity != null && teams[side].length >= teamCapacity)}
                    onClick={() => handleAssign(player.id, side)}>{side}</button>;
                })}
              </div>
            </li>)}
          </ul>
        </> : <p className="roster-empty">No players have joined this match yet.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
      {waiting.length > 0 && <AttendanceList label="Waitlist" members={waiting} />}
      <AttendanceList label="Not joined yet" members={notJoined} empty="Every community member has joined a team or the waitlist." />
      <Link className="btn btn-primary" to={fixturePath}>Done</Link>
    </main>
  </>;
}
