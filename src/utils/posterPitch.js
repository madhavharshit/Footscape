import { kitLayers } from './kit.js';
import { pitchPoint, lineupName } from './lineup.js';

const white = '#f6fff9';
const gold = '#ffdf83';
const cyan = '#59d9ef';
const lime = '#b2fa39';
const kits = ['#87dcff', '#ff9979'];
const display = '"Barlow Condensed", "Manrope", sans-serif';

function shape(ctx, points, color) {
  ctx.beginPath();
  points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function panel(ctx, x, y, width, height, radius, color) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.fillStyle = color;
  ctx.fill();
}

function star(ctx, x, y, size, fill) {
  shape(ctx, Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI * i / 5;
    const r = size * (i % 2 ? .47 : 1);
    return [x + Math.sin(angle) * r, y - Math.cos(angle) * r];
  }), fill);
}

function kitAward(ctx, x, y, r, mvp) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 16, r / 16);
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fillStyle = mvp ? '#092832' : '#182013';
  ctx.fill();
  ctx.strokeStyle = mvp ? cyan : gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (mvp) {
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(9, -7);
    ctx.quadraticCurveTo(10, 6, 0, 11);
    ctx.quadraticCurveTo(-10, 6, -9, -7);
    ctx.closePath();
    ctx.moveTo(-4, -1);
    ctx.lineTo(-1, 2);
    ctx.lineTo(4, -3);
    ctx.stroke();
  } else star(ctx, 0, 0, 12, gold);
  ctx.restore();
}

export function awardStrip(ctx, winners, y, label, mvp) {
  if (!winners.length) return;
  if (mvp) {
    const names = winners.map(w => w.name).join('  ·  ');
    panel(ctx, 72, y - 33, 462, 66, 15, '#302c18');
    panel(ctx, 546, y - 33, 462, 66, 15, '#092832');
    kitAward(ctx, 106, y, 19, false);
    kitAward(ctx, 580, y, 19, true);
    label('PLAYER OF THE MATCH', 142, y - 5, 17, 368, gold);
    label(names, 142, y + 21, 23, 368, white, 'left', 'player');
    label('TEAM MVP', 616, y - 5, 17, 368, cyan);
    label(mvp.name, 616, y + 21, 23, 368, white, 'left', 'player');
    return;
  }
  const wash = ctx.createLinearGradient(72, 0, 1008, 0);
  wash.addColorStop(0, '#403820');
  wash.addColorStop(1, '#211f15');
  panel(ctx, 72, y - 33, 936, 66, 15, wash);
  star(ctx, 108, y, 19, gold);
  label('PLAYER OF THE MATCH', 144, y + 8, 22, 310, gold);
  const names = winners.map(w => w.name).join('  ·  ');
  label(names, 980, y + 10, names.length > 24 ? 22 : 27, 518, white, 'right', 'player');
}

