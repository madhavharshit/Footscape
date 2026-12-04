import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';

let sdk;

function loadGoogleIdentity() {
  if (!sdk) {
    sdk = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      script.onload = () => {
        const identity = window.google?.accounts?.id;
        if (identity) resolve(identity);
        else { script.remove(); reject(new Error('Couldn’t load Google sign-in.')); }
      };
      script.onerror = () => { script.remove(); reject(new Error('Couldn’t load Google sign-in.')); };
      document.head.append(script);
    }).catch(error => {
      sdk = undefined;
      throw error;
    });
  }
  return sdk;
}

export function GoogleSignIn({ busy, onBusyChange }) {
  const { signInWithGoogle, theme } = useApp();
  const mount = useRef(null);
  const pending = useRef(false);
  const [available, setAvailable] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const node = mount.current;
    let configured = false;
    async function prepare() {
      try {
        const { clientId, nonce } = await apiRequest('/auth/google/challenge', { method: 'POST', signal: controller.signal });
        if (!clientId || controller.signal.aborted) return;
        configured = true;
        const identity = await loadGoogleIdentity();
        if (controller.signal.aborted) return;
        identity.initialize({
          client_id: clientId,
          nonce,
          callback: async ({ credential }) => {
            if (controller.signal.aborted || pending.current) return;
            pending.current = true;
            setSubmitting(true);
            onBusyChange(true);
            const result = await signInWithGoogle(credential, nonce);
            pending.current = false;
            if (controller.signal.aborted) return;
            setSubmitting(false);
            onBusyChange(false);
            if (!result.ok) setError(result.message);
          },
        });
        setAvailable(true);
        identity.renderButton(node, { type: 'standard', text: 'continue_with', shape: 'pill',
          theme: theme === 'dark' ? 'filled_black' : 'outline', size: 'large' });
      } catch (failure) {
        if (configured && !controller.signal.aborted) {
          setAvailable(true);
          setError(failure.message);
        }
      }
    }
    void prepare();
    return () => { controller.abort(); node?.replaceChildren(); };
  }, [onBusyChange, retry, signInWithGoogle, theme]);

  return <div className={available ? 'google-auth' : 'google-auth google-auth-pending'}>
    {available && <span className="google-auth-divider">or</span>}
    <div ref={mount} inert={busy || submitting || Boolean(error)} hidden={Boolean(error)} />
    {submitting && <p role="status">Signing in with Google…</p>}
    {error && <>
      <p className="form-error" role="alert">{error}</p>
      <button className="btn btn-secondary" type="button" onClick={() => { setError(''); setRetry(value => value + 1); }}>
        Try Google again
      </button>
    </>}
  </div>;
}
