import { useState } from 'react';
import { Crown, Move, Pencil, Star, UserRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { activePlayerCards, cardLabels } from '../utils/matchRecap';
import { potmWinners, seasonFixtures, seasonYear, summarizeSeason } from '../utils/communitySeason';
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

function SeasonForm({ player, date }) {
  const { fixtures, players, getScore } = useApp();
  const year = seasonYear(date);
  const results = seasonFixtures(fixtures, year);
  const form = summarizeSeason(results, players, getScore).players.find(p => p.id === player.id);
  if (!form) return null;
  return <div className="player-numbers" aria-label={year + ' community season'}>
    <div><small>{year} matches</small><strong>{form.appearances}</strong></div>
    <div><small>Goals</small><strong>{form.goals}</strong></div>
    <div><small>Assists</small><strong>{form.assists}</strong></div>
  </div>;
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

export function PlayerSheet({ match, spot, member, onClose, onMove, onCaptain, canScore, children }) {
  const { side, role, player } = spot;
  const [edit, setEdit] = useState(false);
  const past = match.status === 'completed';
  const now = useClock([Date.parse(match.potm?.closesAt)]);
  const winner = (match.winnerIds ?? potmWinners(match, now)).includes(player.id);
  const played = past || match.startedAt || match.score || canScore;
  const controls = !past || edit;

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
      {played ? <MatchNumbers player={player} match={match} editable={canScore && controls} />
        : member && <SeasonForm player={player} date={match.dateTime} />}
      {controls && (onMove || onCaptain) && <div className="player-tools-row">
        {onMove && <button type="button" className="btn btn-secondary" onClick={onMove}><Move size={16} />Move player</button>}
        {onCaptain && <button type="button" className="btn btn-secondary" onClick={onCaptain}>
          <Crown size={16} />{player.captain ? 'Remove captain' : 'Make captain'}</button>}
      </div>}
      <div className="player-tools-row">
        {past && canScore && <button type="button" className="btn btn-secondary" onClick={() => setEdit(!edit)}
          aria-pressed={edit}><Pencil size={16} />{edit ? 'Close editor' : 'Edit performance'}</button>}
        {member && <PlayerLink id={player.id} className="btn btn-primary"><UserRound size={16} />View profile</PlayerLink>}
      </div>
    </div>
  </BottomSheet>;
}
