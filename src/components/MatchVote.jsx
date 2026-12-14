import { useState } from 'react';
import { Dropdown } from './Dropdown';

export function MatchVote({ players, closesAt, myVote, busy, onVote }) {
  const [selection, select] = useState('');
  const voted = players.find(player => player.id === myVote);
  const choice = players.find(player => player.id === selection);
  if (!players.length) return <p>There are no other players to vote for.</p>;
  return <>
    <p>One vote per account. Change your pick until {new Date(closesAt).toLocaleString('en-IN', {
      day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
    })} IST. A final pick by the host or a community admin closes voting.</p>
    <div className="vote-controls">
      <Dropdown label="Vote for another player" value={choice?.id || ''} onChange={select} disabled={busy}
        options={[{ value: '', label: 'Choose a player' }, ...players.map(player => ({
          value: player.id, label: player.name + ' · Team ' + player.team,
        }))]} />
      <button type="button" className="btn btn-primary" disabled={busy || !choice || selection === myVote}
        onClick={() => onVote(selection)}>
        {busy ? 'Saving…' : voted ? 'Change vote' : 'Cast vote'}
      </button>
    </div>
    <div role="status">{voted && <p key={voted.id} className="vote-saved">Your vote · {voted.name}</p>}</div>
  </>;
}