// Pitch coordinates use the same player positions as the joining screen.
// Slight foreshortening gives the far goal a narrower touchline.
function drawField(ctx, top, height) {
  const point = (across, depth) => [540 + (across - .5) * (854 + depth * 94), top + depth * height];
  function strip(start, end, fill, bleed = 0) {
    shape(ctx, [point(-bleed,start), point(1+bleed,start), point(1+bleed,end), point(-bleed,end)], fill);
  }
  strip(-.022, 1.036, '#041812', .025);
  const grass = ctx.createLinearGradient(0, top, 0, top + height);
  grass.addColorStop(0, '#17483e');
  grass.addColorStop(.43, '#206448');
  grass.addColorStop(.59, '#1e5a45');
  grass.addColorStop(1, '#0f392e');
  strip(-.022, 1.022, grass, .023);
  for (let i = 0; i < 16; i += 2) strip(i/16, (i+1)/16, '#c4ffc60b', .022);
  const edge = ctx.createLinearGradient(60, 0, 1020, 0);
  for (const [stop, color] of [[0,'#01191191'],[.22,'#0b2d2300'],[.52,'#b0ef850b'],[.78,'#0b2d2300'],[1,'#01191191']]) {
    edge.addColorStop(stop, color);
  }
  strip(-.022, 1.022, edge, .023);

  // Soft pools of light cross the mowing stripes at the touchlines.
  for (const d of [.16, .84]) {
    for (const side of [0,1]) {
      const [x,y] = point(side,d);
      const light = ctx.createRadialGradient(x,y,1,x,y,250);
      light.addColorStop(0, '#c9ffbd3d');
      light.addColorStop(.42, '#aeff960d');
      light.addColorStop(1, '#bcff9200');
      strip(-.022, 1.022, light, .023);
    }
  }
  // Keep the grain identical between previews and downloads.
  let seed = 23;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  ctx.fillStyle = '#d4ffbc12';
  for (let i = 0; i < 12500; i++) {
    const [x,y] = point(random(),random());
    ctx.fillRect(x,y,1,1.6);
  }

  function stroke(points) {
    ctx.beginPath();
    points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.stroke();
  }
  function ring(x, y, r, start = 0, end = Math.PI * 2) {
    ctx.beginPath();
    ctx.arc(x, y, r, start, end);
    ctx.stroke();
  }
  ctx.strokeStyle = '#d1ffe16e';
  ctx.lineWidth = 2.5;
  stroke([point(0,0),point(1,0),point(1,1),point(0,1),point(0,0)]);
  stroke([point(0,.5),point(1,.5)]);
  const radius = Math.min(101, height * .096);
  ring(540, top + height / 2, radius);
  ring(540, top + height / 2, 4);
  for (const side of [0,1]) {
    const dir = side ? -1 : 1;
    const mark = (x,y) => point(x, side + dir*y);
    for (const [width, depth] of [[.52,.15],[.24,.052],[.12,-.016]]) {
      stroke([mark(.5-width/2,0),mark(.5-width/2,depth),mark(.5+width/2,depth),mark(.5+width/2,0)]);
    }
    const [x,y] = mark(.5,.105);
    ring(x,y,3);
    const angle = side ? -Math.PI/2 : Math.PI/2;
    const half = Math.acos(.045*height/radius);
    ring(x,y,radius,angle-half,angle+half);
    for (const corner of [0,1]) {
      const start = (side ? (corner ? 2 : 3) : corner) * Math.PI/2;
      ring(...mark(corner,0), 17, start, start + Math.PI/2);
    }
  }
  return point;
}

function shirt(ctx, x, y, scale, color, captain) {
  for (const [fill, points] of kitLayers(captain)) {
    ctx.shadowColor = fill ? 'transparent' : '#00110fd9';
    ctx.shadowBlur = 10 * scale;
    ctx.shadowOffsetY = 6 * scale;
    shape(ctx, points.map(([px,py]) => [x + (px-36)*scale, y + (py-32)*scale]), fill ?? color);
  }
  ctx.shadowBlur = ctx.shadowOffsetY = 0;
}

