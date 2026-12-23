import { ViewSwitch } from '../components/ViewSwitch';
import { CommunityPlayerName, PlayerLink } from '../components/CommunityPlayer';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LoadingState } from '../components/LoadingState';
import { ArrowRight, CalendarDays, Globe2, MapPin, Trophy, UsersRound } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Dropdown } from '../components/Dropdown';
import { Brand } from '../components/Navigation';
import { Avatar } from '../components/shared';
import { useApp } from '../context/AppContext';
import { SeasonAwards } from '../components/MatchAwards';
import { seasonFixtures, rankPlayers, seasonYear, summarizeSeason } from '../utils/communitySeason';
import { apiRequest } from '../services/api';
import { cityOptions } from '../utils/cities';
import './LeaderboardsPage.css';

const metrics = [
  { value: 'goals', label: 'Goals' },
  { value: 'assists', label: 'Assists' },
  { value: 'appearances', label: 'Appearances' },
];

export function LeaderboardsPage() {
  const { currentUser, community, communities, selectCommunity, fixtures, players, getScore } = useApp();
  const [params, setParams] = useSearchParams();
  const requestedCity = params.get('city');
  const city = cityOptions.some(option => option.value === requestedCity) ? requestedCity : '';
  const [metric, setMetric] = useState('goals');
  const [switching, setSwitching] = useState(false);
  const [communityError, setCommunityError] = useState('');
  // City links shared before the scope parameter was added still open public results.
  const scope = params.get('scope');
  const communityView = scope === 'community' || (!scope && !requestedCity && Boolean(currentUser));

  async function chooseCommunity(id) {
    setSwitching(true);
    setCommunityError('');
    const result = await selectCommunity(id);
    if (!result.ok) setCommunityError(result.message);
    setSwitching(false);
  }

  return <>
    <header className="page-header">
      {!currentUser && <Link className="guest-brand" to="/about" aria-label="About Footscape"><Brand /></Link>}
      <h1>Leaderboards</h1>
      {!currentUser && <Link to="/auth?mode=login" className="leaderboard-sign-in">Sign in</Link>}
    </header>
    <main className="page-content season-content">
      <ViewSwitch label="Leaderboard scope" value={communityView ? 'community' : 'global'}
        onChange={scope => setParams({ scope })} options={[
          { value: 'community', label: 'Community', icon: UsersRound },
          { value: 'global', label: 'Global', icon: Globe2 },
        ]} />
      {communityView ? community ? <>
        <Season key={community.id} fixtures={fixtures} players={players} getScore={getScore}
          metric={metric} setMetric={setMetric} community={community} communities={communities}
          switching={switching} chooseCommunity={chooseCommunity} communityError={communityError} />
      </> : <section className="venue-empty">
        <h2>{currentUser ? 'Join a community to see its standings' : 'Sign in to see your community standings'}</h2>
        <Link to={currentUser ? '/connect' : '/auth?mode=login'} className="btn btn-secondary">{currentUser ? 'Create or join a community' : 'Sign in'}</Link>
      </section> : <>
        <section className="card season-heading">
          <div><span className="season-kicker">Public matches</span><h2>Global standings</h2><p>Results from completed public venue matches.</p></div>
          <Dropdown label="Filter by city" value={city} onChange={value => setParams(value ? { scope: 'global', city: value } : { scope: 'global' })}
            leadingIcon={<MapPin className="dropdown-leading-icon" size={15} aria-hidden="true" />}
            options={[{ value: '', label: 'All cities' }, ...cityOptions]} />
        </section>
        <GlobalStandings key={city} city={city} metric={metric} setMetric={setMetric} />
      </>}
    </main>
  </>;
}

function GlobalStandings({ city, metric, setMetric }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const query = city ? `?city=${encodeURIComponent(city)}` : '';
    let controller;
    function refresh() {
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      apiRequest(`/leaderboards/global${query}`, { signal }).then(result => {
        if (!signal.aborted) { setData(result); setError(''); }
      }).catch(failure => {
        if (!signal.aborted) setError(failure.message);
      });
    }
    refresh();
    const interval = setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller?.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [city, retry]);

  if (error && !data) return <section className="venue-empty" role="alert">
    <strong>Couldn’t load the global standings</strong>
    <button className="btn btn-secondary" onClick={() => setRetry(value => value + 1)}>Try again</button>
  </section>;
  if (!data) return <LoadingState layout="list" label="Loading global standings…" />;
  return <>
    <SeasonTotals stats={[{ label: 'Completed matches', total: data.matches }, { label: 'Ranked players', total: data.players.filter(player => player[metric] > 0).length }]} />
    {error && <p className="form-error" role="status">Couldn’t refresh the rankings. Showing the last loaded results.</p>}
    <PlayerStandings players={data.players} metric={metric} setMetric={setMetric} publicCity={city}
      empty={city ? `No public venue results from ${city} yet.` : 'No public venue results have been recorded yet.'} />
  </>;
}

function SeasonTotals({ stats }) {
  return <dl className="season-totals">
    {stats.map(({ label, total }) => <div className="card" key={label}><dt>{label}</dt><dd>{total}</dd></div>)}
  </dl>;
}

