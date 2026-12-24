import { useState } from 'react';
import { GoalBreakdown, GoalToggle } from '../components/GoalBreakdown';
import { penaltyGoals } from '../../backend/utils/penaltyGoals.mjs';
import { AccountSettings } from '../components/AccountSettings';
import { CommunityPlayerName } from '../components/CommunityPlayer';
import { usePlayerProfile } from '../utils/usePlayerProfile';
import { LoadingState } from '../components/LoadingState';
import { ArrowLeft, ChevronRight, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export function ProfilePage({ navigate, params = {}, publicProfile = false }) {
  const { currentUser, getPlayer, getScore, logout, theme, toggleTheme } = useApp();
  const { state } = useLocation();
  const go = useNavigate();
  const playerId = params.playerId?.toLowerCase() || currentUser?.id;
  const isOwnProfile = !publicProfile && playerId === currentUser?.id;
  const backPath = publicProfile ? '/leaderboards?scope=global' : '/community';
  const { data, error, localOnly } = usePlayerProfile(playerId, publicProfile);
  const [expanded, setExpanded] = useState(false);

  const back = state?.fromPlayerLink
    ? <button className="back-btn" aria-label="Go back" onClick={() => go(-1)}><ArrowLeft size={18} /></button>
    : <Link className="back-btn" aria-label="Go back" to={backPath}><ArrowLeft size={18} /></Link>;
  const header = (
    <div className="page-header">
      {(!isOwnProfile || state?.fromPlayerLink) && back}
      <h1>{isOwnProfile ? 'Your profile' : 'Player profile'}</h1>
      {isOwnProfile && <button className="btn-ghost" onClick={logout} aria-label="Log out"><LogOut size={20} color="var(--text-secondary)" /></button>}
    </div>
  );
  if (!data) return <>
    {header}
    <div className="page-content profile-content">
      {error ? <p className="form-error" role="alert">{error}</p> :
        <LoadingState layout="profile" label="Loading profile…" />}
    </div>
  </>;

  const { stats, fixtures } = data;
  const player = isOwnProfile ? currentUser : (!publicProfile && getPlayer(playerId)) || data.player;
  return (
    <>
      {header}
      <div className="page-content profile-content">
        <div className="profile-hero pitch-banner" data-refreshing={localOnly && !error}>
          <div className="avatar-xl">{player.initials}</div>
          <div><h2><CommunityPlayerName name={player.name} nickname={!publicProfile && params.playerId ? getPlayer(playerId)?.nickname : undefined} /></h2>
          <p>{publicProfile ? 'Public venue player' : player.isGuest ? 'Community guest' : player.username || '@' + player.name.toLowerCase()}</p></div>
          {isOwnProfile && currentUser.globalRole && currentUser.globalRole !== 'member' && <span className="badge badge-upcoming">{currentUser.globalRole === 'master_admin' ? 'Master admin' : currentUser.globalRole === 'admin' ? 'Admin' : 'Partner'}</span>}
          {localOnly && !error && <span className="motion-status-only" role="status">Updating profile…</span>}
        </div>
        <div className="profile-section">
          <h3 className="profile-heading">{publicProfile ? 'Public match stats' : 'Career stats'}</h3>
          <div className="profile-stat-grid profile-stat-grid-primary">
            <div className="stat-box"><div className="stat-value">{stats.appearances}</div><div className="stat-label">Appearances</div></div>
            <div className="stat-box"><div className="stat-value">{stats.goalContributions}</div><div className="stat-label">Goal Contributions</div></div>
            <div className="stat-box"><div className="stat-value">{stats.winRate}%</div><div className="stat-label">Win Rate</div></div>
          </div>
          <div className="card profile-stat-detail-card">
            <div className="profile-record"><span>Record</span><strong>{stats.wins}W <i>·</i> {stats.draws}D <i>·</i> {stats.losses}L</strong></div>
            <div className="profile-stat-grid">
              <div className="goal-cell"><span><GoalToggle stats={stats} expanded={expanded}
                onToggle={() => setExpanded(value => !value)} /></span><strong>{stats.goals}</strong></div>
              <div><span>Assists</span><strong>{stats.assists}</strong></div>
              <div><span>Goals / Match</span><strong>{stats.goalsPerMatch}</strong></div>
              <div><span>Matches Won</span><strong>{stats.wins}</strong></div>
            </div>
            {expanded && <GoalBreakdown stats={stats} />}
          </div>
        </div>
        <div className="profile-section">
          <h3 className="profile-heading">Recent matches</h3>
          {fixtures.length === 0 ? <p className="list-empty">No past matches yet.</p> : <div className="card" style={{ overflow: 'hidden' }}>
            {fixtures.map((fixture) => {
              const score = getScore(fixture);
              const goals = (fixture.stats[player.id]?.goals || 0) + penaltyGoals(fixture, player.id);
              const assists = fixture.stats[player.id]?.assists || 0;
              const date = new Date(fixture.dateTime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
              const match = <><span><strong>{date} · {fixture.title}</strong><small>{score.a} – {score.b} · {fixture.shootout ? `Pens ${fixture.shootout.score.A}–${fixture.shootout.score.B}` : publicProfile ? fixture.city : 'Final'}</small></span><span className="profile-match-contribution">{goals}G · {assists}A</span></>;
              return publicProfile ? <div key={fixture.id} className="profile-match-row profile-public-match">{match}</div>
                : <button key={fixture.id} className="profile-match-row" onClick={() => navigate('summary', { fixtureId: fixture.id })}>{match}</button>;
            })}
          </div>}
        </div>
        {isOwnProfile && <section className="profile-settings" aria-labelledby="settings-heading">
          <h3 className="profile-heading" id="settings-heading">Account settings</h3>
          <div className="card settings-list">
            <AccountSettings />
            {['admin', 'master_admin'].includes(currentUser.globalRole) && <Link to="/admin" className="profile-theme-card profile-admin-link">
              <div className="profile-theme-copy">
                <span className="profile-theme-icon"><ShieldCheck size={18} aria-hidden="true" /></span>
                <span><strong>Admin settings</strong><small>Manage communities and account access</small></span>
              </div>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>}
            <div className="profile-theme-card profile-preference">
              <div className="profile-theme-copy">
                <span className="profile-theme-icon">{theme === 'light' ? <Sun size={18} /> : <Moon size={18} />}</span>
                <span><strong>Light theme</strong><small>{theme === 'light' ? 'Bright background enabled' : 'Switch to a bright background'}</small></span>
              </div>
              <button className={`theme-switch ${theme === 'light' ? 'is-on' : ''}`} type="button" role="switch" aria-checked={theme === 'light'} aria-label="Toggle light theme" onClick={toggleTheme}>
                <span />
              </button>
            </div>
          </div>
        </section>}
      </div>

    </>
  );
}
