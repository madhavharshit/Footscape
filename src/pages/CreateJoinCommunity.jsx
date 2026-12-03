import { useState } from 'react';
import { LogOut, Plus, UsersRound } from 'lucide-react';
import { Brand } from '../components/Navigation';
import { useApp } from '../context/AppContext';

export function CreateJoinCommunity({ navigate }) {
  const { createCommunity, joinCommunity, logout, currentUser } = useApp();
  const [mode, setMode] = useState('create');
  const [communityName, setCommunityName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    const result = await (mode === 'create'
      ? createCommunity(communityName)
      : joinCommunity(inviteCode));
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
            <input
              className="input-field"
              aria-label="Invite code" aria-invalid={error ? true : undefined} aria-describedby={error ? 'community-entry-error' : undefined} required disabled={isSubmitting} value={inviteCode}
              onChange={(event) => { setError(''); setInviteCode(event.target.value); }}
              placeholder="Invite code, e.g. SFC-2024"
              style={{ textTransform: 'uppercase' }}
            />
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
