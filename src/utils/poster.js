import { kitLayers } from './kit.js';
import { ballPath, bootPath, lacePath, stackLimit } from './contributionMarks.js';
import { lineupName, matchLabels, pitchPoint } from './lineup.js';

const lime = '#b2fa39';
const white = '#f9fbf4';
const ink = '#0a100d';
const font = '"Manrope", system-ui, sans-serif';

function loadArt(url) {
  return new Promise(resolve => {
    const art = new Image();
    art.onload = () => resolve(art);
    art.onerror = () => resolve(null);
    art.src = url;
  });
}

// Prefer word breaks. Long unbroken team names still fit inside the safe area.
export function titleLines(text, fits) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (fits(next)) { line = next; continue; }
    if (line) lines.push(line);
    line = '';
    for (const letter of word) {
      if (line && !fits(line + letter)) { lines.push(line); line = ''; }
      line += letter;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Stats give the current goal total. Events preserve the side at the time of a
// goal, including for a player who later changed teams. Older results have no events.
export function posterScorers(match, players = []) {
  const labels = matchLabels(match, players);
  const goals = { A: new Map(), B: new Map() };
  const remaining = new Map(Object.entries(match.stats || {}).map(([id, stats]) => [id, stats.goals]));
  function credit(side, id, count) {
    const team = goals[side];
    team.set(id, (team.get(id) || 0) + count);
    remaining.set(id, remaining.get(id) - count);
  }
  for (const { type, overturned, team, playerId } of match.events || []) {
    if (type === 'goal' && !overturned && (team === 'A' || team === 'B') && remaining.get(playerId) > 0) {
      credit(team, playerId, 1);
    }
  }
  return ['A', 'B'].map(side => {
    for (const id of match.teams[side]) {
      if (remaining.get(id) > 0) credit(side, id, remaining.get(id));
    }
    return Array.from(goals[side], ([id, count]) => ({ name: labels.get(id) || 'Former player', count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  });
}

function drawMark(ctx, x, y, size, goal, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  if (!goal) ctx.rotate(-Math.PI / 6);
  ctx.translate(-12, -12);
  ctx.lineWidth = 1.8;
  ctx.fillStyle = ctx.strokeStyle = color;
  if (goal) {
    ctx.beginPath();
    ctx.arc(12, 12, 10, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fill(new Path2D(ballPath));
  } else {
    ctx.fill(new Path2D(bootPath));
    ctx.strokeStyle = white;
    ctx.stroke(new Path2D(lacePath));
  }
  ctx.restore();
}

function drawBadges(ctx, player, x, y, diameter, limit = stackLimit) {
  for (const goal of [false, true]) {
    const count = goal ? player.goals : player.assists;
    if (!count) continue;
    const direction = goal ? 1 : -1;
    const r = diameter / 2;
    const extra = count > limit ? r * (1 + .8 * (String(count).length - 1)) : 0;
    for (let i = 0; i < (extra ? 1 : count); i++) {
      const left = x + direction * (r * 1.28 + i * diameter * .66 + extra / 2) - extra / 2;
      ctx.beginPath();
      ctx.arc(left + extra, y, r, -Math.PI / 2, Math.PI / 2);
      ctx.arc(left, y, r, Math.PI / 2, Math.PI * 1.5);
      ctx.closePath();
      ctx.lineWidth = diameter * .055;
      ctx.strokeStyle = ink;
      ctx.fillStyle = white;
      ctx.fill();
      ctx.stroke();
      drawMark(ctx, left, y, diameter * .82, goal, ink);
      if (extra) {
        ctx.font = '800 ' + (diameter * .63) + 'px ' + font;
        ctx.textAlign = 'left';
        ctx.fillStyle = ink;
        ctx.fillText(String(count), left + r * .85, y + r * .46, extra);
      }
    }
  }
}

export function drawPoster(ctx, { match, community, score, story, teams, scorers = [[], []] }, pitch, mark) {
  const h = story ? 1920 : 1350;
  const top = story ? 208 : 86;
  const bottom = h - (story ? 255 : 84);
  const date = new Date(match.dateTime);
  const format = options => date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', ...options });
  const location = [match.venueName || match.venue, match.city].filter(Boolean).join(' · ');
  const kind = match.venueName ? match.format : match.category === 'friendly' ? 'Friendly' : 'Season match';
  const type = (size, italic = false) => { ctx.font = (italic ? 'italic ' : '') + '800 ' + size + 'px ' + font; };
  function label(value, x, y, size, width, color = white, align = 'left', italic = false) {
    type(size, italic);
    let text = String(value);
    if (ctx.measureText(text).width > width) {
      const chars = Array.from(text);
      let low = 0;
      let high = chars.length;
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (ctx.measureText(chars.slice(0, middle).join('') + '…').width > width) high = middle - 1;
        else low = middle;
      }
      text = chars.slice(0, low).join('') + '…';
    }
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, width);
  }
  function scoreline(x, y, size, width, align) {
    const text = score.a + ' – ' + score.b;
    type(size);
    const fitted = Math.min(size, size * width / ctx.measureText(text).width);
    type(fitted);
    ctx.textAlign = align;
    ctx.fillStyle = white;
    ctx.fillText(text, x, y - (size - fitted) * .36, width);
  }
  ctx.fillStyle = '#153226';
  ctx.fillRect(0, 0, 1080, h);
  if (pitch) {
    const width = h * pitch.width / pitch.height;
    ctx.drawImage(pitch, (1080 - width) / 2, 0, width, h);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, '#040d09ed');
  shade.addColorStop(.39, '#05130c68');
  shade.addColorStop(.7, '#08100be6');
  shade.addColorStop(1, ink);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 1080, h);
  if (mark) ctx.drawImage(mark, 72, top - 36, 62, 62);
  label('Footscape', mark ? 150 : 72, top + 10, 42, 280);
  label((community || 'Football').toUpperCase(), 1008, top + 7, 26, 560, lime, 'right');
  if (teams) {
    const confirmed = match.lineupLocked || match.startedAt || score;
    const start = top + 158;
    const end = bottom - 32;
    label(score ? 'FULL TIME' : confirmed ? 'LINEUPS CONFIRMED' : 'OPEN LINEUP', 72, top + 79, 46, 760, lime, 'left', true);
    if (score) scoreline(1008, top + 79, 44, 280, 'right');
    label(match.title, 72, top + 126, 32, 936);
    const subs = teams.map(t => t.bench.filter(s => s.player));
    const benchRows = subs.map(list => Math.ceil(list.length / 4));
    const base = start + 45;
    const field = end - base - 26 * (benchRows[0] + benchRows[1]);
    const mid = base + field / 2;
    const grass = ctx.createLinearGradient(0, base, 0, base + field);
    grass.addColorStop(0, '#103838');
    grass.addColorStop(.5, '#23684b');
    grass.addColorStop(1, '#113729');
    ctx.fillStyle = grass;
    ctx.fillRect(72, base, 936, field);
    ctx.fillStyle = '#efffa808';
    for (let i = 0; i < 16; i += 2) ctx.fillRect(72, base + i * field / 16, 936, field / 16);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#daffe267';
    ctx.strokeRect(83, base + 10, 914, field - 20);
    ctx.beginPath();
    ctx.moveTo(83, mid);
    ctx.lineTo(997, mid);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(540, mid, field * .088, 0, Math.PI * 2);
    ctx.stroke();
    teams.forEach((team, index) => {
      const { side, rows } = team;
      const kit = index ? '#ff916d' : '#7edaff';
      const goal = index ? base + field - 10 : base + 10;
      const dir = index ? -1 : 1;
      ctx.strokeRect(285, goal, 510, dir * field * .146);
      ctx.strokeRect(422, goal, 236, dir * field * .048);
      label('TEAM ' + side, index ? 1008 : 72, start + 26, 29, 230, kit, index ? 'right' : 'left');
      const scale = Math.min(1.12, field / 875);
      rows.forEach((row, line) => row.forEach(({ role, player, held }, i) => {
        const [depth, across] = pitchPoint(team, line, i);
        const x = 72 + 936 * (1 - across);
        const cy = base + field * depth;
        const width = Math.min(380, 936 / row.length - 12);
        if (player) {
          const color = role === 'GK' ? (index ? '#e8b6ff' : '#ffe176') : kit;
          for (const [fill, points] of kitLayers(player.captain)) {
            ctx.fillStyle = fill ?? color;
            ctx.beginPath();
            points.forEach(([px,py],n) => {
              const left = x + (px - 36) * scale;
              const top = cy + (py - 48) * scale;
              if (n) ctx.lineTo(left,top);
              else ctx.moveTo(left,top);
            });
            ctx.fill();
          }
          drawBadges(ctx, player, x, cy + 2 * scale, 29 * scale);
          label(player.label || lineupName(player.name), x, cy+39*scale, 23*scale, width, white, 'center');
        } else if (!score) label(role + (held ? ' · Held' : ' · —'), x, cy+6, 21*scale, width, kit, 'center');
      }));
      subs[index].forEach(({ player }, i) => {
        const x = 74 + i % 4 * 234;
        const y = base + field + 21 + (index * benchRows[0] + Math.floor(i / 4)) * 26;
        const marked = player.goals || player.assists;
        label(side + ' · ' + (player.label || lineupName(player.name)), x, y, 16, marked ? 140 : 226, kit);
        if (marked) drawBadges(ctx, player, x + 184, y - 6, 19, 1);
      });
    });
    label(format({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + ' IST', 72, bottom + 12, 27, 408, lime);
    label(location, 1008, bottom + 12, 27, 514, white, 'right');
    return;
  }
  ctx.strokeStyle = '#d4ffa595';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 17]);
  ctx.beginPath();
  ctx.moveTo(775, top + 214);
  ctx.quadraticCurveTo(922, top + 48, 1100, top + 164);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = lime;
  ctx.beginPath();
  ctx.arc(775, top + 214, 13, 0, Math.PI * 2);
  ctx.fill();
  label(score ? 'FULL' : 'MATCH', 62, top + 234, 180, 900, white, 'left', true);
  label(score ? 'TIME' : 'DAY', 62, top + 396, 196, 965, lime, 'left', true);
  const center = (top + 410 + bottom - 245) / 2;
  if (score) {
    // Keep the score on the team header line. Grow the scorer list downwards
    // and slide the entire group up on busy score sheets.
    const longest = Math.max(...scorers.map(list => list.length));
    const columns = Math.max(1, Math.ceil(longest / (story ? 17 : 11)));
    const rows = Math.ceil(longest / columns);
    const lastLine = bottom - 240 - 36;
    const firstLine = top + 516 + 86;
    const gaps = Math.max(0, rows - 1);
    const lineHeight = Math.min(46, (lastLine - firstLine) / Math.max(1, gaps));
    const baseline = Math.min(center + 20 - rows * lineHeight * .42, lastLine - gaps * lineHeight - 86);
    const size = Math.min(30, lineHeight * .72, 39 / Math.sqrt(columns));
    const width = 456 / columns;
    const kits = ['#86d9fb', '#ff9978'];
    label('TEAM A', 74, baseline, 42, 200, kits[0]);
    scoreline(540, baseline + 32, 150, 506, 'center');
    label('TEAM B', 1006, baseline, 42, 200, kits[1], 'right');
    scorers.forEach((list, side) => {
      const dir = side ? -1 : 1;
      const align = side ? 'right' : 'left';
      list.forEach(({ name, count }, i) => {
        const x = (side ? 1006 : 74) + dir * Math.floor(i / rows) * width;
        const y = baseline + 86 + (i % rows) * lineHeight;
        const countSpace = size * (.85 + .55 * String(count).length);
        drawMark(ctx, x + dir * size * .45, y - size * .36, size * .93, true, kits[side]);
        label(count, x + dir * size * 1.13, y, size, countSpace, kits[side], align);
        label(name, x + dir * (size * 1.13 + countSpace), y, size, width - size * 1.13 - countSpace - 8, white, align);
      });
    });
  } else {
    label(format({ weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase(), 72, center + 30, 78, 550);
    label(format({ hour: 'numeric', minute: '2-digit' }).toUpperCase() + ' IST', 1008, center + 28, 46, 370, lime, 'right');
  }
  ctx.fillStyle = lime;
  ctx.fillRect(72, bottom - 240, 936, 5);
  let size = 66;
  let lines;
  for (; size >= 42; size -= 4) {
    type(size);
    lines = titleLines(match.title, value => ctx.measureText(value).width <= 928);
    if (lines.length <= 2 || size <= 42) break;
  }
  label(lines[0], 72, bottom - (lines.length > 1 ? 163 : 130), size, 932);
  if (lines.length > 1) label(lines.slice(1).join(' '), 72, bottom - 94, size, 932);
  label(location || 'Venue to be confirmed', 72, bottom - 34, 34, 928);
  const info = [kind, match.duration && match.duration + ' min', format({ day: 'numeric', month: 'short', year: 'numeric' })];
  label(info.filter(Boolean).join('    /    ').toUpperCase(), 72, bottom + 27, 28, 932, lime);
}

export async function posterPNG(options) {
  const [pitch, mark] = await Promise.all([loadArt('/brand/pitch.webp'), loadArt('/brand/mark.webp?v=2'),
    document.fonts?.load('800 48px "Manrope"').catch(() => {})]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = options.story ? 1920 : 1350;
  drawPoster(canvas.getContext('2d'), options, pitch, mark);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Canvas unavailable')), 'image/png'));
}
