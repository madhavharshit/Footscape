import '@fontsource/barlow-condensed/latin-800-italic.css';
import { useApp } from '../context/AppContext';
import { lineup, matchLabels } from '../utils/lineup';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { potmWinners } from '../utils/communitySeason';
import { teamMvp } from '../../backend/utils/potm.mjs';
import { useClock } from '../utils/useClock';
import { posterPNG, posterScorers } from '../utils/poster';
import { ShareButton } from './ShareButton';
import { LoadingState } from './LoadingState';

function Preview({ options }) {
  // The render key refreshes this snapshot only when visible poster data changes.
  const [snapshot] = useState(options);
  const { match, story, teams, status } = snapshot;
  const [image, setImage] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let url;
    posterPNG(snapshot).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      const file = new File([blob], 'Footscape-' + (teams ? 'lineup' : status.toLowerCase().replaceAll(' ', '-')) + (story ? '-story' : '') + '.png', { type: 'image/png' });
      setImage({ url, file });
    }).catch(() => { if (active) setError('Could not render the poster. Try reopening it.'); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [snapshot, story, teams, status]);
  async function share() {
    try { await navigator.share({ files: [image.file] }); }
    catch (err) { if (err.name !== 'AbortError') setError('Sharing is unavailable. Download the PNG to share it.'); }
  }
  return <>
    <div className="poster-frame">
      {image ? <img src={image.url} alt={match.title + ' · ' + status + (teams ? ' lineup' : ' poster')} />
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

export function MatchPoster({ match, community, score, compact = false, path }) {
  const app = useApp();
  const players = match.players ?? app?.players;
  const [showTeams, toggle] = useState(false);
  const [open, setOpen] = useState(false);
  const [story, setStory] = useState(false);
  const dialog = useRef(null);
  const now = useClock([Date.parse(match.potm?.closesAt), Date.parse(match.mvp?.closesAt)]);
  const status = match.shootout ? `Pens ${match.shootout.score.A}–${match.shootout.score.B}`
    : match.extraTimeStartedAt ? 'Extra time' : { completed: 'Full time', cancelled: 'Called off', abandoned: 'Abandoned' }[match.status]
    || (match.startedAt ? match.liveTracking === false ? 'In play' : 'Live' : 'Match day');
  const options = useMemo(() => {
    if (!open) return null;
    const labels = matchLabels(match, players);
    const ids = match.winnerIds ?? potmWinners(match, now);
    const winners = ids.filter(id => labels.has(id)).map(id => ({ id, name: labels.get(id) }));
    const teams = showTeams ? lineup(match, players, labels) : null;
    const mvpId = match.mvpId ?? teamMvp(match, now);
    const mvp = teams && labels.has(mvpId) ? { id: mvpId, name: labels.get(mvpId) } : null;
    const scorers = score && !showTeams ? posterScorers(match, players) : null;
    return { match, community, score, status, story, teams, scorers, winners, mvp };
  }, [open, match, players, now, showTeams, community, score, status, story]);
  const renderKey = options && JSON.stringify([match.revision, match.title, match.venue, match.dateTime,
    community, score, status, story, options.teams, options.scorers, options.winners, options.mvp]);
  return <div className="poster-control">
    <button type="button" className={compact ? 'share-icon' : 'btn btn-secondary'} aria-label="Share" aria-haspopup="dialog"
      onClick={() => { setOpen(true); dialog.current.showModal(); }}>
      <Share2 size={18} />{!compact && ' Share'}</button>
    <dialog className="poster-dialog" aria-label="Share match" ref={dialog} onClose={() => setOpen(false)}>
      <header><h3>Share match</h3><button type="button" className="btn-ghost" aria-label="Close poster" onClick={() => dialog.current.close()}><X size={20} /></button></header>
      <ShareButton title={match.title} label="Share link" match={match} path={path} hasWinner={!!options?.winners.length} />
      <div role="group" aria-label="Poster format" className="match-switch">
        <button type="button" aria-pressed={!story} onClick={() => setStory(false)}>Feed · 4:5</button>
        <button type="button" aria-pressed={story} onClick={() => setStory(true)}>Story · 9:16</button>
      </div>
      <div role="group" aria-label="Poster content" className="match-switch">
        <button type="button" aria-pressed={!showTeams} onClick={() => toggle(false)}>Classic</button>
        <button type="button" aria-pressed={showTeams} onClick={() => toggle(true)}>Latest lineup</button>
      </div>
      {options && <Preview key={renderKey} options={options} />}
    </dialog>
  </div>;
}
