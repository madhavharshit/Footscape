import { useState } from 'react';
import { Lineup } from '../components/Lineup';
import { RecapDetails } from '../components/RecapDetails';
import { DeleteFixture } from '../components/DeleteFixture';
import { CommunityPlayerName } from '../components/CommunityPlayer';
import { ArrowLeft, CalendarDays, Goal, MapPin, Pencil, UsersRound, Trophy } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { MatchPoster } from '../components/MatchPoster';
import { MatchAwards } from '../components/MatchAwards';
import { ShareButton } from '../components/ShareButton';
import { useApp } from '../context/AppContext';
import { matchRecap } from '../utils/matchRecap';
import './MatchSummaryPage.css';

export function MatchSummaryPage({ params }) {
  const [editing, setEditing] = useState(false);
  const { community, getFixture, getStatus, getScore, getPlayer } = useApp();
  const fixture = getFixture(params.fixtureId);
  if (!fixture) return null;
  if (getStatus(fixture) !== 'past') {
    return <Navigate to={`/fixtures/${fixture.id}`} replace />;
  }

  const completed = fixture.status === 'completed';
  const cancelled = fixture.status === 'cancelled';
  const score = getScore(fixture);
  const { performances, awards, events } = matchRecap(fixture, getPlayer);
  const date = new Date(fixture.dateTime);
  const place = [fixture.venue, fixture.city].filter(Boolean).join(' · ');
  const hasScore = !cancelled && (completed || Boolean(fixture.result) || performances.some(player => player.goals > 0));
  const outcome = score.a === score.b ? 'Draw' : `Team ${score.a > score.b ? 'A' : 'B'} wins`;

  const admin = completed && community?.isAdmin;
  const path = '/fixtures/' + fixture.id;
  return <>
    <header className="page-header recap-header">
      <Link className="back-btn" to="/home" aria-label="Back to Home"><ArrowLeft size={18} /></Link>
      <h1>{cancelled ? 'Fixture details' : 'Match recap'}</h1>
      {admin && <button className="btn btn-secondary recap-edit" aria-expanded={editing}
        onClick={() => setEditing(!editing)}><Pencil size={15} /> Edit match</button>}
    </header>
    <main className="page-content recap-content">
      {admin && editing && <nav className="recap-admin" aria-label="Edit completed match">
        <Link className="btn btn-secondary" to={path + '/teams'}><UsersRound size={17} /> Manage teams</Link>
        <Link className="btn btn-primary" to={path + '/corrections'}><Goal size={17} /> Edit scores</Link>
        <Link className="btn btn-secondary" to={path + '/edit'}><Pencil size={16} /> Fixture details</Link>
      </nav>}
      <section className="card recap-scoreboard pitch-banner" aria-labelledby="recap-title">
        <span className={`badge ${completed ? 'badge-completed' : 'badge-past'}`}>{completed ? 'Full time' : cancelled ? 'Cancelled' : 'Abandoned'}</span>
        <h2 id="recap-title">{fixture.title}</h2>
        <div className="recap-meta">
          <span><CalendarDays size={15} aria-hidden="true" />{date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
          {place && <span><MapPin size={15} aria-hidden="true" />{place}</span>}
        </div>
        {hasScore && <div className="recap-scoreline">
          <div><span className="team-a-text">Team A</span><strong>{score.a}</strong></div>
          <span aria-hidden="true">–</span>
          <div><span className="team-b-text">Team B</span><strong>{score.b}</strong></div>
        </div>}
        <p className="recap-result">{cancelled ? 'The host called off this match before kickoff.' : completed ? outcome : hasScore ? 'Last recorded score' : 'No score has been recorded yet.'}</p>
      </section>

      {!cancelled && <>
        {performances.length > 0 && <Lineup match={fixture} displayOnly />}
        {completed && <MatchPoster match={fixture} community={community?.name} score={score} />}
        <RecapDetails getPlayer={getPlayer} key={fixture.id} fixture={fixture} performances={performances} events={events} />
      </>}

      {completed && <>
        <MatchAwards key={fixture.id} fixture={fixture} players={performances} />
      </>}
      {completed && <section className="card recap-award" aria-labelledby="recap-award-heading">
        <span className="recap-award-icon"><Trophy size={22} aria-hidden="true" /></span>
        <div>
          <h3 id="recap-award-heading">Top contributors</h3>
          {awards.length ? <>
            <ul>{awards.map(player => <li key={player.id}>
              <strong><CommunityPlayerName name={player.name} nickname={getPlayer(player.id)?.nickname} /></strong><span>{[
                player.goals && `${player.goals} ${player.goals === 1 ? 'goal' : 'goals'}`,
                player.assists && `${player.assists} ${player.assists === 1 ? 'assist' : 'assists'}`,
              ].filter(Boolean).join(' · ')}</span>
            </li>)}</ul>
            <p>{awards.length > 1 ? 'Joint leaders · ' : ''}Highest combined goals and assists.</p>
          </> : <p>No goals or assists recorded.</p>}
        </div>
      </section>}

      {!completed && <ShareButton title={fixture.title} match={fixture} label="Share" />}
      <DeleteFixture fixture={fixture} />
    </main>
  </>;
}
