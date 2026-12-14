import { useState } from 'react';
import { AdminConfirmation } from '../components/AdminConfirmation';
import { Dropdown } from '../components/Dropdown';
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
  const [removal, setRemoval] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [guestError, setGuestError] = useState('');
  const [name, setName] = useState('');
  const [side, setSide] = useState('A');
  if (!fixture) return null;
  const fixturePath = `/fixtures/${fixture.id}`;
  const correcting = fixture.status === 'completed' && currentUser.isAdmin;
  const correctionRevision = correcting ? fixture.revision : undefined;
  const back = correcting ? fixturePath + '/summary' : fixturePath;
  if (!correcting && (!canHostFixture(currentUser, fixture) || fixture.status !== 'scheduled' || (!fixture.startedAt && fixture.lineupLocked))) {
    return <Navigate to={back} replace />;
  }

  const { rsvpIds, waitlistIds = [], teams, capacity } = fixture;
  const teamCapacity = fixture.teamCapacity ?? fixture.playersPerSide ?? (capacity == null ? null : Math.ceil(capacity / 2));
  const full = capacity != null && rsvpIds.length >= capacity;
  const teamOptions = sides.map(value => {
    const count = teams[value].length;
    const disabled = full || (teamCapacity != null && count >= teamCapacity);
    const spaces = teamCapacity == null ? '' : ' · ' + count + '/' + teamCapacity;
    return { value, team: value, disabled, label: 'Team ' + value + (disabled ? ' · Full' : spaces) };
  });
  const guestSide = teamOptions.find(t => !t.disabled && t.value === side) ?? teamOptions.find(t => !t.disabled);
  const confirmed = rsvpIds.map(id => getPlayer(id) ?? (correcting ? { id, name: 'Former player', initials: '?' } : null)).filter(Boolean);
  const waiting = waitlistIds.map(getPlayer).filter(Boolean);
  const responded = new Set([...rsvpIds, ...waitlistIds]);
  const notJoined = players.filter(player => !responded.has(player.id) && (currentUser.isAdmin || player.isGuest));

  async function save(action, report = setError) {
    setSaving(true);
    setError('');
    try { await action(); }
    catch (e) { report(e.message); }
    finally { setSaving(false); }
  }

  function addGuest(event) {
    event.preventDefault();
    if (!guestSide || saving || !name.trim()) return;
    setGuestError('');
    save(async () => {
      await apiRequest(fixturePath + '/guests', { method: 'POST', body: JSON.stringify({ name, team: guestSide.value, correctionRevision }) });
      setName('');
      const result = await selectCommunity(fixture.communityId);
      if (!result.ok) setGuestError('Player saved. Refresh to see the new roster.');
    }, setGuestError);
  }

  function handleAssign(playerId, team) {
    const unassigning = teams[team].includes(playerId);
    if (correcting && unassigning) {
      setRemoval({ playerId, team, correctionRevision });
      return;
    }
    save(() => assignTeam(fixture.id, playerId, unassigning ? null : team, unassigning ? team : undefined, correctionRevision));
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
      <Link className="back-btn" aria-label="Back to fixture" to={back}><ArrowLeft size={18} /></Link>
      <h1>Manage teams</h1>
    </header>
    {removal && <AdminConfirmation title={'Remove ' + (getPlayer(removal.playerId)?.name || 'this player') + ' from the result?'}
      description={'Their appearance and votes cast or received will be removed.' +
        (fixture.potm?.winnerId === removal.playerId ? ' You will need to choose a new Player of the Match.' : '')}
      actionLabel="Remove player" danger onCancel={() => setRemoval(null)}
      onConfirm={() => {
        setRemoval(null);
        save(() => assignTeam(fixture.id, removal.playerId, null, removal.team, removal.correctionRevision));
      }} />}
    <main className="page-content">
      <div className="team-management-counts">
        {sides.map(side => <div className={`attendance-team-${side.toLowerCase()}`} key={side}>
          <strong>Team {side}</strong>
          <span>{teams[side].length}{teamCapacity != null && ` / ${teamCapacity}`}</span>
        </div>)}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {correcting && <p className="attendance-hint">Full time · Changes save immediately. Recorded goals stay with the side that scored. Clear a player’s stats and cards before removing them.</p>}
      {(fixture.startedAt || correcting) && <Lineup busy={saving} match={fixture}
        change={data => save(() => changeFixture(fixture.id, 'lineup', { ...data, revision: fixture.revision, correctionRevision }))} />}
      <AttendanceList label="Confirmed players" members={confirmed} empty="No players have joined this match yet."
        hint="Tap A or B to assign a player. Tap their current side again to remove them from the team."
        renderActions={renderAssignment} />
      {waiting.length > 0 && <AttendanceList label="Waitlist" members={waiting} renderActions={correcting ? player => renderAssignment(player, true) : undefined} />}
      <AttendanceList label={currentUser.isAdmin ? 'Not joined yet' : 'Available guests'} members={notJoined} empty="No available players."
        hint={!correcting && currentUser.isAdmin ? 'Adding a player sends them a notification.' : undefined}
        renderActions={player => renderAssignment(player, true)} />
      <form className="card player-tools guest-entry" onSubmit={addGuest}>
        <h3><UserPlus size={18} aria-hidden="true" /> Add a guest</h3>
        <small>{guestSide ? 'Guests stay in your community for future matches.' : 'Both sides are full. Free a spot to add a guest.'}</small>
        <div className="guest-fields">
          <label>Player name
            <input className="input-field" placeholder="Enter a name" required maxLength={80} value={name}
              disabled={saving || !guestSide} onChange={e => setName(e.target.value)} />
          </label>
          <div>
            <label htmlFor="guest-team">Team</label>
            <Dropdown id="guest-team" label="Guest team" options={teamOptions} value={guestSide?.value ?? side}
              onChange={setSide} disabled={saving || !guestSide}
              leadingIcon={<span className={`guest-colour attendance-team-${(guestSide?.value ?? side).toLowerCase()}`} />} />
          </div>
          <button className="btn btn-primary" disabled={saving || !guestSide || !name.trim()}>Add guest</button>
        </div>
        {guestError && <p className="form-error" role="alert">{guestError}</p>}
      </form>
      {correcting && <Link className="btn btn-primary" to={fixturePath + '/corrections'}>Edit scores</Link>}
      {!correcting && fixture.startedAt && <Link className="btn btn-primary" to={fixturePath + (fixture.liveTracking === false ? '/result' : '/live')}>Track Scores</Link>}
      <Link className="btn btn-secondary" to={back}>Done</Link>
    </main>
  </>;
}
