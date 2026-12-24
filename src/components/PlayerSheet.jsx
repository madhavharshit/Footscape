import { useState } from 'react';
import { GoalBreakdown, GoalToggle } from './GoalBreakdown';
import { Crown, Star, UserRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { activePlayerCards, cardLabels } from '../utils/matchRecap';
import { recentForm } from '../utils/playerHistory';
import { usePlayerProfile } from '../utils/usePlayerProfile';
import { potmWinners } from '../utils/communitySeason';
import { useClock } from '../utils/useClock';
import { BottomSheet } from './BottomSheet';
import { PlayerLink } from './CommunityPlayer';
import { StatCounter } from './shared';
import { CardControl } from './CardControl';
import { CardMark } from './MatchCard';
import './PlayerSheet.css';

const positions = {
  GK: 'Goalkeeper', CB: 'Centre back', LCB: 'Left centre back', RCB: 'Right centre back',
  LB: 'Left back', RB: 'Right back', CM: 'Centre midfield', LM: 'Left midfield', RM: 'Right midfield',
  LCM: 'Left centre midfield', RCM: 'Right centre midfield', LS: 'Left striker', RS: 'Right striker',
  LW: 'Left wing', RW: 'Right wing', ST: 'Striker',
};

function PlayerHistory({ playerId, match }) {
  const [expanded, setExpanded] = useState(false);
  const { getScore } = useApp();
  // A corrected result can change both the player's totals and their record.
  const score = match.status === 'completed' && getScore(match);
  const refreshKey = score && [score.a, score.b, match.teams.A.includes(playerId),
    match.stats[playerId]?.goals, match.stats[playerId]?.assists].join('/');
  const { data, localOnly } = usePlayerProfile(playerId, false, refreshKey);
  if (!data) return null;
  const { stats, fixtures } = data;
  const recent = recentForm(fixtures, playerId, getScore);
  const heading = localOnly ? 'Community stats' : 'Career stats';
  return <section className="player-history" aria-label={heading}>
    <header>
      <h4>{heading}</h4>
      <span aria-label={stats.wins + ' wins, ' + stats.draws + ' draws, ' + stats.losses + ' losses'}>
        {stats.wins}W · {stats.draws}D · {stats.losses}L
      </span>
    </header>
    <dl>
      <div><dt>Matches</dt><dd>{stats.appearances}</dd></div>
      <div className="goal-cell"><dt><GoalToggle stats={stats} expanded={expanded}
        onToggle={() => setExpanded(value => !value)} /></dt><dd>{stats.goals}</dd></div>
      <div><dt>Assists</dt><dd>{stats.assists}</dd></div>
      <div><dt>Win rate</dt><dd>{stats.winRate}%</dd></div>
    </dl>
    {expanded && <GoalBreakdown stats={stats} />}
    {recent.length > 0 && <footer>
      <span>Form</span>
      <ol aria-label="Recent matches, newest last">
        {recent.map(({ id, label, result }) =>
          <li key={id} title={label} aria-label={label} data-result={result}>{result[0]}</li>)}
      </ol>
      <span>{stats.goalsPerMatch} goals/match</span>
    </footer>}
  </section>;
}

function MatchNumbers({ match, player, editable }) {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const card = activePlayerCards(match.events).get(player.id);
  const revision = match.status === 'completed' ? match.revision : undefined;
  async function save(action) {
    setError('');
    setBusy(true);
    try { await action(); }
    catch (failure) { setError(failure.message || 'Could not save this change.'); }
    finally { setBusy(false); }
  }
  const adjust = (field, delta) => save(() => app.updateStat(match.id, player.id, field, delta, revision));
  return <>
    <div className="player-numbers" data-editable={editable}>
      {['goals', 'assists'].map(field => <div key={field}>
        <small>{field === 'goals' ? 'Goals' : 'Assists'}</small>
        {editable ? <StatCounter label={field + ' for ' + player.name} value={player[field]} disabled={busy}
          onIncrement={() => adjust(field, 1)} onDecrement={() => adjust(field, -1)} /> :
          <strong>{player[field]}</strong>}
      </div>)}
      <div><small>Card</small>
        {editable ? <CardControl name={player.name} card={card} disabled={busy}
          onBook={() => save(() => app.issueMatchCard(match.id, player.id, 'yellow', revision))}
          onRevoke={eventId => save(() => app.overturnMatchEvent(match.id, eventId, revision))} />
          : card ? <span role="img" aria-label={cardLabels[card.type] || 'Yellow and red cards'}>
            <CardMark type={card.type} /></span> : <strong aria-label="No card">–</strong>}
      </div>
    </div>
    {editable && <p className="player-save" role="status">{busy ? 'Saving…' : 'Auto-save on · Hold the card to undo'}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </>;
}

export function PlayerSheet({ match, spot, member, onClose, onCaptain, canScore, children }) {
  const { side, role, player } = spot;
  const past = match.status === 'completed';
  const now = useClock([Date.parse(match.potm?.closesAt)]);
  const winner = (match.winnerIds ?? potmWinners(match, now)).includes(player.id);
  const played = past || match.startedAt || canScore || (match.status === 'abandoned' && match.score);

  return <BottomSheet title={played ? 'Match performance' : 'Player details'} onClose={onClose}>
    <div className="player-sheet" data-side={side} data-role={role}>
      <div className="player-identity">
        <div className="player-shirt">{children}</div>
        <div>
          <small>Team {side} · {positions[role] || role}{player.captain && ' · Captain'}</small>
          <h3>{player.name}</h3>
          {player.nickname && <p>{player.nickname}</p>}
        </div>
      </div>
      {winner && <strong className="player-medal"><Star size={16} fill="currentColor" />Player of the Match</strong>}
      {played && <MatchNumbers player={player} match={match} editable={canScore} />}
      {member && <PlayerHistory playerId={player.id} match={match} />}
      <div className="player-tools-row">
        {onCaptain && <button type="button" className="btn btn-secondary" onClick={onCaptain}>
          <Crown size={16} />{player.captain ? 'Remove captain' : 'Make captain'}</button>}
        {member && <PlayerLink id={player.id} className="btn btn-primary"><UserRound size={16} />View profile</PlayerLink>}
      </div>
    </div>
  </BottomSheet>;
}
