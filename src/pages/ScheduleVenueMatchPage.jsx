import { useEffect, useState } from 'react';
import { ArrowLeft, MapPin } from 'lucide-react';
import { Dropdown } from '../components/Dropdown';
import { useApp } from '../context/AppContext';
import { cityOptions } from '../utils/cities';
import { apiRequest } from '../services/api';

const defaultDateTime = () => { const value = new Date(Date.now() + 86400000); value.setMinutes(0, 0, 0); return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

const formats = ['5v5', '6v6', '7v7', '9v9', '11v11'].map(format => ({ value: format, label: format }));
const durationOptions = [45, 60, 75, 90, 120].map(minutes => ({ value: String(minutes), label: minutes + ' min' }));

export function ScheduleVenueMatchPage({ navigate }) {
  const { currentUser } = useApp();
  const [access, setAccess] = useState('checking');
  const [form, setForm] = useState({ title: 'Open Turf Match', venueName: '', address: '', city: 'Gurugram', dateTime: defaultDateTime(), duration: '60', format: '5v5', sideCapacity: '5', price: '0', description: '' });
  const [otherCity, setOtherCity] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const updateField = (field, value) => setForm(previous => ({ ...previous, [field]: value }));
  const set = field => event => updateField(field, event.target.value);

  useEffect(() => {
    let active = true;
    apiRequest('/venues').then(({ canSchedule }) => {
      if (active) setAccess(canSchedule ? 'allowed' : 'denied');
    }).catch(() => {
      if (active) setAccess('error');
    });
    return () => { active = false; };
  }, []);

  const submit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const { match } = await apiRequest('/venues/matches', { method: 'POST', body: JSON.stringify({ ...form, duration: Number(form.duration), sideCapacity: Number(form.sideCapacity), price: Number(form.price), dateTime: new Date(form.dateTime).toISOString() }) });
      navigate(`/venues/matches/${match.id}`);
    } catch (submitError) { setError(submitError.message); }
    finally { setBusy(false); }
  };

  return <>
    <div className="page-header"><button className="back-btn" aria-label="Go back" onClick={() => navigate('venues')}><ArrowLeft size={18} /></button><h1>Schedule a public match</h1></div>
    <main className="page-content schedule-venue-content">
      {access === 'checking' ? <div className="venue-empty venue-permission-empty"><MapPin size={24} /><strong>Checking organizer access…</strong></div> : access !== 'allowed' ? <div className="venue-empty venue-permission-empty"><MapPin size={24} /><strong>{access === 'error' ? 'Could not check organizer access' : 'Organizer access required'}</strong><span>{access === 'error' ? 'Please check your connection and try again.' : `Signed in as ${currentUser?.email || 'an unknown account'}. Public matches can currently be scheduled by the approved organizer account.`}</span><button className="btn btn-secondary" onClick={() => navigate('venues')}>Back to venues</button></div> : <>
        <div className="schedule-intro"><span className="venues-eyebrow">OPEN TO EVERYONE</span><h3>Set up the game</h3><p>Players will find this match in Venues and can book a place on either side.</p></div>
        <form className="form-surface schedule-venue-form" onSubmit={submit}>
          <div className="input-group"><label htmlFor="field-title">Match name</label><input id="field-title" className="input-field" required maxLength="100" value={form.title} onChange={set('title')} placeholder="e.g. Friday night 5-a-side" /></div>
          <div className="schedule-form-divider"><MapPin size={16} /> VENUE DETAILS</div>
          <div className="input-group"><label htmlFor="field-venueName">Venue name</label><input id="field-venueName" className="input-field" required maxLength="120" value={form.venueName} onChange={set('venueName')} placeholder="e.g. Lakeside Turf" /></div>
          <div className="input-group"><label htmlFor="field-address">Street / sector / address</label><input id="field-address" className="input-field" required maxLength="240" value={form.address} onChange={set('address')} placeholder="Sector, street, or nearby landmark" /></div>
          <div className="input-group">
            <label htmlFor="field-city">City</label>
            <Dropdown id="field-city" value={otherCity ? 'other' : form.city}
              onChange={value => { setOtherCity(value === 'other'); updateField('city', value === 'other' ? '' : value); }}
              options={[...cityOptions, { value: 'other', label: 'Other city' }]} />
            {otherCity && <input aria-label="Other city name" className="input-field" required
              maxLength={80} value={form.city} onChange={set('city')} placeholder="Enter city name" />}
          </div>
          <div className="schedule-form-divider">MATCH DETAILS</div>
          <div className="input-group"><label htmlFor="field-dateTime">Date and start time</label><input id="field-dateTime" className="input-field" type="datetime-local" required min={defaultDateTime()} value={form.dateTime} onChange={set('dateTime')} /></div>
          <div className="schedule-two-col">
            <div className="input-group">
              <label htmlFor="field-format">Format</label>
              <Dropdown id="field-format" value={form.format} onChange={value => setForm(old => ({ ...old, format: value, sideCapacity: value.split('v')[0] }))} options={formats} />
            </div>
            <div className="input-group">
              <label htmlFor="field-duration">Duration</label>
              <Dropdown id="field-duration" value={form.duration} onChange={value => updateField('duration', value)} options={durationOptions} />
            </div>
          </div>
          <div className="schedule-two-col"><div className="input-group"><label htmlFor="field-sideCapacity">Players per side</label><input id="field-sideCapacity" className="input-field" type="number" required min="1" max="22" value={form.sideCapacity} onChange={set('sideCapacity')} /></div><div className="input-group"><label htmlFor="field-price">Price per player (₹)</label><input id="field-price" className="input-field" type="number" required min="0" max="100000" value={form.price} onChange={set('price')} /></div></div>
          <div className="input-group"><label htmlFor="field-description">Match notes (optional)</label><textarea id="field-description" className="input-field" rows="3" maxLength="500" value={form.description} onChange={set('description')} placeholder="What should players bring? Any skill level welcome?" /></div>
          <div className="venue-payment-note">Choose ₹0 for a free game. Paid places require an active Razorpay checkout.</div>
          {error && <p className="venue-inline-error">{error}</p>}
          <button className="btn btn-primary form-submit-button" disabled={busy}>{busy ? 'Publishing match…' : 'Publish public match'}</button>
        </form>
      </>}
    </main>
  </>;
}
