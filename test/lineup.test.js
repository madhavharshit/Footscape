import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lineup, matchLabels, lineupName, pitchPoint, moveIntent } from '../src/utils/lineup.js';
import { drawPoster } from '../src/utils/poster.js';
import { changeRoster } from '../backend/utils/roster.js';

const match = { teams: { A: [], B: [] }, playersPerSide: 5, rsvp: [], capacity: 10,
  dateTime: '2026-12-15T12:00:00Z', title: 'Sunday game' };

test('slots cover the roster exactly once for every supported side size', () => {
  for (let n = 1; n <= 50; n++) {
    const [team] = lineup({ ...match, playersPerSide: n });
    for (const shape of team.choices) {
      const [custom] = lineup({ ...match, playersPerSide: n, formations: { A: shape } });
      assert.equal(custom.rows.at(-1)[0].role, 'GK');
      assert.equal(new Set([...custom.rows.flat(), ...custom.bench].map(s => s.slot)).size, n);
    }
  }
  assert.deepEqual([5,7,11].map(n => lineup({ ...match, playersPerSide:n })[0].formation), ['1-2-1','2-3-1','4-3-3']);
});

test('positions survive teammates leaving and prevent competing claims', () => {
  const join = (f, player, slot, response = 'A') => changeRoster(f, { player, response, slot });
  const first = { ...match, ...join(match, 'one', 4).roster };
  assert.ok(join(first, 'two', 4).error);
  assert.ok(join(first, 'two', -1).error);
  const both = { ...first, ...join(first, 'two', 0).roster };
  assert.equal(join(both, 'two', undefined, 'clear').roster.positions.one, 4);
  assert.equal(join(both, 'one', 1).roster.positions.one, 1);
  assert.deepEqual(join(both, 'one', 0, 'B').roster.teams.B, ['one']);
  assert.ok(join({ ...both, lineupLocked:true }, 'one', 3).error);
});

test('venue starters, held spots and substitutes use confirmed booking positions', () => {
  const [side] = lineup({ sideCapacity: 7, format: '5v5', held:{ A:[2] },
    bookings:[{ side:'A', userId:'a', name:'Kay', slot:6 }] });
  assert.equal(side.rows.flat().length, 5);
  assert.equal(side.rows.flat().find(s => s.slot === 2).held, true);
  assert.equal(side.bench[1].player.name, 'Kay');
});

test('pitch labels use uppercase first names and preserve punctuation', () => {
  assert.equal(lineupName('  Rajat   Sharma '), 'RAJAT');
  assert.equal(lineupName('Sawaransh Mittal'), 'SAWARANSH');
  assert.equal(lineupName('João-Paulo Silva'), 'JOÃO-PAULO');
  assert.equal(lineupName('   '), 'PLAYER');
  assert.equal(lineupName(undefined), 'PLAYER');
});

test('both lineup exports show first names and a captain armband without shirt lettering or formations', () => {
  const f = { ...match, teams:{ A:['a'], B:['b'] }, captains:{ A:'a' }, lineupLocked:true };
  const teams = lineup(f, [{ id:'a', name:'Sawaransh Mittal', nickname:'Ace' }, { id:'b', name:'Rajat Sharma' }]);
  for (const story of [false,true]) {
    const labels = [];
    const fills = [];
    const ctx = { createLinearGradient: () => ({ addColorStop() {} }), fillRect(){}, strokeRect(){},
      createRadialGradient: () => ({ addColorStop() {} }), closePath(){}, quadraticCurveTo(){}, setLineDash(){}, save(){}, restore(){},
      beginPath(){}, arc(){}, stroke(){}, moveTo(){}, lineTo(){}, fill(){ fills.push(this.fillStyle); }, measureText: s => ({width:s.length * 10}),
      fillText(text,x,y){
        assert.ok(x>0 && x<1080 && y>0 && y<(story ? 1920 : 1350));
        if (['SAWARANSH', 'RAJAT'].includes(text)) assert.match(this.font, /^600 .*Manrope/);
        if (text === 'LINEUPS CONFIRMED') assert.match(this.font, /italic 800 .*Barlow Condensed/);
        labels.push(text);
      }
    };
    drawPoster(ctx, { match:f, teams, story });
    for (const label of ['LINEUPS CONFIRMED','TEAM A','TEAM B','SAWARANSH','RAJAT']) assert.ok(labels.includes(label),label);
    assert.ok(fills.includes('#ffdc55'));
    assert.doesNotMatch(labels.join(' '), /Ace|Mittal|Sharma|1-2-1|\(C\)|\bGK\b/i);
  }
});

