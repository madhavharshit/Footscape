import { useEffect, useRef, useState } from 'react';
import { Download, Image, Share2, X } from 'lucide-react';
import { posterPNG } from '../utils/poster';
import { LoadingState } from './LoadingState';

function Preview({ match, community, score, story }) {
  const [image, setImage] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let url;
    posterPNG({ match, community, score, story }).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      const file = new File([blob], 'Footscape-' + (score ? 'result' : 'matchday') + (story ? '-story' : '') + '.png', { type: 'image/png' });
      setImage({ url, file });
    }).catch(() => { if (active) setError('Could not render the poster. Try reopening it.'); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [match, community, score, story]);
  async function share() {
    try { await navigator.share({ files: [image.file] }); }
    catch (err) { if (err.name !== 'AbortError') setError('Sharing is unavailable. Download the PNG to share it.'); }
  }
  return <>
    <div className="poster-frame">
      {image ? <img src={image.url} alt={match.title + (score ? ' full-time result' : ' match-day poster')} />
        : !error && <LoadingState label="Preparing poster…" />}
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {image && <div className="poster-actions">
      <a className="btn btn-primary" download={image.file.name} href={image.url}><Download size={17} /> Save PNG</a>
      {navigator.share && navigator.canShare?.({ files: [image.file] }) &&
        <button className="btn btn-secondary" onClick={share}><Share2 size={17} /> Share</button>}
    </div>}
  </>;
}

export function MatchPoster({ match, community, score }) {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const [story, setStory] = useState(false);
  const title = score ? 'Full-time poster' : 'Match-day poster';
  return <div className="poster-control">
    <button type="button" className="btn btn-secondary" aria-haspopup="dialog"
      onClick={() => { setOpen(true); dialog.current.showModal(); }}><Image size={18} /> {title}</button>
    <dialog className="poster-dialog" aria-label={title} ref={dialog} onClose={() => setOpen(false)}>
      <header><h3>{title}</h3><button type="button" className="btn-ghost" aria-label="Close poster" onClick={() => dialog.current.close()}><X size={20} /></button></header>
      <div role="group" aria-label="Poster format" className="match-switch">
        <button type="button" aria-pressed={!story} onClick={() => setStory(false)}>Feed · 4:5</button>
        <button type="button" aria-pressed={story} onClick={() => setStory(true)}>Story · 9:16</button>
      </div>
      {open && <Preview key={String(story)} match={match} community={community} score={score} story={story} />}
    </dialog>
  </div>;
}
