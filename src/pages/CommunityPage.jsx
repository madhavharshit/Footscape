import { useState } from 'react';
import { ArrowLeft, ChevronRight, Pencil, Goal, Building2, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { CommunityPlayerName } from '../components/CommunityPlayer';
import { ShareButton } from '../components/ShareButton';

function CommunityMembers({ community, players, navigate }) {
  const { updateMemberNickname } = useApp();
  const [editing, setEditing] = useState(null);
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await updateMemberNickname(community.id, editing, nickname);
      setEditing(null);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return <section className="card member-list community-members" aria-labelledby="member-list-heading">
    <h4 id="member-list-heading">Members ({players.length})</h4>
    {players.map(player => <div className="community-member-item" key={player.id}>
      <div className="community-member-actions">
        <button type="button" className="community-member-row" onClick={() => navigate('player-profile', { playerId: player.id })}>
          <div className="avatar">{player.initials}</div>
          <CommunityPlayerName name={player.name} nickname={player.nickname} />
          {player.isAdmin && <span className="badge badge-upcoming">Admin</span>}
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        {community.isAdmin && <button type="button" className="btn-ghost nickname-edit"
          aria-label={`Edit nickname for ${player.name}`} aria-expanded={editing === player.id} disabled={busy}
          onClick={() => { setEditing(editing === player.id ? null : player.id); setNickname(player.nickname || ''); setError(''); }}>
          <Pencil size={16} aria-hidden="true" />
        </button>}
      </div>
      {community.isAdmin && editing === player.id && <form className="nickname-form" onSubmit={save} aria-busy={busy}>
        <div className="input-group">
          <label htmlFor="member-nickname">Nickname for {player.name}</label>
          <input className="input-field" id="member-nickname" maxLength={32} value={nickname} disabled={busy}
            aria-describedby="member-nickname-hint" onChange={event => setNickname(event.target.value)} autoFocus />
          <small id="member-nickname-hint">Visible in this community. Leave blank to remove it.</small>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="nickname-form-actions">
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save nickname'}</button>
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
        </div>
      </form>}
    </div>)}
  </section>;
}

export function CommunityPage({ navigate }) {
  const { community, communities, players, currentUser, selectCommunity } = useApp();

  const [copyMessage, setCopyMessage] = useState('');
  const copyInvite = async () => {
    try { await navigator.clipboard.writeText(community.inviteCode); setCopyMessage('Invite code copied.'); }
    catch { setCopyMessage('Select the invite code above and copy it.'); }
  };

  if (!community) {
    return (
      <>
        <div className="page-header">
          <button className="back-btn" aria-label="Go back" onClick={() => navigate('home')}><ArrowLeft size={18} /></button>
          <h2 style={{ fontSize: 16 }}>Community</h2>
          <span style={{ width: 34 }} />
        </div>
        <div className="page-content" style={{ paddingTop: 36 }}>
          <div className="card" style={{ padding: 28, textAlign: 'center' }}>
            <div className="empty-state-icon" style={{ marginBottom: 12 }}><Building2 size={38} /></div>
            <h3>You haven’t joined any communities yet</h3>
            <p style={{ color: 'var(--text-muted)', marginTop: 8, marginBottom: 20 }}>
              Create a community for your group or use an invite code to join one.
            </p>
            <Link className="btn btn-primary" to="/connect">Create or Join a Community</Link>
          </div>
        </div>

      </>
    );
  }

  return (
    <>
      <div className="page-header">
        <button className="back-btn" aria-label="Go back" onClick={() => navigate('home')}>
          <ArrowLeft size={18} />
        </button>
        <h2 style={{ fontSize: 16 }}>Community</h2>
        <span />
      </div>

      <div className="page-content community-content">
        <Link className="btn community-action-button" to="/connect">
          <Plus size={17} /> Create or Join Another Community
        </Link>

        {communities.length > 1 && (
          <div className="card" style={{ padding: '16px 20px' }}>
            <div className="section-label" style={{ marginBottom: 8 }}>Your Communities</div>
            {communities.map((item) => (
              <button key={item.id} onClick={() => { setCopyMessage(''); selectCommunity(item.id); }} style={{
                width: '100%', padding: '10px 0', border: 'none', borderBottom: '1px solid var(--border-light)',
                background: 'none', textAlign: 'left', cursor: 'pointer', fontWeight: item.id === community.id ? 700 : 500,
                color: item.id === community.id ? 'var(--green)' : 'var(--text-primary)',
              }}>
                {item.name}{item.id === community.id ? ' · Active' : ''}
              </button>
            ))}
          </div>
        )}

        {/* Community info */}
        <div className="card" style={{ padding: '20px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 52, height: 52, borderRadius: '50%',
            background: 'var(--green-light)', display: 'flex',
            alignItems: 'center', justifyContent: 'center', fontSize: 24,
            flexShrink: 0,
          }}><Goal size={26} /></div>
          <div>
            <h3 style={{ marginBottom: 2 }}>{community.name}</h3>
            <span className="badge badge-upcoming">{currentUser.isAdmin ? 'Admin' : 'Member'}</span>
          </div>
        </div>

        {/* Invite code */}
        <div className="card" style={{ padding: '16px 20px' }}>
          <div className="community-invite-share">
            <ShareButton key={community.id} label="Share invite link" title={`Join ${community.name} on Footscape`}
              url={new URL(`/join/${community.id}/${encodeURIComponent(community.inviteCode)}`, window.location.origin).href} />
          </div>
          <div className="section-label" style={{ marginBottom: 8 }}>Invite Code</div>
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            background: 'var(--surface-2)', borderRadius: 'var(--radius-sm)',
            padding: '12px 16px',
          }}>
            <span style={{ fontFamily: 'monospace', fontSize: 18, fontWeight: 700, letterSpacing: 3 }}>
              {community.inviteCode}
            </span>
            <button
              onClick={copyInvite}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--green)', fontWeight: 600, fontSize: 13 }}
            >
              Copy
            </button>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 8 }}>
            <span role="status">{copyMessage || 'Share this code with players to let them join your community.'}</span>
          </p>
        </div>

        <CommunityMembers key={community.id} community={community} players={players} navigate={navigate} />

      </div>


    </>
  );
}
