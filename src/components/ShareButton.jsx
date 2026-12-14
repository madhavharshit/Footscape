import { useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';

export function ShareButton({ title, label = 'Share fixture', path, match, compact = false }) {
  const kind = match?.status === 'completed' ? 'recap' : 'fixture';
  const target = match?.shareKey ? `/share/${kind}/${match.id}/${match.shareKey}/${match.revision}` : path;
  // Refresh cached previews from before square-safe cards and trailing-slash support.
  const link = target?.replace(/\/(\d+)$/, '/v2-$1');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (message !== 'copied') return;
    const timer = setTimeout(() => setMessage(''), 2400);
    return () => clearTimeout(timer);
  }, [message]);
  const share = async () => {
    const url = link ? new URL(link, window.location.origin).href : window.location.href;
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
      setMessage(url);
    }
  };
  return <div className="share-control">
    <button className={compact ? 'share-icon' : 'btn btn-secondary'} type="button" onClick={share}
      aria-label={compact ? label + ' · Anyone with the link can view' : undefined} title={compact ? label : undefined}>
      <Share2 size={compact ? 18 : 16} />{!compact && label}
    </button>
    {!compact && match?.shareKey && !message && <small>Anyone with the link can view this match.</small>}
    {message && <small role="status">{message === 'copied' ? 'Link copied' : 'Copy this link to share it.'}</small>}
    {message && message !== 'copied' && <input aria-label="Link to share" className="input-field share-link" readOnly value={message}
      onFocus={event => event.currentTarget.select()} />}
  </div>;
}
