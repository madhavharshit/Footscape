import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Armchair, Check, ChevronDown, Lock, Move, Plus, Star, ShieldCheck, Unlock } from 'lucide-react';
import { canHostFixture, useApp } from '../context/AppContext';
import { teamMvp } from '../../backend/utils/potm.mjs';
import { potmWinners } from '../utils/communitySeason';
import { useClock } from '../utils/useClock';
import { PlayerSheet } from './PlayerSheet';
import { lineup, lineupName, matchLabels, moveIntent, pitchPoint } from '../utils/lineup';
import { ballPath, bootPath, lacePath, stackLimit } from '../utils/contributionMarks';
import { kitLayers } from '../utils/kit';
import '@fontsource/barlow-condensed/latin-800.css';
import './Lineup.css';

function Pitch() {
  const net = useId();
  return <svg className="field-lines" viewBox="-30 -20 1110 720" preserveAspectRatio="none" aria-hidden="true"
    fill="none" stroke="currentColor" strokeWidth="2.4">
    <defs><pattern id={net} width="7" height="7" patternUnits="userSpaceOnUse">
      <path d="M0 7V0H7" strokeWidth="1.2" /></pattern></defs>
    <path d="M0 0H1050V680H0ZM525 0V680" />
    <circle cx="525" cy="340" r="91.5" />
    <circle cx="525" cy="340" r="4" fill="currentColor" />
    {[0,1].map(i => <g key={i} transform={i ? 'translate(1050 680) rotate(180)' : undefined}>
      <path d="M0 138.4H165V541.6H0M0 248.4H55V431.6H0M165 267a91.5 91.5 0 0 1 0 146M0 14A14 14 0 0 0 14 0M0 666A14 14 0 0 1 14 680" />
      <circle cx="110" cy="340" r="3" fill="currentColor" />
      <path d="M0 303.4L-23 297V383L0 376.6Z" fill={'url(#' + net + ')'} strokeWidth="3" />
      <path d="M0 301V379" stroke="white" strokeWidth="6" />
    </g>)}
  </svg>;
}

function Kit({ captain }) {
  return <svg className="match-kit" viewBox="0 0 72 64" aria-hidden="true">
    {kitLayers(captain).map(([color, points], index) =>
      <polygon key={index} points={points.join(' ')} fill={color ?? 'currentColor'} />)}
  </svg>;
}

function StatMark({ goal }) {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    {goal ? <>
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d={ballPath}/>
    </> : <g transform="rotate(-30 12 12)">
      <path d={bootPath}/>
      <path d={lacePath} fill="none" stroke="white" strokeWidth="1.5" />
    </g>}
  </svg>;
}

function StatBadges({ goal = false, count }) {
  if (!count) return null;
  // Small stacks match the pitch graphic. Keep larger totals inside the player's lane.
  const stacked = count <= stackLimit;
  return <span className={goal ? 'kit-tally goals' : 'kit-tally assists'} aria-hidden="true">
    {Array.from({ length: stacked ? count : 1 }, (_, i) =>
      <span className="kit-mark" key={stacked ? i : count}>
        <StatMark goal={goal} />{!stacked && count}
      </span>)}
  </span>;
}

function PlayerKit({ player, winner, mvp }) {
  return <span className="kit-content">
    <span className="kit-graphic">
      <Kit captain={player.captain} />
      {mvp && <ShieldCheck className="kit-star kit-mvp" role="img" aria-label="Team MVP" />}
      {winner && <Star className="kit-star" role="img" aria-label="Player of the Match" fill="currentColor" />}
      <StatBadges count={player.assists} />
      <StatBadges goal count={player.goals} />
    </span>
    <Name name={player.label} />
  </span>;
}

function Name({ name }) {
  const label = lineupName(name);
  return <b style={{ '--letters': Array.from(label).length }}>{label}</b>;
}

