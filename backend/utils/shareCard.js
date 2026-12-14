const path = require("node:path");
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");

for (const font of ["barlow-condensed", "manrope"]) {
  GlobalFonts.registerFromPath(require.resolve(`@fontsource/${font}/files/${font}-latin-800-normal.woff`),
    font === "manrope" ? "Manrope" : "Barlow Condensed");
}
const mark = loadImage(path.resolve(__dirname, "../assets/mark.webp"));

function shareHtml(card, url, origin) {
  const escape = value => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const result = card.score && `Team A ${card.score.a} – ${card.score.b} Team B`;
  const title = escape([card.title, result || card.badge].filter(Boolean).join(" · "));
  const description = escape([card.community, card.winner && "POTM · " + card.winner, card.subtitle, card.detail].filter(Boolean).join(" · "));
  const image = escape(url + "/card.jpg");
  // The target is assembled from validated path components, never a user-supplied redirect.
  const target = origin + card.path;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${title} | Footscape</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${description}">
<meta property="og:site_name" content="Footscape">
<meta property="og:type" content="website">
<meta property="og:url" content="${escape(url)}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${image}">
<meta property="og:image:secure_url" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${title}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<style>body{background:#0a0d0c;color:white;font:18px system-ui;margin:8vh auto;max-width:640px;padding:16px}img{width:100%;border-radius:18px}a{color:#b2fa39}</style>
</head><body><script>location.replace(${JSON.stringify(target)})</script>
<a href="${escape(target)}"><img src="${image}" alt="${title}">Open in Footscape</a></body></html>`;
}

async function shareImage(card) {
  const canvas = createCanvas(1200, 630);
  const ctx = canvas.getContext("2d");
  const lime = "#b2fa39", white = "#f8fff9", silver = "#c3d3ca";
  const kits = ["#86d9fb", "#ff9978"];
  function text(value, x, y, size, width, color = white, align = "left", display = false) {
    ctx.font = '800 ' + size + 'px "' + (display ? "Barlow Condensed" : "Manrope") + '"';
    let line = String(value || "").replace(/\s+/g, " ").trim();
    if (ctx.measureText(line).width > width) {
      const chars = Array.from(line);
      while (chars.length && ctx.measureText(chars.join("") + "…").width > width) chars.pop();
      line = chars.join("") + "…";
    }
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(line, x, y, width);
  }
  const gradient = ctx.createRadialGradient(600, 240, 0, 600, 240, 720);
  gradient.addColorStop(0, "#20543b");
  gradient.addColorStop(.6, "#0d251e");
  gradient.addColorStop(1, "#08100e");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, 630);
  // Chat clients sometimes take a square crop from the middle of a wide card.
  // Keep the title, kickoff and score inside that square.
  for (let x = 0; x < 1200; x += 200) {
    ctx.fillStyle = "#e0ffc806";
    ctx.fillRect(x + 50, 0, 100, 630);
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#bcffd822";
  for (const side of [0, 1]) {
    ctx.save();
    if (side) { ctx.translate(1200, 0); ctx.scale(-1, 1); }
    ctx.strokeRect(-2, 124, 172, 382);
    ctx.strokeRect(-2, 228, 72, 174);
    ctx.beginPath();
    ctx.arc(114, 315, 101, -.98, .98);
    ctx.stroke();
    ctx.fillStyle = "#caffd43d";
    ctx.beginPath();
    ctx.arc(114, 315, 6, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
  }
  ctx.drawImage(await mark, 480, 29, 55, 55);
  text("Footscape", 545, 71, 34, 196);
  text(card.badge.toUpperCase(), 600, 153, 56, 562, lime, "center", true);
  if (card.score) {
    text(card.title, 600, 211, 38, 570, white, "center");
    const result = card.score.a + " – " + card.score.b;
    ctx.font = '800 149px "Barlow Condensed"';
    const scale = Math.min(1, 292 / ctx.measureText(result).width);
    text(result, 600, 347 - 50 * (1 - scale), 149 * scale, 300, white, "center", true);
    for (const i of [0, 1]) {
      const x = i ? 820 : 380;
      text(i ? "TEAM B" : "TEAM A", x, 311, 47, 135, kits[i], "center", true);
      const lines = (card.scorers?.[i] || []).map(p => p.name + "  ×" + p.count);
      const shown = lines.length > 3 ? [...lines.slice(0, 2), "+" + (lines.length - 2) + " more"] : lines;
      shown.forEach((label, n) => text(label, i ? 885 : 315, 397 + n * 35, 26, 276, white, i ? "right" : "left"));
    }
  } else {
    const words = card.title.toUpperCase().split(/\s+/);
    ctx.font = '800 88px "Barlow Condensed"';
    let first = words.shift();
    while (words.length && ctx.measureText(first + " " + words[0]).width <= 568) first += " " + words.shift();
    text(first, 600, words.length ? 275 : 318, 88, 570, white, "center", true);
    if (words.length) text(words.join(" "), 600, 364, 88, 570, white, "center", true);
  }
  if (card.winner) text("POTM  /  " + card.winner, 600, 550, 34, 570, "#ffe18a", "center", true);
  if (card.community) text(card.community, 600, card.winner ? 593 : card.score ? 565 : 448, 29, 560, silver, "center");
  ctx.fillStyle = lime;
  ctx.fillRect(315, 495, 570, 4);
  if (!card.score) {
    text(card.subtitle, 600, card.detail ? 548 : 568, 34, 576, white, "center");
    text(card.detail, 600, 592, 28, 576, silver, "center");
  } else if (!card.community) text(card.subtitle, 600, 568, 32, 576, silver, "center");
  return canvas.encode("jpeg", 84);
}

module.exports = { shareHtml, shareImage };
