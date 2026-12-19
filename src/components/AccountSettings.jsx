import { useState } from 'react';
import { ChevronRight, GitMerge, Pencil, UserRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';
import { AdminConfirmation } from './AdminConfirmation';
import { PasswordSettings } from './PasswordSettings';
import { Dropdown } from './Dropdown';

function MergeAccounts({ user, close }) {
  const [challenge, setChallenge] = useState(null);
  const [proof, setProof] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const step = proof ? 'confirm' : challenge ? 'verify' : 'request';
      const result = await apiRequest('/users/merge/' + step, {
        method: 'POST', body: JSON.stringify({ ...fields, id: challenge?.id, proof, confirm: Boolean(proof) }),
      });
      if (proof) window.location.reload();
      else if (challenge) setProof(result.proof);
      else setChallenge(result);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <form className="account-steps" onSubmit={submit}>
    <strong>Merge Accounts</strong>
    <small>Step {proof ? 3 : challenge ? 2 : 1} of 3</small>
    {proof ? <>
      <h3>Confirm account deletion</h3>
      <p>Delete <strong>{challenge.source}</strong> and migrate its history to <strong>{challenge.target}</strong>?</p>
      <small>Your current login and display name stay the same. Memberships, results, bookings and stats transfer. Shared matches count once. This cannot be undone.</small>
      <label className="account-consent"><input type="checkbox" required /> I understand the old account will be deleted.</label>
    </> : challenge ? <>
      <h3>Verify both inboxes</h3>
      <small>Enter both six-digit codes within 10 minutes. Never share them with anyone.</small>
      {['oldCode', 'newCode'].map((key, i) => <label key={key}>{i ? 'Keep' : 'Delete'} · {i ? challenge.target : challenge.source}
        <input className="input-field" name={key} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required placeholder="6-digit code" />
      </label>)}
    </> : <>
      <p>Keep <strong>{user.email}</strong> and import your previous account’s history. We’ll send a code to each inbox.</p>
      <label>Old account email<input className="input-field" type="email" name="email" required autoComplete="off" /></label>
    </>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className={proof ? 'btn admin-danger-button' : 'btn btn-primary'} disabled={busy}>
      {busy ? 'Please wait…' : proof ? 'Delete old account and merge' : challenge ? 'Verify codes' : 'Send both codes'}
    </button>
    {challenge && <button type="button" className="btn btn-secondary" disabled={busy}
      onClick={() => { setChallenge(null); setProof(''); setError(''); }}>Start over</button>}
    <button type="button" className="btn-ghost" disabled={busy} onClick={close}>Cancel</button>
  </form>;
}

export function AccountSettings() {
  const { currentUser, updateName } = useApp();
  const [panel, setPanel] = useState('');
  const [name, setName] = useState(currentUser.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  function editName() {
    setName(currentUser.name);
    setError('');
    setSaved(false);
    setPanel(panel === 'name' ? '' : 'name');
  }

  async function save(event) {
    event.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    try {
      await updateName(name);
      setPanel('');
      setSaved(true);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <>
    <div>
      <button className="profile-theme-card settings-row" type="button" onClick={editName}
        aria-expanded={panel === 'name'} disabled={busy || (panel !== '' && panel !== 'name')}>
        <span className="profile-theme-copy">
          <span className="profile-theme-icon"><UserRound size={18} /></span>
          <span><strong>Display name</strong><small>{currentUser.name}</small></span>
        </span>
        <span className="edit-name"><Pencil size={14} /> Edit</span>
      </button>
      {saved && <small className="name-saved" role="status">Display name updated</small>}
      {panel === 'name' && <form className="name-editor" onSubmit={save}
        onKeyDown={e => { if (e.key === 'Escape' && !busy) editName(); }}>
        <input className="input-field" autoFocus autoComplete="name" aria-label="New display name"
          value={name} disabled={busy} onChange={e => { setName(e.target.value); setError(''); }} maxLength={80} required />
        <small>Shown on your profile, in communities and on lineups. Your username stays the same.</small>
        {error && <p role="alert" className="form-error">{error}</p>}
        <div>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={editName}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !name.trim() || name.trim() === currentUser.name}>{busy ? 'Saving…' : 'Save name'}</button>
        </div>
      </form>}
    </div>
    <PasswordSettings key={currentUser.id} open={panel === 'password'} disabled={panel !== '' && panel !== 'password'}
      onOpen={() => { setPanel('password'); setSaved(false); }} onClose={() => setPanel('')} />
    <div>
      {panel === 'merge' ? <MergeAccounts user={currentUser} close={() => setPanel('')} /> :
        <button type="button" className="profile-theme-card settings-row" disabled={Boolean(panel)}
          onClick={() => { setPanel('merge'); setSaved(false); }}>
          <span className="profile-theme-copy">
            <span className="profile-theme-icon"><GitMerge size={18} /></span>
            <span><strong>Merge Accounts</strong><small>Bring over your previous match history</small></span>
          </span>
          <ChevronRight size={18} />
        </button>}
    </div>
  </>;
}

export function GuestLinker() {
  const { players, currentUser, community, selectCommunity } = useApp();
  const [expanded, setExpanded] = useState(false);
  const [guest, setGuest] = useState('');
  const [target, setTarget] = useState('');
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const guests = players.filter(p => p.isGuest && (currentUser.isAdmin || p.guestCreatedBy === currentUser.id));
  const members = players.filter(p => !p.isGuest);
  const from = guests.find(p => p.id === guest);
  const to = members.find(p => p.id === target);
  async function link() {
    setBusy(true);
    try {
      await apiRequest('/users/guests/link', { method: 'POST', body: JSON.stringify({ communityId: community.id, guestId: guest, targetId: target }) });
      setReview(false);
      setGuest('');
      setTarget('');
      setSuccess('Guest history linked to ' + to.name + '.');
      await selectCommunity(community.id);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  if (!guests.length && !success) return null;
  return <section className="card player-tools guest-linker">
    {guests.length > 0 && <button type="button" className="guest-link-toggle" aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}>
      <GitMerge size={18} aria-hidden="true" /> Link guest history <ChevronRight size={17} aria-hidden="true" />
    </button>}
    {success && <small role="status">{success}</small>}
    {expanded && guests.length > 0 && <>
      <small>Transfer a guest’s appearances and scores to their member profile.</small>
      <Dropdown label="Guest player" value={from ? guest : ''} onChange={setGuest}
        options={[{ value: '', label: 'Select guest' }, ...guests.map(p => ({
          value: p.id, label: p.name + ' · ' + (p.nickname || p.id.slice(-6)),
        }))]} />
      <Dropdown label="Member account" value={to ? target : ''} onChange={setTarget}
        options={[{ value: '', label: 'Select member' }, ...members.map(p => ({
          value: p.id, label: p.name + ' · ' + p.username,
        }))]} />
      <button type="button" className="btn btn-secondary" disabled={!from || !to} onClick={() => { setError(''); setReview(true); }}>Review transfer</button>
      {review && from && to && <AdminConfirmation danger busy={busy} error={error} title="Link guest history?"
        description={`Transfer ${from.name}’s match history to ${to.name} (${to.username}) in ${community.name} and remove the guest profile? This cannot be undone.`}
        actionLabel="Transfer history" onConfirm={link} onCancel={() => setReview(false)} />}
    </>}
  </section>;
}
