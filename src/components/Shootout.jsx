import { useLayoutEffect, useRef, useState } from 'react';
import { Check, Trophy, Undo2, X } from 'lucide-react';
import { activePlayerCards } from '../utils/matchRecap';
import { availableTakers } from '../../backend/utils/penaltyRotation.mjs';
import './Shootout.css';

const sides = ['A', 'B'];

function KickMark({ kick, current, finished }) {
  const label = kick ? (kick.scored ? 'Hit' : 'Miss') : finished ? 'Not needed' : current ? 'Next kick' : 'Pending';
  return <span className="kick-mark" role="img" aria-label={label} data-result={label}>
    {kick ? (kick.scored ? <Check /> : <X />) : finished && '–'}
  </span>;
}

function TakerPicker({ match, getPlayer, busy, onAction }) {
  const [selected, select] = useState(null);
  const picker = useRef(null);
  useLayoutEffect(() => {
    if (selected) {
      picker.current.focus({ preventScroll: true });
      picker.current.scrollIntoView({ block: 'nearest' });
    }
  }, [selected]);
  const { nextTeam, kicks } = match.shootout;
  const cards = activePlayerCards(match.events);
  const teams = nextTeam ? [nextTeam] : sides;
  const takers = team => availableTakers(
    match.teams[team].filter(id => !cards.has(id) || cards.get(id).type === 'yellow-card'),
    kicks.filter(kick => kick.team === team).map(kick => kick.playerId),
  );
  if (selected) {
    const player = getPlayer(selected.id);
    return <div ref={picker} className="penalty-picker" tabIndex={-1} role="group" aria-labelledby="penalty-taker">
      <div className="penalty-taker">
        <h3 id="penalty-taker">
          <small className={selected.team === 'A' ? 'team-a-text' : 'team-b-text'}>Team {selected.team} to kick</small>
          {player?.name || 'Former player'}{player?.nickname && ' · ' + player.nickname}
        </h3>
        <button className="btn btn-secondary" disabled={busy} onClick={() => select(null)}>Change</button>
      </div>
      <div className="penalty-actions">
        <button className="btn btn-primary" disabled={busy}
          onClick={() => onAction('kick', { playerId: selected.id, scored: true })}><Check size={20} /> Hit</button>
        <button className="btn penalty-miss" disabled={busy}
          onClick={() => onAction('kick', { playerId: selected.id, scored: false })}><X size={20} /> Miss</button>
      </div>
    </div>;
  }
  return <div className="penalty-picker">
    <h3>{nextTeam ? 'Team ' + nextTeam + ' to kick' : 'Choose the first taker'}</h3>
    {teams.map(team => <div key={team}>
      {!nextTeam && <h4 className={team === 'A' ? 'team-a-text' : 'team-b-text'}>Team {team}</h4>}
      <div className="taker-list">
        {takers(team).map(id => {
          const player = getPlayer(id);
          const taken = kicks.filter(kick => kick.playerId === id).length;
          return <button key={id} type="button" disabled={busy} onClick={() => select({ id, team })}>
            <span>{player?.name || 'Former player'}{player?.nickname && ' · ' + player.nickname}</span>
            {taken > 0 && <small>{taken} taken</small>}
          </button>;
        })}
      </div>
    </div>)}
  </div>;
}

export function Shootout({ match, getPlayer, onAction, busy, error }) {
  const { kicks, score, nextTeam, winner } = match.shootout;
  const round = winner ? Math.ceil(kicks.length / 2) : Math.floor(kicks.length / 2) + 1;
  const sudden = round > 5;
  const phase = sudden ? 'Sudden death · Round ' + (round - 5) : 'Round ' + round + ' of 5';
  const last = kicks.at(-1);
  const name = kick => getPlayer(kick.playerId)?.name || 'Former player';
  return <section className="card penalty-panel" aria-label="Penalty shootout">
    <div className="penalty-heading" aria-live="polite" aria-atomic="true">
      <h2>Penalty shootout</h2>
      <strong>{winner ? 'Team ' + winner + ' wins' : phase}</strong>
    </div>
    <div className="penalty-board">
      {sudden && <p className="penalty-board-note">First five kicks + sudden death round {round - 5}</p>}
      {sides.map(team => {
        const attempts = kicks.filter(kick => kick.team === team);
        return <div className="penalty-row" key={team}>
          <strong className={team === 'A' ? 'team-a-text' : 'team-b-text'}>Team {team}</strong>
          <div className="penalty-marks">
            {Array.from({ length: 5 }, (_, index) => <KickMark key={index} kick={attempts[index]}
              finished={Boolean(winner)} current={nextTeam === team && attempts.length === index} />)}
            {sudden && <span className="sudden-kick" title={'Sudden death round ' + (round - 5)}>
              <KickMark kick={attempts[round - 1]} current={nextTeam === team} />
            </span>}
          </div>
          <b>{score[team]}</b>
        </div>;
      })}
    </div>
    {match.status !== 'completed' && <div className="penalty-status" role="status">
      {last && <span>{name(last)} · Team {last.team} · {last.scored ? 'Hit' : 'Miss'}</span>}
      {!winner && <span>{sudden ? 'A winner needs a lead after both kicks.' : 'Up to five kicks each, then sudden death if tied.'}</span>}
      {winner && kicks.length < 10 && <span>Team {winner === 'A' ? 'B' : 'A'} can no longer draw level.</span>}
      {!onAction && nextTeam && <strong>Team {nextTeam} to kick</strong>}
    </div>}
    {onAction && <>
      {winner ? <button className="btn btn-primary" disabled={busy} onClick={() => onAction('publish')}>
        <Trophy size={18} /> Publish result · Team {winner} wins
      </button> : <TakerPicker key={match.revision} match={match} getPlayer={getPlayer} busy={busy} onAction={onAction} />}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn-ghost penalty-undo" disabled={busy} onClick={() => onAction(last ? 'undo' : 'resume')}>
        <Undo2 size={16} /> {last ? 'Undo last kick' : 'Back to extra time'}
      </button>
    </>}
    {last && <details className="penalty-history">
      <summary>Kick history ({kicks.length})</summary>
      <ol>{kicks.map((kick, index) => <li key={index}>
        <span>{index < 10 ? 'Round ' + (1 + Math.floor(index / 2)) : 'SD ' + (Math.floor(index / 2) - 4)}</span>
        <b className={kick.team === 'A' ? 'team-a-text' : 'team-b-text'}>{kick.team}</b>
        <strong>{name(kick)}</strong>
        <KickMark kick={kick} />
      </li>)}</ol>
    </details>}
  </section>;
}
