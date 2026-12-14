import { AccountSettings } from '../components/AccountSettings';
import { CommunityPlayerName } from '../components/CommunityPlayer';
import { useEffect, useMemo, useState } from 'react';
import { LoadingState } from '../components/LoadingState';
import { ArrowLeft, ChevronRight, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

function calculateLocalStats(fixtures, playerId, getScore) {
  const stats = { appearances: 0, wins: 0, draws: 0, losses: 0, goals: 0, assists: 0, goalContributions: 0, goalsPerMatch: 0, winRate: 0 };

  fixtures.forEach((fixture) => {
    if (fixture.status !== 'completed') return;
    const team = fixture.teams.A.includes(playerId) ? 'A' : fixture.teams.B.includes(playerId) ? 'B' : null;
    if (!team) return;
    const score = getScore(fixture);
    const playerStats = fixture.stats[playerId] || { goals: 0, assists: 0 };
    stats.appearances += 1;
    stats.goals += playerStats.goals;
    stats.assists += playerStats.assists;
    if (score.a === score.b) stats.draws += 1;
    else if ((team === 'A' && score.a > score.b) || (team === 'B' && score.b > score.a)) stats.wins += 1;
    else stats.losses += 1;
  });

  stats.goalContributions = stats.goals + stats.assists;
  stats.goalsPerMatch = stats.appearances ? Number((stats.goals / stats.appearances).toFixed(2)) : 0;
  stats.winRate = stats.appearances ? Math.round((stats.wins / stats.appearances) * 1000) / 10 : 0;
  return stats;
}

export function ProfilePage({ navigate, params = {}, publicProfile = false }) {
  const { currentUser, fixtures: currentFixtures, getPlayer, getScore, logout, loadPlayerProfile, theme, toggleTheme } = useApp();
  const { state } = useLocation();
  const go = useNavigate();
  const playerId = params.playerId?.toLowerCase() || currentUser?.id;
  const isOwnProfile = !publicProfile && playerId === currentUser?.id;
  const backPath = publicProfile ? '/leaderboards?scope=global' : '/community';
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const localProfile = useMemo(() => {
    if (publicProfile) return null;
    const player = isOwnProfile ? currentUser : getPlayer(playerId);
    if (!player) return null;
    const fixtures = currentFixtures.filter((fixture) => fixture.status === 'completed' && (fixture.teams.A.includes(playerId) || fixture.teams.B.includes(playerId)));
    return {
      player,
      fixtures,
      stats: calculateLocalStats(fixtures, playerId, getScore),
    };
  }, [currentFixtures, currentUser, getPlayer, getScore, isOwnProfile, playerId, publicProfile]);

  useEffect(() => {
    const controller = new AbortController();
    loadPlayerProfile(playerId, { publicProfile, signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) { setError(''); setProfile(data); }
    }).catch(requestError => { if (!controller.signal.aborted) setError(requestError.message); });
    return () => controller.abort();
  }, [loadPlayerProfile, playerId, publicProfile]);

  const back = state?.fromPlayerLink
    ? <button className="back-btn" aria-label="Go back" onClick={() => go(-1)}><ArrowLeft size={18} /></button>
    : <Link className="back-btn" aria-label="Go back" to={backPath}><ArrowLeft size={18} /></Link>;
  if (error && !localProfile) return <><div className="page-header">{back}<h1>Profile</h1></div><div className="page-content"><p className="form-error" role="alert">{error}</p></div></>;
  if ((!profile || profile.player.id !== playerId) && !localProfile) return <div className="page-content"><LoadingState label="Loading profile…" /></div>;

  const data = profile?.player.id === playerId ? profile : localProfile;
  const { stats, fixtures } = data;
  const player = isOwnProfile ? currentUser : (!publicProfile && getPlayer(playerId)) || data.player;
  return (
    <>
      <div className="page-header">
        {(!isOwnProfile || state?.fromPlayerLink) && back}
        <h1>{isOwnProfile ? 'Your profile' : 'Player profile'}</h1>
        {isOwnProfile && <button className="btn-ghost" onClick={logout} aria-label="Log out"><LogOut size={20} color="var(--text-secondary)" /></button>}
      </div>
      <div className="page-content profile-content">
        <div className="profile-hero pitch-banner">
          <div className="avatar-xl">{player.initials}</div>
          <div><h2><CommunityPlayerName name={player.name} nickname={!publicProfile && params.playerId ? getPlayer(playerId)?.nickname : undefined} /></h2>
          <p>{publicProfile ? 'Public venue player' : player.isGuest ? 'Community guest' : player.username || '@' + player.name.toLowerCase()}</p></div>
          {isOwnProfile && currentUser.globalRole && currentUser.globalRole !== 'member' && <span className="badge badge-upcoming">{currentUser.globalRole === 'master_admin' ? 'Master admin' : currentUser.globalRole === 'admin' ? 'Admin' : 'Partner'}</span>}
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
              <div><span>Goals</span><strong>{stats.goals}</strong></div>
              <div><span>Assists</span><strong>{stats.assists}</strong></div>
              <div><span>Goals / Match</span><strong>{stats.goalsPerMatch}</strong></div>
              <div><span>Matches Won</span><strong>{stats.wins}</strong></div>
            </div>
          </div>
        </div>
        <div className="profile-section">
          <h3 className="profile-heading">Recent matches</h3>
          {fixtures.length === 0 ? <p className="list-empty">No past matches yet.</p> : <div className="card" style={{ overflow: 'hidden' }}>
            {fixtures.map((fixture) => {
              const score = getScore(fixture);
              const goals = fixture.stats[player.id]?.goals || 0;
              const assists = fixture.stats[player.id]?.assists || 0;
              const date = new Date(fixture.dateTime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
              const match = <><span><strong>{date} · {fixture.title}</strong><small>{score.a} – {score.b} · {publicProfile ? fixture.city : 'Final'}</small></span><span className="profile-match-contribution">{goals}G · {assists}A</span></>;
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
