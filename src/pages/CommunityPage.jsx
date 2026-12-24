import { useCommunitySwitch } from '../utils/useCommunitySwitch';
import { useState } from 'react';
import { Trophy, ArrowLeft, ChevronRight, Pencil, UserPlus, UsersRound, Building2, Plus, Copy, QrCode } from 'lucide-react';
import { Link } from 'react-router-dom';
import { assignableRoles, canManageMember, communityRole, roleLabels } from '../../backend/utils/communityRoles.mjs';
import { AdminConfirmation } from '../components/AdminConfirmation';
import { GuestLinker } from '../components/AccountSettings';
import { useApp } from '../context/AppContext';
import { CommunityPlayerName } from '../components/CommunityPlayer';
import { Dropdown } from '../components/Dropdown';
import { ShareButton } from '../components/ShareButton';
import { CommunityQrSheet } from '../components/CommunityQrSheet';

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

const roleHelp = {
  member: 'Can join fixtures and vote. This removes any management access.',
  moderator: 'Can edit nicknames, remove regular members and run fixtures.',
  admin: 'Can manage moderators, rename the community and delete fixtures. Only the host can manage admins.',
};

function MemberTools({ community, player, roles, removable, close, onSuccess }) {
  const { manageMember } = useApp();
  const [nickname, setNickname] = useState(player.nickname || '');
  const [role, setRole] = useState(player.role);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(action, value) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await manageMember(community.id, player.id, action, value);
      onSuccess(action === 'remove' ? `${player.name} was removed.`
        : action === 'role' ? `${player.name}’s role changed to ${roleLabels[role]}.` : 'Nickname updated.');
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return <div className="nickname-form" aria-busy={busy}>
    {roles.length > 0 && <div className="input-group">
      <label htmlFor="member-role">Community role</label>
      <div className="member-field">
        <Dropdown id="member-role" label={`Role for ${player.name}`} value={role} disabled={busy}
          options={roles.map(value => ({ value, label: roleLabels[value] }))} onChange={setRole} />
        <button className="btn btn-primary" disabled={busy || role === player.role}
          onClick={() => save('role', role)}>Save role</button>
      </div>
      {role !== player.role && <small>{roleHelp[role]}</small>}
    </div>}
    <form className="input-group" onSubmit={event => { event.preventDefault(); save('nickname', nickname); }}>
      <label htmlFor="member-nickname">Nickname for {player.name}</label>
      <div className="member-field">
        <input className="input-field" id="member-nickname" maxLength={32} value={nickname} disabled={busy}
          aria-describedby="member-nickname-hint" onChange={event => setNickname(event.target.value)} />
        <button className="btn btn-secondary" disabled={busy || nickname === (player.nickname || '')}>Save nickname</button>
      </div>
      <small id="member-nickname-hint">Visible in this community. Leave blank to remove it.</small>
    </form>
    {!removing && error && <p className="form-error" role="alert">{error}</p>}
    <div className="nickname-form-actions">
      {removable && <button className="btn-ghost member-remove" disabled={busy}
        onClick={() => { setError(''); setRemoving(true); }}>Remove member</button>}
      <button className="btn-ghost" disabled={busy} onClick={close}>Close</button>
    </div>
    {removing && removable && <AdminConfirmation title={`Remove ${player.name}?`}
      description={`They will lose access to ${community.name} and be removed from upcoming fixtures. Past results will stay intact.`}
      actionLabel="Remove member" danger busy={busy} error={error}
      onCancel={() => { setError(''); setRemoving(false); }} onConfirm={() => save('remove')} />}
  </div>;
}

