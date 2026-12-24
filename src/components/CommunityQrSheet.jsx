import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Link2, Share2 } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { communityInviteUrl, encodeQR, isFinderModule } from '../utils/qr';
import './CommunityQrSheet.css';

const QUIET_ZONE = 4;
const INK = '#0a0d0c';
const LIME = '#b2fa39';

function loadBrandMark() {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = '/brand/mark.webp';
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawQrOnCanvas(ctx, qr, x, y, boxSize, mark) {
  const { size, modules } = qr;
  const total = size + QUIET_ZONE * 2;
  const cell = boxSize / total;
  const ox = x + QUIET_ZONE * cell;
  const oy = y + QUIET_ZONE * cell;

  // White card with quiet zone
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, x, y, boxSize, boxSize, Math.round(boxSize * 0.055));

  // Center badge region (safe under error correction level H)
  const badgeModules = size >= 33 ? 7 : size >= 29 ? 5 : 0;
  const badgeStart = badgeModules ? Math.floor((size - badgeModules) / 2) : -1;
  const badgeEnd = badgeModules ? badgeStart + badgeModules - 1 : -1;

  // Data modules
  ctx.fillStyle = INK;
  const gap = cell * 0.02;
  const modSize = cell - gap * 2;
  const modRadius = cell * 0.18;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!modules[r][c] || isFinderModule(r, c, size)) continue;
      if (r >= badgeStart && r <= badgeEnd && c >= badgeStart && c <= badgeEnd) continue;
      drawRoundedRect(ctx, ox + c * cell + gap, oy + r * cell + gap, modSize, modSize, modRadius);
    }
  }

  // Stylized finder eyes (preserving exact 1:1:3:1:1 ISO ratios)
  const eyes = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ];
  for (const [er, ec] of eyes) {
    const ex = ox + ec * cell;
    const ey = oy + er * cell;
    ctx.fillStyle = INK;
    drawRoundedRect(ctx, ex, ey, 7 * cell, 7 * cell, cell * 1.35);
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, ex + cell, ey + cell, 5 * cell, 5 * cell, cell * 0.85);
    ctx.fillStyle = INK;
    drawRoundedRect(ctx, ex + 2 * cell, ey + 2 * cell, 3 * cell, 3 * cell, cell * 0.55);
  }

  // Compact center Footscape emblem
  if (badgeModules > 0) {
    const bx = ox + badgeStart * cell;
    const by = oy + badgeStart * cell;
    const bSize = badgeModules * cell;
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, bx, by, bSize, bSize, bSize * 0.24);
    ctx.fillStyle = INK;
    const pad = bSize * 0.1;
    drawRoundedRect(ctx, bx + pad, by + pad, bSize - pad * 2, bSize - pad * 2, (bSize - pad * 2) * 0.24);
    if (mark) {
      const iconPad = bSize * 0.2;
      ctx.drawImage(mark, bx + iconPad, by + iconPad, bSize - iconPad * 2, bSize - iconPad * 2);
    } else {
      ctx.fillStyle = LIME;
      ctx.beginPath();
      ctx.arc(bx + bSize / 2, by + bSize / 2, bSize * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

async function renderInvitePng({ qr, communityName, inviteCode, memberCount }) {
  const width = 900;
  const height = 1160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const mark = await loadBrandMark();

  // Deep pitch backdrop matching Footscape dark theme
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width / 2, 120, 40, width / 2, 220, 620);
  glow.addColorStop(0, 'rgba(178, 250, 57, 0.22)');
  glow.addColorStop(1, 'rgba(178, 250, 57, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle rounded inner frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(40, 40, width - 80, height - 80, 44);
  ctx.stroke();

  // Brand lockup
  ctx.textAlign = 'center';
  ctx.fillStyle = LIME;
  ctx.font = '800 22px "Manrope", system-ui, sans-serif';
  ctx.fillText('FOOTSCAPE  ·  COMMUNITY INVITE', width / 2, 124);

  // Community name (wrap up to 2 lines cleanly)
  ctx.fillStyle = '#fafbf9';
  ctx.font = '800 54px "Manrope", system-ui, sans-serif';
  const words = communityName.trim().split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width - 160) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  const displayLines = lines.slice(0, 2);
  let y = displayLines.length === 1 ? 210 : 196;
  for (const text of displayLines) {
    ctx.fillText(text, width / 2, y, width - 150);
    y += 62;
  }

  // Member count subtitle
  ctx.fillStyle = '#b5bbb5';
  ctx.font = '600 24px "Manrope", system-ui, sans-serif';
  const memberLabel = `${memberCount} ${memberCount === 1 ? 'member' : 'members'}`;
  ctx.fillText(memberLabel, width / 2, y + 4);

  // QR code block
  const qrSize = 560;
  const qrX = (width - qrSize) / 2;
  const qrY = y + 52;
  drawQrOnCanvas(ctx, qr, qrX, qrY, qrSize, mark);

  // Invite code pill
  const pillY = qrY + qrSize + 44;
  const pillW = 300;
  const pillH = 74;
  ctx.fillStyle = '#1b201d';
  drawRoundedRect(ctx, (width - pillW) / 2, pillY, pillW, pillH, pillH / 2);
  ctx.strokeStyle = '#373f39';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect((width - pillW) / 2, pillY, pillW, pillH, pillH / 2);
  ctx.stroke();

  ctx.fillStyle = '#fafbf9';
  ctx.font = '700 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(inviteCode, width / 2, pillY + 48);

  // Footer instruction
  ctx.fillStyle = '#99a19b';
  ctx.font = '600 22px "Manrope", system-ui, sans-serif';
  ctx.fillText('Scan with your camera to join the squad', width / 2, pillY + 124);

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate QR image.'));
    }, 'image/png');
  });
}

