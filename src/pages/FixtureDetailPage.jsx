import { useState } from 'react';
import { ShareButton } from '../components/ShareButton';
import { ArrowLeft, CalendarDays, MapPin, BarChart3 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AvatarStack, StatusBadge } from '../components/shared';

export function FixtureDetailPage({ params, navigate }) {
  const { getFixture, getStatus, getScore, toggleRsvp, currentUser, getPlayer } = useApp();
  const fixture = getFixture(params.fixtureId);

  const [allActivity, setAllActivity] = useState(false);
  const status = getStatus(fixture);
  const score = getScore(fixture);
  const isRsvped = fixture.rsvpIds.includes(currentUser.id);

  const date = new Date(fixture.dateTime);
  const dateStr = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const timeStr = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  const handleLiveMatch = () => navigate('live', { fixtureId: fixture.id });
  const handleManageTeams = () => navigate('manage-teams', { fixtureId: fixture.id });

  const teamAssigned = fixture.teams.A.length > 0 || fixture.teams.B.length > 0;
  const canViewTeams = isRsvped && teamAssigned;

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

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
              <CalendarDays className="meta-icon" size={15} /> {dateStr} · {timeStr}
            </span>
            {fixture.venue && (
              <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                <MapPin className="meta-icon" size={15} /> {fixture.venue}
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

        {/* Players Joined */}
        <div className="card" style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h4>Players Joined ({fixture.rsvpIds.length})</h4>
          </div>

          {fixture.rsvpIds.length > 0 ? (
            <AvatarStack playerIds={fixture.rsvpIds} max={8} />
          ) : (
            <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>No players joined yet.</p>
          )}

          {/* RSVP button for members */}
          {(status === 'upcoming' || status === 'live') && (
            <div style={{ marginTop: 14 }}>
              {!currentUser.isAdmin && (
                <button
                  className={`btn btn-primary rsvp-button ${isRsvped ? 'rsvp-button--joined' : ''}`}
                  onClick={() => toggleRsvp(fixture.id)}
                  style={{ maxWidth: '100%' }}
                >
                  {isRsvped ? 'Joined · Tap to leave' : 'Join Match'}
                </button>
              )}
            </div>
          )}

          {/* Manage teams — admin */}
          {currentUser.isAdmin && (
            <button
              className="btn"
              onClick={handleManageTeams}
              style={{
                marginTop: 12, background: 'var(--green-light)',
                color: 'var(--green-dark)', fontWeight: 600,
              }}
            >
              Manage Teams
            </button>
          )}
        </div>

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

        {/* Activity */}
        {fixture.rsvpIds.length > 0 && (
          <div className="card" style={{ padding: '16px 20px' }}>
            <h4 style={{ marginBottom: 12 }}>Activity</h4>
            {(allActivity ? fixture.rsvpIds : fixture.rsvpIds.slice(0, 3)).map((id, i) => {
              const p = getPlayer(id);
              return p ? (
                <div key={id} style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '8px 0', borderBottom: i < 2 ? '1px solid var(--border-light)' : 'none',
                }}>
                  <div className="avatar">{p.initials}</div>
                  <span style={{ flex: 1, fontSize: 14 }}>
                    <strong>{p.name}</strong> joined the match
                  </span>
                </div>
              ) : null;
            })}
            {fixture.rsvpIds.length > 3 && (
              <button aria-expanded={allActivity} onClick={() => setAllActivity(open => !open)} className="btn-ghost" style={{ width: '100%', marginTop: 8, fontSize: 13, color: 'var(--green)' }}>
                {allActivity ? 'Show less' : 'View all activity'}
              </button>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {status === 'live' && currentUser.isAdmin && (
            <button className="btn btn-primary" onClick={handleLiveMatch}>
              <BarChart3 size={17} /> Manage Live Match
            </button>
          )}
          {fixture.status === 'completed' && (
            <button
              className="btn"
              onClick={() => navigate('summary', { fixtureId: fixture.id })}
              style={{ background: 'var(--green-light)', color: 'var(--green-dark)', fontWeight: 600 }}
            >
              View Match Summary
            </button>
          )}
          <ShareButton title={fixture.title} />
        </div>
      </div>
    </>
  );
}
