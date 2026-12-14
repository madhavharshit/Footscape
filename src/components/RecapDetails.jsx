import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Goal, MessageSquare, Undo2 } from 'lucide-react';
import { Avatar } from './shared';
import { MatchScore, MatchTabs } from './MatchTabs';
import { CommunityPlayerName, NicknameBadge } from './CommunityPlayer';
import { CardMark, PlayerCardStatus } from './MatchCard';
import { cardLabels, matchClock, playerCards, refereeLabels } from '../utils/matchRecap';

function PlayerEntry({ player, fixture, publicView, children }) {
  if (publicView) return <div className="recap-player">{children}</div>;
  return <Link className="recap-player" to={'/players/' + player.id} state={{ fromFixture: '/fixtures/' + fixture.id + '/summary' }}>
    {children}
  </Link>;
}

export function RecapDetails({ fixture, performances, events, getPlayer, children, publicView = false }) {
  const [view, setView] = useState('lineup');
  const live = fixture.status === 'scheduled';
  const cards = playerCards(fixture.events);
  const contributors = live ? performances : performances.filter(p => p.goals > 0 || p.assists > 0 || cards.has(p.id));
  return <div className="recap-details">
    <MatchTabs value={view} onChange={setView} live={live && fixture.liveTracking !== false} />
    {live && fixture.score && children && view !== 'lineup' && <MatchScore score={fixture.score} />}
    {view === 'lineup' ? children || <p className="recap-empty">No lineup recorded.</p>
      : view === 'stats' ? <section className="card recap-panel" key="stats" aria-label="Player stats">
      {contributors.length ? <table className="recap-stats" aria-label="Player stats">
        <thead><tr><th scope="col">Player</th><th scope="col">Goals</th><th scope="col">Assists</th></tr></thead>
        <tbody>{contributors.map(player => <tr key={player.id}>
          <th scope="row">
            <PlayerEntry player={player} fixture={fixture} publicView={publicView}>
              <Avatar initials={player.initials} />
              <span><CommunityPlayerName name={player.name} nickname={getPlayer(player.id)?.nickname} />
                <small className={player.team === 'A' ? 'team-a-text' : 'team-b-text'}>Team {player.team}</small>
                <PlayerCardStatus type={cards.get(player.id)} />
              </span>
            </PlayerEntry>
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
