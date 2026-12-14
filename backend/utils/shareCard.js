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
  const description = escape([card.community, card.subtitle, card.detail].filter(Boolean).join(" · "));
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
  const gradient = ctx.createRadialGradient(920, 180, 0, 920, 180, 920);
  gradient.addColorStop(0, "#20543b");
  gradient.addColorStop(.6, "#0d251e");
  gradient.addColorStop(1, "#08100e");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.save();
  ctx.translate(960, 250);
  ctx.rotate(-.35);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#bcffd822";
  for (let i = -6; i <= 6; i += 2) {
    ctx.fillStyle = "#e0ffc806";
    ctx.fillRect(i * 96, -500, 96, 1000);
  }
  ctx.beginPath();
  ctx.moveTo(0, -600);
  ctx.lineTo(0, 600);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 142, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = "#caffd43d";
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
  ctx.drawImage(await mark, 52, 34, 65, 65);
  text("Footscape", 134, 81, 41, 265);
  text(card.community?.toUpperCase(), 1140, 76, 28, 710, silver, "right");
  text(card.badge.toUpperCase(), 60, 183, 64, 1070, lime, "left", true);
  if (card.score) {
    text(card.title, 60, 247, 49, 1080);
    text("TEAM A", 60, 345, 58, 230, kits[0], "left", true);
    text("TEAM B", 1140, 345, 58, 230, kits[1], "right", true);
    const result = card.score.a + " – " + card.score.b;
    ctx.font = '800 146px "Barlow Condensed"';
    const scale = Math.min(1, 565 / ctx.measureText(result).width);
    text(result, 600, 377 - 50 * (1 - scale), 146 * scale, 570, white, "center", true);
    card.scorers?.forEach((team, i) => {
      const lines = team.map(p => p.name + '  ×' + p.count);
      const shown = lines.length > 3 ? [...lines.slice(0, 2), '+' + (lines.length - 2) + ' more'] : lines;
      shown.forEach((label, n) => text(label, i ? 1140 : 60, 396 + n * 38, 28, 488, white, i ? "right" : "left"));
    });
  } else {
    const words = card.title.toUpperCase().split(/\s+/);
    ctx.font = '800 100px "Barlow Condensed"';
    let first = words.shift();
    while (words.length && ctx.measureText(first + " " + words[0]).width <= 1070) first += " " + words.shift();
    text(first, 57, words.length ? 309 : 359, 100, 1080, white, "left", true);
    if (words.length) text(words.join(" "), 57, 411, 100, 1080, white, "left", true);
  }
  ctx.fillStyle = lime;
  ctx.fillRect(60, 507, 1080, 4);
  text(card.subtitle, 60, 578, 32, 540);
  text(card.detail, 1140, 578, 29, 514, silver, "right");
  return canvas.encode("jpeg", 84);
}

module.exports = { shareHtml, shareImage };