test('teams share one halfway line with mirrored roles and separated touch targets', () => {
  for (let size = 1; size <= 11; size++) {
    const [a,b] = lineup({ ...match, playersPerSide:size });
    const points = [];
    a.rows.forEach((row,i) => row.forEach((_,j) => {
      const [x,y] = pitchPoint(a,i,j);
      const [bx,by] = pitchPoint(b,i,j);
      assert.ok(x > 0 && x < .5 && bx > .5 && bx < 1);
      assert.equal(x + bx,1);
      assert.equal(y + by,1);
      points.push([x,y],[bx,by]);
    }));
    points.forEach(([x,y],i) => points.slice(i+1).forEach(([u,v]) => {
      assert.ok(Math.abs(x-u) >= .113 || Math.abs(y-v) >= .249);
    }));
  }
});

test('host gestures cancel on new revisions, kickoff, lock and self drops', () => {
  const f = { status:'scheduled',revision:7 };
  const from = { side:'A',player:'one',revision:7 };
  const to = { side:'B',slot:1 };
  assert.deepEqual(moveIntent(f,from,to), {side:'A',targetSide:'B',player:'one',slot:1});
  for (const update of [{revision:8},{startedAt:'today'},{lineupLocked:true},{status:'completed'}]) {
    assert.equal(moveIntent({...f,...update},from,to),null);
  }
  assert.equal(moveIntent(f,from,{player:{id:'one'}}),null);
});

test('lineup labels are unique across the pitch and bench and stable on swaps', () => {
  const players = ['Aryan', 'Aryan Chopra', 'Aryan Chadha', 'Aryan', 'Raj Singh'].map((name, i) => ({ id: String(i), name }));
  const fixture = { ...match, teams: { A: ['0','2'], B: ['1','4'] }, waitlistIds: ['3'] };
  const labels = matchLabels(fixture, players);
  assert.deepEqual(players.map(p => labels.get(p.id)), ['ARYAN','ARYAN.C','ARYAN.C.2','ARYAN.2','RAJ']);
  assert.deepEqual(matchLabels({ ...fixture, teams: { A: ['1','4'], B: ['2','0'] } }, players), labels);
  const f = { status: 'scheduled', revision: 1, startedAt: 'today', lineupLocked: true };
  assert.ok(moveIntent(f, { side:'B', player:'1', revision:1 }, { side:'A', slot:1 }, true));
});

test('lineup contributions follow current player stats through corrections, swaps and full time', () => {
  const players = [{ id: 'one', name: 'Ada' }, { id: 'two', name: 'Bo' }];
  const read = fixture => lineup(fixture, players).map(side => {
    const { player } = side.rows.flat().find(s => s.player);
    return [player.id, player.goals, player.assists];
  });
  for (const liveTracking of [true, false]) {
    const fixture = { ...match, teams: { A: ['one'], B: ['two'] }, liveTracking, status: 'scheduled', startedAt: '2026-12-15T12:01:00Z' };
    assert.deepEqual(read(fixture), [['one', 0, 0], ['two', 0, 0]]);
    fixture.stats = { one: { goals: 3, assists: 1 }, two: { assists: 4 } };
    assert.deepEqual(read(fixture), [['one', 3, 1], ['two', 0, 4]]);
    fixture.stats = { one: { goals: 2, assists: 0 }, two: { assists: 4 } };
    fixture.teams = { A: ['two'], B: ['one'] };
    assert.deepEqual(read(fixture), [['two', 0, 4], ['one', 2, 0]]);
    assert.deepEqual(read({ ...fixture, status: 'completed' }), read(fixture));
  }
});

test('only the correction editor can swap players in a closed lineup', () => {
  const from = { revision: 2, side: 'A', player: 'one' };
  const to = { side: 'B', slot: 2 };
  const f = { status: 'completed', revision: 2, lineupLocked: true };
  assert.equal(moveIntent(f, from, to), null);
  assert.deepEqual(moveIntent(f, from, to, true), { side: 'A', player: 'one', targetSide: 'B', slot: 2 });
  assert.equal(moveIntent({ ...f, status: 'cancelled' }, from, to, true), null);
});
