import { useCommunitySwitch } from '../utils/useCommunitySwitch';
import { useEffect, useState } from 'react';
import { Medal, ArrowUpRight, UsersRound, CalendarDays, MapPin, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { canHostFixture, useApp } from '../context/AppContext';
import { Dropdown } from '../components/Dropdown';
import { NotificationCenter } from '../components/NotificationCenter';
import { BrandMark } from '../components/Navigation';
import { PitchPlay } from './AuthPitch';
import { FixtureTile } from '../components/shared';

function FixtureList({ title, fixtures, empty }) {
  return <section className="fixture-section">
    <h2>{title}<span>{fixtures.length}</span></h2>
    {fixtures.length ? fixtures.map(fixture => <FixtureTile key={fixture.id} fixture={fixture} />) : <p className="list-empty">{empty}</p>}
  </section>;
}

export function HomePage({ navigate }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const { fixtures, currentUser, community, communities, getScore, getStatus } = useApp();
  const { switching, switchCommunity, switchError } = useCommunitySwitch();
  const awaitingKickoff = fixtures.filter(fixture => getStatus(fixture) === 'upcoming');
  const future = awaitingKickoff.filter(fixture => Date.parse(fixture.dateTime) >= now)
    .sort((a, b) => Date.parse(a.dateTime) - Date.parse(b.dateTime));
  const overdue = awaitingKickoff.filter(fixture => Date.parse(fixture.dateTime) < now)
    .sort((a, b) => Date.parse(b.dateTime) - Date.parse(a.dateTime));
  const upcoming = [...future, ...overdue];
  const live = fixtures.filter(f => getStatus(f) === 'live');
  const past = fixtures.filter(f => getStatus(f) === 'past').sort((a, b) => new Date(b.dateTime) - new Date(a.dateTime));
  const ballots = past.filter(match => !match.myVote && Date.parse(match.potm?.closesAt) > now &&
    [...match.teams.A, ...match.teams.B].some(id => id !== currentUser.id));
  const next = live[0] || upcoming[0];
  const fixtureLabel = !next ? 'Your community' : live.length
    ? next.shootout ? 'Penalty shootout' : next.extraTimeStartedAt ? 'Extra time' : (next.liveTracking === false ? 'Recording scores' : 'Live now')
    : (future.length ? 'Next fixture' : 'Awaiting kickoff');
  const score = live.length ? getScore(next) : null;
  const otherLive = live.slice(1);
  const otherUpcoming = live.length ? upcoming : upcoming.slice(1);
  return <>
    <header className="page-header home-header"><h1><BrandMark />Matchday</h1>
      <NotificationCenter navigate={navigate} now={now} />
    </header>
    <main className="page-content home-content">
      <section className="matchday-hero pitch-banner" data-refreshing={switching}>
        <PitchPlay className="banner-play" />
        <div className="banner-copy">
          <span className="pitch-label" role="status">{switching ? 'Switching community…' : fixtureLabel}</span>
          <h2>{next?.title || community?.name || 'Find your crew.'}</h2>
          {next ? <><p><CalendarDays size={16} />{new Date(next.dateTime).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{next.venue && <span><MapPin size={15} />{next.venue}</span>}</p>
            <Link inert={switching} className="hero-action" to={'/fixtures/' + next.id}>View fixture <ArrowUpRight size={18} /></Link></> :
            <><p>{community ? 'Your next fixture will appear here.' : 'Create a community or join your teammates with an invite code.'}</p>
            <Link inert={switching} className="hero-action" to={community ? '/venues' : '/connect'}>{community ? 'Explore venues' : 'Create or join a community'} <ArrowUpRight size={18} /></Link></>}
        </div>
        {score && <div className="hero-score" aria-label="Live score">
          <span>Team A<b>{next.shootout?.score.A ?? score.a}</b></span>–<span>Team B<b>{next.shootout?.score.B ?? score.b}</b></span>
        </div>}
      </section>
      {community && <>
        <div className="home-toolbar">
          <Dropdown leadingIcon={<UsersRound className="dropdown-leading-icon" size={18} />} className="community-select" label="Current community" value={community.id}
            onChange={value => value === 'connect' ? navigate('/connect') : switchCommunity(value)} disabled={switching}
            options={[...communities.map(item => ({ value: item.id, label: item.name })), { value: 'connect', label: 'Create or join a community…' }]} />
          {canHostFixture(currentUser) && <Link inert={switching} className="btn btn-primary" to="/fixtures/new"><Plus size={17} /> Create fixture</Link>}
        </div>
        {switchError && <p className="form-error" role="alert">{switchError}</p>}
        {ballots.map(match => <Link inert={switching} className="open-ballot" key={match.id} to={'/fixtures/' + match.id + '/summary'}>
          <Medal size={19} /><span>Vote for Player of the Match · {match.title}</span><ArrowUpRight size={18} />
        </Link>)}
        <div className="fixture-columns" inert={switching}>
          {otherLive.length > 0 && <FixtureList title="Also in progress" fixtures={otherLive} />}
          {(otherUpcoming.length > 0 || !upcoming.length) && <FixtureList title="Upcoming fixtures" fixtures={otherUpcoming} empty="No upcoming fixtures scheduled." />}
          <FixtureList title="Past matches" fixtures={past} empty="Completed matches will appear here." />
        </div>
      </>}
    </main>
  </>;
}