function Queue({ ids, busy, onWait, labels }) {
  const list = useRef(null);
  const previous = useRef(null);
  useLayoutEffect(() => {
    const root = list.current;
    const old = previous.current;
    const next = new Map();
    const animate = old && root.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const options = { duration: 330, easing: 'cubic-bezier(.2,.8,.25,1)' };
    for (const node of root.querySelectorAll('[data-seat]')) {
      const id = node.dataset.seat;
      const x = node.offsetLeft, y = node.offsetTop;
      next.set(id, { node, x, y, width: node.offsetWidth });
      if (!animate) continue;
      const last = old.get(id);
      if (last && last.x === x && last.y === y) continue;
      node.animate([last ? { transform: `translate(${last.x-x}px, ${last.y-y}px)` }
        : { opacity: 0, transform: 'translateY(14px) scale(.82)' },
      { opacity: 1, transform: 'none' }], options);
    }
    if (animate) for (const [id, seat] of old) {
      if (next.has(id)) continue;
      const ghost = seat.node.cloneNode(true);
      ghost.removeAttribute('data-seat');
      ghost.setAttribute('inert', '');
      Object.assign(ghost.style, { position: 'absolute', top: seat.y+'px', left: seat.x+'px', width: seat.width+'px' });
      root.appendChild(ghost);
      ghost.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-16px) scale(.8)' }],
        { ...options, duration: 210 }).finished.then(() => ghost.remove(), () => ghost.remove());
    }
    previous.current = next;
  }, [ids]);
  const { players, currentUser } = useApp();
  const waiting = ids.includes(currentUser.id);
  return <section className="touchline" aria-label="Waitlist bench">
    <header><Armchair size={16} /> Waitlist <span>{ids.length}</span>
      {onWait && <button disabled={busy} onClick={onWait}>{waiting ? 'Leave waitlist' : 'Join waitlist'}</button>}
    </header>
    <ol ref={list}>
      {ids.map((id, i) => {
        const person = players.find(p => p.id === id);
        return <li key={id} data-seat={id} data-mine={id === currentUser.id}>
          <i aria-label={'Waitlist place ' + (i+1)}>{i+1}</i>
          <Name name={labels.get(id) || person?.name} />
        </li>;
      })}
      {Array.from({ length: Math.max(0, 5 - ids.length) }, (_, i) =>
        <li key={'seat'+i} aria-hidden="true"><i /></li>)}
    </ol>
  </section>;
}

export function Lineup(props) {
  const { players, currentUser, getScore, changeFixture } = useApp();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { match } = props;
  const score = !match.bookings && (match.status === 'completed' || match.startedAt) ? getScore(match) : null;
  const past = match.status === 'completed';
  const manager = !match.bookings && (past ? currentUser?.isAdmin :
    match.status === 'scheduled' && canHostFixture(currentUser));
  const kickoff = match.liveTracking === false ? Date.parse(match.dateTime) : NaN;
  const now = useClock([kickoff]);
  const canScore = manager && Boolean(past || match.startedAt || now >= kickoff);

  async function adjust(data) {
    setSaving(true);
    setError('');
    try {
      await changeFixture(match.id, 'lineup', {
        ...data, revision: match.revision, correctionRevision: past ? match.revision : undefined,
      });
    } catch (failure) { setError(failure.message || 'Could not save the lineup.'); }
    finally { setSaving(false); }
  }
  return <>
    {error && <p className="form-error" role="alert">{error}</p>}
    <PitchLineup {...props} players={players} currentUser={currentUser} score={score}
      busy={props.busy || saving} canScore={canScore}
      change={props.change ?? (manager && props.displayOnly ? adjust : undefined)} />
  </>;
}

