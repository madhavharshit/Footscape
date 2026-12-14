import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { lineup } from '../utils/lineup';
import './Lineup.css';

function Tactics({ team, change, busy }) {
  const { side, choices, formation, rows, bench } = team;
  const slots = [...rows.flat(), ...bench];
  const occupied = slots.filter(s => s.player);
  const [selected, select] = useState('');
  const current = occupied.find(s => s.player.id === selected);
  return <fieldset disabled={busy}>
    <legend>Team {side}</legend>
    {choices.length > 1 && <label>Shape<select value={formation} onChange={e => change({ side, formation: e.target.value })}>
      {choices.map(shape => <option key={shape}>{shape}</option>)}</select></label>}
    <label>Captain<select value={occupied.find(s => s.player.captain)?.player.id || ''} onChange={e => change({ side, captain: e.target.value })}>
      <option value="">None</option>{occupied.map(s => <option key={s.player.id} value={s.player.id}>{s.player.name}</option>)}</select></label>
    <label>Reposition<select value={current ? selected : ''} onChange={e => select(e.target.value)}>
      <option value="">Choose player</option>{occupied.map(s => <option key={s.player.id} value={s.player.id}>{s.role} · {s.player.name}</option>)}</select></label>
    {current && <label>Move or swap<select value="" onChange={e => change({ side, player: selected, slot: Number(e.target.value) })}>
      <option disabled value="">Choose position</option>{slots.filter(s => s !== current).map(s => <option key={s.slot} value={s.slot}>{s.role} · {s.player?.name || 'Open'}</option>)}</select></label>}
  </fieldset>;
}

export function Lineup({ match, busy, onPick, change, selected }) {
  const { players, currentUser } = useApp();
  const teams = lineup(match, players);
  const locked = match.lineupLocked || match.startedAt || match.status === 'completed';
  const full = match.capacity != null && match.rsvpIds?.length >= match.capacity && !match.rsvpIds.includes(currentUser.id);
  return <>
    <div className="dugout">
      {teams.map(({ side, rows, bench, formation, count, limit }) => {
        function spot({ player, role, slot, held }) {
          const label = player ? [player.name, player.nickname, player.captain && 'Captain'].filter(Boolean).join(' · ') : held ? 'Reserved' : 'Open';
          const content = player ? <>
            <i>{player.initials}{player.captain && <sup>C</sup>}</i>
            <b>{player.name}</b>{player.nickname && <small>{player.nickname}</small>}
          </> : <><i>{held || locked || full || !onPick ? '–' : '+'}</i><b>{held ? 'Held' : role}</b></>;
          const description = 'Team ' + side + ' · ' + role + ' · ' + label;
          return player ? <div key={player.id} className="shirt" title={description} aria-label={description} data-self={player.id === currentUser.id}>{content}</div>
            : <button type="button" className="shirt" key={slot} title={description} aria-label={description}
              aria-pressed={selected?.side === side && selected.slot === slot}
              disabled={!!(busy || locked || full || held || !onPick)} onClick={() => onPick(side, slot)}>{content}</button>;
        }
        return <section className="eleven" key={side} aria-label={'Team ' + side}>
          <header><strong>Team {side}</strong><span>{formation}</span><b>{count}{match.capacity != null || match.sideCapacity || match.playersPerSide ? ' / ' + limit : ' joined'}</b></header>
          <div className="turf">
            <svg viewBox="0 0 320 360" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="currentColor">
              <rect x="7" y="7" width="306" height="346" rx="4"/>
              <path d="M7 180H313M83 7v56h154V7M127 7v22h66V7M83 353v-56h154v56M127 353v-22h66v22M138 63q22 24 44 0M138 297q22-24 44 0"/>
              <circle cx="160" cy="180" r="44"/><circle cx="160" cy="180" r="3" fill="currentColor"/>
            </svg>
            {rows.map(row => <div className="pitch-line" key={row[0].slot}>{row.map(spot)}</div>)}
          </div>
          {!!bench.length && <details className="subs"><summary>Substitutes · {bench.filter(s => s.player).length} / {bench.length}</summary><div>{bench.map(spot)}</div></details>}
        </section>;
      })}
    </div>
    {change && <div className="lineup-tools">
      {!locked && <details><summary>Formation, captains & positions</summary>
        <div>{teams.map(team => <Tactics key={team.side} team={team} change={change} busy={busy} />)}</div></details>}
      <button className="btn btn-secondary" disabled={busy} onClick={() => change({ locked: !locked })}>{locked ? 'Reopen lineup' : 'Confirm & lock lineup'}</button>
    </div>}
  </>;
}