// Keep a player in sight as live scores or a different metric reorder the table.
function useRankMotion() {
  const list = useRef(null);
  const positions = useRef(new Map());
  useLayoutEffect(() => {
    const previous = positions.current;
    const next = new Map();
    const rows = list.current?.children;
    if (rows && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const row of rows) next.set(row, row.offsetTop);
      for (const [row, top] of next) {
        if (!previous.has(row) || top === previous.get(row) || !row.animate) continue;
        const delta = previous.get(row) - top;
        row.animate([{ translate: '0 ' + delta + 'px' }, { translate: '0 0' }],
          { duration: 380, easing: 'cubic-bezier(.2,.75,.25,1)' });
      }
    }
    positions.current = next;
  });
  return list;
}

function PlayerStandings({ players, metric, setMetric, memberIds, publicCity, empty }) {
  const list = useRankMotion();
  const ranked = rankPlayers(players, metric);
  const label = metrics.find(item => item.value === metric).label.toLowerCase();
  return <section className="card season-panel" aria-labelledby="season-players">
    <div className="season-panel-heading"><h3 id="season-players"><Trophy size={19} aria-hidden="true" /> Player leaderboard</h3></div>
    <div className="season-metrics" role="group" aria-label="Rank players by">
      {metrics.map(option => <button type="button" key={option.value} className="btn btn-ghost"
        aria-pressed={metric === option.value} onClick={() => setMetric(option.value)}>{option.label}</button>)}
    </div>
    {ranked.length ? <ol ref={list} className="season-rankings" aria-label={`Ranked by ${label}`}>
      {ranked.map(({ id, name, initials, nickname, rank, [metric]: total }) => <li key={id} className="season-row">
        <span className="season-rank" data-leading={rank === 1} aria-label={`Rank ${rank}`}>{rank}</span>
        <Avatar initials={initials} />
        {publicCity !== undefined || memberIds?.has(id) ? <PlayerLink className="season-player" id={id} publicProfile={publicCity !== undefined}>
          <CommunityPlayerName name={name} nickname={publicCity === undefined ? nickname : undefined} /></PlayerLink>
          : <span className="season-player">{name}</span>}
        <strong key={metric} className="season-score" aria-label={`${total} ${label}`}>{total}</strong>
      </li>)}
    </ol> : <p className="season-empty">{players.length ? `No ${label} recorded yet.` : empty}</p>}
  </section>;
}

function Season({ fixtures, players, getScore, metric, setMetric, community, communities, switching, chooseCommunity, communityError }) {
  const [params, setParams] = useSearchParams();
  const year = params.get('year');
  const setYear = year => setParams({ scope: 'community', year }, { replace: true });
  const [currentYear] = useState(() => seasonYear(Date.now()));
  const finished = useMemo(() => fixtures.filter(fixture => fixture.status === 'completed')
    .sort((a, b) => new Date(b.dateTime) - new Date(a.dateTime)), [fixtures]);
  const years = [...new Set([currentYear, ...finished.map(fixture => seasonYear(fixture.dateTime))])].sort((a, b) => b - a);
  const defaultYear = finished.length ? seasonYear(finished[0].dateTime) : currentYear;
  const activeYear = year === 'all' || years.includes(Number(year)) ? year : String(defaultYear);
  const results = seasonFixtures(finished, activeYear);
  const history = activeYear === 'all' ? finished : finished.filter(fixture => seasonYear(fixture.dateTime) === Number(activeYear));
  const season = summarizeSeason(results, players, getScore);
  const memberIds = new Set(players.map(player => player.id));
  const stats = [
    { label: 'Season matches', total: results.length },
    { label: 'Goals scored', total: season.goals },
    { label: 'Draws', total: season.draws },
  ];

  return <>
      <section className="card season-heading">
        <div><span className="season-kicker">Community</span><h2>{community.name}</h2></div>
        <div className="season-filters">
          <Dropdown label="Filter by community" value={community.id} disabled={switching} onChange={chooseCommunity}
            options={communities.map(item => ({ value: item.id, label: item.name }))} />
          <Dropdown label="Season" value={activeYear} onChange={setYear} disabled={switching}
            leadingIcon={<CalendarDays className="dropdown-leading-icon" size={15} aria-hidden="true" />}
            options={[...years.map(item => ({ value: String(item), label: String(item) })), { value: 'all', label: 'All seasons' }]} />
        </div>
      </section>
      {communityError && <p className="form-error" role="alert">{communityError}</p>}
      <SeasonTotals stats={stats} />
      <div className="season-columns">
        <div className="season-stack">
          <PlayerStandings players={season.players} metric={metric} setMetric={setMetric} memberIds={memberIds}
            empty="Player stats appear once a season match with assigned teams is completed." />
          <SeasonAwards memberIds={memberIds} key={activeYear} results={results} players={season.players} year={activeYear} />
        </div>
        <section className="card season-panel" aria-labelledby="season-results">
          <div className="season-panel-heading"><h3 id="season-results"><CalendarDays size={19} aria-hidden="true" /> Match results</h3></div>
          {history.length ? <ul className="season-results">
            {history.map(fixture => {
              const score = getScore(fixture);
              return <li key={fixture.id}>
                <Link className="season-row season-result" to={`/fixtures/${fixture.id}/summary`}>
                  <span><strong>{fixture.title}</strong><small>{fixture.category === 'friendly' ? 'Friendly' : 'Season'} · {new Date(fixture.dateTime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}</small></span>
                  <strong className="season-score" aria-label={fixture.shootout ? undefined : `Team A ${score.a}, Team B ${score.b}`}>{score.a}–{score.b}
                    {fixture.shootout && <small>Pens {fixture.shootout.score.A}–{fixture.shootout.score.B}</small>}
                  </strong>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </li>;
            })}
          </ul> : <p className="season-empty">No completed matches in this season yet.</p>}
        </section>
      </div>
  </>;
}
