import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { passwordChangeError } from '../../backend/utils/passwordChange.mjs';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';

function PasswordInput({ name, label, error, autoFocus, busy }) {
  const [visible, setVisible] = useState(false);
  const invalid = error?.field === name;
  const hint = name === 'newPassword' && 'Use at least 12 characters. A longer passphrase works well.';
  return <div className="security-field">
    <label htmlFor={name}>{label}</label>
    <div className="password-control">
      <input className="input-field" id={name} name={name} type={visible ? 'text' : 'password'}
        autoFocus={autoFocus} readOnly={busy} required autoComplete={name === 'currentPassword' ? 'current-password' : 'new-password'}
        aria-invalid={invalid} aria-describedby={invalid || hint ? name + '-hint' : undefined} />
      <button type="button" className="password-toggle" onClick={() => setVisible(!visible)}
        aria-label={(visible ? 'Hide ' : 'Show ') + (name === 'confirmPassword' ? 'password confirmation' : label.toLowerCase())}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
    {invalid ? <p id={name + '-hint'} role="alert" className="form-error">{error.message}</p>
      : hint && <small id={name + '-hint'}>{hint}</small>}
  </div>;
}

export function PasswordSettings({ open, disabled, onOpen, onClose }) {
  const { currentUser, confirmPasswordChange } = useApp();
  const trigger = useRef(null);
  const [hasPassword, setHasPassword] = useState(null);
  const [retry, setRetry] = useState(0);
  const [verificationId, setVerificationId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    apiRequest('/auth/password/status', { signal }).then(result => {
      if (!signal.aborted) setHasPassword(result.hasPassword);
    }).catch(() => {
      if (!signal.aborted) setError({ message: 'Couldn’t check your password status.' });
    });
    return () => controller.abort();
  }, [retry]);

  function close() {
    setError(null);
    setVerificationId('');
    onClose();
    requestAnimationFrame(() => trigger.current?.focus());
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    const issue = verificationId ? null : passwordChangeError(fields, hasPassword);
    if (issue) {
      setError(issue);
      form.elements.namedItem(issue.field).focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (verificationId) {
        await confirmPasswordChange(verificationId, fields.code);
        setHasPassword(true);
        setSaved(true);
        close();
      } else {
        const result = await apiRequest('/auth/password/change/request', {
          method: 'POST', body: JSON.stringify(fields),
        });
        setVerificationId(result.verificationId);
      }
    } catch (failure) {
      setError(failure);
      if (failure.field) form.elements.namedItem(failure.field)?.focus();
    } finally { setBusy(false); }
  }

  const action = hasPassword ? 'Change password' : 'Set password';
  return <section aria-labelledby="security-heading">
    <div className="profile-theme-card security-row">
      <div className="profile-theme-copy">
        <span className="profile-theme-icon"><LockKeyhole size={18} aria-hidden="true" /></span>
        <span><strong id="security-heading">Security</strong>
          {hasPassword === null ? <small role="status">{error?.message || 'Checking password status…'}</small> :
            <small>{hasPassword ? 'Password set' : 'No password set'} · Verify via {currentUser.email}</small>}
        </span>
      </div>
      {hasPassword === null ? error && <button className="edit-name btn-ghost" type="button"
        onClick={() => { setError(null); setRetry(retry + 1); }}>Retry</button> :
        <button className="edit-name btn-ghost" type="button" ref={trigger} disabled={disabled || busy}
          aria-expanded={open} onClick={() => { setSaved(false); if (open) close(); else onOpen(); }}>
          {open ? 'Close' : action}
        </button>}
    </div>
    {saved && <small className="name-saved" role="status">Password updated. Your other sessions are signed out.</small>}
    {open && <form className="account-steps" onSubmit={submit} aria-label={action}
      onKeyDown={event => { if (event.key === 'Escape' && !busy) close(); }}
      onInput={() => setError(null)}>
      {verificationId ? <>
        <p role="status" id="code-sent">Code sent to <strong>{currentUser.email}</strong>. Enter it within 10 minutes to confirm your new password.</p>
        <label>Verification code
          <input className="input-field" name="code" inputMode="numeric" autoComplete="one-time-code"
            required autoFocus pattern="[0-9]{6}" maxLength={6} placeholder="6-digit code" readOnly={busy}
            aria-invalid={Boolean(error)} aria-describedby={error ? 'security-error' : 'code-sent'} />
        </label>
      </> : <>
        {hasPassword && <PasswordInput name="currentPassword" label="Current password" error={error} busy={busy} autoFocus />}
        <PasswordInput name="newPassword" label="New password" error={error} busy={busy} autoFocus={!hasPassword} />
        <PasswordInput name="confirmPassword" label="Confirm new password" error={error} busy={busy} />
        <small>We’ll email you a code. Confirming it signs you out on other devices.</small>
      </>}
      {error && (verificationId || !error.field) && <p id="security-error" className="form-error" role="alert">{error.message}</p>}
      <button className="btn btn-primary" disabled={busy}>
        {verificationId ? (busy ? 'Verifying…' : 'Verify and save password') : (busy ? 'Sending…' : 'Send verification code')}
      </button>
      {verificationId && <button type="button" className="btn btn-secondary" disabled={busy}
        onClick={() => { setVerificationId(''); setError(null); }}>Start over</button>}
      <button type="button" className="btn-ghost" disabled={busy} onClick={close}>Cancel</button>
    </form>}
  </section>;
}
