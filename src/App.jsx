import { useCallback, useEffect, useState } from 'react';
import { LoadingState } from './components/LoadingState';
import { Navigation, Brand } from './components/Navigation';
import { Link, Navigate, Route, Routes, useLocation, useMatch, useNavigate, useParams } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { apiRequest } from './services/api';
import { AuthPage } from './pages/AuthPage';
import { CreateJoinCommunity } from './pages/CreateJoinCommunity';
import { HomePage } from './pages/HomePage';
import { CreateFixturePage, EditFixturePage } from './pages/CreateFixturePage';
import { FixtureDetailPage } from './pages/FixtureDetailPage';
import { ManageTeamsPage } from './pages/ManageTeamsPage';
import { LiveMatchPage } from './pages/LiveMatchPage';
import { MatchSummaryPage } from './pages/MatchSummaryPage';
import { RecordResultPage } from './pages/RecordResultPage';
import { ProfilePage } from './pages/ProfilePage';
import { LeaderboardsPage } from './pages/LeaderboardsPage';
import { CommunityPage } from './pages/CommunityPage';
import { VenuesPage } from './pages/VenuesPage';
import { VenueMatchPage } from './pages/VenueMatchPage';
import { ScheduleVenueMatchPage } from './pages/ScheduleVenueMatchPage';
import { AdminPage } from './pages/AdminPage';
import { InstallPage } from './pages/InstallPage';
import { PublicInfoPage } from './pages/PublicInfoPage';
import { CommunityInvitePage } from './pages/CommunityInvitePage';

const routeFor = (name, params = {}) => {
  if (name.startsWith('/')) return name;

  const routes = {
    landing: '/connect',
    home: '/home',
    community: '/community',
    venues: '/venues',
    profile: '/profile',
    'player-profile': `/players/${params.playerId}`,
    'create-fixture': '/fixtures/new',
    fixture: `/fixtures/${params.fixtureId}`,
    'edit-fixture': `/fixtures/${params.fixtureId}/edit`,
    'manage-teams': `/fixtures/${params.fixtureId}/teams`,
    live: `/fixtures/${params.fixtureId}/live`,
    summary: `/fixtures/${params.fixtureId}/summary`,
    'record-result': `/fixtures/${params.fixtureId}/result`,
  };

  return routes[name] || '/home';
};

function useScreenNavigate() {
  const routerNavigate = useNavigate();

  return useCallback((name, params = {}) => routerNavigate(routeFor(name, params)), [routerNavigate]);
}

function Page({ Component, ...props }) {
  const navigate = useScreenNavigate();
  const params = useParams();
  return <Component navigate={navigate} params={params} {...props} />;
}

function FixturePage({ Component }) {
  const params = useParams();
  const navigate = useScreenNavigate();
  const { getFixture } = useApp();
  if (!getFixture(params.fixtureId)) return <OpenSharedFixture key={params.fixtureId} fixtureId={params.fixtureId} />;
  return <Component params={params} navigate={navigate} />;
}

function OpenSharedFixture({ fixtureId }) {
  const { selectCommunity } = useApp();
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/fixtures/${fixtureId}`, { signal: controller.signal }).then(async ({ fixture }) => {
      if (controller.signal.aborted) return;
      const result = await selectCommunity(fixture.communityId);
      if (!controller.signal.aborted) setError(result.ok ? 'This fixture is no longer available.' : result.message);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [fixtureId, selectCommunity]);

  return <main className="page-content">
    {error ? <section className="venue-empty">
      <h2>Fixture unavailable</h2>
      <p>{error}</p>
      <Link className="btn btn-secondary" to="/home">Back to home</Link>
    </section> : <LoadingState label="Opening fixture…" />}
  </main>;
}
function AppRoutes() {
  const { currentUser, authLoading, needsOnboarding } = useApp();

  const { pathname } = useLocation();
  const isInstallPage = Boolean(useMatch('/install'));
  const isAboutPage = Boolean(useMatch('/about'));
  const isPrivacyPage = Boolean(useMatch('/privacy'));
  const invite = useMatch('/join/:communityId/:inviteCode');
  useEffect(() => { if (!isInstallPage) window.scrollTo(0, 0); }, [pathname, isInstallPage]);
  if (isInstallPage) return <InstallPage />;
  if (isAboutPage || isPrivacyPage) return <PublicInfoPage key={pathname} showPrivacy={isPrivacyPage} signedIn={Boolean(currentUser)} />;
  if (authLoading) return <div className="session-loading" role="status"><Brand /><p>Opening Footscape…</p></div>;
  if (invite) return <div className="app-shell entry-shell">
    <CommunityInvitePage key={pathname} {...invite.params} />
  </div>;

  if (!currentUser) {
    return (
      <div className="app-shell entry-shell">
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/leaderboards" element={<LeaderboardsPage />} />
          <Route path="/players/:playerId/public" element={<Page Component={ProfilePage} publicProfile />} />
          <Route path="*" element={<Navigate to="/auth" replace />} />
        </Routes>
      </div>
    );
  }

  return (
    <div className={pathname === '/connect' ? 'app-shell entry-shell' : 'app-shell workspace'}>
      {pathname !== '/connect' && <Navigation />}
      <div className="screen" key={pathname}>
        <Routes>
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route path="/auth" element={<Navigate to={needsOnboarding ? '/connect' : '/home'} replace />} />
          <Route path="/home" element={<Page Component={HomePage} />} />
          <Route path="/community" element={<Page Component={CommunityPage} />} />
          <Route path="/community/season" element={<Navigate to="/leaderboards?scope=community" replace />} />
          <Route path="/leaderboards" element={<LeaderboardsPage />} />
          <Route path="/venues" element={<Page Component={VenuesPage} />} />
          <Route path="/venues/schedule" element={<Page Component={ScheduleVenueMatchPage} />} />
          <Route path="/venues/matches/:matchId" element={<Page Component={VenueMatchPage} />} />
          <Route path="/profile" element={<Page Component={ProfilePage} />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/communities/:communityId" element={<AdminPage />} />
          <Route path="/players/:playerId" element={<Page Component={ProfilePage} />} />
          <Route path="/players/:playerId/public" element={<Page Component={ProfilePage} publicProfile />} />
          <Route path="/connect" element={<Page Component={CreateJoinCommunity} />} />
          <Route path="/fixtures/new" element={<Page Component={CreateFixturePage} />} />
          <Route path="/fixtures/:fixtureId" element={<FixturePage Component={FixtureDetailPage} />} />
          <Route path="/fixtures/:fixtureId/edit" element={<FixturePage Component={EditFixturePage} />} />
          <Route path="/fixtures/:fixtureId/teams" element={<FixturePage Component={ManageTeamsPage} />} />
          <Route path="/fixtures/:fixtureId/live" element={<FixturePage Component={LiveMatchPage} />} />
          <Route path="/fixtures/:fixtureId/result" element={<FixturePage Component={RecordResultPage} />} />
          <Route path="/fixtures/:fixtureId/summary" element={<FixturePage Component={MatchSummaryPage} />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppRoutes />
    </AppProvider>
  );
}
