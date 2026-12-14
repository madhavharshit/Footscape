import { useState } from 'react';
import { Plus, UsersRound } from 'lucide-react';
import { CommunityCodeInput } from '../components/CommunityCodeInput';
import { Link } from 'react-router-dom';
import { Brand } from '../components/Navigation';
import { useApp } from '../context/AppContext';
import { parseCommunityCode } from '../utils/communityCode';
import './CreateJoinCommunity.css';

export function CreateJoinCommunity({ navigate }) {
  const { createCommunity, joinCommunity } = useApp();
  const [mode, setMode] = useState('create');
  const [communityName, setCommunityName] = useState('');
  const [codeSlots, setCodeSlots] = useState(() => Array(7).fill(''));
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const code = parseCommunityCode(codeSlots.join(''));
    if (mode === 'join' && !code) {
      setError('Enter the community prefix and all four digits.');
      return;
    }
    setIsSubmitting(true);
    const result = await (mode === 'create'
      ? createCommunity(communityName)
      : joinCommunity(`${code.prefix}-${code.digits}`));
    setIsSubmitting(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setError('');
    navigate('home');
  };

  return (
    <main className="club-entry">
      <section className="club-entry-content" aria-labelledby="club-title">
        <header>
          <Link className="club-brand" to="/home" aria-label="Footscape home"><Brand /></Link>
          <h1 id="club-title">Find your crew<span>.</span></h1>
          <p>Start a community or join your teammates with an invite code.</p>
        </header>
        <form className="auth-panel" onSubmit={handleSubmit}>
          <div className={`auth-tabs ${mode === 'create' ? 'is-login' : 'is-signup'}`} role="group" aria-label="Community options">
            <span className="auth-tab-indicator" aria-hidden="true" />
            <button
              type="button"
              disabled={isSubmitting} aria-pressed={mode === 'create'} className={mode === 'create' ? 'active' : ''}
              onClick={() => { setMode('create'); setError(''); }}
            >
              Create
            </button>
            <button
              type="button"
              disabled={isSubmitting} aria-pressed={mode === 'join'} className={mode === 'join' ? 'active' : ''}
              onClick={() => { setMode('join'); setError(''); }}
            >
              Join
            </button>
          </div>

          <div className="club-field" key={mode}>
            {mode === 'create' ? <>
              <label htmlFor="club-name">Community name</label>
              <input id="club-name" className="input-field" required maxLength={100}
                aria-invalid={Boolean(error)} aria-describedby={error ? 'community-entry-error' : 'club-name-hint'}
                disabled={isSubmitting} value={communityName}
                onChange={event => { setError(''); setCommunityName(event.target.value); }}
                placeholder="e.g. Sunday Kickers" />
              <small id="club-name-hint">You’ll get an invite code to share with your team.</small>
            </> : <CommunityCodeInput value={codeSlots} invalid={Boolean(error)} disabled={isSubmitting}
              onChange={value => { setError(''); setCodeSlots(value); }} />}
          </div>

          {error && <p id="community-entry-error" className="form-error" role="alert">{error}</p>}

          <button
            className="btn btn-primary"
            type="submit"
            disabled={isSubmitting}
          >
            {mode === 'create' ? <Plus size={18} /> : <UsersRound size={18} />}
            {isSubmitting ? 'Please wait…' : mode === 'create' ? 'Create Community' : 'Join Community'}
          </button>
        </form>
      </section>
    </main>
  );
}
