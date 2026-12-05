import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';

let sdk;

function loadGoogleIdentity() {
  if (!sdk) {
    sdk = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const fail = () => {
        window.clearTimeout(timeout);
        script.remove();
        reject(new Error('Couldn’t load Google sign-in.'));
      };
      const timeout = window.setTimeout(fail, 12000);
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      script.onload = () => {
        const identity = window.google?.accounts?.id;
        if (!identity) return fail();
        window.clearTimeout(timeout);
        resolve(identity);
      };
      script.onerror = fail;
      document.head.append(script);
    }).catch(error => {
      sdk = undefined;
      throw error;
    });
  }
  return sdk;
}

export function GoogleSignIn({ busy, onBusyChange, onPasswordSignIn }) {
  const { signInWithGoogle, theme } = useApp();
  const mount = useRef(null);
  const pending = useRef(false);
  const busyRef = useRef(busy);
  const appearance = useRef(theme);
  const render = useRef(null);
  const [state, setState] = useState({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { busyRef.current = busy; }, [busy]);
  useEffect(() => {
    appearance.current = theme;
    render.current?.();
  }, [theme]);

  useEffect(() => {
    const controller = new AbortController();
    const node = mount.current;
    let observer;
    let lastAppearance = '';
    let refreshTimeout;
    const timeout = window.setTimeout(() => {
      setState({ kind: 'error', message: 'Google sign-in took too long to load.' });
      controller.abort();
    }, 15000);

    async function prepare() {
      try {
        const startedAt = performance.now();
        const { clientId, nonce, expiresInMs } = await apiRequest('/auth/google/challenge', { method: 'POST', signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!clientId || !nonce) {
          setState({ kind: 'disabled' });
          return;
        }
        const identity = await loadGoogleIdentity();
        if (controller.signal.aborted) return;
        identity.initialize({
          client_id: clientId,
          nonce,
          use_fedcm_for_button: true,
          callback: async ({ credential }) => {
            if (controller.signal.aborted || pending.current || busyRef.current) return;
            pending.current = true;
            window.clearTimeout(refreshTimeout);
            onBusyChange(true);
            setState({ kind: 'submitting' });
            try {
              const result = await signInWithGoogle(credential, nonce);
              if (!result.ok && !controller.signal.aborted) {
                setState({ kind: 'error', message: result.message, existingAccount: result.status === 409 });
              }
            } finally {
              pending.current = false;
              if (!controller.signal.aborted) onBusyChange(false);
            }
          },
        });

        render.current = () => {
          const width = Math.min(400, Math.floor(node.getBoundingClientRect().width));
          const selectedTheme = appearance.current === 'dark' ? 'outline_dark' : 'outline';
          const nextAppearance = width + selectedTheme;
          if (!width || pending.current || lastAppearance === nextAppearance) return;
          node.replaceChildren();
          identity.renderButton(node, {
            type: 'standard', text: 'continue_with', shape: 'rectangular', size: 'large', logo_alignment: 'center', width, theme: selectedTheme,
          });
          lastAppearance = nextAppearance;
        };
        observer = new ResizeObserver(() => render.current?.());
        observer.observe(node);
        render.current();
        setState({ kind: 'ready' });
        if (Number.isFinite(expiresInMs) && expiresInMs > 0) {
          refreshTimeout = window.setTimeout(() => {
            setState({ kind: 'loading' });
            setAttempt(value => value + 1);
          }, Math.max(0, expiresInMs - (performance.now() - startedAt)));
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setState({ kind: 'error', message: failure.status === 429 ? failure.message : 'Google sign-in is temporarily unavailable.' });
        }
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void prepare();
    return () => {
      window.clearTimeout(timeout);
      window.clearTimeout(refreshTimeout);
      controller.abort();
      observer?.disconnect();
      render.current = null;
      node?.replaceChildren();
    };
  }, [attempt, onBusyChange, signInWithGoogle]);

  return <div className="google-auth" hidden={state.kind === 'disabled'}>
    <div className="google-auth-control" hidden={state.kind === 'error'}>
      <div className="google-auth-mount" ref={mount} inert={busy || state.kind !== 'ready'} data-ready={state.kind === 'ready'} />
      {state.kind === 'loading' && <p className="google-auth-status" role="status">Loading Google sign-in…</p>}
      {state.kind === 'submitting' && <p className="google-auth-status" role="status">Signing in with Google…</p>}
    </div>
    {state.kind === 'error' && <div className="google-auth-error">
      <p className="form-error" role="alert">{state.message}</p>
      <div className="google-auth-recovery">
        {state.existingAccount && <button className="btn btn-secondary" type="button" disabled={busy} onClick={onPasswordSignIn}>
          Use password
        </button>}
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => {
          setState({ kind: 'loading' });
          setAttempt(value => value + 1);
        }}>{state.existingAccount ? 'Try another Google account' : 'Retry Google sign-in'}</button>
      </div>
    </div>}
    <span className="google-auth-divider">or use email</span>
  </div>;
}
