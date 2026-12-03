import { useState } from 'react';
import { Dropdown } from './Dropdown';
import { cityOptions } from '../utils/cities';
import { useApp } from '../context/AppContext';

export function FixtureLeaderboardFields({ city, isPublic, onCityChange, onVisibilityChange }) {
  return <>
    <div className="input-group">
      <label htmlFor="fixture-city">City</label>
      <Dropdown id="fixture-city" value={city} onChange={onCityChange}
        options={[{ value: '', label: 'Choose a city (optional)' }, ...cityOptions]} />
    </div>
    <label className="leaderboard-opt-in">
      <input type="checkbox" checked={isPublic} onChange={event => onVisibilityChange(event.target.checked)} />
      <span><strong>Count toward the global leaderboard</strong><small>After the match, player names and totals appear in public rankings. A city is required.</small></span>
    </label>
  </>;
}

export function FixtureLeaderboardSettings({ fixture }) {
  const { setFixtureLeaderboard } = useApp();
  const [city, setCity] = useState(fixture.city || '');
  const [isPublic, setIsPublic] = useState(Boolean(fixture.countsForGlobalLeaderboard));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function save(event) {
    event.preventDefault();
    setMessage(null);
    if (isPublic && !city) {
      setMessage({ error: true, text: 'Choose a city to include this fixture in the global leaderboard.' });
      return;
    }
    setBusy(true);
    try {
      await setFixtureLeaderboard(fixture.id, { city, countsForGlobalLeaderboard: isPublic });
      setMessage({ text: 'Leaderboard settings saved.' });
    } catch (error) { setMessage({ error: true, text: error.message }); }
    finally { setBusy(false); }
  }

  return <details className="card fixture-leaderboard-settings">
    <summary>City and leaderboard settings</summary>
    <form onSubmit={save}>
      <fieldset disabled={busy}>
        <FixtureLeaderboardFields city={city} isPublic={isPublic} onCityChange={setCity} onVisibilityChange={setIsPublic} />
        <button type="submit" className="btn btn-secondary">{busy ? 'Saving…' : 'Save settings'}</button>
      </fieldset>
      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'form-error' : ''}>{message.text}</p>}
    </form>
  </details>;
}
