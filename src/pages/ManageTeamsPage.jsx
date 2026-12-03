import { useState } from 'react';
import { ArrowLeft, Info } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { canHostFixture, useApp } from '../context/AppContext';

export function ManageTeamsPage({ params, navigate }) {
  const { getFixture, assignTeam, getPlayer, currentUser } = useApp();
  const fixture = getFixture(params.fixtureId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!fixture) return null;
  if (!canHostFixture(currentUser, fixture) || fixture.status !== 'scheduled') {
    return <Navigate to={`/fixtures/${fixture.id}`} replace />;
  }

  // Players who RSVPed
  const rsvpPlayers = fixture.rsvpIds.map(id => getPlayer(id)).filter(Boolean);
  const teamCapacity = fixture.teamCapacity ?? fixture.playersPerSide;

  // Categorise each
  const getTeam = (id) => {
    if (fixture.teams.A.includes(id)) return 'A';
    if (fixture.teams.B.includes(id)) return 'B';
    return null;
  };

  const unassigned = rsvpPlayers.filter(p => getTeam(p.id) === null);
  const teamA = rsvpPlayers.filter(p => getTeam(p.id) === 'A');
  const teamB = rsvpPlayers.filter(p => getTeam(p.id) === 'B');

  const handleAssign = async (playerId, team) => {
    setSaving(true);
    setError('');
    try { await assignTeam(fixture.id, playerId, getTeam(playerId) === team ? null : team); }
    catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  };

  const handleDone = () => navigate('fixture', { fixtureId: fixture.id });

  const PlayerCard = ({ player }) => {
    const team = getTeam(player.id);
    return (
      <div style={{
        display: 'grid',
        gridTemplateColumns: '32px 1fr 32px 8px 32px',
        alignItems: 'center',
        gap: 6,
        padding: '8px 0',
        borderBottom: '1px solid var(--border-light)',
      }}>
        {/* ← A button */}
        <button
          aria-label={`Team A for ${player.name}`} disabled={saving || (team !== 'A' && teamCapacity != null && teamA.length >= teamCapacity)} aria-pressed={team === 'A'} onClick={() => handleAssign(player.id, 'A')}
          style={{
            width: 32, height: 32, borderRadius: 8,
            border: `1.5px solid ${team === 'A' ? 'var(--blue)' : 'var(--border)'}`,
            background: team === 'A' ? 'var(--team-a-bg)' : 'none',
            color: team === 'A' ? 'var(--blue)' : 'var(--text-muted)',
            cursor: 'pointer', fontWeight: 700, fontSize: 13,
          }}
        >A</button>

        {/* Player info */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div className="avatar">{player.initials}</div>
          <span style={{ fontSize: 14, fontWeight: 500 }}>{player.name}</span>
        </div>

        {/* VS label */}
        <span style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>VS</span>

        {/* spacer */}
        <div />

        {/* B → button */}
        <button
          aria-label={`Team B for ${player.name}`} disabled={saving || (team !== 'B' && teamCapacity != null && teamB.length >= teamCapacity)} aria-pressed={team === 'B'} onClick={() => handleAssign(player.id, 'B')}
          style={{
            width: 32, height: 32, borderRadius: 8,
            border: `1.5px solid ${team === 'B' ? 'var(--red)' : 'var(--border)'}`,
            background: team === 'B' ? 'var(--team-b-bg)' : 'none',
            color: team === 'B' ? 'var(--red)' : 'var(--text-muted)',
            cursor: 'pointer', fontWeight: 700, fontSize: 13,
          }}
        >B</button>
      </div>
    );
  };

  return (
    <>
      <div className="page-header">
        <button className="back-btn" aria-label="Go back" onClick={() => navigate('fixture', { fixtureId: fixture.id })}>
          <ArrowLeft size={18} />
        </button>
        <h2 style={{ fontSize: 16 }}>Manage Teams</h2>
        <button
          onClick={handleDone} disabled={saving}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--green)', fontWeight: 700, fontSize: 15,
          }}
        >
          Done
        </button>
      </div>

      <div className="page-content">
        {/* Team counters */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 12, alignItems: 'center' }}>
          <div style={{
            background: 'var(--team-a-bg)', borderRadius: 'var(--radius-md)',
            padding: '12px', textAlign: 'center',
            border: '1.5px solid var(--border)',
          }}>
            <div style={{ color: 'var(--blue)', fontWeight: 800, fontSize: 22 }}>{teamA.length}{teamCapacity != null && ` / ${teamCapacity}`}</div>
            <div style={{ color: 'var(--blue)', fontSize: 12, fontWeight: 600 }}>Team A</div>
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: 13, fontWeight: 500, textAlign: 'center' }}>
            {unassigned.length} left
          </div>
          <div style={{
            background: 'var(--team-b-bg)', borderRadius: 'var(--radius-md)',
            padding: '12px', textAlign: 'center',
            border: '1.5px solid var(--border)',
          }}>
            <div style={{ color: 'var(--red)', fontWeight: 800, fontSize: 22 }}>{teamB.length}{teamCapacity != null && ` / ${teamCapacity}`}</div>
            <div style={{ color: 'var(--red)', fontSize: 12, fontWeight: 600 }}>Team B</div>
          </div>
        </div>

        {/* Column headers */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '32px 1fr 32px 8px 32px',
          gap: 6, paddingBottom: 4,
          borderBottom: '2px solid var(--border)',
        }}>
          <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: 'var(--blue)' }}>A</div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', paddingLeft: 8 }}>Player</div>
          <div />
          <div />
          <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: 'var(--red)' }}>B</div>
        </div>

        {/* Player list */}
        {rsvpPlayers.length === 0 ? (
          <div style={{ padding: '32px 0', textAlign: 'center' }}>
            <p style={{ color: 'var(--text-muted)' }}>No players have joined this match yet.</p>
          </div>
        ) : (
          <div>
            {rsvpPlayers.map(p => <PlayerCard key={p.id} player={p} />)}
          </div>
        )}

        {/* Hint */}
        {rsvpPlayers.length > 0 && (
          <div style={{
            display: 'flex', alignItems: 'flex-start', gap: 8,
            padding: '12px', background: 'var(--surface-2)',
            borderRadius: 'var(--radius-sm)',
          }}>
            <Info className="info-icon" size={17} />
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Tap A or B to assign a confirmed player. Tap again to unassign. Changes save automatically.
            </p>
          </div>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary" onClick={handleDone} disabled={saving}>
          {saving ? 'Saving…' : 'Done'}
        </button>
      </div>
    </>
  );
}
