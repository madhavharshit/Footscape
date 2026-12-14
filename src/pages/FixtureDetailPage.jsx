import { Lineup } from '../components/Lineup';
import { CommunityPlayerLink } from '../components/CommunityPlayer';
import { FixtureAttendance } from '../components/FixtureAttendance';
import { MatchPoster } from '../components/MatchPoster';
import { ShareButton } from '../components/ShareButton';
import { useState } from 'react';
import { ArrowLeft, CalendarDays, MapPin, BarChart3, ClipboardList, Pencil, Play, XCircle } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { canHostFixture, useApp } from '../context/AppContext';
import { AdminConfirmation } from '../components/AdminConfirmation';
import { StatusBadge } from '../components/shared';

export function FixtureDetailPage({ params, navigate }) {
  const { community, getFixture, getStatus, getScore, currentUser, getPlayer, changeFixture } = useApp();
  const fixture = getFixture(params.fixtureId);
  const [callingOff, setCallingOff] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  if (!fixture) return null;
  const status = getStatus(fixture);
  if (status === 'past') return <Navigate to={`/fixtures/${fixture.id}/summary`} replace />;
  const score = getScore(fixture);
  const isRsvped = fixture.rsvpIds.includes(currentUser.id);
  const canHost = canHostFixture(currentUser, fixture);
  const liveTracking = fixture.liveTracking !== false;

  const date = new Date(fixture.dateTime);
  const dateStr = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const timeStr = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  const handleLiveMatch = () => navigate('live', { fixtureId: fixture.id });
  const handleManageTeams = () => navigate('manage-teams', { fixtureId: fixture.id });
  const saveKickoff = async (action) => {
    setError('');
    setPending(true);
    try {
      await changeFixture(fixture.id, action);
      if (action === 'start') handleLiveMatch();
    } catch (failure) {
      setError(failure.message);
    } finally { setPending(false); }
  };

  const teamAssigned = fixture.teams.A.length > 0 || fixture.teams.B.length > 0;
  const canViewTeams = status === 'live' && (isRsvped || canHost) && teamAssigned;

  return (
    <>
      <div className="page-header">
        <button className="back-btn" aria-label="Go back" onClick={() => navigate('home')}>
          <ArrowLeft size={18} />
        </button>
        <h1>Fixture details</h1>
      </div>

      <div className="page-content">
        <section className="pitch-banner fixture-overview">
          <div><StatusBadge status={status} /> <small className="match-type">{fixture.category === 'friendly' ? 'Friendly' : 'Season match'}</small></div>
          <h2>{fixture.title}</h2>
          {status === 'upcoming' && <p className="attendance-hint">{liveTracking
            ? 'The match starts when the host starts the timer.'
            : 'The host will record player stats after the match.'}</p>}

          <div className="fixture-facts">
            <span><CalendarDays size={16} /> {dateStr} · {timeStr}</span>
            {fixture.playersPerSide != null && <span>{fixture.playersPerSide} vs {fixture.playersPerSide}</span>}
            {(fixture.venue || fixture.city) && <span><MapPin size={16} />{[fixture.venue, fixture.city].filter(Boolean).join(' · ')}</span>}
          </div>
          {fixture.description && <p>{fixture.description}</p>}
          {status === 'live' && teamAssigned && <div className="hero-score">
            <span>Team A<b>{score.a}</b></span>–<span>Team B<b>{score.b}</b></span>
          </div>}
        </section>

        {status === 'upcoming' && canHost && <section className="card fixture-host-card" aria-label="Match controls">
          {liveTracking ? <button type="button" className="btn btn-primary" disabled={pending} onClick={() => saveKickoff('start')}>
            <Play size={17} /> {pending && !callingOff ? 'Starting…' : 'Start timer'}
          </button> : <button type="button" className="btn btn-primary" disabled={pending}
            onClick={() => navigate('record-result', { fixtureId: fixture.id })}><ClipboardList size={17} /> Record result</button>}
          <button type="button" className="btn btn-secondary" disabled={pending}
            onClick={() => navigate('edit-fixture', { fixtureId: fixture.id })}><Pencil size={17} /> Edit fixture</button>
          <button type="button" className="btn admin-danger-button" disabled={pending}
            onClick={() => { setError(''); setCallingOff(true); }}><XCircle size={17} /> Call off match</button>
        </section>}
        {error && !callingOff && <p className="form-error" role="alert">{error}</p>}
        {status === 'upcoming' && <FixtureAttendance fixture={fixture} onManageTeams={handleManageTeams} />}

        {canViewTeams && <Lineup match={fixture} />}
        {canViewTeams && (
          <details className="card" style={{ padding: '16px 20px' }}>
            <summary style={{ marginBottom: 12 }}>Team profiles</summary>
            {['A', 'B'].map((team) => (
              <div key={team} style={{ marginBottom: team === 'A' ? 14 : 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: team === 'A' ? 'var(--blue)' : 'var(--red)', marginBottom: 6 }}>
                  TEAM {team}
                </div>
                {fixture.teams[team].length ? fixture.teams[team].map((id) => {
                  const player = getPlayer(id);
                  return player ? (
                    <CommunityPlayerLink key={id} player={player} showChevron />
                  ) : null;
                }) : <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>No players assigned yet.</span>}
              </div>
            ))}
          </details>
        )}

        {/* Action buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {status === 'live' && <button className="btn btn-primary" onClick={handleLiveMatch}>
            <BarChart3 size={17} /> {canHost ? 'Manage Live Match' : 'View live stats and events'}
          </button>}
          {status === 'live' && canHost && <button className="btn btn-secondary" onClick={handleManageTeams}>Manage Teams</button>}
          {status === 'live' && <MatchPoster match={fixture} community={community?.name} />}
          <ShareButton title={fixture.title} />
        </div>
      </div>
      {callingOff && <AdminConfirmation title="Call off this match?"
        description="Team selection will close and the community will be notified."
        actionLabel="Call off match" danger busy={pending} error={error}
        onCancel={() => { setCallingOff(false); setError(''); }} onConfirm={() => saveKickoff('cancel')} />}
    </>
  );
}
