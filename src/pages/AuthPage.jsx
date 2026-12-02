import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn, MailCheck, UserPlus } from 'lucide-react';
import { Brand } from '../components/Navigation';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';

function PasswordField({ value, onChange, isLogin, label = 'Password' }) {
  const [visible, setVisible] = useState(false);

  return <div className="input-group">
    <label htmlFor="auth-password">{label}</label>
    <div className="password-control">
      <input id="auth-password" required minLength={isLogin ? undefined : 6} className="input-field"
        type={visible ? 'text' : 'password'} value={value} onChange={onChange}
        placeholder={isLogin ? 'Your password' : 'At least 6 characters'}
        autoComplete={isLogin ? 'current-password' : 'new-password'} />
      <button className="password-toggle" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  </div>;
}

const resetRequest = (email) => apiRequest('/auth/password/reset/request', {
  method: 'POST', body: JSON.stringify({ email }),
});

const resetPassword = (verificationId, code, password) => apiRequest('/auth/password/reset/confirm', {
  method: 'POST', body: JSON.stringify({ verificationId, code, password }),
});

export function AuthPage() {
  const { login, requestSignupOtp, verifyOtp } = useApp();
  const navigate = useNavigate();
  const [mode, setMode] = useState('signup');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [verification, setVerification] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';
  const isReset = mode === 'reset';

  const set = (key) => (event) => {
    setError('');
    setForm(previous => ({ ...previous, [key]: event.target.value }));
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setVerification(null);
    setCode('');
    setError('');
    setNotice('');
    setForm(previous => ({ ...previous, password: '' }));
  };

  const run = async (action) => {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };

  const requestCode = () => run(async () => {
    const result = isReset ? await resetRequest(verification?.email ?? form.email) : await requestSignupOtp({ ...form, email: verification?.email ?? form.email });
    if (result.ok === false) throw new Error(result.message);
    setVerification(result);
    setCode('');
  });

  const submit = (event) => {
    event.preventDefault();
    if (!isLogin) return requestCode();
    return run(async () => {
      const result = await login({ email: form.email, password: form.password });
      if (!result.ok) throw new Error(result.message);
    });
  };

  const confirmCode = (event) => {
    event.preventDefault();
    return run(async () => {
      if (isReset) {
        const result = await resetPassword(verification.verificationId, code, form.password);
        changeMode('login');
        setNotice(result.message);
        return;
      }
      const result = await verifyOtp(verification.verificationId, code);
      if (!result.ok) throw new Error(result.message);
      navigate('/connect');
    });
  };

  return <main className="entry-layout">
    <div className="entry-image"><Brand /></div>
    <section className="entry-content">
      {!verification ? <>
        <header className="entry-title">
          <h1>{isReset ? 'Reset your password' : isLogin ? 'Welcome back.' : 'Create your account.'}</h1>
          <p>{isReset ? 'Enter the email address you used for Footscape.' : isLogin ? 'Sign in to see your fixtures and your crew.' : 'Organize fixtures, join games, and track your season.'}</p>
        </header>
        <form onSubmit={submit} className="auth-panel" aria-busy={busy}>
          {isReset ? <button className="otp-back" type="button" onClick={() => changeMode('login')} disabled={busy}><ArrowLeft size={16} /> Back to sign in</button> :
            <div className={`auth-tabs ${isLogin ? 'is-login' : 'is-signup'}`}>
              <span className="auth-tab-indicator" aria-hidden="true" />
              <button type="button" aria-pressed={isLogin} className={isLogin ? 'active' : ''} disabled={busy} onClick={() => changeMode('login')}>Sign in</button>
              <button type="button" aria-pressed={!isLogin} className={!isLogin ? 'active' : ''} disabled={busy} onClick={() => changeMode('signup')}>Sign up</button>
            </div>}
          <div key={mode} className="auth-mode-content">
            {mode === 'signup' && <div className="input-group">
              <label htmlFor="auth-name">Name</label>
              <input id="auth-name" required maxLength={80} className="input-field" value={form.name} onChange={set('name')} autoComplete="name" />
            </div>}
            <div className="input-group">
              <label htmlFor="auth-email">{isLogin ? 'Email or username' : 'Email'}</label>
              <input id="auth-email" required type={isLogin ? 'text' : 'email'} className="input-field"
                value={form.email} onChange={set('email')} autoComplete={isLogin ? 'username' : 'email'} />
            </div>
            {!isReset && <PasswordField isLogin={isLogin} value={form.password} onChange={set('password')} />}
            {isLogin && <button className="otp-back" type="button" disabled={busy} onClick={() => changeMode('reset')}>Forgot password?</button>}
            {notice && <p role="status">{notice}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {isLogin ? <LogIn size={17} /> : isReset ? <MailCheck size={17} /> : <UserPlus size={17} />}
              {busy ? 'Please wait…' : isLogin ? 'Sign in' : 'Email me a code'}
            </button>
          </div>
        </form>
      </> : <form className="auth-panel otp-panel" onSubmit={confirmCode} aria-busy={busy}>
        <button className="otp-back" type="button" disabled={busy} onClick={() => { setVerification(null); setCode(''); setError(''); }}>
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
            <input id="auth-code" required className="input-field otp-input" inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => {
                setError('');
                setCode(event.target.value.replace(/\D/g, ''));
              }} placeholder="000000" autoFocus />
          </div>
        </div>
        {isReset && <PasswordField label="New password" value={form.password} onChange={set('password')} />}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={busy || code.length !== 6}>
          {busy ? 'Please wait…' : isReset ? 'Update password' : 'Verify and create account'}
        </button>
        <button className="otp-resend" type="button" disabled={busy} onClick={requestCode}>Send a new code</button>
      </form>}
    </section>
  </main>;
}
