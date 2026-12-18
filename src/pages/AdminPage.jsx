import { useEffect, useMemo, useState } from 'react';
import { LoadingState } from '../components/LoadingState';
import { ArrowLeft, Building2, Check, ChevronRight, Pencil, Search, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { AdminConfirmation } from '../components/AdminConfirmation';
import { AdminCommunity } from './AdminCommunity';
import { Dropdown } from '../components/Dropdown';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';
import './AdminWorkspace.css';

const roleLabels = { member: 'Member', partner: 'Partner', admin: 'Admin', master_admin: 'Master admin' };

export function AdminPage() {
  const { currentUser } = useApp();
  const { communityId } = useParams();
  if (!['admin', 'master_admin'].includes(currentUser.globalRole)) return <Navigate to="/profile" replace />;
  return communityId ? <AdminCommunity key={communityId} communityId={communityId} /> : <AdminWorkspace currentUser={currentUser} />;
}

function AdminWorkspace({ currentUser }) {
  const { adminRevision } = useApp();
  const { state } = useLocation();
  const [tab, setTab] = useState('communities');
  const [query, setQuery] = useState('');
  const [data, setData] = useState({ users: [], communities: [], canManageRoles: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  const [editingCommunity, setEditingCommunity] = useState('');
  const [communityName, setCommunityName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteFailure, setDeleteFailure] = useState(null);
  const [recentAction, setRecentAction] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    apiRequest('/admin/overview').then((result) => {
      if (active) { setData(result); setError(''); }
    }).catch((requestError) => {
      if (active) setError(requestError.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [adminRevision, reload]);

  const visibleUsers = useMemo(() => data.users.filter((user) => `${user.name} ${user.email} ${user.username}`.toLowerCase().includes(query.toLowerCase())), [data.users, query]);
  const visibleCommunities = useMemo(() => data.communities.filter((item) => `${item.name} ${item.inviteCode} ${item.admin?.name || ''}`.toLowerCase().includes(query.toLowerCase())), [data.communities, query]);

  const updateRole = async (user, role) => {
    if (role === user.globalRole) return;
    setSaving(user.id);
    try {
      const { user: updated } = await apiRequest(`/admin/users/${user.id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) });
      setData((current) => ({ ...current, users: current.users.map((item) => item.id === updated.id ? { ...item, globalRole: updated.globalRole } : item) }));
      setError('');
      setRecentAction(`${updated.name} is now ${roleLabels[updated.globalRole]}.`);
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(''); }
  };

  const deleteAccount = async () => {
    setSaving(deleteTarget.id);
    setError('');
    setRecentAction('');
    try {
      await apiRequest(`/admin/users/${deleteTarget.id}`, { method: 'DELETE' });
      setData(current => ({ ...current, users: current.users.filter(user => user.id !== deleteTarget.id) }));
      setRecentAction(`${deleteTarget.name}’s account was deleted.`);
      setReload(value => value + 1);
    } catch (requestError) {
      setDeleteFailure(requestError);
    } finally {
      setDeleteTarget(null);
      setSaving('');
    }
  };

  const saveCommunity = async (community) => {
    setSaving(community.id);
    try {
      const { community: updated } = await apiRequest(`/admin/communities/${community.id}`, { method: 'PATCH', body: JSON.stringify({ name: communityName }) });
      setData((current) => ({ ...current, communities: current.communities.map((item) => item.id === updated.id ? { ...item, name: updated.name } : item) }));
      setEditingCommunity(''); setError('');
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(''); }
  };

  return <>
    <header className="page-header admin-page-header">
      <Link className="back-btn" to="/profile" aria-label="Back to profile"><ArrowLeft size={18} /></Link>
      <h1>Admin settings</h1>
    </header>
    <main className="page-content admin-content">
      <section className="admin-welcome">
        <div className="admin-welcome-icon"><ShieldCheck size={23} /></div>
        <div><strong>Workspace overview</strong><span>Keep communities organized and access up to date.</span></div>
      </section>
      <div className="admin-stat-grid">
        <div className="card admin-stat-card"><Building2 size={17} /><strong>{loading ? <span className="skeleton" aria-hidden="true" /> : data.communities.length}</strong><span>Communities</span></div>
        <div className="card admin-stat-card"><Users size={17} /><strong>{loading ? <span className="skeleton" aria-hidden="true" /> : data.users.length}</strong><span>Users</span></div>
        <div className="card admin-stat-card"><ShieldCheck size={17} /><strong>{loading ? <span className="skeleton" aria-hidden="true" /> : data.users.filter((user) => ['admin', 'master_admin'].includes(user.globalRole)).length}</strong><span>Admins</span></div>
      </div>
      <div className="admin-tabs" role="tablist" aria-label="Admin sections">
        <button role="tab" aria-selected={tab === 'communities'} className={tab === 'communities' ? 'active' : ''} onClick={() => setTab('communities')}><Building2 size={16} /> Communities</button>
        <button role="tab" aria-selected={tab === 'users'} className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')}><Users size={16} /> People</button>
      </div>
      <label className="admin-search"><Search size={17} /><input aria-label="Search workspace" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tab === 'communities' ? 'Search communities' : 'Search people'} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {(recentAction || state?.communityDeleted) && <p className="admin-success" role="status">{recentAction || state.communityDeleted}</p>}
      {loading ? <LoadingState layout="admin" label="Loading workspace…" /> : tab === 'communities' ? <section className="admin-list" aria-label="All communities">
        {visibleCommunities.length === 0 ? <div className="card admin-empty">No communities found.</div> : visibleCommunities.map((item) => <article className="card admin-row admin-community-row" key={item.id}>
          <div className="admin-row-icon"><Building2 size={19} /></div>
          <div className="admin-row-main">
            {editingCommunity === item.id ? <input className="input-field admin-community-input" value={communityName} onChange={(event) => setCommunityName(event.target.value)} maxLength={100} autoFocus /> : <Link className="admin-community-link" to={`/admin/communities/${item.id}`}>{item.name}<ChevronRight size={14} aria-hidden="true" /></Link>}
            <span>{item.memberCount} {item.memberCount === 1 ? 'member' : 'members'} · Code {item.inviteCode}</span>
            <small>Community lead: {item.admin?.name || 'Unknown'}{item.admin?.email ? ` · ${item.admin.email}` : ''}</small>
          </div>
          {editingCommunity === item.id ? <div className="admin-row-actions"><button className="admin-icon-button" onClick={() => setEditingCommunity('')} aria-label="Cancel rename"><X size={17} /></button><button className="admin-icon-button confirm" onClick={() => saveCommunity(item)} disabled={!communityName.trim() || saving === item.id} aria-label="Save community name"><Check size={17} /></button></div> : <button className="admin-icon-button" onClick={() => { setEditingCommunity(item.id); setCommunityName(item.name); }} aria-label={`Edit ${item.name}`}><Pencil size={16} /></button>}
        </article>)}
      </section> : <section className="admin-list" aria-label="All users">
        <div className="admin-role-note">Roles control access across Footscape. Partners can schedule public venue matches.</div>
        {visibleUsers.length === 0 ? <div className="card admin-empty">No people found.</div> : visibleUsers.map((user) => {
          const isSelf = user.id === currentUser.id;
          const protectedAccount = isSelf || user.globalRole === 'master_admin' || (user.globalRole === 'admin' && !data.canManageRoles);
          return <article className="card admin-row admin-user-row" key={user.id}>
            <div className="avatar admin-avatar">{user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</div>
            <div className="admin-row-main"><strong>{user.name}{isSelf && <small className="admin-you-label">You</small>}</strong><span>{user.email}</span><small>@{user.username.replace(/^@/, '')}</small></div>
            {protectedAccount ? <span className="admin-role-pill">{roleLabels[user.globalRole] || 'Member'}</span> :
              <div className="admin-people-actions"><Dropdown className="admin-role-select" label={`Access level for ${user.name}`} value={user.globalRole}
                disabled={saving === user.id} onChange={value => updateRole(user, value)}
                options={Object.entries(roleLabels).filter(([role]) => role !== 'master_admin' &&
                  (role !== 'admin' || data.canManageRoles || user.globalRole === 'admin')).map(([value, label]) => ({
                  value, label, disabled: value === 'admin' && !data.canManageRoles,
                }))} />
                <button type="button" className="admin-icon-button admin-danger-icon" disabled={Boolean(saving)}
                  onClick={() => setDeleteTarget(user)} aria-label={`Delete ${user.name}’s account`}><Trash2 size={17} /></button>
              </div>}
          </article>;
        })}
      </section>}
      {!loading && tab === 'users' && !data.canManageRoles && <p className="admin-permission-footnote">Only the master admin can appoint fellow admins.</p>}
    </main>
    {deleteTarget && <AdminConfirmation title={`Delete ${deleteTarget.name}’s account?`}
      description="This removes their access and community memberships. Completed match records keep their stats under Former player."
      actionLabel="Delete account" danger busy={Boolean(saving)}
      onCancel={() => setDeleteTarget(null)} onConfirm={deleteAccount} />}
    {deleteFailure && <AdminConfirmation
      title={deleteFailure.code === 'COMMUNITY_LEAD' ? 'This account leads a community' : 'Couldn’t delete the account'}
      description={deleteFailure.message} onCancel={() => setDeleteFailure(null)}>
      {deleteFailure.details?.communities?.length > 0 && <ul className="admin-dialog-links">
        {deleteFailure.details.communities.map(community => <li key={community.id}>
          <Link className="admin-community-link" to={`/admin/communities/${community.id}`}>{community.name}<ChevronRight size={14} aria-hidden="true" /></Link>
        </li>)}
      </ul>}
    </AdminConfirmation>}
  </>;
}
