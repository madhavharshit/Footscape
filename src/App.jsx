import { LoadingState } from './components/LoadingState';
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { connection, getAuthToken } from './services/api';
import { Link, useLocation, useMatch } from 'react-router-dom';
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

function ServerGate({ children, publicPage, signIn }) {
  const status = useSyncExternalStore(connection.subscribe, connection.snapshot);
  const [opened, setOpened] = useState(false);
  const [slow, setSlow] = useState(false);
  const retry = () => { void connection.check().catch(() => {}); };

  useEffect(() => {
    const resume = () => {
      if (document.visibilityState === 'visible') retry();
    };
    resume();
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, []);

  useEffect(() => {
    if (status === 'ready') return;
    const delay = setTimeout(() => setSlow(true), 1200);
    const timer = status === 'failed' && setTimeout(() => {
      if (document.visibilityState === 'visible') retry();
    }, 30000);
    return () => { clearTimeout(delay); clearTimeout(timer); };
  }, [status]);

  if (status === 'ready' && !opened) setOpened(true);
  if (status === 'ready' && slow) setSlow(false);
  if (publicPage || signIn || opened || status === 'ready') return children;
  if (!slow) return <Opening />;
  return <main className="session-loading">
    <Brand />
    <LoadingState label="Connecting to Footscape…" />
    <p role="status">We’ll reconnect automatically. You can leave this tab open.</p>
    {status === 'failed' && <button className="btn btn-primary" style={{ maxWidth: 200 }} onClick={retry}>Retry now</button>}
    <Link to="/about">Explore Footscape</Link>
  </main>;
}

export default function App() {
  const { pathname } = useLocation();
  const watch = useMatch('/watch/:kind/:id/:key');
  const signedOut = !getAuthToken();
  const publicPage = ['/install', '/privacy', '/about'].includes(pathname) || (pathname === '/' && signedOut);
  return <ServerGate publicPage={publicPage} signIn={pathname === '/auth' && signedOut}>
    {watch ? <Suspense fallback={<Opening />}>
      <PublicMatchPage key={watch.pathname} params={watch.params} />
    </Suspense> : <AppProvider><AppRoutes /></AppProvider>}
  </ServerGate>;
}
