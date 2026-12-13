import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn, MailCheck, Moon, Sun, UserPlus } from 'lucide-react';
import { Brand } from '../components/Navigation';
import { GoogleSignIn } from '../components/GoogleSignIn';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';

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

function PasswordField({ value, onChange, isLogin, error, label = 'Password' }) {
  const [visible, setVisible] = useState(false);

  return <div className="input-group">
    <label htmlFor="auth-password">{label}</label>
    <div className="password-control">
      <input id="auth-password" {...errorAttributes('auth-password', error)} required minLength={isLogin ? undefined : 6} className="input-field"
        type={visible ? 'text' : 'password'} value={value} onChange={onChange}
        placeholder={isLogin ? 'Your password' : 'At least 6 characters'}
        autoComplete={isLogin ? 'current-password' : 'new-password'} />
      <button className="password-toggle" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
    <FieldError id="auth-password" message={error} />
  </div>;
}

const resetRequest = (email) => apiRequest('/auth/password/reset/request', {
  method: 'POST', body: JSON.stringify({ email }),
});

const resetPassword = (verificationId, code, password) => apiRequest('/auth/password/reset/confirm', {
  method: 'POST', body: JSON.stringify({ verificationId, code, password }),
});

export function AuthPage({ initialMode = 'signup', inviteName, invitePath }) {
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
  const isLogin = mode === 'login';
  const isReset = mode === 'reset';

  const set = (key) => (event) => {
    setError('');
    setFieldErrors(previous => ({ ...previous, [key]: undefined }));
    setForm(previous => ({ ...previous, [key]: event.target.value }));
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setVerification(null);
    setCode('');
    setError('');
    setFieldErrors({});
    setNotice('');
    setForm(previous => ({ ...previous, password: '' }));
  };

  const run = async (action) => {
    setBusy(true);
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
    const result = isReset ? await resetRequest(verification?.email ?? form.email) : await requestSignupOtp({ ...form, email: verification?.email ?? form.email });
    if (!isReset) assertSuccessful(result);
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
    if (busy) return;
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
    if (busy) return;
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

  return <main className="entry-layout auth-layout">
    <div className="entry-image">
      <Link to="/" aria-label="Footscape home" style={{ color: 'inherit' }}><Brand /></Link>
      <div className="auth-theme-picker" role="group" aria-label="Appearance">
        <button type="button" aria-label="Light theme" aria-pressed={theme === 'light'} onClick={theme === 'dark' ? toggleTheme : undefined}>
          <Sun size={17} aria-hidden="true" />
        </button>
        <button type="button" aria-label="Dark theme" aria-pressed={theme === 'dark'} onClick={theme === 'light' ? toggleTheme : undefined}>
          <Moon size={17} aria-hidden="true" />
        </button>
      </div>
    </div>
    <section className="entry-content auth-content">
      <div className="auth-card">
        {invitePath && <div className="entry-actions">
          <Link className="btn-ghost" to={invitePath}><ArrowLeft size={16} aria-hidden="true" /> Back to invitation</Link>
        </div>}
        {!verification ? <>
          <header className="entry-title">
            <h1>{isReset ? 'Reset your password' : isLogin ? 'Welcome back.' : 'Join Footscape.'}</h1>
            <p>{isReset ? 'Enter the email address you used for Footscape.' : inviteName ? `Continue to your invitation to join ${inviteName}.` : isLogin ? 'See your fixtures and your crew.' : 'Find games and track your season.'}</p>
          </header>
          <form noValidate onSubmit={submit} className="auth-panel" aria-busy={busy}>
            {isReset ? <button className="otp-back" type="button" onClick={() => changeMode('login')} disabled={busy}><ArrowLeft size={16} /> Back to sign in</button> :
              <div role="group" aria-label="Account access" className={`auth-tabs ${isLogin ? 'is-login' : 'is-signup'}`}>
                <span className="auth-tab-indicator" aria-hidden="true" />
                <button type="button" aria-pressed={isLogin} className={isLogin ? 'active' : ''} disabled={busy} onClick={() => changeMode('login')}>Sign in</button>
                <button type="button" aria-pressed={!isLogin} className={!isLogin ? 'active' : ''} disabled={busy} onClick={() => changeMode('signup')}>Sign up</button>
              </div>}
            {!isReset && <GoogleSignIn busy={busy} onBusyChange={setBusy} onPasswordSignIn={() => {
              if (!isLogin) changeMode('login');
              window.requestAnimationFrame(() => emailInput.current?.focus());
            }} />}
            <div key={mode} className="auth-mode-content">
              {mode === 'signup' && <div className="input-group">
                <label htmlFor="auth-name">Name</label>
                <input id="auth-name" {...errorAttributes('auth-name', fieldErrors.name)} required maxLength={80} className="input-field" value={form.name} onChange={set('name')} autoComplete="name" />
                <FieldError id="auth-name" message={fieldErrors.name} />
              </div>}
              <div className="input-group">
                <label htmlFor="auth-email">{isLogin ? 'Email or username' : 'Email'}</label>
                <input ref={emailInput} id="auth-email" autoCapitalize="none" spellCheck={false} {...errorAttributes('auth-email', fieldErrors.email)} required type={isLogin ? 'text' : 'email'} className="input-field"
                  value={form.email} onChange={set('email')} autoComplete={isLogin ? 'username' : 'email'} />
                <FieldError id="auth-email" message={fieldErrors.email} />
              </div>
              {!isReset && <PasswordField error={fieldErrors.password} isLogin={isLogin} value={form.password} onChange={set('password')} />}
              {isLogin && <button className="otp-back auth-forgot" type="button" disabled={busy} onClick={() => changeMode('reset')}>Forgot password?</button>}
              {notice && <p className="auth-notice" role="status">{notice}</p>}
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {isLogin ? <LogIn size={17} /> : isReset ? <MailCheck size={17} /> : <UserPlus size={17} />}
                {busy ? 'Please wait…' : isLogin ? 'Sign in' : 'Email me a code'}
              </button>
            </div>
          </form>
        </> : <form noValidate className="auth-panel otp-panel" onSubmit={confirmCode} aria-busy={busy}>
          <button className="otp-back" type="button" disabled={busy} onClick={() => { setVerification(null); setCode(''); setError(''); setFieldErrors({}); }}>
            <ArrowLeft size={16} /> Change email
          </button>
          <div className="otp-icon"><MailCheck size={26} /></div>
          <div className="otp-copy">
            <h2>{isReset ? 'Choose a new password' : 'Verify your email'}</h2>
            <p>{isReset ? 'If a Footscape account exists for ' : 'We sent a six-digit code to '}
              <strong>{verification.email}</strong>{isReset ? ', a six-digit code is on its way.' : '.'} The code expires in 10 minutes.</p>
          </div>
          <div className="input-group">
            <label htmlFor="auth-code">Verification code</label>
            <div className="otp-input-wrap">
              <KeyRound size={18} />
              <input id="auth-code" {...errorAttributes('auth-code', fieldErrors.code)} required className="input-field otp-input" inputMode="numeric" autoComplete="one-time-code"
                pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => {
                  setError('');
                  setFieldErrors(previous => ({ ...previous, code: undefined }));
                  setCode(event.target.value.replace(/\D/g, ''));
                }} placeholder="000000" autoFocus />
            </div>
            <FieldError id="auth-code" message={fieldErrors.code} />
          </div>
          {isReset && <PasswordField error={fieldErrors.password} label="New password" value={form.password} onChange={set('password')} />}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : isReset ? 'Update password' : 'Verify and create account'}
          </button>
          <button className="otp-resend" type="button" disabled={busy} onClick={requestCode}>Send a new code</button>
        </form>}
        <nav className="auth-public-links" aria-label="Explore Footscape">
          <Link to="/leaderboards">Leaderboards</Link>
          <Link to="/install">Install the app</Link>
          <Link to="/about">About</Link>
          <Link to="/privacy">Privacy</Link>
        </nav>
      </div>
    </section>
  </main>;
}
