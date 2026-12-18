import { LoadingState } from './components/LoadingState';
import { lazy, Suspense, useEffect } from 'react';
import { useLocation, useMatch } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { Brand } from './components/Navigation';
import { InstallPage } from './pages/InstallPage';
import { PublicInfoPage } from './pages/PublicInfoPage';
import { ShowcasePage } from './showcase/ShowcasePage';

// Visitors can explore the product before downloading the match workspace.
const PublicMatchPage = lazy(() => import('./pages/PublicMatchPage'));
const PlatformRoutes = lazy(() => import('./PlatformRoutes'));

function Opening() {
  const community = useMatch('/community');
  return <main className="session-loading">
    <Brand />
    <LoadingState label={community ? 'Opening community…' : 'Opening Footscape…'} />
  </main>;
}

function AppRoutes() {
  const { currentUser, authLoading } = useApp();
  const { pathname, hash } = useLocation();
  const install = useMatch('/install');
  const privacy = useMatch('/privacy');
  const about = useMatch('/about');

  useEffect(() => {
    if (pathname === '/install') return;
    const section = document.getElementById(hash.slice(1));
    if (section) section.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash, authLoading]);

  if (install) return <InstallPage signedIn={Boolean(currentUser)} />;
  if (privacy) return <PublicInfoPage signedIn={Boolean(currentUser)} />;
  if (authLoading && !about) return <Opening />;
  if (about || (pathname === '/' && !currentUser)) {
    return <ShowcasePage signedIn={Boolean(currentUser)} />;
  }
  return <Suspense fallback={<Opening />}><PlatformRoutes /></Suspense>;
}

export default function App() {
  const watch = useMatch('/watch/:kind/:id/:key');
  if (watch) return <Suspense fallback={<Opening />}>
    <PublicMatchPage key={watch.pathname} params={watch.params} />
  </Suspense>;
  return <AppProvider><AppRoutes /></AppProvider>;
}
