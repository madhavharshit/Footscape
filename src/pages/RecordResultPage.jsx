import { CommunityPlayerName } from '../components/CommunityPlayer';
import { useState } from 'react';
import { ArrowLeft, ClipboardCheck, UsersRound } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { Avatar } from '../components/shared';
import { canHostFixture, useApp } from '../context/AppContext';
import './RecordResultPage.css';

const sides = ['A', 'B'];
const metrics = ['goals', 'assists'];

export function RecordResultPage({ params }) {
  const { getFixture, currentUser } = useApp();
  const fixture = getFixture(params.fixtureId);
  if (!fixture) return null;
  const path = `/fixtures/${fixture.id}`;
  if (fixture.status !== 'scheduled') return <Navigate to={`${path}/summary`} replace />;
  if (fixture.liveTracking !== false || !canHostFixture(currentUser, fixture)) return <Navigate to={path} replace />;
  return <ResultForm fixture={fixture} path={path} />;
}

function ResultForm({ fixture, path }) {
  const { changeFixture, getPlayer } = useApp();
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rosterReady = sides.every(side => fixture.teams[side].length);
  const valueFor = (id, metric) => draft[id]?.[metric] ?? '';
  const scoreFor = side => fixture.teams[side].reduce((sum, id) => sum + (Number(valueFor(id, 'goals')) || 0), 0);

  const update = (id, metric, value) => {
    setError('');
    setDraft(current => ({ ...current, [id]: { ...current[id], [metric]: value } }));
  };

  const submit = async event => {
    event.preventDefault();
    if (busy || !rosterReady) return;
    setError('');
    setBusy(true);
    const stats = sides.flatMap(side => fixture.teams[side].map(playerId => ({
      playerId, goals: Number(valueFor(playerId, 'goals')), assists: Number(valueFor(playerId, 'assists')),
    })));
    try { await changeFixture(fixture.id, 'result', { stats, revision: fixture.revision ?? 0 }); }
    catch (failure) { setError(failure.message || 'Couldn’t save the result. Please try again.'); }
    finally { setBusy(false); }
  };

  return <>
    <header className="page-header">
      <Link className="back-btn" to={path} aria-label="Back to fixture"><ArrowLeft size={18} /></Link>
      <h1>Record result</h1>
    </header>
    <form className="page-content result-form" onSubmit={submit} aria-busy={busy}>
      <section className="card result-overview">
        <div>
          <span className="section-label">Post-match stats</span>
          <h2>{fixture.title}</h2>
          <p>Enter goals and assists for the players who played. Blank fields count as zero.</p>
        </div>
        <div className="result-score" aria-label="Score preview">
          <span className="team-a-text"><small>Team A</small><strong>{scoreFor('A')}</strong></span>
          <span aria-hidden="true">–</span>
          <span className="team-b-text"><small>Team B</small><strong>{scoreFor('B')}</strong></span>
        </div>
      </section>
      <div className="result-lineups">
        {sides.map(side => <section className="card result-lineup" key={side}>
          <h3 className={side === 'A' ? 'team-a-text' : 'team-b-text'}>Team {side}</h3>
          {fixture.teams[side].length ? <>
            <div className="result-row result-head" aria-hidden="true"><span>Player</span><span>Goals</span><span>Assists</span></div>
            {fixture.teams[side].map(id => {
              const player = getPlayer(id);
              const name = player?.name ?? 'Former player';
              return <div className="result-row" key={id}>
                <div className="result-player"><Avatar initials={player?.initials ?? '?'} /><CommunityPlayerName name={name} nickname={player?.nickname} /></div>
                {metrics.map(metric => <input key={metric} className="input-field" type="number" inputMode="numeric"
                  min="0" step="1" placeholder="0" aria-label={`${metric === 'goals' ? 'Goals' : 'Assists'} for ${name}`}
                  value={valueFor(id, metric)} onChange={event => update(id, metric, event.target.value)} disabled={busy} />)}
              </div>;
            })}
          </> : <p>No players assigned to this team yet.</p>}
        </section>)}
      </div>
      {!rosterReady && <p className="attendance-hint">Assign at least one player to each team to save a result.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="result-actions">
        <Link className="btn btn-secondary" to={`${path}/teams`}><UsersRound size={17} aria-hidden="true" /> Manage teams</Link>
        <button className="btn btn-primary" type="submit" disabled={busy || !rosterReady}>
          <ClipboardCheck size={17} aria-hidden="true" /> {busy ? 'Saving…' : 'Save final result'}
        </button>
      </div>
    </form>
  </>;
}
