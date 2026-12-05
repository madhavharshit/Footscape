import { useState } from 'react';
import { LogOut, Plus, UsersRound } from 'lucide-react';
import { CommunityCodeInput } from '../components/CommunityCodeInput';
import { Brand } from '../components/Navigation';
import { useApp } from '../context/AppContext';
import { parseCommunityCode } from '../utils/communityCode';

export function CreateJoinCommunity({ navigate }) {
  const { createCommunity, joinCommunity, logout, currentUser } = useApp();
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
    <main className="entry-layout">
      <div className="entry-image"><Brand /></div>
      <section className="entry-content">
        <div className="entry-actions">
          <button className="btn-ghost" onClick={() => navigate('home')}>Skip for now</button>
          <button className="btn-ghost" onClick={logout}><LogOut size={16} /> Log out</button>
        </div>
        <header className="entry-title"><h1>Find your crew.</h1><p>Welcome, {currentUser.name}. Create a community or join one with an invite code.</p></header>
        <form className="auth-panel" onSubmit={handleSubmit}>
          <div className={`auth-tabs ${mode === 'create' ? 'is-login' : 'is-signup'}`}>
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

          {mode === 'create' ? (
            <input
              className="input-field"
              aria-label="Community name" aria-invalid={error ? true : undefined} aria-describedby={error ? 'community-entry-error' : undefined} required maxLength={100} disabled={isSubmitting} value={communityName}
              onChange={(event) => { setError(''); setCommunityName(event.target.value); }}
              placeholder="Community name"
            />
          ) : (
            <CommunityCodeInput value={codeSlots} invalid={Boolean(error)} disabled={isSubmitting}
              onChange={value => { setError(''); setCodeSlots(value); }} />
          )}

          {error && <p id="community-entry-error" className="form-error" role="alert">{error}</p>}

          <button
            className="btn btn-primary"
            type="submit"
            disabled={isSubmitting}
            style={{ fontSize: 16, padding: '16px' }}
          >
            {mode === 'create' ? <Plus size={18} /> : <UsersRound size={18} />}
            {isSubmitting ? 'Please wait…' : mode === 'create' ? 'Create Community' : 'Join Community'}
          </button>
        </form>
      </section>
    </main>
  );
}
