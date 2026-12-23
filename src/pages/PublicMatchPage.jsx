import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, MapPin, Trophy, WifiOff } from 'lucide-react';
import { Brand } from '../components/Navigation';
import { LoadingState } from '../components/LoadingState';
import { PitchLineup } from '../components/Lineup';
import { RecapDetails } from '../components/RecapDetails';
import { MatchPoster } from '../components/MatchPoster';
import '../matchday.css';
import { MatchVote } from '../components/MatchVote';
import { useClock } from '../utils/useClock';
import { apiRequest, getAuthToken } from '../services/api';
import { Shootout } from '../components/Shootout';
import { matchClock, matchRecap, matchResult } from '../utils/matchRecap';
import './MatchSummaryPage.css';
import '../workspace.css';
import './PublicMatchPage.css';

function MatchTime({ match, received }) {
  const [time, setTime] = useState(received);
  useEffect(() => {
    if (match.paused || match.elapsed == null) return;
    const clock = setInterval(() => setTime(Date.now()), 1000);
    return () => clearInterval(clock);
  }, [match.elapsed, match.paused]);
  const status = { completed: 'Full time', abandoned: 'Abandoned', cancelled: 'Called off' }[match.status];
  if (match.shootout || (status && match.extraTimeStartedAt)) return <span className="watch-status">After extra time</span>;
  if (status || !match.startedAt) return <span className="watch-status">{status || 'Upcoming'}</span>;
  const delta = match.paused ? 0 : Math.max(0, Math.floor((time - received) / 1000));
  return <span className="watch-status" data-live={!match.paused}>
    {match.extraTimeStartedAt ? 'Extra time' : match.paused ? 'Paused' : match.liveTracking ? 'Live' : 'In play'}
    {match.elapsed != null && ' · ' + matchClock(match.elapsed + delta)}
  </span>;
}

function SharedVote({ mvp = false, vote, players, fixtureId, onSaved }) {
  const [busy, saving] = useState(false);
  const [error, setError] = useState('');
  const closes = Date.parse(vote.closesAt);
  const now = useClock([closes]);
  if (now >= closes || !getAuthToken()) return null;
  const choices = players.filter(p => vote.choices[p.id]).map(p => ({ ...p, id: vote.choices[p.id] }));
  async function submit(choiceKey) {
    saving(true);
    setError('');
    try {
      await apiRequest('/fixtures/' + fixtureId + (mvp ? '/mvp' : '/potm'), {
        method: 'PATCH', body: JSON.stringify({ choiceKey }),
      });
      onSaved(mvp ? undefined : choiceKey);
    } catch (failure) {
      setError(failure.message);
      if ([401, 403, 409].includes(failure.status)) onSaved();
    } finally { saving(false); }
  }
  return <section className="card match-honours" aria-label={mvp ? 'Team MVP' : 'Player of the match'}>
    <header><Trophy size={22} /><h3>{mvp ? 'Team MVP · Your teammates' : 'Player of the match'}</h3></header>
    <MatchVote key={vote.myVote || 'new'} players={choices} closesAt={vote.closesAt} myVote={vote.myVote}
      busy={busy} onVote={submit} />
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}

