import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';
import { AdminConfirmation } from './AdminConfirmation';

export function DeleteFixture({ fixture }) {
  const { currentUser, removeFixture } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!currentUser.isAdmin) return null;

  async function confirm() {
    setBusy(true);
    try {
      await apiRequest(`/fixtures/${fixture.id}`, { method: 'DELETE' });
      removeFixture(fixture);
      navigate('/home', { replace: true });
    } catch (e) { setError(e.message); setBusy(false); }
  }
  return <>
    <button type="button" className="btn admin-danger-button" onClick={() => { setError(''); setOpen(true); }}>
      <Trash2 size={16} /> Delete match
    </button>
    {open && <AdminConfirmation danger title={`Delete ${fixture.title}?`}
      description="This permanently removes the fixture, its votes, events and scores from everyone’s history and season stats."
      actionLabel="Delete match" busy={busy} error={error} onCancel={() => setOpen(false)} onConfirm={confirm} />}
  </>;
}
