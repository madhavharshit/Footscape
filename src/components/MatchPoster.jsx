import { useApp } from '../context/AppContext';
import { lineup } from '../utils/lineup';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Image, Share2, X } from 'lucide-react';
import { posterPNG, posterScorers } from '../utils/poster';
import { ShareButton } from './ShareButton';
import { LoadingState } from './LoadingState';

function Preview({ match, community, score, story, teams, scorers }) {
  const [image, setImage] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let url;
    posterPNG({ match, community, score, story, teams, scorers }).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      const file = new File([blob], 'Footscape-' + (teams ? 'lineup' : score ? 'result' : 'matchday') + (story ? '-story' : '') + '.png', { type: 'image/png' });
      setImage({ url, file });
    }).catch(() => { if (active) setError('Could not render the poster. Try reopening it.'); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [match, community, score, story, teams, scorers]);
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
        <button className="btn btn-secondary" onClick={share}><Share2 size={17} /> Share image</button>}
    </div>}
  </>;
}

export function MatchPoster({ match, community, score }) {
  const { players } = useApp();
  const [showTeams, toggle] = useState(false);
  const teams = useMemo(() => showTeams ? lineup(match, players) : null, [showTeams, match, players]);
  const scorers = useMemo(() => score && !showTeams ? posterScorers(match, players) : null,
    [score, showTeams, match, players]);
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const [story, setStory] = useState(false);
  const title = score ? 'Full-time poster' : 'Match-day poster';
  return <div className="poster-control">
    <button type="button" className="btn btn-secondary" aria-haspopup="dialog"
      onClick={() => { setOpen(true); dialog.current.showModal(); }}>
      {score ? <><Share2 size={17} /> Share</> : <><Image size={18} /> {title}</>}</button>
    <dialog className="poster-dialog" aria-label={title} ref={dialog} onClose={() => setOpen(false)}>
      <header><h3>{title}</h3><button type="button" className="btn-ghost" aria-label="Close poster" onClick={() => dialog.current.close()}><X size={20} /></button></header>
      {score && <ShareButton title={match.title} label="Share recap link" match={match} />}
      <div role="group" aria-label="Poster format" className="match-switch">
        <button type="button" aria-pressed={!story} onClick={() => setStory(false)}>Feed · 4:5</button>
        <button type="button" aria-pressed={story} onClick={() => setStory(true)}>Story · 9:16</button>
      </div>
      <div role="group" aria-label="Poster content" className="match-switch">
        <button type="button" aria-pressed={!showTeams} onClick={() => toggle(false)}>Classic</button>
        <button type="button" aria-pressed={showTeams} onClick={() => toggle(true)}>Latest lineup</button>
      </div>
      {open && <Preview key={JSON.stringify([story, teams, scorers, match.id, match.revision, community, score])}
        teams={teams} scorers={scorers} match={match} community={community} score={score} story={story} />}
    </dialog>
  </div>;
}