function QrMatrixSvg({ qr, communityName }) {
  const { size, modules } = qr;
  const total = size + QUIET_ZONE * 2;
  const q = QUIET_ZONE;

  const badgeModules = size >= 33 ? 7 : size >= 29 ? 5 : 0;
  const badgeStart = badgeModules ? Math.floor((size - badgeModules) / 2) : -1;
  const badgeEnd = badgeModules ? badgeStart + badgeModules - 1 : -1;
  const badgeX = q + badgeStart;
  const badgeY = q + badgeStart;
  const badgeInner = badgeModules * 0.8;
  const badgePad = (badgeModules - badgeInner) / 2;
  const iconSize = badgeModules * 0.6;
  const iconPad = (badgeModules - iconSize) / 2;

  const eyes = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ];

  const cells = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!modules[r][c] || isFinderModule(r, c, size)) continue;
      if (r >= badgeStart && r <= badgeEnd && c >= badgeStart && c <= badgeEnd) continue;
      cells.push(
        <rect
          key={`${r}-${c}`}
          x={q + c + 0.02}
          y={q + r + 0.02}
          width={0.96}
          height={0.96}
          rx={0.18}
          fill={INK}
        />
      );
    }
  }

  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      role="img"
      aria-label={`QR code to join ${communityName}`}
      shapeRendering="geometricPrecision"
    >
      <rect x="0" y="0" width={total} height={total} fill="#ffffff" />
      {cells}
      {eyes.map(([er, ec]) => (
        <g key={`${er}-${ec}`} transform={`translate(${q + ec}, ${q + er})`}>
          <rect x="0" y="0" width="7" height="7" rx="1.35" fill={INK} />
          <rect x="1" y="1" width="5" height="5" rx="0.85" fill="#ffffff" />
          <rect x="2" y="2" width="3" height="3" rx="0.55" fill={INK} />
        </g>
      ))}
      {badgeModules > 0 && (
        <g>
          <rect x={badgeX} y={badgeY} width={badgeModules} height={badgeModules} rx={badgeModules * 0.24} fill="#ffffff" />
          <rect
            x={badgeX + badgePad}
            y={badgeY + badgePad}
            width={badgeInner}
            height={badgeInner}
            rx={badgeInner * 0.24}
            fill={INK}
          />
          <image
            href="/brand/mark.webp"
            x={badgeX + iconPad}
            y={badgeY + iconPad}
            width={iconSize}
            height={iconSize}
            preserveAspectRatio="xMidYMid meet"
          />
        </g>
      )}
    </svg>
  );
}

