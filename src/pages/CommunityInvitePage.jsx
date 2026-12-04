import { useEffect, useState } from 'react';
import { ArrowRight, LogIn, UsersRound } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Brand } from '../components/Navigation';
import { LoadingState } from '../components/LoadingState';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';
import { AuthPage } from './AuthPage';

export function CommunityInvitePage({ communityId, inviteCode }) {
  const { currentUser, communities, joinCommunity, selectCommunity } = useApp();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mode = searchParams.get('mode');
  const isMember = communities.some(community => community.id === communityId);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/communities/invite-preview', {
      method: 'POST', body: JSON.stringify({ communityId, inviteCode }), signal: controller.signal,
    }).then(result => {
      if (!controller.signal.aborted) setPreview(result);
    }).catch(failure => {
      if (!controller.signal.aborted) setPreview({ invalid: failure.status === 404 });
    });
    return () => controller.abort();
  }, [communityId, inviteCode, attempt]);

  const accept = async () => {
    setBusy(true);
    setError('');
    const result = isMember ? await selectCommunity(communityId) : await joinCommunity(inviteCode, communityId);
    setBusy(false);
    if (result.ok) navigate('/community', { replace: true });
    else setError(result.message);
  };

  if (preview?.name && !currentUser && ['signup', 'login'].includes(mode)) {
    return <AuthPage key={mode} initialMode={mode} inviteName={preview.name} invitePath={pathname} />;
  }

  return <main className="entry-layout">
    <div className="entry-image"><Brand /></div>
    <section className="entry-content">
      {!preview ? <LoadingState label="Opening community invitation…" /> :
        <div className="auth-panel" aria-busy={busy}>
          <div className="otp-icon"><UsersRound size={26} aria-hidden="true" /></div>
          <header className="entry-title">
            <h1>{preview.name ? (isMember ? preview.name : `Join ${preview.name}`) : 'Invitation unavailable'}</h1>
            <p>{preview.name ? (isMember ? 'You’re already a member of this community.' :
              'Join this Footscape community to see its fixtures, members and standings.') : preview.invalid ?
              'This invite link is no longer valid. Ask a community member for a current link.' :
              'We couldn’t check the invitation. Try again in a moment.'}</p>
          </header>
          {error && <p className="form-error" role="alert">{error}</p>}
          {preview.name ? currentUser ?
            <button type="button" className="btn btn-primary" onClick={accept} disabled={busy}>
              <ArrowRight size={17} aria-hidden="true" />{busy ? 'Opening community…' : isMember ? 'Open community' : 'Join community'}
            </button> : <>
              <Link className="btn btn-primary" to="?mode=signup">Create an account to join</Link>
              <Link className="btn btn-secondary" to="?mode=login"><LogIn size={17} aria-hidden="true" /> Sign in to join</Link>
            </> : !preview.invalid && <button type="button" className="btn btn-primary" onClick={() => {
              setPreview(null);
              setAttempt(value => value + 1);
            }}>Try again</button>}
          <Link className="btn btn-secondary" to={currentUser ? '/home' : '/auth'}>Continue to Footscape</Link>
        </div>}
    </section>
  </main>;
}