export function SpectatorView({ match, received, path, fixtureId, onSaved }) {
  const { players, score, status } = match;
  const names = new Map(players.map(player => [player.id, player]));
  const getPlayer = id => names.get(id);
  const { performances, events } = matchRecap(match, getPlayer);
  const pitch = players.length > 0 && <PitchLineup match={match} players={players} score={score} displayOnly />;
  const cancelled = status === 'cancelled';
  const place = [match.venue, match.city].filter(Boolean).join(' · ');
  const format = match.format || (match.playersPerSide && match.playersPerSide + ' a side');
  const result = status === 'completed' && score && matchResult(match, score);
  return <>
    <title>{match.title + ' · Footscape'}</title>
    <section className="card recap-scoreboard pitch-banner watch-board">
      <MatchTime match={match} received={received} />
      <h1>{match.title}</h1>
      <p>{[match.community || 'Public match', format].filter(Boolean).join(' · ')}</p>
      {score && (status !== 'scheduled' || !players.length || match.shootout) && <div className="recap-scoreline" aria-live="polite">
        <div><span className="team-a-text">Team A</span><strong>{score.a}</strong></div>
        <span aria-hidden="true">–</span>
        <div><span className="team-b-text">Team B</span><strong>{score.b}</strong></div>
      </div>}
      {result && <strong className="watch-result">{result}</strong>}
      <div className="recap-meta">
        <span><CalendarDays size={15} />{new Date(match.dateTime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
        {place && <span><MapPin size={15} />{place}</span>}
      </div>
    </section>
    {match.shootout && <Shootout match={match} getPlayer={getPlayer} />}
    {!cancelled && (score ?
      <RecapDetails publicView fixture={match} performances={performances} events={events} getPlayer={getPlayer}>
        {pitch}
      </RecapDetails> : pitch ||
        <p className="watch-note">{match.confirmed != null ? match.confirmed + ' confirmed · ' + 2 * match.playersPerSide + ' places' : 'Lineups will appear here as players pick their sides.'}</p>)}
    <MatchPoster match={match} score={score} community={match.community || 'Public match'} path={path + '/' + (match.revision ?? 0)} />
    {match.vote && <SharedVote vote={match.vote} players={performances} fixtureId={fixtureId} onSaved={onSaved} />}
    {match.mvpVote && <SharedVote mvp vote={match.mvpVote} players={performances} fixtureId={fixtureId} onSaved={onSaved} />}
    {match.mvpId && <div className="watch-winner">Team MVP <strong>{performances.find(p => p.id === match.mvpId)?.name}</strong></div>}
    {match.winner && <div className="watch-winner"><Trophy size={18} /> Player of the Match <strong>{match.winner}</strong></div>}
  </>;
}

export default function PublicMatchPage({ params: { kind, id, key } }) {
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  const path = '/share/' + [kind, id, key].map(encodeURIComponent).join('/');
  const game = kind === 'game';
  const destination = game ? '/venues/matches/' + id : '/fixtures/' + id + (snapshot?.match.status === 'completed' ? '/summary' : '');
  useEffect(() => {
    let stopped = false, timeout, request;
    async function refresh() {
      if (stopped || document.hidden || request) return;
      clearTimeout(timeout);
      request = new AbortController();
      const limit = setTimeout(() => request.abort(), 30000);
      let delay = 15000;
      try {
        const match = await apiRequest(path + '/data', { anonymous: game || !getAuthToken(), referrerPolicy: 'no-referrer', signal: request.signal });
        if (stopped) return;
        setSnapshot({ match, received: Date.now() });
        setError('');
        delay = match.status === 'scheduled' && match.startedAt ? 8000 :
          ['scheduled', 'open'].includes(match.status) ? 20000 : 60000;
      } catch (failure) {
        if (stopped) return;
        if (failure.status === 404) {
          stopped = true;
          setSnapshot(null);
          setError('This match link is unavailable. Ask the host for a new link.');
        } else {
          setError('Can’t refresh this match. Retrying shortly.');
        }
      } finally {
        request = null;
        clearTimeout(limit);
        if (!stopped) timeout = setTimeout(refresh, delay);
      }
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      stopped = true;
      clearTimeout(timeout);
      request?.abort();
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [path, attempt, game]);
  function refreshVote(choiceKey) {
    if (choiceKey) setSnapshot(previous => previous?.match.vote ? { ...previous, match: {
      ...previous.match, vote: { ...previous.match.vote, myVote: choiceKey },
    } } : previous);
    retry(n => n + 1);
  }
  return <div className="app-shell watch-page">
    <header className="watch-header">
      <Link to="/" aria-label="Footscape home"><Brand /></Link>
      {snapshot && <Link className="btn btn-secondary" to={destination}>{game && snapshot.match.status === 'open' ? 'Join match' : 'Open in app'}<ArrowUpRight size={16} /></Link>}
    </header>
    <main className="page-content recap-content">
      {error && <div className="watch-error" role="status"><WifiOff size={17} />{error}
        <button type="button" onClick={() => { setError(''); retry(n => n + 1); }}>Retry</button></div>}
      {snapshot ? <SpectatorView {...snapshot} path={path} fixtureId={id} onSaved={refreshVote} /> : !error && <LoadingState layout="match" label="Opening match…" />}
    </main>
  </div>;
}
