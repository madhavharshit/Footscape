import { useEffect, useRef, useState } from 'react';
import { Bell, CalendarDays, CheckCheck, ChevronDown, MapPin, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { FixtureTile } from '../components/shared';

function FixtureList({ title, fixtures, empty }) {
  return <section className="fixture-section">
    <h2>{title}<span>{fixtures.length}</span></h2>
    {fixtures.length ? fixtures.map(fixture => <FixtureTile key={fixture.id} fixture={fixture} />) : <p className="list-empty">{empty}</p>}
  </section>;
}

export function HomePage({ navigate }) {
  const { fixtures, currentUser, community, communities, selectCommunity, getStatus, notifications, markNotificationRead, markAllNotificationsRead } = useApp();
  const [showNotifications, setShowNotifications] = useState(false);
  const notificationBox = useRef(null);
  const trigger = useRef(null);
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
  const upcoming = fixtures.filter(f => getStatus(f) === 'upcoming').sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));
  const live = fixtures.filter(f => getStatus(f) === 'live');
  const past = fixtures.filter(f => getStatus(f) === 'past').sort((a, b) => new Date(b.dateTime) - new Date(a.dateTime));
  const next = live[0] || upcoming[0];
  const otherLive = live.slice(1);
  const otherUpcoming = live.length ? upcoming : upcoming.slice(1);
  const openNotification = async item => {
    if (!item.read) await markNotificationRead(item.id);
    setShowNotifications(false);
    if (item.communityId && item.communityId !== community?.id) await selectCommunity(item.communityId);
    if (item.fixtureId) navigate('fixture', { fixtureId: item.fixtureId });
  };

  return <>
    <header className="page-header home-header"><h1>Matchday</h1>
      <div ref={notificationBox} className="notification-box">
        <button ref={trigger} className="btn-ghost notification-trigger" onClick={() => setShowNotifications(open => !open)} aria-label="Notifications" aria-expanded={showNotifications}>
          <Bell size={20} />{unreadCount > 0 && <span className="notification-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}
        </button>
        {showNotifications && <section className="notification-panel" aria-label="Notifications">
          <div className="notification-panel-header"><strong>Notifications</strong>{unreadCount > 0 && <button onClick={markAllNotificationsRead}><CheckCheck size={16} /> Mark all read</button>}</div>
          {notifications.length ? <div className="notification-list">{notifications.map(item => <button key={item.id} className={'notification-item' + (item.read ? '' : ' is-unread')} onClick={() => openNotification(item)}>
            <span className="notification-dot" /><span><strong>{item.title}</strong><small>{item.message}</small></span></button>)}</div> : <p className="notification-empty">New fixtures and match reminders will appear here.</p>}
        </section>}
      </div>
    </header>
    <main className="page-content home-content">
      <section className="matchday-hero">
        <span className="hero-label">{next ? (live.length ? 'Live now' : 'Next fixture') : 'Your community'}</span>
        <h2>{next?.title || community?.name || 'Find your crew.'}</h2>
        {next ? <><p><CalendarDays size={16} />{new Date(next.dateTime).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{next.venue && <span><MapPin size={15} />{next.venue}</span>}</p>
          <Link className="hero-action" to={'/fixtures/' + next.id}>View fixture</Link></> :
          <><p>{community ? 'Your next fixture will appear here.' : 'Create a community or join your teammates with an invite code.'}</p>
          <Link className="hero-action" to={community ? '/venues' : '/connect'}>{community ? 'Explore venues' : 'Create or join a community'}</Link></>}
      </section>
      {community && <>
        <div className="home-toolbar"><label className="community-select"><select aria-label="Current community" value={community.id} onChange={e => e.target.value === 'connect' ? navigate('/connect') : selectCommunity(e.target.value)}>
          {communities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="connect">Create or join a community…</option>
        </select><ChevronDown size={16} /></label>
        {currentUser.isAdmin && <Link className="btn btn-primary" to="/fixtures/new"><Plus size={17} /> Create fixture</Link>}</div>
        <div className="fixture-columns">
          {otherLive.length > 0 && <FixtureList title="Also live" fixtures={otherLive} />}
          {(otherUpcoming.length > 0 || !upcoming.length) && <FixtureList title="Upcoming fixtures" fixtures={otherUpcoming} empty="No upcoming fixtures scheduled." />}
          <FixtureList title="Past matches" fixtures={past} empty="Completed matches will appear here." />
        </div>
      </>}
    </main>
  </>;
}
