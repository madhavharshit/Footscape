import { useEffect, useRef, useState } from 'react';
import { Medal, ArrowUpRight, UsersRound, Bell, CalendarDays, CheckCheck, ListMinus, MapPin, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Dropdown } from '../components/Dropdown';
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
  const { fixtures, currentUser, community, communities, selectCommunity, getScore, getStatus, notifications, markNotificationRead,
    markAllNotificationsRead, clearOlderNotifications } = useApp();
  const [showNotifications, setShowNotifications] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearStatus, setClearStatus] = useState('');
  const [clearError, setClearError] = useState('');
  const notificationBox = useRef(null);
  const trigger = useRef(null);
  const clearStatusText = useRef(null);
  useEffect(() => {
    if (clearStatus) clearStatusText.current?.focus();
  }, [clearStatus]);
  useEffect(() => {
    if (!showNotifications) return;
    const dismiss = event => {
      if (event.key === 'Escape') { setShowNotifications(false); trigger.current?.focus(); }
      if (event.type === 'pointerdown' && !notificationBox.current?.contains(event.target)) setShowNotifications(false);
    };
    document.addEventListener('keydown', dismiss);
    document.addEventListener('pointerdown', dismiss);
    return () => { document.removeEventListener('keydown', dismiss); document.removeEventListener('pointerdown', dismiss); };
  }, [showNotifications]);
  const unreadCount = notifications.filter(item => !item.read).length;
  const awaitingKickoff = fixtures.filter(fixture => getStatus(fixture) === 'upcoming');
  const future = awaitingKickoff.filter(fixture => Date.parse(fixture.dateTime) >= now)
    .sort((a, b) => Date.parse(a.dateTime) - Date.parse(b.dateTime));
  const overdue = awaitingKickoff.filter(fixture => Date.parse(fixture.dateTime) < now)
    .sort((a, b) => Date.parse(b.dateTime) - Date.parse(a.dateTime));
  const upcoming = [...future, ...overdue];
  const live = fixtures.filter(f => getStatus(f) === 'live');
  const past = fixtures.filter(f => getStatus(f) === 'past').sort((a, b) => new Date(b.dateTime) - new Date(a.dateTime));
  const ballots = past.filter(match => !match.myVote && Date.parse(match.potm?.closesAt) > now &&
    [...match.teams.A, ...match.teams.B].includes(currentUser.id) && match.teams.A.length + match.teams.B.length > 1);
  const next = live[0] || upcoming[0];
  const score = live.length ? getScore(next) : null;
  const otherLive = live.slice(1);
  const otherUpcoming = live.length ? upcoming : upcoming.slice(1);
  const openNotification = async item => {
    if (!item.read) await markNotificationRead(item.id).catch(() => {});
    setShowNotifications(false);
    if (item.communityId && item.communityId !== community?.id) await selectCommunity(item.communityId);
    if (item.fixtureId) navigate('fixture', { fixtureId: item.fixtureId });
  };
  const clearOlder = async () => {
    setClearing(true);
    setClearStatus('');
    setClearError('');
    try {
      await clearOlderNotifications();
      setClearStatus('Kept the latest 3 notifications.');
    } catch (failure) {
      setClearError(failure.message || 'Couldn’t clear older notifications.');
    } finally { setClearing(false); }
  };

  return <>
    <header className="page-header home-header"><h1><BrandMark />Matchday</h1>
      <div ref={notificationBox} className="notification-box">
        <button ref={trigger} className="btn-ghost notification-trigger" onClick={() => { setClearStatus(''); setClearError(''); setShowNotifications(open => !open); }} aria-label="Notifications" aria-expanded={showNotifications}>
          <Bell size={20} />{unreadCount > 0 && <span className="notification-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}
        </button>
        {showNotifications && <section className="notification-panel" aria-label="Notifications">
          <div className="notification-panel-header"><strong>Notifications</strong>{unreadCount > 0 && <button onClick={markAllNotificationsRead}><CheckCheck size={16} /> Mark all read</button>}</div>
          {notifications.length ? <div className="notification-list">{notifications.map(item => <button key={item.id} className={'notification-item' + (item.read ? '' : ' is-unread')} onClick={() => openNotification(item)}>
            <span className="notification-dot" /><span><strong>{item.title}</strong><small>{item.message}</small></span></button>)}</div> : <p className="notification-empty">New fixtures and match reminders will appear here.</p>}
          {(notifications.length > 3 || clearStatus || clearError) && <footer className="notification-footer">
            {clearStatus && <p role="status" tabIndex={-1} ref={clearStatusText}>{clearStatus}</p>}
            {clearError && <p className="form-error" role="alert">{clearError}</p>}
            {notifications.length > 3 && <button type="button" className="btn btn-secondary" disabled={clearing}
              onClick={clearOlder}><ListMinus size={16} /> {clearing ? 'Clearing…' : 'Clear older · Keep latest 3'}</button>}
          </footer>}
        </section>}
      </div>
    </header>
    <main className="page-content home-content">
      <section className="matchday-hero pitch-banner">
        <PitchPlay className="banner-play" />
        <div className="banner-copy">
          <span className="pitch-label">{next ? (live.length ? (next.liveTracking === false ? 'Recording scores' : 'Live now') : future.length ? 'Next fixture' : 'Awaiting kickoff') : 'Your community'}</span>
          <h2>{next?.title || community?.name || 'Find your crew.'}</h2>
          {next ? <><p><CalendarDays size={16} />{new Date(next.dateTime).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{next.venue && <span><MapPin size={15} />{next.venue}</span>}</p>
            <Link className="hero-action" to={'/fixtures/' + next.id}>View fixture <ArrowUpRight size={18} /></Link></> :
            <><p>{community ? 'Your next fixture will appear here.' : 'Create a community or join your teammates with an invite code.'}</p>
            <Link className="hero-action" to={community ? '/venues' : '/connect'}>{community ? 'Explore venues' : 'Create or join a community'} <ArrowUpRight size={18} /></Link></>}
        </div>
        {score && <div className="hero-score" aria-label="Live score">
          <span>Team A<b>{score.a}</b></span>–<span>Team B<b>{score.b}</b></span>
        </div>}
      </section>
      {community && <>
        <div className="home-toolbar">
          <Dropdown leadingIcon={<UsersRound className="dropdown-leading-icon" size={18} />} className="community-select" label="Current community" value={community.id}
            onChange={value => value === 'connect' ? navigate('/connect') : selectCommunity(value)}
            options={[...communities.map(item => ({ value: item.id, label: item.name })), { value: 'connect', label: 'Create or join a community…' }]} />
          {currentUser.isAdmin && <Link className="btn btn-primary" to="/fixtures/new"><Plus size={17} /> Create fixture</Link>}
        </div>
        {ballots.map(match => <Link className="open-ballot" key={match.id} to={'/fixtures/' + match.id + '/summary'}>
          <Medal size={19} /><span>Vote for Player of the Match · {match.title}</span><ArrowUpRight size={18} />
        </Link>)}
        <div className="fixture-columns">
          {otherLive.length > 0 && <FixtureList title="Also in progress" fixtures={otherLive} />}
          {(otherUpcoming.length > 0 || !upcoming.length) && <FixtureList title="Upcoming fixtures" fixtures={otherUpcoming} empty="No upcoming fixtures scheduled." />}
          <FixtureList title="Past matches" fixtures={past} empty="Completed matches will appear here." />
        </div>
      </>}
    </main>
  </>;
}
