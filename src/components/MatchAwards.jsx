import { useState } from 'react';
import { useClock } from '../utils/useClock';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Crosshair, Footprints, Medal, Trophy, UsersRound } from 'lucide-react';
import { MatchVote } from './MatchVote';
import { BottomSheet } from './BottomSheet';
import { CommunityPlayerName, PlayerLink } from './CommunityPlayer';
import { Avatar } from './shared';
import { Dropdown } from './Dropdown';
import { canHostFixture, useApp } from '../context/AppContext';
import { AdminConfirmation } from './AdminConfirmation';
import { potmWinners, seasonAwards, seasonYear } from '../utils/communitySeason';

const icons = { goals: Footprints, assists: Crosshair, appearances: UsersRound, wins: Medal };

function AwardCard({ award, memberIds }) {
  const [open, setOpen] = useState(false);
  const { title, metric, leaders, value } = award;
  const Icon = icons[metric];
  const label = leaders.length > 2 ? 'Shared award' : leaders.map(player => player.name).join(' · ') || 'Unclaimed';
  const [first] = leaders;
  const shared = leaders.length > 1;
  const available = leaders.some(player => memberIds.has(player.id));
  return <article>
    <Icon size={22} aria-hidden="true" /><h4>{title}</h4>
    <strong>{!available ? label : shared ?
      <button className="award-action" type="button" aria-haspopup="dialog" aria-label={title + ' · View all winners'}
        onClick={() => setOpen(true)}>{label}</button> :
      <PlayerLink className="award-action" id={first.id} aria-label={title + ' · ' + label}>{label}</PlayerLink>}
    </strong>
    <span>{value}</span>
    {open && <BottomSheet title={title + ' · ' + value} onClose={() => setOpen(false)}>
      <ul className="award-winners">
        {leaders.map(player => <li key={player.id}>
          {memberIds.has(player.id) ? <PlayerLink id={player.id}>
            <Avatar initials={player.initials} />
            <CommunityPlayerName name={player.name} nickname={player.nickname} />
          </PlayerLink> : <span>{player.name}</span>}
        </li>)}
      </ul>
    </BottomSheet>}
  </article>;
}

export function SeasonAwards({ results, players, year, memberIds }) {
  const now = useClock(results.map(match => Date.parse(match.potm?.closesAt)));
  const awards = seasonAwards(results, players, now);
  const pending = results.filter(match => Date.parse(match.potm?.closesAt) > now);
  const ongoing = Number(year) >= seasonYear(now) || pending.length > 0;
  return <section className="card match-honours" aria-labelledby="honours">
    <header><Trophy size={20} /><h3 id="honours">{year === 'all' ? 'All-time leaders' : 'Season awards'}</h3>
      <small>{year === 'all' ? 'All seasons' : ongoing ? 'Current leaders' : 'Winners'}</small></header>
    <div className="honour-grid">
      {awards.map(award => <AwardCard key={award.metric} award={award} memberIds={memberIds} />)}
    </div>
    {pending.length > 0 && <p>Voting open · {pending.map(match =>
      <Link key={match.id} to={'/fixtures/' + match.id + '/summary'}>{match.title} ↗ </Link>)}</p>}
  </section>;
}

function FinalPick({ fixture, players, busy, onSave, error }) {
  const [pick, setPick] = useState('');
  const [review, setReview] = useState(false);
  const player = players.find(p => p.id === pick);
  return <details className="potm-decision">
    <summary><Trophy size={16} aria-hidden="true" /> Choose final winner</summary>
    <p>This decision takes priority over the vote. You can choose anyone who played.</p>
    <div className="vote-controls">
      <Dropdown label="Final Player of the Match" value={player ? pick : ''} onChange={setPick} disabled={!!busy}
        options={[{ value: '', label: 'Choose a player' }, ...players.map(p => ({
          value: p.id, team: p.team, label: p.name + ' · Team ' + p.team,
        }))]} />
      <button type="button" className="btn btn-secondary" disabled={!!busy || !player}
        onClick={() => setReview(true)}>Review choice</button>
    </div>
    {review && player && <AdminConfirmation title="Confirm Player of the Match?"
      description={player.name + ' from Team ' + player.team + ' will be the final winner. Voting will close and this decision cannot be changed.'}
      actionLabel="Confirm winner" busy={!!busy} error={error} onCancel={() => setReview(false)}
      onConfirm={() => onSave('potm/final', { playerId: player.id, revision: fixture.revision })} />}
  </details>;
}

