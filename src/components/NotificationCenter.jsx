import { useEffect, useId, useRef, useState } from 'react';
import { Bell, CalendarClock, CalendarPlus, CalendarX2, Check, CheckCheck, ChevronRight, ClipboardList,
  Clock3, Inbox, ListMinus, Megaphone, Shirt, TicketCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import './NotificationCenter.css';

const icons = {
  'fixture-created': CalendarPlus, 'fixture-updated': CalendarClock, 'fixture-cancelled': CalendarX2,
  'fixture-reminder': Clock3, 'waitlist-promoted': TicketCheck, 'fixture-assigned': Shirt,
  'fixture-completed': ClipboardList, 'admin-update': Megaphone,
};

function timestamp(date, now) {
  const minutes = Math.floor((now - date) / 60000);
  if (minutes < 1) return 'Now';
  if (minutes < 60) return minutes + 'm';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function NotificationCenter({ navigate, now }) {
  const { notifications, community, communities, selectCommunity, markNotificationRead, markAllNotificationsRead,
    clearOlderNotifications, loadNotifications, getFixture } = useApp();
  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const dialog = useRef(null);
  const trigger = useRef(null);
  const title = useId();
  const unread = notifications.filter(n => !n.read).length;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const groups = { Today: [], Yesterday: [], Earlier: [] };
  for (const item of notifications) {
    if (unreadOnly && item.read) continue;
    const date = new Date(item.createdAt);
    groups[date >= today ? 'Today' : date >= yesterday ? 'Yesterday' : 'Earlier'].push(item);
  }

  useEffect(() => {
    if (!open) return;
    const panel = dialog.current;
    const bell = trigger.current;
    function align() {
      const rect = bell.getBoundingClientRect();
      panel.style.setProperty('--anchor-right', Math.max(12, window.innerWidth - rect.right) + 'px');
      panel.style.setProperty('--anchor-top', Math.max(12, Math.min(rect.bottom + 10, window.innerHeight - 330)) + 'px');
    }
    align();
    panel.showModal();
    window.addEventListener('resize', align);
    return () => {
      window.removeEventListener('resize', align);
      panel.close();
      bell.focus({ preventScroll: true });
    };
  }, [open]);

  function show() {
    setOpen(true);
    setConfirm(false);
    setError('');
    setUnreadOnly(false);
    setLoading(true);
    loadNotifications().catch(() => setError('Couldn’t refresh notifications. Reopen to retry.')).finally(() => setLoading(false));
  }

  async function run(action) {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (err) { setError(err.message || 'Couldn’t update notifications. Try again.'); }
    finally { setBusy(false); }
  }

  function visit(item) {
    if (!item.read) markNotificationRead(item.id).catch(() => {});
    setOpen(false);
    if (item.fixtureId) {
      // The fixture route resolves membership and switches community if needed.
      const recap = item.type === 'fixture-completed' || getFixture(item.fixtureId)?.status === 'completed';
      navigate(recap ? 'summary' : 'fixture', { fixtureId: item.fixtureId });
    } else if (community?.id === item.communityId) navigate('community');
    else selectCommunity(item.communityId).then(result => { if (result.ok) navigate('community'); });
  }

  return <>
    <button ref={trigger} type="button" className="inbox-trigger" aria-haspopup="dialog" aria-expanded={open}
      aria-label={unread ? 'Notifications, ' + unread + ' unread' : 'Notifications'} onClick={show}>
      <Bell size={20} />{unread > 0 && <span>{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <dialog className="inbox" ref={dialog} aria-labelledby={title} onCancel={() => setOpen(false)}
      onClick={event => { if (event.target === dialog.current) setOpen(false); }}>
      <div className="inbox-body">
        <header>
          <h2 id={title}>Notifications</h2>
          <button aria-label="Close notifications" onClick={() => setOpen(false)}><X size={19} /></button>
        </header>
        <div className="inbox-tools">
          <div role="group" aria-label="Filter notifications">
            {[false, true].map(filter => <button key={String(filter)} aria-pressed={unreadOnly === filter}
              onClick={() => { setUnreadOnly(filter); setConfirm(false); }}>{filter ? 'Unread' : 'All'}
              {filter && !!unread && <b>{unread}</b>}</button>)}
          </div>
          {!!unread && <button disabled={busy} onClick={() => run(markAllNotificationsRead)}><CheckCheck size={16} />Mark all read</button>}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="inbox-feed" key={String(unreadOnly)}>
          {Object.entries(groups).map(([label, items]) => items.length > 0 && <section key={label}>
            <h3>{label}</h3>
            {items.map(item => {
              const Icon = icons[item.type] || Bell;
              const date = new Date(item.createdAt);
              const club = communities.find(c => c.id === item.communityId);
              const linked = item.fixtureId || item.communityId;
              return <div key={item.id} className="inbox-row" data-unread={!item.read} data-type={item.type}>
                <button className="inbox-story" disabled={!linked && (item.read || busy)}
                  onClick={() => linked ? visit(item) : run(() => markNotificationRead(item.id))}>
                  <span className="inbox-symbol"><Icon size={18} /></span>
                  <span>
                    <strong>{item.title}</strong>
                    <span>{item.message}</span>
                    <small>{club && !item.message.includes(club.name) && club.name + ' · '}
                      <time dateTime={item.createdAt} title={date.toLocaleString()}>{timestamp(date, now)}</time>
                    </small>
                  </span>
                </button>
                {!item.read ? <button className="inbox-read" disabled={busy} title="Mark as read"
                  aria-label={'Mark as read · ' + item.title} onClick={() => run(() => markNotificationRead(item.id))}><Check size={14} /></button>
                  : linked && <ChevronRight size={16} aria-hidden="true" />}
              </div>;
            })}
          </section>)}
          {!(unreadOnly ? unread : notifications.length) && <div className="inbox-empty" role="status">
            <Inbox size={26} /><strong>{loading ? 'Checking for updates…' : unreadOnly ? 'All caught up' : 'No notifications yet'}</strong>
            {!loading && (unreadOnly ? <button onClick={() => setUnreadOnly(false)}>View all notifications</button> :
              <p>Fixture changes, team updates and match reminders will appear here.</p>)}
          </div>}
        </div>
        {!unreadOnly && notifications.length > 3 && <footer>
          {confirm ? <>
            <span>Clear everything except the latest 3? Older unread updates will also go.</span>
            <button onClick={() => setConfirm(false)}>Cancel</button>
            <button disabled={busy} onClick={() => run(async () => { await clearOlderNotifications(); setConfirm(false); })}>Clear</button>
          </> : <button onClick={() => setConfirm(true)}><ListMinus size={16} />Clear older notifications</button>}
        </footer>}
      </div>
    </dialog>}
  </>;
}