function CommunityMembers({ community, players, navigate, actor, viewerId }) {
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState('');
  return <section className="card member-list community-members" aria-labelledby="member-list-heading">
    <h3 id="member-list-heading">Members <span>{players.length}</span></h3>
    {message && <p className="member-update" role="status">{message}</p>}
    {players.map(player => {
      const role = communityRole(community.adminId, player.id, player.role);
      const removable = canManageMember(actor, role);
      const editable = removable || (community.isAdmin && viewerId === player.id);
      const expanded = editable && editing === player.id;
      return <div className="community-member-item" key={player.id}>
        <div className="community-member-actions">
          <button type="button" className="community-member-row" onClick={() => navigate('player-profile', { playerId: player.id })}>
            <div className="avatar">{player.initials}</div>
            <CommunityPlayerName name={player.name} nickname={player.nickname} />
            <span className={`member-role member-role-${role}`}>{player.isGuest ? 'Guest' : roleLabels[role]}</span>
          </button>
          {editable && <button type="button" className="btn-ghost nickname-edit"
            aria-label={`Manage ${player.name}`} aria-expanded={expanded}
            onClick={() => { setEditing(expanded ? null : player.id); setMessage(''); }}>
            <Pencil size={16} aria-hidden="true" />
          </button>}
        </div>
        {expanded && <MemberTools key={actor + role} community={community} player={player}
          roles={player.isGuest ? [] : assignableRoles(actor, role)} removable={removable}
          close={() => setEditing(null)} onSuccess={text => { setMessage(text); setEditing(null); }} />}
      </div>;
    })}
  </section>;
}

function RenameCommunity({ community }) {
  const { renameCommunity } = useApp();
  const [name, setName] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true);
    try { await renameCommunity(community.id, name); setName(null); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <>
    <button className="btn-ghost nickname-edit" aria-label="Rename community"
      onClick={() => { setName(community.name); setError(''); }}><Pencil size={17} /></button>
    {name !== null && <AdminConfirmation title="Rename community" description="All members will see the new name."
      actionLabel="Save name" busy={busy} error={error} onCancel={() => setName(null)} onConfirm={save}>
      <input className="input-field" aria-label="Community name" maxLength={100} value={name}
        disabled={busy} onChange={event => setName(event.target.value)} />
    </AdminConfirmation>}
  </>;
}

export function CommunityPage({ navigate }) {
  const { community, communities, players, currentUser } = useApp();
  const { switching, switchCommunity, switchError } = useCommunitySwitch();

  const actor = communityRole(community?.adminId, currentUser?.id, community?.role);
  const [copyMessage, setCopyMessage] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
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
        <section className="pitch-banner club-heading" data-refreshing={switching}>
          <div>
            <span className="pitch-label" role="status">
              {switching ? 'Switching community…' : 'Community ' + roleLabels[actor]}
            </span>
            <div className="community-name" inert={switching}><h2>{community.name}</h2>
              {community.isAdmin && <RenameCommunity key={community.id} community={community} />}
            </div>
          </div>
          {communities.length > 1 && <Dropdown label="Switch community" value={community.id}
            leadingIcon={<UsersRound size={17} className="dropdown-leading-icon" />}
            options={communities.map(item => ({ value: item.id, label: item.name }))}
            disabled={switching} onChange={id => { setCopyMessage(''); setQrOpen(false); switchCommunity(id); }} />}
        </section>
        {switchError && <p className="form-error" role="alert">{switchError}</p>}
        <div className="club-tools" inert={switching} key={community.id}>
          <section className="card community-invites">
            <h3>Invite teammates</h3>
            <p role="status">{copyMessage || 'Share the invite link or send this code to your teammates.'}</p>
            <div className="invite-code-row">
              <span className="community-invite-code">{copyableCode}</span>
              <button type="button" className="btn-ghost community-copy-code" onClick={copyInvite}>
                <Copy size={16} aria-hidden="true" /> Copy code
              </button>
            </div>
            <div className="invite-actions">
              <button type="button" className="btn btn-primary community-qr-trigger" onClick={() => setQrOpen(true)}>
                <QrCode size={17} aria-hidden="true" /> Show QR
              </button>
              <ShareButton label="Share invite link" title={'Join ' + community.name + ' on Footscape'}
                path={`/share/invite/${community.id}/${encodeURIComponent(community.inviteCode)}/${players.length}`} />
            </div>
          </section>
          {community.isAdmin && <CommunityGuest communityId={community.id} />}
          <GuestLinker />
          <Link className="btn btn-secondary" to="/leaderboards?scope=community"><Trophy size={18} /> Season awards &amp; standings <ChevronRight size={16} /></Link>
        </div>
        <div className="community-roster" inert={switching}>
          <CommunityMembers actor={actor} viewerId={currentUser.id} key={community.id} community={community} players={players} navigate={navigate} />
        </div>
      </>}
    </main>
    {qrOpen && community && (
      <CommunityQrSheet
        key={community.id}
        community={community}
        memberCount={players.length}
        onClose={() => setQrOpen(false)}
      />
    )}
  </>;
}
