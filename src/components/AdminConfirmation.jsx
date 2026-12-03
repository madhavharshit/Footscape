import { useEffect, useRef } from 'react';

export function AdminConfirmation({ title, description, actionLabel, danger, busy, onCancel, onConfirm }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog ref={dialog} className="admin-confirmation" aria-labelledby="admin-confirmation-title"
    aria-describedby="admin-confirmation-description" onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <h2 id="admin-confirmation-title">{title}</h2>
    <p id="admin-confirmation-description">{description}</p>
    <div className="admin-confirmation-actions">
      <button className="btn btn-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      <button className={`btn ${danger ? 'admin-danger-button' : 'btn-primary'}`} type="button" disabled={busy} onClick={onConfirm}>
        {busy ? 'Saving…' : actionLabel}
      </button>
    </div>
  </dialog>;
}