export function pitchPoster(ctx, { match, teams, score, status, winners, mvp, top, bottom, story, format, location, label, drawBadges }) {
  const headline = (text, x, y, size, width, color = white) => {
    ctx.font = '800 ' + size + 'px ' + display;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y, width);
  };
  const state = status === 'Match day' ? match.lineupLocked ? 'Lineups confirmed' : 'Open lineup' : status;
  const titleY = top + (story ? 152 : 130);
  const bandY = titleY + (story ? 85 : 64);
  const fieldTop = bandY + (story ? 89 : 72);
  const subs = teams.map(t => t.bench.filter(slot => slot.player));
  const benchRows = subs.map(list => Math.ceil(list.length / 4));
  const benchHeight = benchRows.reduce((sum, count) => sum + count * 26, 0);
  const footer = bottom - (winners.length ? 106 : 26);
  const height = footer - fieldTop - 38 - benchHeight;
  const y = top + 52;
  ctx.fillStyle = '#e1ffe237';
  ctx.fillRect(72,y,232,2);
  ctx.fillRect(776,y,232,2);
  label(state.toUpperCase(), 540, y + 10, 32, 450, lime, 'center', 'display');
  const title = match.title.toUpperCase();
  const size = Math.min(story ? 91 : 78, 1900 / title.length);
  if (size < 42) label(title, 540, titleY, 40, 938, white, 'center');
  else headline(title, 540, titleY, size, 940);
  headline(score ? score.a + ' – ' + score.b : 'VS', 540, bandY + (score ? 26 : 19),
    score ? 80 : 53, 278, score ? white : lime);
  for (const i of [0,1]) {
    const dir = i ? 1 : -1;
    headline('TEAM ' + teams[i].side, 540 + dir * 244, bandY + 17, 50, 175, kits[i]);
    shirt(ctx, 540 + dir * 361, bandY, .68, kits[i]);
  }

  const point = drawField(ctx, fieldTop, height);
  const winnerIds = new Set(winners.map(w => w.id));
  teams.forEach((team, index) => {
    const kit = kits[index];
    const scale = Math.min(1.38, height / (team.rows.length > 3 ? 903 : 780));
    team.rows.forEach((row, line) => row.forEach(({ role, player, held }, i) => {
      const [depth, across] = pitchPoint(team, line, i);
      const [x,cy] = point(1-across,depth);
      const s = scale * (.965 + depth * .07);
      const width = Math.min(290, 844 / row.length - 9);
      if (!player) {
        if (score) return;
        ctx.strokeStyle = '#cbffdc82';
        ctx.lineWidth = 2;
        ctx.setLineDash([5,5]);
        ctx.beginPath(); ctx.arc(x,cy-9*s,21*s,0,2*Math.PI); ctx.stroke();
        ctx.setLineDash([]);
        label(held ? 'H' : '+', x, cy-1*s, 26*s, 38*s, '#deffec', 'center');
        label(role, x, cy+39*s, 20*s, width, '#deffec', 'center');
        return;
      }
      const winner = winnerIds.has(player.id);
      const isMvp = player.id === mvp?.id;
      const name = player.label || lineupName(player.name);
      const color = role === 'GK' ? index ? '#e8b6ff' : '#ffe176' : kit;
      shirt(ctx,x,cy-16*s,s,color,player.captain);
      if (winner || isMvp) kitAward(ctx, x+30*s, cy-40*s, 17*s, isMvp);
      drawBadges(ctx,player,x,cy-4*s,Math.min(33*s,36));
      const size = Math.min(20*s, 22);
      const baseline = cy + 36*s;
      ctx.save();
      ctx.shadowColor = '#001e18';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;
      ctx.font = '600 ' + size + 'px "Manrope", sans-serif';
      label(name,x,baseline,size,width-28*s,winner ? gold : isMvp ? cyan : white,'center','player');
      ctx.restore();
    }));
    subs[index].forEach(({ player }, i) => {
      const x = 74 + i%4*234;
      const baseline = fieldTop + height + 48 + (index*benchRows[0] + Math.floor(i/4))*26;
      const marked = player.goals || player.assists;
      const isMvp = player.id === mvp?.id;
      const awarded = winnerIds.has(player.id) || isMvp;
      const offset = awarded ? 26 : 0;
      if (awarded) kitAward(ctx, x+10, baseline-6, 10, isMvp);
      label(team.side + ' · ' + player.label,x+offset,baseline,17,(marked ? 136 : 226)-offset,
        isMvp ? cyan : awarded ? gold : kit,'left','player');
      if (marked) drawBadges(ctx,player,x+184,baseline-6,19,1);
    });
  });
  awardStrip(ctx, winners, bottom - 62, label, mvp);
  label(format({ day:'numeric', month:'short', hour:'numeric', minute:'2-digit' }) + ' IST',72,bottom+17,25,400,lime);
  label(location || 'Venue to be confirmed',1008,bottom+17,25,517,white,'right');
}