export function MatchAwards({ fixture, players }) {
  const { currentUser, changeFixture } = useApp();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const { counts = {}, closesAt, winnerId, decidedAt } = fixture.potm || {};
  const official = players.find(player => player.id === winnerId);
  const canDecide = !winnerId && players.length > 0 && canHostFixture(currentUser, fixture);
  const now = useClock([Date.parse(closesAt)]);
  const open = Date.parse(closesAt) > now;
  const choices = players.filter(player => player.id !== currentUser.id);
  const tally = players.filter(player => counts[player.id]).sort((a,b) => counts[b.id] - counts[a.id]);
  const total = tally.reduce((sum, player) => sum + counts[player.id], 0);
  const winners = potmWinners(fixture, now);
  const friendly = fixture.category === 'friendly';
  async function save(action, data) {
    setBusy(action);
    setError('');
    try {
      await changeFixture(fixture.id, action, data);
    } catch (err) { setError(err.message); }
    finally { setBusy(''); }
  }

  return <section className="card match-honours" aria-labelledby="ballot-heading">
    <header><Medal size={22} /><h3 id="ballot-heading">Player of the match</h3>
      <small>{decidedAt ? 'Voting closed' : <>{total} {total === 1 ? 'vote' : 'votes'}</>}</small></header>
    {official ? <div className="potm-winner" role="status">
      <Trophy size={23} aria-hidden="true" /><div><small>Final decision · Team {official.team}</small>
        <strong>{official.name}</strong></div>
    </div> : decidedAt ? <p role="status">The previous winner left the lineup. A new decision is needed.</p> : open ?
      <MatchVote key={fixture.myVote || 'new'} players={choices} closesAt={closesAt} myVote={fixture.myVote}
        busy={!!busy} onVote={playerId => save('potm', { playerId })} />
    : <p role="status">{winners.length ? (winners.length > 1 ? 'Shared award' : 'Winner') + ' · ' +
      tally.filter(p => winners.includes(p.id)).map(p => p.name).join(' & ') : 'Voting closed without an award.'}</p>}
    {canDecide && <FinalPick fixture={fixture} players={players} busy={busy} onSave={save} error={error} />}
    {!decidedAt && tally.map(player => <div className="vote-row" key={player.id}>
      <span>{winners.includes(player.id) && <Trophy size={15} />} {player.name}</span><strong>{counts[player.id]}</strong>
      <i aria-hidden="true" style={{ transform: 'scaleX(' + counts[player.id] / total + ')' }} />
    </div>)}
    <div className="result-category">
      <div><strong>{friendly ? 'Friendly' : 'Season match'} · {seasonYear(fixture.dateTime)}</strong>
        <p>{friendly ? 'Excluded from standings and awards.' : 'Counts toward standings and awards.'}</p></div>
      {currentUser.isAdmin && <button className="btn btn-secondary" disabled={!!busy}
        onClick={() => save('category', { category: friendly ? 'season' : 'friendly' })}>
        {busy === 'category' ? 'Saving…' : friendly ? 'Count in season' : 'Mark as friendly'}
      </button>}
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <Link to={'/leaderboards?scope=community&year=' + seasonYear(fixture.dateTime)}>View season awards <ArrowUpRight size={15} /></Link>
  </section>;
}
