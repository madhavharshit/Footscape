import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Dropdown } from '../components/Dropdown';
import { FixtureLeaderboardFields } from '../components/FixtureLeaderboardFields';
import { useApp } from '../context/AppContext';

const durationOptions = [60, 75, 90, 105, 120].map(minutes => ({ value: String(minutes), label: minutes + ' minutes' }));

export function CreateFixturePage({ navigate }) {
  const { createFixture } = useApp();

  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    title: '',
    date: today,
    time: '19:00',
    venue: '',
    description: '',
    duration: '90',
    capacity: '',
    city: '',
    countsForGlobalLeaderboard: false,
  });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateField = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  const set = key => event => updateField(key, event.target.value);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) { setError('Match name is required'); return; }
    if (!form.date) { setError('Date is required'); return; }
    if (!form.time) { setError('Start time is required'); return; }
    if (form.countsForGlobalLeaderboard && !form.city) { setError('Choose a city to include this fixture in the global leaderboard.'); return; }
    setError('');
    setIsSubmitting(true);
    const id = await createFixture({ ...form, capacity: form.capacity === '' ? null : Number(form.capacity) });
    setIsSubmitting(false);
    if (!id) { setError('Could not create this fixture. Please try again.'); return; }
    navigate('fixture', { fixtureId: id });
  };

  return (
    <>
      <div className="page-header">
        <button className="back-btn" aria-label="Go back" onClick={() => navigate('home')}>
          <ArrowLeft size={18} /> Back
        </button>
        <h2>Create Fixture</h2>
        <div style={{ width: 60 }} />
      </div>

      <div className="page-content create-fixture-content">
        <form onSubmit={handleSubmit} className="form-surface" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Match name */}
          <div className="input-group">
            <label htmlFor="field-title">Match Name</label>
            <input id="field-title" required
              className="input-field"
              placeholder="e.g. Sunday League Match"
              value={form.title}
              onChange={set('title')}
            />
          </div>

          {/* Date + Time */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="input-group">
              <label htmlFor="field-date">Date</label>
              <input id="field-date" required
                className="input-field"
                type="date"
                value={form.date}
                min={today}
                onChange={set('date')}
              />
            </div>
            <div className="input-group">
              <label htmlFor="field-time">Start Time</label>
              <input id="field-time" required
                className="input-field"
                type="time"
                value={form.time}
                onChange={set('time')}
              />
            </div>
          </div>

          {/* Venue */}
          <div className="input-group">
            <label htmlFor="field-venue">Location</label>
            <input id="field-venue"
              className="input-field"
              placeholder="e.g. Greenfield Turf"
              value={form.venue}
              onChange={set('venue')}
            />
          </div>

          <FixtureLeaderboardFields city={form.city} isPublic={form.countsForGlobalLeaderboard}
            onCityChange={value => updateField('city', value)}
            onVisibilityChange={value => updateField('countsForGlobalLeaderboard', value)} />

          {/* Duration */}
          <div className="input-group">
            <label htmlFor="field-duration">Match Duration</label>
            <Dropdown id="field-duration" value={form.duration} onChange={value => updateField('duration', value)}
              options={durationOptions} />
          </div>

          <div className="input-group">
            <label htmlFor="field-capacity">Player limit (optional)</label>
            <input id="field-capacity" type="number" min={1} max={100} className="input-field"
              value={form.capacity} onChange={set('capacity')} placeholder="Unlimited" aria-describedby="capacity-hint" />
            <p id="capacity-hint" style={{ color: 'var(--text-secondary)' }}>When the match fills up, new Going responses join the waitlist.</p>
          </div>

          {/* Description */}
          <div className="input-group">
            <label htmlFor="field-description">Description (Optional)</label>
            <textarea id="field-description"
              className="input-field"
              placeholder="Add any notes..."
              value={form.description}
              onChange={set('description')}
              rows={3}
            />
          </div>

          {error && (
            <p className="form-error" role="alert">{error}</p>
          )}

          <button className="btn btn-primary form-submit-button" type="submit" disabled={isSubmitting}
            style={{ marginTop: 4, padding: '16px' }}>
            {isSubmitting ? 'Creating Fixture…' : 'Create Fixture'}
          </button>
        </form>
      </div>
    </>
  );
}
