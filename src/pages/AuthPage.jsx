import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, Moon, Sun, UserRound } from 'lucide-react';
import { AuthPitch } from './AuthPitch';
import { GoogleSignIn } from '../components/GoogleSignIn';
import { useApp } from '../context/AppContext';
import { apiRequest, connection } from '../services/api';
import './AuthPage.css';

const emailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function passwordError(value, isLogin = false) {
  if (!value) return 'Enter your password.';
  if (!isLogin && value.length < 6) return 'Use at least 6 characters.';
  if (!isLogin && new TextEncoder().encode(value).length > 72) return 'Use a shorter password. The limit is 72 bytes.';
  return '';
}

const errorAttributes = (id, message) => ({
  'aria-invalid': message ? true : undefined,
  'aria-describedby': message ? id + '-error' : undefined,
});

function FieldError({ id, message }) {
  return message ? <p className="form-error" id={id + '-error'} role="alert">{message}</p> : null;
}

function assertSuccessful(result) {
  if (!result.ok) throw Object.assign(new Error(result.message), { field: result.field });
}

function PasswordField({ value, onChange, isLogin, error, label = 'Password', onForgot, busy }) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const checkCapsLock = event => setCapsLock(event.getModifierState('CapsLock'));

  return <div className="input-group">
    <div className="auth-label-row">
      <label htmlFor="auth-password">{label}</label>
      {onForgot && <button className="auth-link" type="button" disabled={busy} onClick={onForgot}>Forgot password?</button>}
    </div>
    <div className="auth-field password-control">
      <LockKeyhole size={18} aria-hidden="true" />
      <input id="auth-password" {...errorAttributes('auth-password', error)} required minLength={isLogin ? undefined : 6} className="input-field"
        type={visible ? 'text' : 'password'} value={value} onChange={onChange} readOnly={busy}
        onKeyDown={checkCapsLock} onKeyUp={checkCapsLock} onBlur={() => setCapsLock(false)}
        placeholder={isLogin ? 'Enter your password' : 'At least 6 characters'}
        autoComplete={isLogin ? 'current-password' : 'new-password'} />
      <button className="password-toggle" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
    {capsLock && <small role="status">Caps Lock is on</small>}
    <FieldError id="auth-password" message={error} />
  </div>;
}

function SubmitButton({ busy, children }) {
  const status = useSyncExternalStore(connection.subscribe, connection.snapshot);
  return <button className="btn btn-primary auth-submit" type="submit" disabled={busy || status !== 'ready'}>
    {busy ? <>Please wait <LoaderCircle className="auth-spinner" size={19} aria-hidden="true" /></>
      : <>{children} <ArrowRight size={19} aria-hidden="true" /></>}
  </button>;
}

