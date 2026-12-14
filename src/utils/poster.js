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

export function drawPoster(ctx, { match, community, score, story, teams }, pitch, mark) {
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
    const half = (end - start) / 2;
    label(confirmed ? 'LINEUPS CONFIRMED' : 'OPEN LINEUP', 72, top + 79, 46, 760, lime, 'left', true);
    if (score) label(score.a + ' – ' + score.b, 1008, top + 79, 44, 180, white, 'right');
    label(match.title, 72, top + 126, 32, 936);
    teams.forEach(({ side, rows, bench, formation }, index) => {
      const y = start + index * half;
      const kit = index ? '#ffab91' : '#8dd7ff';
      const subs = bench.filter(s => s.player);
      const field = half - 69 - Math.ceil(subs.length / 4) * 28;
      label('TEAM ' + side, 72, y + 30, 30, 410, kit);
      label(formation, 1008, y + 30, 28, 340, white, 'right');
      const base = y + 46;
      ctx.fillStyle = '#103b2eee';
      ctx.fillRect(72, base, 936, field);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#daffe24d';
      ctx.strokeRect(80, base + 8, 920, field - 16);
      ctx.strokeRect(364, base + 8, 352, field * .17);
      ctx.strokeRect(364, base + field * .83 - 8, 352, field * .17);
      ctx.beginPath();
      ctx.moveTo(80, base + field / 2);
      ctx.lineTo(1000, base + field / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(540, base + field / 2, field * .15, 0, Math.PI * 2);
      ctx.stroke();
      const height = field / rows.length;
      rows.forEach((row, line) => row.forEach(({ role, player, held }, i) => {
        const x = 72 + 936 * (i + .5) / row.length;
        const cy = base + height * ((index ? line : rows.length - line - 1) + .5);
        const width = Math.min(380, 936 / row.length - 16);
        if (height > 80) {
          ctx.fillStyle = player ? kit : '#204c40';
          ctx.beginPath();
          ctx.arc(x, cy - 19, 19, 0, Math.PI * 2);
          ctx.fill();
          label(player?.initials || role, x, cy - 13, 15, 34, player ? ink : white, 'center');
        }
        const baseline = cy + (height > 80 ? 24 : 0);
        label(player ? (player.captain ? '(C) ' : '') + player.name : role + (held ? ' · Held' : ' · —'),
          x, baseline, height > 80 ? 25 : 18, width, player ? white : kit, 'center');
        if (player?.nickname) label(player.nickname, x, baseline + (height > 80 ? 21 : 17), height > 80 ? 19 : 15, width, kit, 'center');
      }));
      subs.forEach(({ player }, i) => label('SUB · ' + player.name + (player.nickname ? ' / ' + player.nickname : ''),
        74 + i % 4 * 234, base + field + 21 + Math.floor(i / 4) * 28, 16, 226, kit));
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
    label('TEAM A', 74, center + 20, 42, 175);
    label(score.a + ' – ' + score.b, 540, center + 52, 150, 534, white, 'center');
    label('TEAM B', 1006, center + 20, 42, 175, white, 'right');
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
