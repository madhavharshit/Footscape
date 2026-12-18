import { LoadingState } from './components/LoadingState';
import { lazy, Suspense, useEffect, useState } from 'react';
import { API_URL, getAuthToken } from './services/api';
import { waitForServer } from './services/wake';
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

function ServerGate({ children }) {
  const [state, setState] = useState('checking');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => setState('waking'), 1200);
    waitForServer(API_URL + '/health', controller.signal).then(
      () => { if (!controller.signal.aborted) setState('ready'); },
      () => { if (!controller.signal.aborted) setState('failed'); },
    ).finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [attempt]);

  if (state === 'ready') return children;
  if (state === 'checking') return <Opening />;
  return <main className="session-loading">
    <Brand />
    {state === 'failed' ? <>
      <p role="alert">Unable to reach Footscape. Check your connection and try again.</p>
      <button className="btn btn-primary" style={{ maxWidth: 200 }} onClick={() => {
        setState('checking');
        setAttempt(value => value + 1);
      }}>Try again</button>
    </> : <div role="status" style={{ textAlign: 'center' }}>
      <h2>Waking up Footscape…</h2>
      <p style={{ marginTop: 8, color: 'var(--text-secondary)' }}>This can take a minute. We’ll retry automatically.</p>
    </div>}
  </main>;
}

export default function App() {
  const { pathname } = useLocation();
  const watch = useMatch('/watch/:kind/:id/:key');
  if (watch) return <ServerGate><Suspense fallback={<Opening />}>
    <PublicMatchPage key={watch.pathname} params={watch.params} />
  </Suspense></ServerGate>;
  const app = <AppProvider><AppRoutes /></AppProvider>;
  if (['/install', '/privacy', '/about'].includes(pathname) || (pathname === '/' && !getAuthToken())) return app;
  return <ServerGate>{app}</ServerGate>;
}
