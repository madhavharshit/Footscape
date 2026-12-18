import { useEffect, useState } from 'react';
import { LoadingState } from '../components/LoadingState';
import { ArrowLeft, Search, ShieldCheck, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AdminConfirmation } from '../components/AdminConfirmation';
import { useApp } from '../context/AppContext';
import { roleLabels } from '../../backend/utils/communityRoles.mjs';
import { apiRequest } from '../services/api';

export function AdminCommunity({ communityId }) {
  const { adminRevision } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [identifier, setIdentifier] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [pending, setPending] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [reload, setReload] = useState(0);
  const path = `/admin/communities/${communityId}`;

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(path, { signal: controller.signal }).then(setData).catch(failure => {
      if (!controller.signal.aborted) {
        if (failure.status === 404) setData(null);
        setError(failure.message);
      }
    });
    return () => controller.abort();
  }, [path, adminRevision, reload]);

  async function perform(action) {
    setPending(true);
    setError('');
    setSuccess('');
    try {
      if (action.type === 'add') {
        await apiRequest(`${path}/members`, { method: 'POST', body: JSON.stringify({ identifier }) });
        setIdentifier('');
        setSuccess('Member added.');
      } else if (action.type === 'remove') {
        await apiRequest(`${path}/members/${action.member.id}`, { method: 'DELETE' });
        setSuccess(`${action.member.name} was removed.`);
      } else {
        await apiRequest(`${path}/lead`, { method: 'PATCH', body: JSON.stringify({ userId: action.member.id }) });
        setSuccess(`${action.member.name} is now the community lead.`);
      }
      setReload(value => value + 1);
    } catch (failure) { setError(failure.message); }
    finally {
      setConfirmation(null);
      setPending(false);
    }
  }

  async function deleteCommunity() {
    setPending(true);
    setDeleteError('');
    try {
      await apiRequest(path, { method: 'DELETE' });
      navigate('/admin', { replace: true, state: { communityDeleted: `${confirmation.name} was deleted. User accounts were kept.` } });
    } catch (failure) {
      setDeleteError(failure.message);
    } finally {
      setPending(false);
    }
  }

  const filter = query.trim().toLowerCase();
  const members = data?.members.filter(member => `${member.name} ${member.email} ${member.username}`.toLowerCase().includes(filter)) ?? [];
  const remove = confirmation?.type === 'remove';
  const selected = confirmation?.member;

  return <>
    <header className="page-header admin-page-header">
      <Link className="back-btn" to="/admin" aria-label="Back to Admin settings"><ArrowLeft size={18} /></Link>
      <h1>{data?.community.name || 'Community members'}</h1>
    </header>
    <main className="page-content admin-content">
      {error && <p className="form-error" role="alert">{error}</p>}
      {success && <p className="admin-success" role="status">{success}</p>}
      {data ? <>
        <form className="card admin-add-member" onSubmit={event => { event.preventDefault(); perform({ type: 'add' }); }}>
          <h2>Add member</h2>
          <label className="input-group">
            <span>Email or username</span>
            <input className="input-field" required maxLength={254} value={identifier}
              onChange={event => setIdentifier(event.target.value)} autoComplete="off" placeholder="Search by exact email or username" />
          </label>
          <button className="btn btn-primary" disabled={pending || !identifier.trim()}><UserPlus size={16} /> Add member</button>
        </form>
        <section aria-labelledby="admin-member-heading">
          <h2 id="admin-member-heading" className="admin-members-title">Members ({data.members.length})</h2>
          <label className="admin-search"><Search size={17} />
            <input aria-label="Search members" placeholder="Search members" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <ul className="admin-list admin-members">
            {members.map(member => <li className="card admin-row admin-member-row" key={member.id}>
              <div className="avatar admin-avatar">{member.name.trim().slice(0, 1).toUpperCase()}</div>
              <div className="admin-row-main"><strong>{member.name}</strong><span>{member.isGuest ? 'Community guest' : member.email}</span></div>
              {member.isLead ? <span className="admin-role-pill">Host</span> : <div className="admin-member-actions">
                {!member.isGuest && <span className="admin-role-pill">{roleLabels[member.role]}</span>}
                {!member.isGuest && <button type="button" className="admin-icon-button" aria-label={`Make ${member.name} community lead`} disabled={pending}
                  onClick={() => setConfirmation({ type: 'lead', member })}><ShieldCheck size={17} /></button>}
                <button type="button" className="admin-icon-button admin-danger-icon" aria-label={`Remove ${member.name}`} disabled={pending}
                  onClick={() => setConfirmation({ type: 'remove', member })}><UserMinus size={17} /></button>
              </div>}
            </li>)}
          </ul>
          {!members.length && <p className="list-empty">No matching members.</p>}
        </section>
        {data.canDeleteCommunity && <section className="card admin-delete-community" aria-labelledby="admin-delete-community-heading">
          <h2 id="admin-delete-community-heading">Delete community</h2>
          <p>Permanently delete this community, its memberships, and all of its matches and results. Everyone keeps their Footscape account.</p>
          <button type="button" className="btn admin-danger-button" disabled={pending}
            onClick={() => { setDeleteError(''); setConfirmation({ type: 'delete', name: data.community.name }); }}>
            <Trash2 size={16} /> Delete community
          </button>
        </section>}
      </> : !error ? <LoadingState layout="admin" label="Loading members…" /> : <button className="btn btn-secondary"
        onClick={() => { setError(''); setReload(value => value + 1); }}>Try again</button>}
    </main>
    {selected && <AdminConfirmation
      title={remove ? `Remove ${selected.name}?` : `Make ${selected.name} community lead?`}
      description={remove ? 'They’ll lose access to this community and any confirmed spots in upcoming community matches.' : 'They’ll manage this community. The current lead will become a regular member.'}
      actionLabel={remove ? 'Remove member' : 'Transfer leadership'} danger={remove} busy={pending}
      onCancel={() => setConfirmation(null)} onConfirm={() => perform(confirmation)} />}
    {confirmation?.type === 'delete' && <AdminConfirmation
      title={`Delete ${confirmation.name}?`}
      description="This permanently removes the community, its memberships, and all of its matches and results. Everyone keeps their Footscape account."
      actionLabel="Delete community" danger busy={pending} error={deleteError}
      onCancel={() => setConfirmation(null)} onConfirm={deleteCommunity} />}
  </>;
}