function ResendCode({ busy, onResend }) {
  // Match the one-minute resend delay in the API. Check elapsed time
  // rather than counting ticks so switching to the mail app is safe.
  const [remaining, setRemaining] = useState(60);
  useEffect(() => {
    const deadline = Date.now() + 60000;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return <button className="auth-link auth-resend" type="button" disabled={busy || remaining > 0} onClick={onResend}>
    {remaining ? `Resend code in ${remaining}s` : 'Send a new code'}
  </button>;
}

const resetRequest = (email) => apiRequest('/auth/password/reset/request', {
  method: 'POST', body: JSON.stringify({ email }),
});

const resetPassword = (verificationId, code, password) => apiRequest('/auth/password/reset/confirm', {
  method: 'POST', body: JSON.stringify({ verificationId, code, password }),
});

export function AuthPage({ initialMode = 'signup', inviteName, invitePath }) {
  const status = useSyncExternalStore(connection.subscribe, connection.snapshot);
  const { login, requestSignupOtp, verifyOtp, theme, toggleTheme } = useApp();
  const [mode, setMode] = useState(initialMode);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [verification, setVerification] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const emailInput = useRef(null);
  const heading = useRef(null);
  const isLogin = mode === 'login';
  const isReset = mode === 'reset';

  const set = (key) => (event) => {
    setError('');
    setFieldErrors(previous => ({ ...previous, [key]: undefined }));
    setForm(previous => ({ ...previous, [key]: event.target.value }));
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    window.requestAnimationFrame(() => heading.current?.focus());
    setVerification(null);
    setCode('');
    setError('');
    setFieldErrors({});
    setNotice('');
    setForm(previous => ({
      ...previous,
      email: nextMode !== 'login' && !emailFormat.test(previous.email.trim()) ? '' : previous.email,
      password: '',
    }));
  };

  const run = async (action) => {
    setBusy(true);
    setNotice('');
    setError('');
    setFieldErrors({});
    try { await action(); }
    catch (failure) {
      if (['name', 'email', 'password', 'code'].includes(failure.field)) {
        if (verification && failure.field === 'email') setVerification(null);
        setFieldErrors({ [failure.field]: failure.message });
      } else setError(failure.message);
    }
    finally { setBusy(false); }
  };

  const requestCode = () => run(async () => {
    const email = verification?.email ?? form.email.trim();
    const result = isReset ? await resetRequest(email) : await requestSignupOtp({ ...form, email });
    if (!isReset) assertSuccessful(result);
    if (verification) setNotice('New code requested. Check your inbox.');
    setVerification(result);
    setCode('');
  });

  const validateFields = (fields, formElement) => {
    const [first] = Object.keys(fields);
    if (!first) return true;
    setError('');
    setFieldErrors(fields);
    formElement.querySelector('#auth-' + first)?.focus();
    return false;
  };

  const submit = (event) => {
    event.preventDefault();
    if (busy || status !== 'ready') return;
    const fields = {};
    const email = form.email.trim();
    if (mode === 'signup' && !form.name.trim()) fields.name = 'Enter your name.';
    if (!email) fields.email = isLogin ? 'Enter your email or username.' : 'Enter your email address.';
    else if (!emailFormat.test(email) && !(isLogin && /^@?[^@\s]+$/.test(email))) {
      fields.email = isLogin ? 'Enter a valid email address or username.' : 'Enter a valid email address.';
    }
    if (!isReset) {
      const message = passwordError(form.password, isLogin);
      if (message) fields.password = message;
    }
    if (!validateFields(fields, event.currentTarget)) return;
    if (!isLogin) return requestCode();
    return run(async () => assertSuccessful(await login({ email, password: form.password })));
  };

  const confirmCode = (event) => {
    event.preventDefault();
    if (busy || status !== 'ready') return;
    const fields = {};
    if (!/^\d{6}$/.test(code)) fields.code = 'Enter the six-digit verification code.';
    if (isReset) {
      const message = passwordError(form.password);
      if (message) fields.password = message;
    }
    if (!validateFields(fields, event.currentTarget)) return;
    return run(async () => {
      if (isReset) {
        const result = await resetPassword(verification.verificationId, code, form.password);
        changeMode('login');
        setNotice(result.message);
        return;
      }
      const result = await verifyOtp(verification.verificationId, code);
      assertSuccessful(result);
    });
  };

  const title = verification
    ? (isReset ? 'Choose a new password' : 'Verify your email')
    : { reset: 'Reset your password', login: 'Welcome back', signup: 'Join Footscape' }[mode];

  const editEmail = () => {
    setVerification(null);
    setCode('');
    setError('');
    setFieldErrors({});
    setNotice('');
    if (isReset) setForm(previous => ({ ...previous, password: '' }));
    window.requestAnimationFrame(() => emailInput.current?.focus());
  };

  return <main className="auth-layout">
    <AuthPitch />
    <section className="auth-content" aria-labelledby="auth-title">
      <div className="auth-top">
        <button type="button" className="auth-theme" onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
        </button>
      </div>
      <div className="auth-card">
        {invitePath && !verification && !isReset &&
          <Link className="auth-back" to={invitePath}><ArrowLeft size={16} aria-hidden="true" /> Back to invitation</Link>}
        {verification || isReset ? <button className="auth-back" type="button" disabled={busy}
          onClick={verification ? editEmail : () => changeMode('login')}>
          <ArrowLeft size={16} aria-hidden="true" /> {verification ? 'Change email' : 'Back to sign in'}
        </button> : null}
        <header className="auth-heading" aria-live="polite">
          <h1 ref={heading} id="auth-title" tabIndex={-1}>{title}<span>.</span></h1>
          {verification ? <p>
            {isReset ? 'If there’s an account for ' : 'We sent a six-digit code to '}
            <strong>{verification.email}</strong>{isReset ? ', a code is on its way.' : '.'} It expires in 10 minutes.
          </p> : <p>{isReset ? 'Enter your account email to request a reset code.'
            : inviteName ? `Continue to your invitation to join ${inviteName}.`
              : isLogin ? 'Sign in to see your fixtures and your squad.' : 'Create an account to find games and track your season.'}</p>}
        </header>
        {status !== 'ready' && <div className="auth-notice" role="status">
          <LoaderCircle className="auth-spinner" size={17} aria-hidden="true" />
          <span>{status === 'failed' ? 'Footscape is temporarily unavailable. We’ll keep trying.' : 'Connecting to Footscape… You can fill in your details now.'}</span>
          {status === 'failed' && <button type="button" className="auth-link" onClick={() => connection.check().catch(() => {})}>Retry</button>}
        </div>}
        {notice && <p className="auth-notice" role="status"><CheckCircle2 size={17} aria-hidden="true" />{notice}</p>}
        {!verification ? <form noValidate onSubmit={submit} className="auth-panel" aria-busy={busy}>
          {!isReset && (status === 'ready' || busy) && <GoogleSignIn busy={busy} onBusyChange={setBusy} onPasswordSignIn={() => {
            if (!isLogin) changeMode('login');
            window.requestAnimationFrame(() => emailInput.current?.focus());
          }} />}
          <div key={mode} className="auth-mode-content">
            {mode === 'signup' && <div className="input-group">
              <label htmlFor="auth-name">Name</label>
              <div className="auth-field">
                <UserRound size={18} aria-hidden="true" />
                <input id="auth-name" {...errorAttributes('auth-name', fieldErrors.name)} required maxLength={80} className="input-field"
                  value={form.name} onChange={set('name')} readOnly={busy} autoComplete="name" placeholder="Your full name" />
              </div>
              <FieldError id="auth-name" message={fieldErrors.name} />
            </div>}
            <div className="input-group">
              <label htmlFor="auth-email">{isLogin ? 'Email or username' : 'Email'}</label>
              <div className="auth-field">
                <Mail size={18} aria-hidden="true" />
                <input ref={emailInput} id="auth-email" autoCapitalize="none" spellCheck={false} {...errorAttributes('auth-email', fieldErrors.email)}
                  required type={isLogin ? 'text' : 'email'} className="input-field" placeholder={isLogin ? 'Email address or @username' : 'you@example.com'}
                  value={form.email} onChange={set('email')} readOnly={busy} autoComplete={isLogin ? 'username' : 'email'} />
              </div>
              <FieldError id="auth-email" message={fieldErrors.email} />
            </div>
            {!isReset && <PasswordField error={fieldErrors.password} isLogin={isLogin} value={form.password} onChange={set('password')}
              busy={busy} onForgot={isLogin ? () => changeMode('reset') : undefined} />}
            {error && <p className="form-error" role="alert">{error}</p>}
            <SubmitButton busy={busy}>{isLogin ? 'Sign in' : isReset ? 'Send reset code' : 'Email me a code'}</SubmitButton>
          </div>
          {!isReset && <p className="auth-switch">
            {isLogin ? 'New to Footscape?' : 'Already have an account?'}{' '}
            <button className="auth-link" type="button" onClick={() => changeMode(isLogin ? 'signup' : 'login')} disabled={busy}>
              {isLogin ? 'Sign up' : 'Sign in'}
            </button>
          </p>}
        </form> : <form noValidate className="auth-panel auth-mode-content" onSubmit={confirmCode} aria-busy={busy}>
          <div className="input-group">
            <label htmlFor="auth-code">Verification code</label>
            <input key={verification.verificationId} id="auth-code" {...errorAttributes('auth-code', fieldErrors.code)} required
              className="input-field auth-code" inputMode="numeric" autoComplete="one-time-code" readOnly={busy}
              pattern="[0-9]{6}" value={code} onChange={event => {
                setError('');
                setFieldErrors(previous => ({ ...previous, code: undefined }));
                setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
              }} placeholder="000000" autoFocus />
            <FieldError id="auth-code" message={fieldErrors.code} />
          </div>
          {isReset && <PasswordField error={fieldErrors.password} label="New password" value={form.password} onChange={set('password')} busy={busy} />}
          {error && <p className="form-error" role="alert">{error}</p>}
          <SubmitButton busy={busy}>{isReset ? 'Update password' : 'Verify and create account'}</SubmitButton>
          <ResendCode key={verification.verificationId} busy={busy || status !== 'ready'} onResend={requestCode} />
        </form>}
      </div>
      <nav className="auth-public-links" aria-label="Explore Footscape">
        <Link to="/about">About</Link>
        <Link to="/leaderboards">Leaderboards</Link>
        <Link to="/install">Get the app</Link>
        <Link to="/privacy">Privacy</Link>
      </nav>
    </section>
  </main>;
}
