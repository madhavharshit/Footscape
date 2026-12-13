import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Crosshair, Footprints, Medal, Trophy, UsersRound } from 'lucide-react';
import { Dropdown } from './Dropdown';
import { useApp } from '../context/AppContext';
import { potmWinners, seasonAwards, seasonYear } from '../utils/communitySeason';

const icons = { goals: Footprints, assists: Crosshair, appearances: UsersRound, wins: Medal };

function useClock(deadlines) {
  const [now, setNow] = useState(Date.now);
  const nextClose = Math.min(...deadlines.filter(end => end > now));
  useEffect(() => {
    if (!Number.isFinite(nextClose)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, nextClose - Date.now()) + 10);
    return () => clearTimeout(timer);
  }, [nextClose]);
  return now;
}

export function SeasonAwards({ results, players, year, excluded }) {
  const now = useClock(results.map(match => Date.parse(match.potm?.closesAt)));
  const awards = seasonAwards(results, players, now);
  const pending = results.filter(match => Date.parse(match.potm?.closesAt) > now);
  const ongoing = Number(year) >= seasonYear(now) || pending.length > 0;
  return <section className="card match-honours" aria-labelledby="honours">
    <header><Trophy size={20} /><h3 id="honours">{year === 'all' ? 'All-time leaders' : 'Season awards'}</h3>
      <small>{year === 'all' ? 'All seasons' : ongoing ? 'Current leaders' : 'Winners'}</small></header>
    <div className="honour-grid">
      {awards.map(({ title, metric, value, leaders }) => {
        const Icon = icons[metric];
        return <article key={metric}>
          <Icon aria-hidden="true" size={22} /><h4>{title}</h4>
          <strong>{leaders.length ? leaders.slice(0, 2).map(player => player.name).join(' · ') : 'Unclaimed'}</strong>
          {leaders.length > 2 && <details><summary>+{leaders.length - 2} tied</summary>
            {leaders.slice(2).map(player => <div key={player.id}>{player.name}</div>)}</details>}
          <span>{value}</span>
        </article>;
      })}
    </div>
    {pending.length > 0 && <p>Voting open · {pending.map(match =>
      <Link key={match.id} to={'/fixtures/' + match.id + '/summary'}>{match.title} ↗ </Link>)}</p>}
    <details><summary>{results.length} counted · {excluded} {excluded === 1 ? 'friendly' : 'friendlies'} excluded · How it works</summary>
      <p>Only completed season matches count. Kickoff determines the calendar year in India. Admins can change a match’s category from its recap. Friendlies stay in your career stats.</p>
      <p>Players’ choice counts Player of the Match wins after voting closes. Tied winners each earn one win. Season awards can be shared, and zero totals earn no award.</p>
    </details>
  </section>;
}

export function MatchAwards({ fixture, players }) {
  const { currentUser, changeFixture } = useApp();
  const [selection, setSelection] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const { counts = {}, closesAt } = fixture.potm || {};
  const now = useClock([Date.parse(closesAt)]);
  const open = Date.parse(closesAt) > now;
  const eligible = players.some(player => player.id === currentUser.id);
  const choices = players.filter(player => player.id !== currentUser.id);
  const voted = players.find(player => player.id === fixture.myVote);
  const tally = players.filter(player => counts[player.id]).sort((a,b) => counts[b.id] - counts[a.id]);
  const total = tally.reduce((sum, player) => sum + counts[player.id], 0);
  const winners = potmWinners(fixture, now);
  const friendly = fixture.category === 'friendly';
  async function save(action, data) {
    setBusy(action);
    setError('');
    try {
      await changeFixture(fixture.id, action, data);
      if (action === 'potm') setSelection('');
    } catch (err) { setError(err.message); }
    finally { setBusy(''); }
  }

  return <section className="card match-honours" aria-labelledby="ballot-heading">
    <header><Medal size={22} /><h3 id="ballot-heading">Player of the match</h3>
      <small>{total} {total === 1 ? 'vote' : 'votes'}</small></header>
    {open ? <>
      <p>One vote per player. Change your pick until {new Date(closesAt).toLocaleString('en-IN', {
        day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
      })} IST. Ties share the award.</p>
      {eligible && choices.length ? <>
        <div className="vote-controls">
          <Dropdown label="Vote for another player" value={selection} onChange={setSelection} disabled={!!busy}
            options={[{ value: '', label: 'Choose a player' }, ...choices.map(player => ({
              value: player.id, label: player.name + ' · Team ' + player.team,
            }))]} />
          <button className="btn btn-primary" disabled={!!busy || !selection || selection === fixture.myVote}
            onClick={() => save('potm', { playerId: selection })}>
            {busy === 'potm' ? 'Saving…' : voted ? 'Change vote' : 'Cast vote'}
          </button>
        </div>
        <div role="status">{voted && <p key={voted.id} className="vote-saved">Your vote · {voted.name}</p>}</div>
      </> : <p>Only players on the teams can vote for another player.</p>}
    </> : <p role="status">{winners.length ? (winners.length > 1 ? 'Shared award' : 'Winner') + ' · ' +
      tally.filter(p => winners.includes(p.id)).map(p => p.name).join(' & ') : 'Voting closed without an award.'}</p>}
    {tally.map(player => <div className="vote-row" key={player.id}>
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