export function PitchLineup({ match, players, currentUser, score, busy, onPick, change, selected, onWait,
  onlySide, displayOnly = false, canScore = false }) {
  const now = useClock([Date.parse(match.potm?.closesAt), Date.parse(match.mvp?.closesAt)]);
  const mvpId = displayOnly && (match.mvpId ?? teamMvp(match, now));
  const winners = displayOnly && match.status === 'completed' ? (match.winnerIds ?? potmWinners(match, now)) : [];
  const viewer = currentUser?.id ?? null;
  const labels = matchLabels(match, players);
  const teams = lineup(match, players, labels);
  const correcting = Boolean(change && currentUser?.isAdmin && match.status === 'completed' && !match.bookings);
  const liveEditor = correcting || Boolean(change && match.startedAt && match.status === 'scheduled' && !match.bookings);
  const locked = (displayOnly && !change) || (!liveEditor && !!(match.lineupLocked || match.startedAt || match.status === 'completed'));
  const full = match.capacity != null && match.rsvpIds?.length >= match.capacity && !match.rsvpIds.includes(viewer);
  const [editing, edit] = useState(false);
  const [picked, pick] = useState(null);
  const [inspected, inspect] = useState(null);
  const moving = !!(editing && change && !locked && !displayOnly);
  const source = moving && picked?.revision === match.revision ? picked : null;
  const drag = useRef(null);
  const suppress = useRef(false);
  const all = teams.flatMap(t => [...t.rows.flat(), ...t.bench].map(s => ({...s, side:t.side})));
  const detail = inspected && all.find(s => s.player?.id === inspected.id &&
    (viewer || s.player.name === inspected.name));
  const mine = all.find(s => s.player?.id === viewer);
  const waiting = match.waitlistIds?.indexOf(viewer) ?? -1;
  const isOpen = s => !s.player && !s.held && !locked && !full && onPick && (!onlySide || onlySide === s.side);
  const hint = locked ? 'Lineups confirmed' : moving && match.bookings ? 'Move or swap within a booked side.' : moving ? source ? 'Select a destination or another player to swap.' : 'Drag a shirt or tap a player, then a destination.'
    : !onPick && change ? 'Adjust positions on the pitch.' : !onPick ? 'Team selection closed' : full ? 'Match full' : mine ? 'Tap an open spot to move.' : 'Tap + to pick a position.';
  const origin = s => ({ player: s.player.id, name: s.player.label, side:s.side, revision:match.revision });
  function deliver(from, to) {
    pick(null);
    const data = moveIntent(match, from, to, liveEditor);
    if (data && !busy && moving) change(data);
  }
  function activate(s) {
    if (busy) return;
    if (!moving) {
      if (s.player) inspect({ id: s.player.id, name: s.player.name });
      else if (isOpen(s)) onPick(s.side, s.slot);
      return;
    }
    if (source) deliver(source, s);
    else if (s.player) pick(origin(s));
  }

  // Pointer capture keeps a touch drag on the pitch, including across the halfway line.
  function start(e, s) {
    suppress.current = false;
    if (!moving || !s.player || busy || e.button !== 0 || !e.isPrimary) return;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    drag.current = { el, id:e.pointerId, x:e.clientX, y:e.clientY, from:origin(s) };
  }
  function move(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.active && Math.hypot(dx, dy) < 6) return;
    d.active = true;
    d.el.dataset.drag = 'true';
    d.el.style.translate = dx + 'px ' + dy + 'px';
    const over = document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-spot]');
    d.over?.removeAttribute('data-over');
    d.over = over && d.el.closest('.arena').contains(over) ? over : null;
    d.over?.setAttribute('data-over','true');
  }
  function finish(e, cancelled = false) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    d.el.style.translate = '';
    delete d.el.dataset.drag;
    d.over?.removeAttribute('data-over');
    if (!d.active) return;
    suppress.current = true;
    const to = all.find(s => s.side + s.slot === d.over?.dataset.spot);
    if (to && !cancelled) deliver(d.from, to);
  }

  function spot(team, card, point) {
    const { side } = team;
    const { slot, player, role, held } = card;
    if (displayOnly && !player) return null;
    const s = { ...card, side };
    const self = player?.id === viewer;
    const winner = winners.includes(player?.id);
    const active = moving ? player && source?.player === player.id : selected?.side === side && selected.slot === slot;
    const canUse = !busy && (moving ? !held && !!(player || source) &&
      (!match.bookings || !source || source.side === side) : !!player || isOpen(s));
    const description = ['Team ' + side, role, player ? player.name : held ? 'Held' : isOpen(s) || moving ? 'Open' : 'Unavailable',
      player?.nickname, player?.captain && 'Captain', self && 'You', winner && 'Player of the Match', mvpId && mvpId === player?.id && 'Team MVP',
      player?.goals && (player.goals === 1 ? '1 goal' : player.goals + ' goals'),
      player?.assists && (player.assists === 1 ? '1 assist' : player.assists + ' assists')].filter(Boolean).join(' · ');
    const coords = point ? { '--x': point[0]*100+'%', '--y':point[1]*100+'%' } : {};
    const props = {
      className: 'shirt', 'data-spot': side + slot, 'data-side': side, 'data-mine': self,
      'data-filled': !!player, 'data-gk': role === 'GK', style: coords,
      'aria-label': description, title: description,
    };
    return <button type="button" key={side + slot} {...props}
      aria-haspopup={player && !moving ? 'dialog' : undefined}
      aria-pressed={player && !moving ? undefined : !!active}
      aria-disabled={!canUse} tabIndex={canUse ? 0 : -1}
      onPointerDown={e => start(e,s)} onPointerMove={move} onPointerUp={e => finish(e)}
      onPointerCancel={e => finish(e,true)} onLostPointerCapture={e => finish(e,true)}
      onClick={e => { if (canUse && (!e.detail || !suppress.current)) activate(s); }}>
      {player ? <PlayerKit key={player.id} player={player} winner={winner} mvp={player.id === mvpId} /> : <span className="kit-content">
        <i>{held || (!isOpen(s) && !moving) ? <Lock size={13}/> : <Plus size={17}/>}</i>
        <b>{held ? 'Held' : role}</b>
      </span>}
    </button>;
  }

  return <section className="arena" aria-label="Match lineup" data-edit={!!moving}
    onKeyDown={e => { if (e.key === 'Escape') { pick(null); edit(false); } }}>
    <header className="team-strip">
      {teams.map(team => <div data-side={team.side} key={team.side}>
        <Kit />
        <strong>Team {team.side}</strong>
      </div>)}
      {score ? <span className="strip-score" aria-live="polite" aria-atomic="true">{score.a}<i>–</i>{score.b}</span> : <span className="strip-vs">VS</span>}
    </header>
    {!displayOnly && <div className="playbook" role="status">
      {change && !locked && <button disabled={busy} aria-pressed={!!moving} onClick={() => { pick(null); edit(!editing); }}>
        {moving ? <Check size={15}/> : <Move size={15}/>}{moving ? correcting ? 'Close editor' : 'Done' : 'Edit lineup'}</button>}
      {mine && <strong>You · {mine.side} / {mine.role}</strong>}
      {waiting >= 0 && <strong>Waitlist #{waiting+1}</strong>}
      <span>{hint}</span>
    </div>}
    <div className="stadium">
      <div className="turf">
        <Pitch />
        {teams.map(team => team.rows.map((row, i) => row.map((card,j) => spot(team,card,pitchPoint(team,i,j)))))}
      </div>
    </div>
    {moving && !match.bookings && <div className="coaching">
      {source ? <>
        <Name name={source.name} />
        <button onClick={() => {
          const isCaptain = match.captains?.[source.side] === source.player;
          change({ side:source.side, captain:isCaptain ? '' : source.player }); pick(null);
        }} disabled={busy}>{match.captains?.[source.side] === source.player ? 'Remove captain' : 'Make captain'}</button>
        <button onClick={() => pick(null)}>Cancel</button>
      </> : teams.filter(t => t.choices.length > 1).map(t => <div key={t.side} data-side={t.side}>
        <b>Team {t.side}</b>{t.choices.map(shape => <button key={shape} disabled={busy}
          aria-pressed={shape === t.formation} onClick={() => change({ side:t.side, formation:shape })}>{shape}</button>)}
      </div>)}
    </div>}
    {teams.map(t => (displayOnly ? t.bench.some(s => s.player) : t.bench.length > 0) && <details className="reserves" key={t.side}
      open={t.bench.some(s => winners.includes(s.player?.id))}>
      <summary>Team {t.side} substitutes · {t.bench.filter(s => s.player).length}{!displayOnly && ' / ' + t.bench.length}<ChevronDown size={16} aria-hidden="true" /></summary>
      <div>{t.bench.map(s => spot(t,s))}</div>
    </details>)}
    {!displayOnly && !correcting && match.waitlistIds && <Queue labels={labels} ids={match.waitlistIds} busy={busy} onWait={onWait} />}
    {!displayOnly && !correcting && change && !match.startedAt && !match.bookings && <button className="lock-teams" disabled={busy} onClick={() => { edit(false); pick(null); change({locked: !locked}); }}>
      {locked ? <Unlock size={15}/> : <Lock size={15}/>}{locked ? 'Reopen lineup' : 'Confirm & lock lineup'}</button>}
    {detail && <PlayerSheet key={detail.player.id} match={match} spot={detail} canScore={canScore}
      member={!!viewer && !match.bookings && players.some(p => p.id === detail.player.id)}
      onClose={() => inspect(null)}
      onCaptain={change && !locked && !match.bookings && !busy ? () => {
        inspect(null);
        change({ side: detail.side, captain: detail.player.captain ? '' : detail.player.id });
      } : undefined}>
      <Kit captain={detail.player.captain} />
    </PlayerSheet>}
  </section>;
}
