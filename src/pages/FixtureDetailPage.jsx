import { FixtureAttendance } from '../components/FixtureAttendance';
import { ShareButton } from '../components/ShareButton';
import { useState } from 'react';
import { ArrowLeft, CalendarDays, MapPin, BarChart3, ClipboardList, Pencil, Play, XCircle } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { canHostFixture, useApp } from '../context/AppContext';
import { AdminConfirmation } from '../components/AdminConfirmation';
import { StatusBadge } from '../components/shared';

export function FixtureDetailPage({ params, navigate }) {
  const { getFixture, getStatus, getScore, currentUser, getPlayer, changeFixture } = useApp();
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
        <h2 style={{ fontSize: 16 }}>Fixture Details</h2>
        <span />
      </div>

      <div className="page-content">
        {/* Status + Title */}
        <div className="card" style={{ padding: '20px' }}>
          <StatusBadge status={status} />
          <h2 style={{ marginTop: 10, marginBottom: 12 }}>{fixture.title}</h2>
          {status === 'upcoming' && <p className="attendance-hint">{liveTracking
            ? 'The match starts when the host starts the timer.'
            : 'The host will record player stats after the match.'}</p>}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
              <CalendarDays className="meta-icon" size={15} /> {dateStr} · {timeStr}
            </span>
            {fixture.playersPerSide != null && <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
              {fixture.playersPerSide} vs {fixture.playersPerSide}
            </span>}
            {(fixture.venue || fixture.city) && (
              <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                <MapPin className="meta-icon" size={15} /> {[fixture.venue, fixture.city].filter(Boolean).join(' · ')}
              </span>
            )}
            {fixture.description && (
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>
                {fixture.description}
              </p>
            )}
          </div>

          {/* Score if not upcoming */}
          {status !== 'upcoming' && teamAssigned && (
            <div className={`fixture-score-card ${status === 'live' ? 'is-live' : ''}`} style={{
              marginTop: 16, padding: '14px',
              borderRadius: 'var(--radius-md)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16,
            }}>
              <div style={{ textAlign: 'center' }}>
                <div className="fixture-score-label" style={{ fontSize: 11, marginBottom: 4 }}>Team A</div>
                <span className="fixture-score-value" style={{ fontSize: 36, fontWeight: 800 }}>{score.a}</span>
              </div>
              <span className="fixture-score-separator" style={{ fontSize: 20 }}>–</span>
              <div style={{ textAlign: 'center' }}>
                <div className="fixture-score-label" style={{ fontSize: 11, marginBottom: 4 }}>Team B</div>
                <span className="fixture-score-value" style={{ fontSize: 36, fontWeight: 800 }}>{score.b}</span>
              </div>
            </div>
          )}
        </div>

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

        {canViewTeams && (
          <div className="card" style={{ padding: '16px 20px' }}>
            <h4 style={{ marginBottom: 12 }}>Teams</h4>
            {['A', 'B'].map((team) => (
              <div key={team} style={{ marginBottom: team === 'A' ? 14 : 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: team === 'A' ? 'var(--blue)' : '#ef4444', marginBottom: 6 }}>
                  TEAM {team}
                </div>
                {fixture.teams[team].length ? fixture.teams[team].map((id) => {
                  const player = getPlayer(id);
                  return player ? (
                    <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0' }}>
                      <div className="avatar" style={{ width: 28, height: 28, fontSize: 11 }}>{player.initials}</div>
                      <span style={{ fontSize: 14 }}>{player.name}</span>
                    </div>
                  ) : null;
                }) : <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>No players assigned yet.</span>}
              </div>
            ))}
          </div>
        )}

        {/* Action buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {status === 'live' && <button className="btn btn-primary" onClick={handleLiveMatch}>
            <BarChart3 size={17} /> {canHost ? 'Manage Live Match' : 'View live stats and events'}
          </button>}
          {status === 'live' && canHost && <button className="btn btn-secondary" onClick={handleManageTeams}>Manage Teams</button>}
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
