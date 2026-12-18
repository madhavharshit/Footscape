import { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, Clock3, MapPin, Plus, Search, Users } from 'lucide-react';
import { PitchPlay } from './AuthPitch';
import { Dropdown } from '../components/Dropdown';
import { LoadingState } from '../components/LoadingState';
import { listedCities } from '../utils/cities';
import { apiRequest } from '../services/api';

const timeLabel = (date) => new Date(date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export function VenuesPage({ navigate }) {
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [venues, setVenues] = useState([]);
  const [matches, setMatches] = useState([]);
  const [canSchedule, setCanSchedule] = useState(false);
  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set('q', query.trim());
        if (city.trim()) params.set('city', city.trim());
        const [venueData, matchData] = await Promise.all([
          apiRequest(`/venues?${params}`),
          apiRequest(`/venues/matches?${params}`),
        ]);
        if (active) {
          if (!query && !city) setCities([...new Set(venueData.venues.map(venue => venue.city).filter(Boolean))].sort());
          setVenues(venueData.venues);
          setCanSchedule(venueData.canSchedule);
          setMatches(matchData.matches);
          setHasLoaded(true);
        }
      } catch (loadError) {
        if (active) setError(loadError.message);
      } finally {
        if (active) setLoading(false);
      }
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [query, city, attempt]);

  return <>
    <div className="page-header venues-header">
      <h1>Venues</h1>
      {canSchedule && <button className="btn btn-primary venues-create" onClick={() => navigate('/venues/schedule')}><Plus size={16} /> Schedule</button>}
    </div>
    <main className="page-content venues-content">
      <section className="pitch-banner venue-intro">
        <PitchPlay className="banner-play" />
        <div className="banner-copy">
          <span className="pitch-label">Public matches</span>
          <h2>Find a <em>game.</em></h2>
          <p>Browse public matches and pitches near you.</p>
        </div>
      </section>
      <div className="venue-filters">
        <label className="venue-search"><Search size={18} /><input aria-label="Search venues and matches" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search venues or areas" /></label>
        <Dropdown className="venue-city-select" label="Filter by city" value={city} onChange={setCity}
          leadingIcon={<MapPin className="dropdown-leading-icon" size={15} aria-hidden="true" />}
          options={[{ value: '', label: 'All cities' }, ...[...new Set([...listedCities, ...cities])].sort().map(item => ({ value: item, label: item }))]} />
      </div>
      {loading && hasLoaded && <span className="motion-status-only" role="status">Updating venue results…</span>}
      {loading && !hasLoaded ? <LoadingState layout="venues" label="Finding matches and pitches…" /> : error ? <div className="venue-empty" role="alert"><strong>Couldn’t load venues</strong><span>{error}</span><button className="btn btn-secondary" onClick={() => setAttempt(value => value + 1)}>Try again</button></div> : <div className="venue-columns" aria-busy={loading} data-refreshing={loading}>
      <section className="venue-section">
        <h2 className="section-label">Upcoming matches</h2>
        {matches.length ? <div className="venue-match-list">{matches.map((match) => {
          const countA = match.bookings.filter((booking) => booking.side === 'A').length;
          const countB = match.bookings.filter((booking) => booking.side === 'B').length;
          return <button className="venue-match-card" key={match.id} onClick={() => navigate(`/venues/matches/${match.id}`)}>
            <div className="venue-date-block"><strong>{new Date(match.dateTime).getDate()}</strong><span>{new Date(match.dateTime).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</span></div>
            <div className="venue-match-info"><div className="venue-match-title-row"><h3>{match.title}</h3><span className="venue-open-badge" data-full={countA + countB >= match.sideCapacity * 2}>{countA + countB >= match.sideCapacity * 2 ? 'Full' : 'Open'}</span></div>
              <p><MapPin size={13} /> {match.venueName} · {match.city}</p>
              <div className="venue-match-meta"><span><Clock3 size={13} /> {timeLabel(match.dateTime)} · {match.duration} min</span><span><Users size={13} /> {countA + countB}/{match.sideCapacity * 2}</span></div>
              <div className="venue-match-bottom"><strong>{match.price ? `₹${match.price} / player` : 'Free to play'}</strong><span>Side A {countA}/{match.sideCapacity} · Side B {countB}/{match.sideCapacity} <ArrowRight size={14} /></span></div>
            </div>
          </button>;
        })}</div> : <div className="venue-empty"><CalendarDays size={22} /><strong>{query || city ? 'No matching games' : 'No public matches yet'}</strong><span>{query || city ? 'Try another venue, area, or city.' : canSchedule ? 'Schedule the first one and it will appear here.' : 'Check back soon for games around you.'}</span></div>}
      </section>

      <section className="venue-section">
        <h2 className="section-label">Pitches &amp; venues <span>{venues.length}</span></h2>
        {venues.length ? <div className="venue-directory">{venues.map((venue) => <button className="venue-directory-card" key={venue.id} onClick={() => setQuery(venue.name)}>
          <div className="venue-place-icon"><MapPin size={18} /></div><div className="venue-directory-info"><strong>{venue.name}</strong><span>{venue.address}, {venue.city}</span><small>{venue.upcomingCount ? `${venue.upcomingCount} upcoming ${venue.upcomingCount === 1 ? 'match' : 'matches'}` : 'No upcoming matches'}</small></div><ArrowRight size={16} />
        </button>)}</div> : <p className="list-empty">{query || city ? 'No pitches match these filters.' : 'Pitches will appear as public games are scheduled.'}</p>}
      </section>
      </div>}
    </main>

  </>;
}
