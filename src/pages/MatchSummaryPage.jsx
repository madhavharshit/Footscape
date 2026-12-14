import { useState } from 'react';
import { Lineup } from '../components/Lineup';
import { ViewSwitch } from '../components/ViewSwitch';
import { DeleteFixture } from '../components/DeleteFixture';
import { CommunityPlayerName, NicknameBadge } from '../components/CommunityPlayer';
import { ArrowLeft, CalendarDays, ChartNoAxesColumn, ChevronRight, Clock3, Goal, MapPin, MessageSquare, Pencil, UsersRound, Trophy, Undo2 } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { Avatar } from '../components/shared';
import { MatchPoster } from '../components/MatchPoster';
import { MatchAwards } from '../components/MatchAwards';
import { ShareButton } from '../components/ShareButton';
import { CardMark, PlayerCardStatus } from '../components/MatchCard';
import { useApp } from '../context/AppContext';
import { cardLabels, matchClock, matchRecap, playerCards, refereeLabels } from '../utils/matchRecap';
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
        <RecapDetails key={fixture.id} fixture={fixture} performances={performances} events={events} />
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

function RecapDetails({ fixture, performances, events }) {
  const { getPlayer } = useApp();
  const [view, setView] = useState('stats');
  const contributors = performances.filter(p => p.goals > 0 || p.assists > 0);
  const cards = playerCards(fixture.events);
  return <div className="recap-details">
    <ViewSwitch label="Match details" value={view} onChange={setView} options={[
      { value: 'stats', label: 'Player Stats', icon: ChartNoAxesColumn },
      { value: 'timeline', label: 'Match Timeline', icon: Clock3 },
    ]} />
    {view === 'stats' ? <section className="card recap-panel" key="stats" aria-label="Player stats">
      {contributors.length ? <table className="recap-stats" aria-label="Player stats">
        <thead><tr><th scope="col">Player</th><th scope="col">Goals</th><th scope="col">Assists</th></tr></thead>
        <tbody>{contributors.map(player => <tr key={player.id}>
          <th scope="row">
            <Link className="recap-player" to={'/players/' + player.id} state={{ fromFixture: '/fixtures/' + fixture.id + '/summary' }}>
              <Avatar initials={player.initials} />
              <span><CommunityPlayerName name={player.name} nickname={getPlayer(player.id)?.nickname} />
                <small className={player.team === 'A' ? 'team-a-text' : 'team-b-text'}>Team {player.team}</small>
                <PlayerCardStatus type={cards.get(player.id)} />
              </span>
              <ChevronRight size={15} aria-hidden="true" />
            </Link>
          </th>
          <td>{player.goals || '–'}</td><td>{player.assists || '–'}</td>
        </tr>)}</tbody>
      </table> : <p className="recap-empty">No goals or assists recorded.</p>}
    </section> : <section className="card recap-panel" key="timeline" aria-label="Match timeline">
      {events.length ? <ol className={fixture.liveTracking === false ? 'recap-timeline untimed' : 'recap-timeline'}>
        {events.map((event, index) => {
          const isGoal = event.type === 'goal';
          const card = cardLabels[event.type];
          const decision = refereeLabels[event.type];
          const Icon = decision ? Undo2 : isGoal ? Goal : MessageSquare;
          const iconClass = card ? event.type === 'yellow-card' ? 'recap-booking-icon' : 'recap-dismissal-icon' : '';
          const label = card || decision || (isGoal ? [event.team && `Team ${event.team}`, 'Goal'].filter(Boolean).join(' · ') : 'Match update');
          return <li key={event.id || index} className={event.overturned ? 'event-overturned' : isGoal ? 'recap-goal' : undefined}>
            {fixture.liveTracking !== false && <span className="recap-clock" aria-label={event.postMatch ? 'Post-match correction' : `Elapsed time ${matchClock(event.elapsedSeconds)}`}>{event.postMatch ? 'FT' : matchClock(event.elapsedSeconds)}</span>}
            <span className={`recap-event-icon ${iconClass}`}>{card ? <CardMark type={event.type} /> : <Icon size={16} aria-hidden="true" />}</span>
            <div><strong>{label}{event.overturned && (isGoal ? ' · Overturned' : ' · Revoked')}</strong>
              <p>{isGoal && event.scorer ? <CommunityPlayerName name={event.scorer} nickname={getPlayer(event.playerId)?.nickname} /> : <>{event.message}<NicknameBadge nickname={getPlayer(event.playerId)?.nickname} /></>}</p></div>
          </li>;
        })}
      </ol> : <p className="recap-empty">No events were recorded for this match.</p>}
    </section>}
  </div>;
}
