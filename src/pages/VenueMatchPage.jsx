import { ShareButton } from '../components/ShareButton';
import { lineup } from '../utils/lineup';
import { Lineup } from '../components/Lineup';
import { useCallback, useEffect, useState } from 'react';
import { LoadingState } from '../components/LoadingState';
import { ArrowLeft, CalendarDays, Check, Clock3, MapPin, ShieldCheck, Users } from 'lucide-react';
import { MatchPoster } from '../components/MatchPoster';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const timeLabel = (date) => new Date(date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const fullDate = (date) => new Date(date).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export function VenueMatchPage({ navigate, params }) {
  const { currentUser, watchVenue } = useApp();
  const [match, setMatch] = useState(null);
  const [paymentConfigured, setPaymentConfigured] = useState(false);
  const [selected, choose] = useState(null);
  const side = selected?.side;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    const data = await apiRequest(`/venues/matches/${params.matchId}`);
    setMatch(old => old?.id === data.match.id && old.revision > data.match.revision ? old : data.match); setPaymentConfigured(data.paymentConfigured);
    return data.match;
  }, [params.matchId]);

  useEffect(() => {
    let active = true;
    apiRequest(`/venues/matches/${params.matchId}`).then((data) => {
      if (active) { setMatch(old => old?.id === data.match.id && old.revision > data.match.revision ? old : data.match); setPaymentConfigured(data.paymentConfigured); }
    }).catch((error) => { if (active) setMessage(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params.matchId]);

  useEffect(() => {
    let active = true;
    const reload = () => apiRequest('/venues/matches/' + params.matchId).then(({ match: latest }) => {
      if (active) setMatch(old => old?.id === latest.id && old.revision > latest.revision ? old : latest);
    }).catch(() => {});
    const stop = watchVenue?.(params.matchId, reload);
    const timer = setInterval(reload, 30000);
    return () => { active = false; stop?.(); clearInterval(timer); };
  }, [params.matchId, watchVenue]);

  const move = async data => {
    setBusy(true);
    setMessage('');
    try {
      const result = await apiRequest('/venues/matches/' + match.id + '/position', {
        method: 'PATCH', body: JSON.stringify({ ...data, revision: match.revision }),
      });
      setMatch(old => old?.revision > result.match.revision ? old : result.match);
      setMessage('Position updated.');
    } catch (error) { setMessage(error.message); await refresh().catch(() => {}); }
    finally { setBusy(false); }
  };

  const book = async () => {
    setBusy(true); setMessage('');
    try {
      const result = await apiRequest(`/venues/matches/${match.id}/bookings`, { method: 'POST', body: JSON.stringify({ side, slot: selected.slot }) });
      if (!result.order) { setMatch(result.match); setMessage(`You're in! Side ${side} is yours.`); return; }
      const loaded = await loadRazorpay();
      if (!loaded) throw new Error('Could not load secure checkout. Check your connection and try again.');
      const checkout = new window.Razorpay({
        key: result.order.keyId,
        amount: result.order.amount,
        currency: result.order.currency,
        name: 'Footscape',
        description: `${match.title} · Side ${side}`,
        order_id: result.order.id,
        prefill: { name: currentUser?.name, email: currentUser?.email },
        theme: { color: '#b2fa39' },
        handler: async (payment) => {
          try {
            const verified = await apiRequest(`/venues/matches/${match.id}/bookings/verify`, { method: 'POST', body: JSON.stringify({ bookingId: result.bookingId, ...payment }) });
            setMatch(verified.match);
            if (!verified.paymentPending) {
              setMessage(`Payment confirmed. You're on Side ${side}!`);
            } else {
              setMessage('Payment received and is being confirmed. This page will update when your place is ready.');
              let attempts = 0;
              const poll = async () => {
                attempts += 1;
                try {
                  const latest = await refresh();
                  if (latest.myBooking === 'confirmed') setMessage(`Payment confirmed. You're on Side ${latest.mySide}!`);
                  else if (attempts < 12) setTimeout(poll, 2500);
                } catch { if (attempts < 12) setTimeout(poll, 2500); }
              };
              setTimeout(poll, 2500);
            }
          } catch (error) { setMessage(error.message); await refresh(); }
        },
        modal: { ondismiss: () => { setBusy(false); setMessage('Checkout closed. Your place is held for 15 minutes while you complete payment.'); } },
      });
      checkout.on('payment.failed', (response) => setMessage(response.error?.description || 'Payment did not go through. Try again.'));
      checkout.open();
      return;
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };

  if (loading) return <div className="page-content"><LoadingState label="Loading match…" /></div>;
  if (!match) return <><div className="page-header"><button className="back-btn" aria-label="Back to venues" onClick={() => navigate('venues')}><ArrowLeft size={18} /></button></div><main className="page-content"><div className="venue-empty"><strong>Match unavailable</strong><span>{message || 'This public match could not be found.'}</span></div></main></>;

  const sideA = match.bookings.filter((booking) => booking.side === 'A');
  const sideB = match.bookings.filter((booking) => booking.side === 'B');
  const joinedIds = [...sideA, ...sideB].map((booking) => booking.userId);
  const confirmed = Boolean(match.myBooking === 'confirmed');
  const started = new Date(match.dateTime) <= new Date();
  const full = sideA.length >= match.sideCapacity && sideB.length >= match.sideCapacity;
  const team = lineup(match).find(item => item.side === side);
  const spot = team && [...team.rows.flat(), ...team.bench].find(item => item.slot === selected.slot);
  const selectedFull = !spot || !!spot.player || spot.held;

  return <>
    <div className="page-header"><button className="back-btn" aria-label="Back to venues" onClick={() => navigate('venues')}><ArrowLeft size={18} /></button><h1>Public match</h1></div>
    <main className="page-content venue-detail-content">
      <section className="venue-detail-hero pitch-banner"><div className="venue-detail-hero-content"><span className="venue-format-pill">{match.format}</span><span className="venue-verified"><ShieldCheck size={14} /> {started ? 'STARTED' : full ? 'FULL' : 'OPEN MATCH'}</span><h2>{match.title}</h2><p><MapPin size={15} /> {match.venueName} · {match.city}</p></div></section>
      <section className="venue-detail-summary card"><h2>{match.venueName}</h2><p className="venue-detail-address"><MapPin size={15} /> {match.address}, {match.city}</p><div className="venue-detail-chips"><span><CalendarDays size={14} /> {fullDate(match.dateTime)}</span><span><Clock3 size={14} /> {timeLabel(match.dateTime)} · {match.duration} min</span></div><div className="venue-detail-price"><strong>{match.price ? `₹${match.price}` : 'Free'}</strong><span>per player</span><span className="venue-detail-price-sep">·</span><span>{match.format}</span></div>{match.description && <p className="venue-description">{match.description}</p>}</section>

      <ShareButton title={match.title} path={`/share/game/${match.id}/public/${match.revision ?? 0}`} />
      {!started && <MatchPoster match={match} community="Public match" />}
      <div className="section-label">{confirmed ? 'YOUR LINEUP' : 'CHOOSE A POSITION · THEN CONFIRM BELOW'}</div>
      <Lineup match={match} busy={busy} selected={confirmed ? null : selected}
        change={!started && match.status === 'open' && currentUser?.id === match.createdBy ? move : undefined}
        onlySide={confirmed ? match.mySide : null}
        onPick={started || match.status !== 'open' ? undefined : confirmed ? (_, slot) => move({ slot }) : full ? undefined : (side, slot) => choose({ side, slot })} />

      <section className="venue-trust-row"><span><Users size={16} /> {joinedIds.length} players in this game</span><span><ShieldCheck size={16} /> Secure booking</span></section>
      {message && <p className={`venue-booking-message ${message.startsWith("You're in") || message.startsWith('Payment confirmed') ? 'success' : ''}`}>{message}</p>}
      {match.myBooking === 'pending' && <p className="venue-pending-note">Your payment is still pending. Complete checkout again to claim your place.</p>}
      {match.price > 0 && !paymentConfigured && !confirmed && <p className="venue-pending-note">Secure payment checkout is being set up for this app.</p>}
      <button className="venue-book-button" onClick={book} disabled={!selected || busy || confirmed || started || full || selectedFull || (match.price > 0 && !paymentConfigured)}>{confirmed ? <><Check size={20} /> YOU'RE BOOKED · SIDE {match.mySide}</> : busy ? 'Opening secure checkout…' : started ? 'MATCH STARTED' : full ? 'MATCH FULL' : !selected ? 'SELECT A POSITION' : selectedFull ? `CHOOSE ANOTHER POSITION` : match.price ? `BOOK ${side} · ${spot.role} · ₹${match.price}` : `JOIN ${side} · ${spot.role} · FREE`}</button>
      <p className="venue-payment-caption">{match.price ? 'Secure checkout powered by Razorpay' : 'Your booking is confirmed right away'}</p>
    </main>

  </>;
}
