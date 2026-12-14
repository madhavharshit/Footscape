import { useState } from 'react';
import { Trophy, ArrowLeft, ChevronRight, Pencil, UserPlus, UsersRound, Building2, Plus, Copy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { GuestLinker } from '../components/AccountSettings';
import { useApp } from '../context/AppContext';
import { CommunityPlayerName } from '../components/CommunityPlayer';
import { Dropdown } from '../components/Dropdown';
import { ShareButton } from '../components/ShareButton';

function CommunityGuest({ communityId }) {
  const { addCommunityGuest } = useApp();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const guest = await addCommunityGuest(communityId, name);
      setName('');
      setMessage(guest.name + ' added to the community.');
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <form className="card player-tools guest-entry community-guest" onSubmit={submit} aria-busy={busy}>
    <h3><UserPlus size={18} aria-hidden="true" /> Add a guest</h3>
    <small>Pick this guest for any match and link their history when they sign up.</small>
    <div className="guest-fields">
      <label>Player name
        <input className="input-field" placeholder="Enter a name" required maxLength={80} value={name} disabled={busy}
          onChange={e => { setName(e.target.value); setError(''); setMessage(''); }} />
      </label>
      <button className="btn btn-primary" disabled={busy || !name.trim()}>{busy ? 'Adding…' : 'Add guest'}</button>
    </div>
    {message && <small role="status">{message}</small>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>;
}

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
    <h3 id="member-list-heading">Members <span>{players.length}</span></h3>
    {players.map(player => <div className="community-member-item" key={player.id}>
      <div className="community-member-actions">
        <button type="button" className="community-member-row" onClick={() => navigate('player-profile', { playerId: player.id })}>
          <div className="avatar">{player.initials}</div>
          <CommunityPlayerName name={player.name} nickname={player.nickname} />
          {player.isGuest && <span className="badge badge-upcoming">Guest</span>}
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
  const copyableCode = community?.inviteCode.replace('-', '');
  const copyInvite = async () => {
    try { await navigator.clipboard.writeText(copyableCode); setCopyMessage('Invite code copied.'); }
    catch { setCopyMessage('Select the invite code above and copy it.'); }
  };

  return <>
    <header className="page-header">
      <button className="back-btn" aria-label="Back to home" onClick={() => navigate('home')}><ArrowLeft size={18} /></button>
      <h1>Community</h1>
      {community && <Link className="btn btn-primary community-add" to="/connect">
        <Plus size={17} /> Create or join
      </Link>}
    </header>
    <main className="page-content community-content">
      {!community ? <section className="venue-empty">
        <Building2 size={38} />
        <h2>Find your crew.</h2>
        <p>Create a community for your group or use an invite code to join one.</p>
        <Link className="btn btn-primary" to="/connect">Create or join a community</Link>
      </section> : <>
        <section className="pitch-banner club-heading">
          <div>
            <span className="pitch-label">{currentUser.isAdmin ? 'Community admin' : 'Community member'}</span>
            <h2>{community.name}</h2>
          </div>
          {communities.length > 1 && <Dropdown label="Switch community" value={community.id}
            leadingIcon={<UsersRound size={17} className="dropdown-leading-icon" />}
            options={communities.map(item => ({ value: item.id, label: item.name }))}
            onChange={id => { setCopyMessage(''); selectCommunity(id); }} />}
        </section>
        <div className="club-tools">
          <section className="card community-invites">
            <h3>Invite teammates</h3>
            <p role="status">{copyMessage || 'Share the invite link or send this code to your teammates.'}</p>
            <div className="invite-code-row">
              <span className="community-invite-code">{copyableCode}</span>
              <button type="button" className="btn-ghost community-copy-code" onClick={copyInvite}>
                <Copy size={16} aria-hidden="true" /> Copy code
              </button>
            </div>
            <ShareButton key={community.id} label="Share invite link" title={'Join ' + community.name + ' on Footscape'}
              path={`/share/invite/${community.id}/${encodeURIComponent(community.inviteCode)}/${players.length}`} />
          </section>
          <GuestLinker key={community.id + "-guests"} />
          <Link className="btn btn-secondary" to="/leaderboards?scope=community"><Trophy size={18} /> Season awards &amp; standings <ChevronRight size={16} /></Link>
        </div>
        <div className="community-roster" key={community.id}>
          <CommunityMembers community={community} players={players} navigate={navigate} />
          {community.isAdmin && <CommunityGuest communityId={community.id} />}
        </div>
      </>}
    </main>
  </>;
}
