import { useState } from 'react';
import { Share2 } from 'lucide-react';

export function ShareButton({ title, label = 'Share fixture', url = window.location.href }) {
  const [message, setMessage] = useState('');
  const share = async () => {
    setMessage('');
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage('copied');
    } catch {
      setMessage('manual');
    }
  };
  return <div className="share-control">
    <button className="btn btn-secondary" type="button" onClick={share}><Share2 size={16} />{label}</button>
    {message && <small role="status">{message === 'copied' ? 'Link copied' : 'Copy this link to share it.'}</small>}
    {message === 'manual' && <input aria-label="Link to share" className="input-field share-link" readOnly value={url}
      onFocus={event => event.currentTarget.select()} />}
  </div>;
}
