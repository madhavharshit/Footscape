import { useId, useRef, useState } from 'react';
import { Armchair, Check, Lock, Move, Plus, Unlock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { lineup, moveIntent, pitchPoint } from '../utils/lineup';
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

function Kit({ player, role }) {
  return <span className="match-kit">
    <svg aria-hidden="true" viewBox="0 0 68 58">
      <path fill="currentColor" stroke="#fff9" strokeWidth=".9" d="M24 3Q34 10 44 3L56 7L66 22L54 29L50 23L51 53Q34 57 17 53L18 23L14 29L2 22L12 7Z"/>
      <path fill="#06171f" opacity=".85" d="M24 3Q34 9 44 3Q41 13 34 13T24 3M2 22L14 29L16 26L4 19ZM66 22L54 29L52 26L64 19Z"/>
      <path fill="#fff" opacity=".45" d="M12 7L23 3L24 6L14 11L5 19ZM56 7L45 3L44 6L54 11L63 19Z"/>
      <path fill="#001a23" opacity=".16" d="M17 14L24 49L31 53L17 53ZM51 14L44 49L37 53L51 53ZM21 46Q34 52 47 46V53H21Z"/>
      <text x="34" y="35" textAnchor="middle" fontSize="17" fontWeight="900" fill="#081a20">{player.initials?.slice(0,2)}</text>
    </svg>
    <span>{role}</span>
    {player.captain && <sup>C</sup>}
  </span>;
}

function Queue({ ids, busy, onWait }) {
  const { players, currentUser } = useApp();
  const waiting = ids.includes(currentUser.id);
  return <section className="touchline" aria-label="Waitlist bench">
    <header><Armchair size={16} /> Waitlist <span>{ids.length}</span>
      {onWait && <button disabled={busy} onClick={onWait}>{waiting ? 'Leave waitlist' : 'Join waitlist'}</button>}
    </header>
    <ol>
      {ids.map((id, i) => {
        const person = players.find(p => p.id === id);
        return <li key={id} data-mine={id === currentUser.id}>
          <i>{person?.initials || '?'}<sup>{i+1}</sup></i>
          <b>{person?.nickname || person?.name || 'Player'}</b>
        </li>;
      })}
      {Array.from({ length: Math.max(0, 5 - ids.length) }, (_, i) =>
        <li key={'seat'+i} aria-hidden="true"><i /></li>)}
    </ol>
  </section>;
}

export function Lineup({ match, busy, onPick, change, selected, onWait, onlySide }) {
  const { players, currentUser } = useApp();
  const teams = lineup(match, players);
  const locked = !!(match.lineupLocked || match.startedAt || match.status === 'completed');
  const full = match.capacity != null && match.rsvpIds?.length >= match.capacity && !match.rsvpIds.includes(currentUser.id);
  const [editing, edit] = useState(false);
  const [picked, pick] = useState(null);
  const moving = !!(editing && change && !locked);
  const source = moving && picked?.revision === match.revision ? picked : null;
  const drag = useRef(null);
  const suppress = useRef(false);
  const all = teams.flatMap(t => [...t.rows.flat(), ...t.bench].map(s => ({...s, side:t.side})));
  const mine = all.find(s => s.player?.id === currentUser.id);
  const waiting = match.waitlistIds?.indexOf(currentUser.id) ?? -1;
  const isOpen = s => !s.player && !s.held && !locked && !full && onPick && (!onlySide || onlySide === s.side);
  const hint = locked ? 'Lineups confirmed' : moving && match.bookings ? 'Move or swap within a booked side.' : moving ? source ? 'Select a destination or another player to swap.' : 'Drag a shirt or tap a player, then a destination.'
    : !onPick ? 'Team selection closed' : full ? 'Match full' : mine ? 'Tap an open spot to move.' : 'Tap + to pick a position.';
  const origin = s => ({ player: s.player.id, name: s.player.name, side:s.side, revision:match.revision });
  function deliver(from, to) {
    pick(null);
    const data = moveIntent(match, from, to);
    if (data && !busy && moving) change(data);
  }
  function activate(s) {
    if (busy) return;
    if (!moving) { if (isOpen(s)) onPick(s.side, s.slot); return; }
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
    const s = { ...card, side };
    const self = player?.id === currentUser.id;
    const active = moving ? player && source?.player === player.id : selected?.side === side && selected.slot === slot;
    const canUse = !busy && (moving ? !held && !!(player || source) &&
      (!match.bookings || !source || source.side === side) : isOpen(s));
    const description = ['Team ' + side, role, player ? player.name : held ? 'Held' : isOpen(s) || moving ? 'Open' : 'Unavailable',
      player?.nickname, player?.captain && 'Captain', self && 'You'].filter(Boolean).join(' · ');
    const coords = point ? { '--x': point[0]*100+'%', '--y':point[1]*100+'%' } : {};
    return <button type="button" className="shirt" key={side + slot} data-spot={side+slot} data-side={side}
      data-mine={self} data-filled={!!player} data-gk={role === 'GK'} style={coords}
      aria-label={description} title={description} aria-pressed={!!active}
      aria-disabled={!canUse} tabIndex={canUse ? 0 : -1}
      onPointerDown={e => start(e,s)} onPointerMove={move} onPointerUp={e => finish(e)}
      onPointerCancel={e => finish(e,true)} onLostPointerCapture={e => finish(e,true)}
      onClick={e => { if (canUse && (!e.detail || !suppress.current)) activate(s); }}>
      <span className="kit-content" key={player?.id || 'empty'}>
        {player ? <>
          <Kit player={player} role={role} />
          <b>{player.name}</b>{player.nickname && <small>{player.nickname}</small>}
        </> : <>
          <i>{held || (!isOpen(s) && !moving) ? <Lock size={13}/> : <Plus size={17}/>}</i>
          <b>{held ? 'Held' : role}</b>
        </>}
      </span>
    </button>;
  }

  return <section className="arena" aria-label="Match lineup" data-edit={!!moving}
    onKeyDown={e => { if (e.key === 'Escape') { pick(null); edit(false); } }}>
    <header className="team-strip">
      {teams.map(team => <div data-side={team.side} key={team.side}>
        <strong>Team {team.side}</strong>
        <span>{team.formation}</span>
        <small>{team.count}{(match.capacity != null || match.sideCapacity || match.playersPerSide) ? ' / '+team.limit : ' in'}</small>
      </div>)}
      {change && !locked ? <button disabled={busy} aria-pressed={!!moving} onClick={() => { pick(null); edit(!editing); }}>
        {moving ? <Check size={15}/> : <Move size={15}/>}{moving ? 'Done' : 'Edit lineup'}</button> : <span>{locked ? <Lock size={14}/> : 'VS'}</span>}
    </header>
    <div className="playbook" role="status">
      {mine && <strong>You · {mine.side} / {mine.role}</strong>}
      {waiting >= 0 && <strong>Waitlist #{waiting+1}</strong>}
      <span>{hint}</span>
    </div>
    <div className="stadium">
      <div className="turf">
        <Pitch />
        {teams.map(team => team.rows.map((row, i) => row.map((card,j) => spot(team,card,pitchPoint(team,i,j)))))}
      </div>
    </div>
    {moving && !match.bookings && <div className="coaching">
      {source ? <>
        <b>{source.name}</b>
        <button onClick={() => {
          const isCaptain = match.captains?.[source.side] === source.player;
          change({ side:source.side, captain:isCaptain ? '' : source.player }); pick(null);
        }} disabled={busy}>{match.captains?.[source.side] === source.player ? 'Remove captain' : 'Make captain'}</button>
        <button onClick={() => pick(null)}>Cancel</button>
      </> : teams.filter(t => t.choices.length > 1).map(t => <div key={t.side} data-side={t.side}>
        <b>{t.side}</b>{t.choices.map(shape => <button key={shape} disabled={busy}
          aria-pressed={shape === t.formation} onClick={() => change({ side:t.side, formation:shape })}>{shape}</button>)}
      </div>)}
    </div>}
    {teams.map(t => t.bench.length > 0 && <details className="reserves" key={t.side}>
      <summary>Team {t.side} substitutes · {t.bench.filter(s => s.player).length} / {t.bench.length}</summary>
      <div>{t.bench.map(s => spot(t,s))}</div>
    </details>)}
    {match.waitlistIds && <Queue ids={match.waitlistIds} busy={busy} onWait={onWait} />}
    {change && !match.bookings && <button className="lock-teams" disabled={busy} onClick={() => { edit(false); pick(null); change({locked: !locked}); }}>
      {locked ? <Unlock size={15}/> : <Lock size={15}/>}{locked ? 'Reopen lineup' : 'Confirm & lock lineup'}</button>}
  </section>;
}
