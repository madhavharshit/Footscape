import { pitchPoster, awardStrip } from './posterPitch.js';
import { ballPath, bootPath, lacePath, stackLimit } from './contributionMarks.js';
export { posterScorers } from '../../backend/utils/scorers.mjs';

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

export function drawPoster(ctx, { match, community, score, story, teams, scorers = [[], []], winners = [], mvp, status = score ? 'Full time' : 'Match day' }, pitch, mark) {
  const h = story ? 1920 : 1350;
  const top = story ? 208 : 86;
  const bottom = h - (story ? 255 : 84);
  const date = new Date(match.dateTime);
  const format = options => date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', ...options });
  const location = [match.venueName || match.venue, match.city].filter(Boolean).join(' · ');
  const kind = match.venueName ? match.format : match.category === 'friendly' ? 'Friendly' : 'Season match';
  const type = (size, style) => {
    ctx.font = style === 'display' ? 'italic 800 ' + size + 'px "Barlow Condensed", ' + font
      : (style === 'player' ? '600 ' : '800 ') + size + 'px ' + font;
  };
  function label(value, x, y, size, width, color = white, align = 'left', style) {
    type(size, style);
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
  shade.addColorStop(.39, teams ? '#04130fea' : '#05130c68');
  shade.addColorStop(.7, '#08100be6');
  shade.addColorStop(1, ink);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 1080, h);
  if (mark) ctx.drawImage(mark, 72, top - 36, 62, 62);
  label('Footscape', mark ? 150 : 72, top + 10, 42, 280);
  label((community || 'Football').toUpperCase(), 1004, top + 10, 37, 560, lime, 'right', 'display');
  if (teams) {
    pitchPoster(ctx, { match, teams, score, status, winners, mvp, top, bottom, story, format, location, label, drawBadges });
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
  const [first, second] = status.toUpperCase().split(' ');
  label(first, 62, top + 229, 214, 900, white, 'left', 'display');
  label(second || (first === 'LIVE' ? 'SCORE' : 'MATCH'), 62, top + 396, 222, 965, lime, 'left', 'display');
  const center = (top + 410 + bottom - 245) / 2;
  if (score) {
    // Keep the score on the team header line. Grow the scorer list downwards
    // and slide the entire group up on busy score sheets.
    const longest = Math.max(...scorers.map(list => list.length));
    const columns = Math.max(1, Math.ceil(longest / (story ? 17 : winners.length ? 8 : 11)));
    const rows = Math.ceil(longest / columns);
    const lastLine = bottom - 240 - (winners.length ? 110 : 36);
    const firstLine = top + 516 + 86;
    const gaps = Math.max(0, rows - 1);
    const lineHeight = Math.min(46, (lastLine - firstLine) / Math.max(1, gaps));
    const baseline = Math.min(center + (winners.length ? -24 : 20) - rows * lineHeight * .42, lastLine - gaps * lineHeight - 86);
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
        label(name, x + dir * (size * 1.13 + countSpace), y, size * .82, width - size * 1.13 - countSpace - 8, white, align, 'player');
      });
    });
  } else {
    label(format({ weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase(), 72, center + 30, 78, 550);
    label(format({ hour: 'numeric', minute: '2-digit' }).toUpperCase() + ' IST', 1008, center + 28, 46, 370, lime, 'right');
  }
  ctx.fillStyle = lime;
  ctx.fillRect(72, bottom - 240, 936, 5);
  awardStrip(ctx, winners, bottom - 297, label);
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
  const [pitch, mark] = await Promise.all([loadArt('/brand/pitch.webp'), loadArt('/brand/mark.webp?v=4'),
    document.fonts?.load('600 20px "Manrope"').catch(() => {}),
    document.fonts?.load('italic 800 80px "Barlow Condensed"').catch(() => {}),
    document.fonts?.load('800 80px "Barlow Condensed"').catch(() => {}),
    document.fonts?.load('800 48px "Manrope"').catch(() => {})]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = options.story ? 1920 : 1350;
  drawPoster(canvas.getContext('2d'), options, pitch, mark);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Canvas unavailable')), 'image/png'));
}
