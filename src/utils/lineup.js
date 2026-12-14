import { formats, pitchRows, place, sideSize } from '../../backend/utils/pitch.mjs';

export function lineupName(name) {
  return name?.trim().split(/\s+/, 1)[0].toUpperCase() || 'PLAYER';
}

export function matchLabels(match, people) {
  const ids = new Set(match.bookings?.map(b => b.userId) ??
    [...match.teams.A, ...match.teams.B, ...(match.waitlistIds || [])]);
  const names = new Map(people.map(p => [p.id, p.name]));
  match.bookings?.forEach(b => names.set(b.userId, b.name));
  const labels = new Map();
  const used = new Set();
  // Keep the same label across position and team changes. Single names get priority.
  const surname = id => names.get(id)?.trim().split(/\s+/).slice(1).at(-1);
  for (const id of [...ids].sort((a,b) => Number(!!surname(a)) - Number(!!surname(b)) || a.localeCompare(b))) {
    const first = lineupName(names.get(id) || 'Former player');
    const initial = surname(id)?.[0]?.toUpperCase();
    let label = first;
    if (used.has(first)) {
      const base = initial ? first + '.' + initial : first;
      label = base;
      for (let n = 2; used.has(label); n++) label = base + '.' + n;
    }
    labels.set(id, label);
    used.add(label);
  }
  return labels;
}

export function lineup(match, people = [], labels = matchLabels(match, people)) {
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
      const stats = match.stats?.[id];
      const name = person?.name || 'Former player';
      return { slot, role, held: !id && match.held?.[side]?.includes(slot),
        player: id ? { id, name, label: labels.get(id), nickname: person?.nickname, initials: person?.initials || name.split(' ').map(w => w[0]).join('').slice(0,2),
          goals: stats?.goals ?? 0, assists: stats?.assists ?? 0,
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
  const lanes = [[.1], [.1,.36], [.093,.249,.405], [.086,.204,.322,.44]];
  const depth = lanes[team.rows.length - 1][team.rows.length - line - 1];
  // Keep wide players clear of the painted lines and the edge of the pitch.
  const count = team.rows[line].length;
  const across = .5 + (index - (count - 1) / 2) * [0, 0, .46, .31, .25][count];
  return team.side === 'A' ? [depth, across] : [1 - depth, 1 - across];
}

export function moveIntent(match, source, destination, liveEditor = false) {
  if (!source || !destination || source.revision !== match.revision ||
    ((match.lineupLocked || match.startedAt) && !(liveEditor && match.startedAt && !match.bookings)) || destination.held || source.player === destination.player?.id ||
    (match.bookings ? match.status !== 'open' || destination.side !== source.side : match.status !== 'scheduled')) return null;
  return { side: source.side, player: source.player, targetSide: destination.side, slot: destination.slot };
}
