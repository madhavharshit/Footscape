import { useState } from 'react';
import { Share2 } from 'lucide-react';

export function ShareButton({ title, label = 'Share fixture' }) {
  const [message, setMessage] = useState('');
  const share = async () => {
    setMessage('');
    try {
      if (navigator.share) await navigator.share({ title, url: window.location.href });
      else {
        await navigator.clipboard.writeText(window.location.href);
        setMessage('Link copied');
      }
    } catch (error) {
      if (error.name !== 'AbortError') setMessage('Copy the link from your address bar.');
    }
  };
  return <div className="share-control">
    <button className="btn btn-secondary" type="button" onClick={share}><Share2 size={16} />{label}</button>
    {message && <small role="status">{message}</small>}
  </div>;
}
