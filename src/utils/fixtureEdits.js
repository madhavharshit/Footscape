// Only changed fields travel over the wire. Keep the server revision paired
// with the last acknowledged edit, even while the user keeps typing.
export function fixtureChanges(form, previous, endedAt) {
  if (!form.title.trim()) throw new Error('Match name is required.');
  if (!form.date || !form.time) throw new Error('Enter a date and start time.');
  const data = {};
  if (!previous || form.date !== previous.date || form.time !== previous.time) {
    const when = new Date(form.date + 'T' + form.time);
    if (Number.isNaN(when.getTime())) throw new Error('Enter a valid kickoff time.');
    if (endedAt && when > new Date(endedAt)) throw new Error('Choose a kickoff before the match ended.');
    if (!endedAt && when <= new Date()) throw new Error('Choose a start time in the future.');
    data.dateTime = when.toISOString();
  }
  for (const field of ['title', 'venue', 'category', 'liveTracking']) {
    if (form[field] !== previous?.[field]) data[field] = form[field];
  }
  if (form.duration !== previous?.duration) data.duration = Number(form.duration);
  if (form.playersPerSide !== previous?.playersPerSide) {
    const size = Number(form.playersPerSide);
    if (!Number.isInteger(size) || size < 1 || size > 50) throw new Error('Enter 1 to 50 players per side.');
    data.playersPerSide = size;
  }
  return data;
}

export function correctionQueue(initial, endedAt, submit, report) {
  let saved = initial;
  let revision = initial.revision;
  let draft = initial;
  let timer;
  let running;

  async function drain() {
    try {
      while (draft !== saved) {
        const snapshot = draft;
        const data = fixtureChanges(snapshot, saved, endedAt);
        if (Object.keys(data).length) {
          const updated = await submit({ ...data, correctionRevision: revision });
          revision = updated.revision;
        }
        saved = snapshot;
      }
      report('Saved');
      return true;
    } catch (error) {
      report('Unsaved', error.message);
      return false;
    }
  }
  function flush() {
    clearTimeout(timer);
    if (running) return running;
    if (draft === saved) return Promise.resolve(true);
    running = drain().finally(() => { running = null; });
    return running;
  }
  return {
    flush,
    discard() { clearTimeout(timer); draft = saved; },
    update(next, delay) {
      draft = next;
      report('Saving…');
      clearTimeout(timer);
      if (delay) timer = setTimeout(flush, delay);
      else flush();
    },
  };
}
