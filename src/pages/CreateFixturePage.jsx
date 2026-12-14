import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { Dropdown } from '../components/Dropdown';
import { canHostFixture, useApp } from '../context/AppContext';

const durationOptions = [60, 75, 90, 105, 120].map(minutes => ({ value: String(minutes), label: minutes + ' minutes' }));
const localDateTime = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString();

export function CreateFixturePage({ navigate }) {
  const { community, currentUser } = useApp();
  if (!community || !currentUser.isAdmin) return <Navigate to="/home" replace />;
  return <FixtureForm navigate={navigate} />;
}

export function EditFixturePage({ params, navigate }) {
  const { currentUser, getFixture } = useApp();
  const fixture = getFixture(params.fixtureId);
  if (!fixture) return null;
  const correcting = fixture.status === 'completed' && currentUser.isAdmin;
  if (!correcting && (!canHostFixture(currentUser, fixture) || fixture.status !== 'scheduled' || fixture.startedAt)) {
    return <Navigate to={`/fixtures/${fixture.id}`} replace />;
  }
  return <FixtureForm navigate={navigate} fixture={fixture} />;
}

function FixtureForm({ navigate, fixture }) {
  const { createFixture, changeFixture } = useApp();
  const correcting = fixture?.status === 'completed';
  const destination = correcting ? 'summary' : 'fixture';
  const [initial] = useState(() => {
    const nextHour = Math.ceil((Date.now() + 3600000) / 60000) * 60000;
    const when = localDateTime(new Date(fixture?.dateTime ?? nextHour));
    return {
      revision: fixture?.revision,
      title: fixture?.title ?? '',
      date: when.slice(0, 10),
      time: when.slice(11, 16),
      venue: fixture?.venue ?? '',
      description: fixture?.description ?? '',
      duration: String(fixture?.duration ?? 90),
      category: fixture?.category ?? 'season',
      liveTracking: fixture?.liveTracking !== false,
      playersPerSide: fixture ? String(fixture.playersPerSide ?? '') : '5',
    };
  });
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateField = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  const set = key => event => updateField(key, event.target.value);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) { setError('Match name is required'); return; }
    if (!form.date) { setError('Date is required'); return; }
    if (!form.time) { setError('Start time is required'); return; }
    const dateChanged = !fixture || form.date !== initial.date || form.time !== initial.time;
    const dateTime = new Date(`${form.date}T${form.time}`);
    if (correcting && dateChanged && dateTime > new Date(fixture.endedAt || Date.now())) {
      setError('Choose a kickoff before the match ended.');
      return;
    }
    if (dateChanged && (Number.isNaN(dateTime.getTime()) || (!correcting && dateTime <= new Date()))) {
      setError('Choose a start time in the future.');
      return;
    }
    const data = correcting ? { correctionRevision: initial.revision } : {};
    for (const field of ['title', 'venue', 'description', 'category']) {
      if (!fixture || form[field] !== initial[field]) data[field] = form[field];
    }
    if (!fixture || form.duration !== initial.duration) data.duration = Number(form.duration);
    if (!fixture || form.liveTracking !== initial.liveTracking) data.liveTracking = form.liveTracking;
    if (dateChanged) data.dateTime = dateTime.toISOString();
    if (form.playersPerSide && (!fixture || form.playersPerSide !== initial.playersPerSide)) {
      data.playersPerSide = Number(form.playersPerSide);
    }
    setError('');
    setIsSubmitting(true);
    try {
      const id = fixture ? (await changeFixture(fixture.id, '', data)).id : await createFixture(data);
      navigate(destination, { fixtureId: id });
    } catch (failure) {
      setError(failure.message || 'Could not save this fixture. Please try again.');
    } finally { setIsSubmitting(false); }
  };
  const goBack = () => fixture ? navigate(destination, { fixtureId: fixture.id }) : navigate('home');
  const durations = durationOptions.some(option => option.value === initial.duration)
    ? durationOptions : [{ value: initial.duration, label: initial.duration + ' minutes' }, ...durationOptions];

  return (
    <>
      <div className="page-header">
        <button className="back-btn" aria-label="Go back" onClick={goBack}>
          <ArrowLeft size={18} />
        </button>
        <h1>{fixture ? 'Edit fixture' : 'Create fixture'}</h1>
      </div>

      <div className="page-content create-fixture-content">
        <form onSubmit={handleSubmit} className="form-surface" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Match name */}
          <div className="input-group">
            <label htmlFor="field-title">Match Name</label>
            <input id="field-title" required maxLength={120}
              className="input-field"
              placeholder="e.g. Sunday League Match"
              value={form.title}
              onChange={set('title')}
            />
          </div>

          {/* Date + Time */}
          <div className="schedule-two-col">
            <div className="input-group">
              <label htmlFor="field-date">Date</label>
              <input id="field-date" required
                className="input-field"
                type="date"
                value={form.date}
                min={fixture ? undefined : localDateTime(new Date()).slice(0, 10)}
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

          {/* Duration */}
          <div className="input-group">
            <label htmlFor="field-duration">Match Duration</label>
            <Dropdown id="field-duration" value={form.duration} onChange={value => updateField('duration', value)}
              options={durations} />
          </div>

          <div className="match-class">
            <strong>Match category</strong>
            <div className="match-switch" role="group" aria-label="Match category">
              {['season', 'friendly'].map(key => <button key={key} type="button" aria-pressed={form.category === key}
                onClick={() => updateField('category', key)} disabled={isSubmitting}>
                {key === 'season' ? 'Season match' : 'Friendly'}
              </button>)}
            </div>
            <p>{form.category === 'season' ? 'Counts toward community standings and annual awards at full-time.'
              : 'Keeps the recap, player stats and voting. Excluded from season standings and awards.'}</p>
          </div>

          {!correcting && <div className="fixture-tracking-setting">
            <div>
              <strong id="live-tracking-label">Live tracking</strong>
              <p id="live-tracking-hint">{form.liveTracking ? 'Use the match timer and record stats as you play.'
                : 'Track scores and cards without a timer. End the match when ready.'}</p>
            </div>
            <button className={`theme-switch${form.liveTracking ? ' is-on' : ''}`} type="button" role="switch"
              aria-checked={form.liveTracking} aria-labelledby="live-tracking-label" aria-describedby="live-tracking-hint"
              onClick={() => updateField('liveTracking', !form.liveTracking)} disabled={isSubmitting}><span /></button>
          </div>}

          <div className="input-group">
            <label htmlFor="field-side-size">Players per side</label>
            <input id="field-side-size" type="number" min={1} max={50} step={1} required={!fixture || fixture.playersPerSide != null}
              className="input-field" value={form.playersPerSide} onChange={set('playersPerSide')} aria-describedby="format-hint" />
            <p id="format-hint" style={{ color: 'var(--text-secondary)' }}>
              {correcting ? 'Choose a size that fits the players on both teams.' : form.playersPerSide > 0
                ? `${form.playersPerSide} vs ${form.playersPerSide} · ${2 * Number(form.playersPerSide)} spots before the waitlist.`
                : 'Set a team size or leave this blank to keep the current player limit.'}
            </p>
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
            {isSubmitting ? 'Saving…' : fixture ? 'Save changes' : 'Create fixture'}
          </button>
        </form>
      </div>
    </>
  );
}
