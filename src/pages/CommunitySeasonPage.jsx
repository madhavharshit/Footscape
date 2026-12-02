import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Dropdown } from '../components/Dropdown';
import { Avatar } from '../components/shared';
import { useApp } from '../context/AppContext';
import { rankPlayers, seasonYear, summarizeSeason } from '../utils/communitySeason';
import './CommunitySeasonPage.css';

const metrics = [
  { value: 'goals', label: 'Goals' },
  { value: 'assists', label: 'Assists' },
  { value: 'appearances', label: 'Appearances' },
];

export function CommunitySeasonPage() {
  const { community, fixtures, players, getScore } = useApp();
  if (!community) return <main className="page-content">
    <div className="venue-empty">
      <h2>Join a community to see its season</h2>
      <Link to="/connect" className="btn btn-secondary">Create or join a community</Link>
    </div>
  </main>;
  return <Season key={community.id} community={community} fixtures={fixtures} players={players} getScore={getScore} />;
}

function Season({ community, fixtures, players, getScore }) {
  const [year, setYear] = useState(null);
  const [metric, setMetric] = useState('goals');
  const finished = useMemo(() => fixtures.filter(fixture => fixture.status === 'completed')
    .sort((a, b) => new Date(b.dateTime) - new Date(a.dateTime)), [fixtures]);
  const years = [...new Set([seasonYear(Date.now()), ...finished.map(fixture => seasonYear(fixture.dateTime))])].sort((a, b) => b - a);
  const activeYear = year ?? String(finished.length ? seasonYear(finished[0].dateTime) : years[0]);
  const results = activeYear === 'all' ? finished : finished.filter(fixture => seasonYear(fixture.dateTime) === Number(activeYear));
  const season = summarizeSeason(results, players, getScore);
  const ranked = rankPlayers(season.players, metric);
  const memberIds = new Set(players.map(player => player.id));
  const metricLabel = metrics.find(option => option.value === metric).label;
  const stats = [
    { label: 'Completed matches', total: results.length },
    { label: 'Goals scored', total: season.goals },
    { label: 'Draws', total: season.draws },
  ];

  return <>
    <header className="page-header">
      <Link className="back-btn" to="/community" aria-label="Back to community"><ArrowLeft size={18} /></Link>
      <h1>Community season</h1>
      <span aria-hidden="true" style={{ width: 42 }} />
    </header>
    <main className="page-content season-content">
      <section className="card season-heading">
        <div><span className="season-kicker">{community.name}</span><h2>Season standings</h2></div>
        <Dropdown label="Season" value={activeYear} onChange={setYear}
          leadingIcon={<CalendarDays className="dropdown-leading-icon" size={15} aria-hidden="true" />}
          options={[...years.map(item => ({ value: String(item), label: String(item) })), { value: 'all', label: 'All seasons' }]} />
      </section>
      <dl className="season-totals">
        {stats.map(({ label, total }) => <div className="card" key={label}><dt>{label}</dt><dd>{total}</dd></div>)}
      </dl>
      <div className="season-columns">
        <section className="card season-panel" aria-labelledby="season-players">
          <div className="season-panel-heading"><h3 id="season-players"><Trophy size={19} aria-hidden="true" /> Player leaderboard</h3></div>
          <div className="season-metrics" role="group" aria-label="Rank players by">
            {metrics.map(option => <button type="button" key={option.value} className="btn btn-ghost"
              aria-pressed={metric === option.value} onClick={() => setMetric(option.value)}>{option.label}</button>)}
          </div>
          {ranked.length ? <ol className="season-rankings" aria-label={`Ranked by ${metricLabel.toLowerCase()}`}>
            {ranked.map(({ id, name, initials, rank, [metric]: total }) => <li key={id} className="season-row">
              <span className="season-rank" aria-label={`Rank ${rank}`}>{rank}</span>
              <Avatar initials={initials} />
              {memberIds.has(id) ? <Link className="season-player" to={`/players/${id}`}>{name}</Link> : <span className="season-player">{name}</span>}
              <strong className="season-score" aria-label={`${total} ${metricLabel.toLowerCase()}`}>{total}</strong>
            </li>)}
          </ol> : <p className="season-empty">Player stats appear once a match with assigned teams is completed.</p>}
        </section>
        <section className="card season-panel" aria-labelledby="season-results">
          <div className="season-panel-heading"><h3 id="season-results"><CalendarDays size={19} aria-hidden="true" /> Match results</h3></div>
          {results.length ? <ul className="season-results">
            {results.map(fixture => {
              const score = getScore(fixture);
              return <li key={fixture.id}>
                <Link className="season-row season-result" to={`/fixtures/${fixture.id}/summary`}>
                  <span><strong>{fixture.title}</strong><small>{new Date(fixture.dateTime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}</small></span>
                  <strong className="season-score" aria-label={`Team A ${score.a}, Team B ${score.b}`}>{score.a}–{score.b}</strong>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </li>;
            })}
          </ul> : <p className="season-empty">No completed matches in this season yet.</p>}
        </section>
      </div>
    </main>
  </>;
}
