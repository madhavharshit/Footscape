import { useState } from 'react';
import { GitMerge, UserRoundPen } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';
import { AdminConfirmation } from './AdminConfirmation';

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
  const [merging, setMerging] = useState(false);
  const [name, setName] = useState(currentUser.name);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try { setName(await updateName(name)); setMessage('Display name updated.'); }
    catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  }
  return <section className="card player-tools">
    <h3><UserRoundPen size={18} /> Display name</h3>
    <form className="player-inputs" onSubmit={save}>
      <input className="input-field" aria-label="Display name" value={name} onChange={e => { setName(e.target.value); setMessage(''); }} maxLength={80} required />
      <button className="btn btn-secondary" disabled={busy || !name.trim() || name.trim() === currentUser.name}>Save</button>
    </form>
    {message && <small role="status">{message}</small>}
    {merging ? <MergeAccounts user={currentUser} close={() => setMerging(false)} /> :
      <button type="button" className="btn btn-secondary" onClick={() => setMerging(true)}><GitMerge size={17} /> Merge Accounts</button>}
  </section>;
}

export function GuestLinker() {
  const { players, currentUser, community, selectCommunity } = useApp();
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
  return <section className="card player-tools">
    <h3><GitMerge size={18} /> Link guest history</h3>
    {success && <small role="status">{success}</small>}
    {guests.length > 0 && <>
      <small>When a guest joins Footscape, transfer their appearances and scores to their member profile.</small>
      <select aria-label="Guest player" className="input-field" value={guest} onChange={e => setGuest(e.target.value)}>
        <option value="">Select guest</option>
        {guests.map(p => <option key={p.id} value={p.id}>{p.name} · {p.nickname || p.id.slice(-6)}</option>)}
      </select>
      <select aria-label="Member account" className="input-field" value={target} onChange={e => setTarget(e.target.value)}>
        <option value="">Select member</option>
        {members.map(p => <option key={p.id} value={p.id}>{p.name} · {p.username}</option>)}
      </select>
      <button type="button" className="btn btn-secondary" disabled={!from || !to} onClick={() => { setError(''); setReview(true); }}>Review transfer</button>
      {review && from && to && <AdminConfirmation danger busy={busy} error={error} title="Link guest history?"
        description={`Transfer ${from.name}’s match history to ${to.name} (${to.username}) in ${community.name} and remove the guest profile? This cannot be undone.`}
        actionLabel="Transfer history" onConfirm={link} onCancel={() => setReview(false)} />}
    </>}
  </section>;
}
