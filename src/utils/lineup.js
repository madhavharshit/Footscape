import { formats, pitchRows, place, sideSize } from '../../backend/utils/pitch.mjs';

export function lineup(match, people = []) {
  const size = sideSize(match);
  const names = new Map(people.map(p => [p.id, p]));
  return ['A','B'].map(side => {
    const bookings = match.bookings?.filter(b => b.side === side);
    const ids = bookings ? bookings.map(b => b.userId) : match.teams[side];
    const positions = bookings ? Object.fromEntries(bookings.map(b => [b.userId, b.slot])) : match.positions;
    bookings?.forEach(b => names.set(b.userId, { ...b, id: b.userId }));
    const slots = place(ids, positions, size);
    const starters = Math.min(size, 11, Number(match.format?.match(/^(\d+)\s*v/i)?.[1]) || size);
    const choices = formats(starters);
    const formation = choices.includes(match.formations?.[side]) ? match.formations[side] : choices[0];
    const card = ({ slot, role }) => {
      const id = slots[slot];
      const person = names.get(id);
      const name = person?.name || 'Former player';
      return { slot, role, held: !id && match.held?.[side]?.includes(slot),
        player: id ? { id, name, nickname: person?.nickname, initials: person?.initials || name.split(' ').map(w => w[0]).join('').slice(0,2),
          captain: match.captains?.[side] === id } : null };
    };
    const rows = pitchRows(starters, formation).map(row => row.map(card));
    const bench = slots.slice(starters).map((_, i) => card({ slot: i+starters, role: 'SUB ' + (i+1) }));
    return { side, rows, bench, choices, formation, count: ids.length, limit: size };
  });
}

// Coordinates on a single pitch. Team A attacks right, Team B attacks left.
// A quarter turn on narrow screens keeps exactly the same opposing positions.
export function pitchPoint(team, line, index) {
  const lanes = [[.075], [.075,.385], [.075,.235,.405], [.068,.193,.318,.443]];
  const depth = lanes[team.rows.length - 1][team.rows.length - line - 1];
  const across = (index + .5) / team.rows[line].length;
  return team.side === 'A' ? [depth, across] : [1 - depth, 1 - across];
}

export function moveIntent(match, source, destination) {
  if (!source || !destination || source.revision !== match.revision || match.lineupLocked ||
    match.startedAt || destination.held || source.player === destination.player?.id ||
    (match.bookings ? match.status !== 'open' || destination.side !== source.side : match.status !== 'scheduled')) return null;
  return { side: source.side, player: source.player, targetSide: destination.side, slot: destination.slot };
}