export function CommunityQrSheet({ community, memberCount, onClose }) {
  const copyableCode = community.inviteCode.replace('-', '');
  const inviteUrl = useMemo(
    () => communityInviteUrl(community.id, community.inviteCode),
    [community.id, community.inviteCode]
  );
  const qr = useMemo(() => encodeQR(inviteUrl, 'H'), [inviteUrl]);

  const [status, setStatus] = useState({ text: '', error: false });
  const [copiedCode, setCopiedCode] = useState(false);
  const [pngFile, setPngFile] = useState(null);
  const [pngUrl, setPngUrl] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    const slug = community.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'community';
    renderInvitePng({
      qr,
      communityName: community.name,
      inviteCode: copyableCode,
      memberCount,
    }).then(blob => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      const file = new File([blob], `footscape-invite-${slug}.png`, { type: 'image/png' });
      setPngUrl(objectUrl);
      setPngFile(file);
    }).catch(() => {
      if (active) setStatus({ text: 'Could not prepare the downloadable QR card.', error: true });
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [qr, community.name, copyableCode, memberCount]);

  useEffect(() => {
    if (!copiedCode) return;
    const timer = setTimeout(() => setCopiedCode(false), 2000);
    return () => clearTimeout(timer);
  }, [copiedCode]);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(copyableCode);
      setCopiedCode(true);
      setStatus({ text: 'Invite code copied.', error: false });
    } catch {
      setStatus({ text: 'Select the code above to copy it.', error: true });
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setStatus({ text: 'Invite link copied.', error: false });
    } catch {
      setStatus({ text: 'Unable to copy link. Share the code instead.', error: true });
    }
  };

  const shareImage = async () => {
    if (!pngFile) return;
    try {
      await navigator.share({
        title: `Join ${community.name} on Footscape`,
        text: `Scan this QR code to join ${community.name} on Footscape (code: ${copyableCode}).`,
        files: [pngFile],
      });
    } catch (error) {
      if (error.name !== 'AbortError') {
        setStatus({ text: 'Image sharing is unavailable. Save the PNG instead.', error: true });
      }
    }
  };

  const canShareImage = Boolean(pngFile && navigator.share && navigator.canShare?.({ files: [pngFile] }));

  return (
    <BottomSheet title="Community invite QR" onClose={onClose}>
      <div className="qr-sheet">
        <div className="qr-invite-card">
          <span className="qr-card-brand">
            <img src="/brand/mark.webp" alt="" aria-hidden="true" />
            Footscape Invite
          </span>
          <div className="qr-card-title">
            <h3>{community.name}</h3>
            <span>{memberCount} {memberCount === 1 ? 'member' : 'members'}</span>
          </div>
          <div className="qr-frame">
            <QrMatrixSvg qr={qr} communityName={community.name} />
          </div>
          <div className="qr-code-pill">
            <code>{copyableCode}</code>
            <button type="button" onClick={copyCode} aria-label="Copy invite code">
              {copiedCode ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copiedCode ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="qr-hint">Scan with any phone camera to join {community.name} directly.</p>
        </div>

        <div className="qr-sheet-actions">
          {pngUrl ? (
            <a
              className={`btn btn-primary${canShareImage ? '' : ' qr-action-wide'}`}
              href={pngUrl}
              download={pngFile.name}
              onClick={() => setStatus({ text: 'QR invite card saved.', error: false })}
            >
              <Download size={16} aria-hidden="true" /> Save PNG
            </a>
          ) : (
            <button type="button" className="btn btn-primary qr-action-wide" disabled>
              <Download size={16} aria-hidden="true" /> Preparing PNG…
            </button>
          )}
          {canShareImage && (
            <button type="button" className="btn btn-secondary" onClick={shareImage}>
              <Share2 size={16} aria-hidden="true" /> Share QR
            </button>
          )}
          <button type="button" className="btn btn-secondary qr-action-wide" onClick={copyLink}>
            <Link2 size={16} aria-hidden="true" /> Copy join link
          </button>
        </div>

        <p className={`qr-sheet-status${status.error ? ' is-error' : ''}`} role="status">
          {status.text}
        </p>
      </div>
    </BottomSheet>
  );
}
