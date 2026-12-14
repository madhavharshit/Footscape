// Shared by roster validation, the interactive pitches and the PNG renderer.
// Slot zero is the keeper. Subsequent rows run from defence to attack.
const shapes = [
  [], [''], ['1'], ['1-1'], ['2-1','1-2'], ['1-2-1','2-2'],
  ['2-2-1','2-1-2'], ['2-3-1','3-2-1','2-2-2'], ['3-3-1','2-3-2'],
  ['3-3-2','3-4-1'], ['3-4-2','4-3-2'], ['4-3-3','4-4-2','3-4-3'],
];
export function formats(size) {
  return shapes[Math.min(11, Math.max(1, Math.ceil(size)))] || shapes[11];
}

export function sideSize(match) {
  return match.playersPerSide ?? match.sideCapacity ?? (match.capacity != null ? Math.ceil(match.capacity / 2)
    : Math.max(5, match.teams.A.length + 1, match.teams.B.length + 1));
}

export function pitchRows(size, formation) {
  const choices = formats(size);
  const shape = choices.includes(formation) ? formation : choices[0];
  const lines = shape ? shape.split('-').map(Number) : [];
  const roles = [['GK']];
  lines.forEach((count, index) => {
    const groups = index === lines.length - 1
      ? [[], ['ST'], ['LS','RS'], ['LW','ST','RW']]
      : index === 0 ? [[], ['CB'], ['LCB','RCB'], ['LB','CB','RB'], ['LB','LCB','RCB','RB']]
      : [[], ['CM'], ['LM','RM'], ['LM','CM','RM'], ['LM','LCM','RCM','RM']];
    roles.push(groups[count]);
  });
  let slot = 0;
  return roles.map(row => row.map(role => ({ role, slot: slot++ }))).reverse();
}

// Resolve legacy or resized rosters without changing team membership.
export function place(ids, positions = {}, size) {
  const slots = Array(Math.max(ids.length, size)).fill(null);
  const remaining = [];
  for (const id of ids) {
    const i = positions[id];
    if (Number.isInteger(i) && i >= 0 && i < slots.length && !slots[i]) slots[i] = id;
    else remaining.push(id);
  }
  for (const id of remaining) slots[slots.indexOf(null)] = id;
  return slots;
}
