// Run with node backend/scripts/brand.cjs after changing the vector app icon.
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const brand = resolve(__dirname, '../../public/brand');
const source = readFileSync(resolve(brand, '../favicon.svg'), 'utf8');

async function render(file, size, { square = false, maskable = false } = {}) {
  let svg = source.replace('width="512" height="512"', 'width="' + size + '" height="' + size + '"');
  if (square || maskable) svg = svg.replace('rx="114"', '');
  if (maskable) svg = svg.replace('id="crest"', 'transform="translate(56 56) scale(.78125)"');
  const canvas = createCanvas(size, size);
  canvas.getContext('2d').drawImage(await loadImage(Buffer.from(svg)), 0, 0, size, size);
  const data = file.endsWith('.webp') ? canvas.toBuffer('image/webp', 98) : canvas.toBuffer('image/png');
  writeFileSync(resolve(brand, file), data);
  if (file === 'mark.webp') writeFileSync(resolve(__dirname, '../assets/mark.webp'), data);
}

Promise.all([
  preview(),
  render('mark.webp', 256),
  render('icon-192.png', 192),
  render('icon-512.png', 512),
  render('icon-maskable-512.png', 512, { maskable: true }),
  render('apple-touch-icon.png', 180, { square: true }),
  render('footscape-icon.png', 1024),
]).catch(error => {
  console.error(error);
  process.exitCode = 1;
});

// The landing page and README use the same lockup as the app.
async function preview() {
  const { GlobalFonts } = require('@napi-rs/canvas');
  for (const weight of [500, 800]) {
    GlobalFonts.registerFromPath(require.resolve(`@fontsource/manrope/files/manrope-latin-${weight}-normal.woff`), 'Manrope');
  }
  const canvas = createCanvas(1200, 630);
  const ctx = canvas.getContext('2d');
  const light = ctx.createRadialGradient(915, 270, 20, 915, 270, 590);
  light.addColorStop(0, '#52760f');
  light.addColorStop(.55, '#24330e');
  light.addColorStop(1, '#0a0d0c');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.drawImage(await loadImage(Buffer.from(source)), 59, 52, 56, 56);
  ctx.fillStyle = '#fafbf9';
  ctx.font = '800 35px Manrope';
  ctx.letterSpacing = '-1.5px';
  ctx.fillText('Footscape', 126, 93);
  ctx.font = '800 84px Manrope';
  ctx.letterSpacing = '-4px';
  ctx.fillText('Your football,', 62, 286);
  ctx.save();
  ctx.transform(1, 0, -.14, 1, 48, 0);
  ctx.fillStyle = '#b2fa39';
  ctx.fillText('organised.', 66, 380);
  ctx.restore();
  ctx.fillStyle = '#d4d9d2';
  ctx.font = '500 24px Manrope';
  ctx.letterSpacing = '-.5px';
  ctx.fillText('Find a game. Plan a match. Track your season.', 68, 475);
  ctx.fillStyle = '#b2fa39';
  ctx.font = '800 15px Manrope';
  ctx.letterSpacing = '2px';
  ctx.fillText('THE FOOTBALL PLATFORM', 120, 548);
  for (let i = 0; i < 3; i++) {
    ctx.setTransform(1, 0, -.45, 1, 68 + 13 * i, 532);
    ctx.fillRect(0, 0, 6, 16);
  }
  ctx.resetTransform();
  ctx.strokeStyle = '#caf97c80';
  ctx.setLineDash([10, 10]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(901, 284, 322, 146, -.48, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.drawImage(await loadImage(resolve(brand, 'matchball.webp')), 674, 80, 470, 470);
  writeFileSync(resolve(brand, 'preview.jpg'), canvas.toBuffer('image/jpeg', 94));
}
