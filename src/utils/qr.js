// Zero-dependency ISO/IEC 18004 QR Code Model 2 encoder (Byte mode, UTF-8, versions 1-10).

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = value;
    GF_LOG[value] = i;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecLength) {
  const gen = rsGenerator(ecLength);
  const rem = new Uint8Array(ecLength);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLength - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLength; j += 1) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function bchRemainder(value, poly, degree) {
  let rem = value << degree;
  for (let i = 31; i >= degree; i -= 1) {
    if (rem & (1 << i)) rem ^= poly << (i - degree);
  }
  return rem;
}

// [ecCodewordsPerBlock, group1Blocks, group1DataBytes, group2Blocks, group2DataBytes]
const EC_TABLES = {
  L: [
    null,
    [7, 1, 19, 0, 0],
    [10, 1, 34, 0, 0],
    [15, 1, 55, 0, 0],
    [20, 1, 80, 0, 0],
    [26, 1, 108, 0, 0],
    [18, 2, 68, 0, 0],
    [20, 2, 78, 0, 0],
    [24, 2, 97, 0, 0],
    [30, 2, 116, 0, 0],
    [18, 2, 68, 2, 69],
  ],
  M: [
    null,
    [10, 1, 16, 0, 0],
    [16, 1, 28, 0, 0],
    [26, 1, 44, 0, 0],
    [18, 2, 32, 0, 0],
    [24, 2, 43, 0, 0],
    [16, 4, 27, 0, 0],
    [18, 4, 31, 0, 0],
    [22, 2, 38, 2, 39],
    [22, 3, 36, 2, 37],
    [26, 4, 43, 1, 44],
  ],
  Q: [
    null,
    [13, 1, 13, 0, 0],
    [22, 1, 22, 0, 0],
    [18, 2, 17, 0, 0],
    [26, 2, 24, 0, 0],
    [18, 2, 15, 2, 16],
    [24, 4, 19, 0, 0],
    [18, 2, 14, 4, 15],
    [22, 4, 18, 2, 19],
    [20, 4, 16, 4, 17],
    [24, 6, 19, 2, 20],
  ],
  H: [
    null,
    [17, 1, 9, 0, 0],
    [28, 1, 16, 0, 0],
    [22, 2, 13, 0, 0],
    [16, 4, 9, 0, 0],
    [22, 2, 11, 2, 12],
    [28, 4, 15, 0, 0],
    [26, 4, 13, 1, 14],
    [26, 4, 14, 2, 15],
    [24, 4, 12, 4, 13],
    [28, 6, 15, 2, 16],
  ],
};

const EC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

const ALIGNMENT_CENTERS = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

const MASK_FNS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function dataCapacityBytes(spec) {
  return spec[1] * spec[2] + spec[3] * spec[4];
}

function chooseVersion(byteLength, ecLevel) {
  const table = EC_TABLES[ecLevel];
  if (!table) throw new Error(`Unsupported error correction level: ${ecLevel}`);
  for (let version = 1; version <= 10; version += 1) {
    const countBits = version >= 10 ? 16 : 8;
    const neededBits = 4 + countBits + byteLength * 8;
    if (neededBits <= dataCapacityBytes(table[version]) * 8) return version;
  }
  throw new Error('QR payload is too long for versions 1-10.');
}

function encodeDataCodewords(bytes, version, spec) {
  const totalBytes = dataCapacityBytes(spec);
  const totalBits = totalBytes * 8;
  const bits = [];
  const pushBits = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };

  // Byte mode indicator (0100)
  pushBits(0b0100, 4);
  pushBits(bytes.length, version >= 10 ? 16 : 8);
  for (const byte of bytes) pushBits(byte, 8);

  // Terminator (up to 4 zero bits)
  const terminator = Math.min(4, totalBits - bits.length);
  pushBits(0, terminator);

  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(totalBytes);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) val = (val << 1) | bits[i + b];
    codewords[byteIdx] = val;
    byteIdx += 1;
  }
  const padBytes = [0xec, 0x11];
  for (let p = 0; byteIdx < totalBytes; p += 1) {
    codewords[byteIdx] = padBytes[p % 2];
    byteIdx += 1;
  }
  return codewords;
}

function interleaveCodewords(dataCodewords, spec) {
  const [ecLen, g1Blocks, g1Data, g2Blocks, g2Data] = spec;
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;

  for (let i = 0; i < g1Blocks; i += 1) {
    const block = dataCodewords.slice(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, ecLen));
  }
  for (let i = 0; i < g2Blocks; i += 1) {
    const block = dataCodewords.slice(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, ecLen));
  }

  const maxData = Math.max(g1Data, g2Data);
  const out = [];
  for (let i = 0; i < maxData; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) out.push(block[i]);
    }
  }
  for (let i = 0; i < ecLen; i += 1) {
    for (const block of ecBlocks) out.push(block[i]);
  }
  return out;
}

function createMatrix(version) {
  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));

  const setFixed = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = Boolean(dark);
    reserved[r][c] = true;
  };

  // Finder patterns + 1-module white separators
  const drawFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFixed(top + dr, left + dc, inside && (border || core));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns (before timing patterns so timing rows/cols never skip edge centers on v7+)
  const centers = ALIGNMENT_CENTERS[version];
  for (const cr of centers) {
    for (const cc of centers) {
      if (reserved[cr][cc]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFixed(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    if (!reserved[6][i]) setFixed(6, i, dark);
    if (!reserved[i][6]) setFixed(i, 6, dark);
  }

  // Reserve format info areas (filled after mask selection)
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][size - 1 - i] = true;
    if (i < 7) reserved[size - 1 - i][8] = true;
  }

  // Always-dark module
  setFixed(size - 8, 8, true);

  // Version info (v7+)
  if (version >= 7) {
    const bits = (version << 12) | bchRemainder(version, 0x1f25, 12);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((bits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFixed(a, b, dark);
      setFixed(b, a, dark);
    }
  }

  return { size, modules, reserved };
}

function placeData(modules, reserved, codewords) {
  const size = modules.length;
  const totalBits = codewords.length * 8;
  let bitIdx = 0;
  let upward = true;

  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = col - dx;
        if (reserved[row][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx += 1;
        }
        modules[row][c] = dark;
      }
    }
    upward = !upward;
  }
}

function applyFormatInfo(modules, ecLevel, mask) {
  const size = modules.length;
  const data = (EC_FORMAT_BITS[ecLevel] << 3) | mask;
  const bits = ((data << 10) | bchRemainder(data, 0x537, 10)) ^ 0x5412;

  const getBit = (i) => ((bits >>> i) & 1) === 1;

  // Primary copy around top-left finder
  for (let i = 0; i <= 5; i += 1) modules[8][i] = getBit(14 - i);
  modules[8][7] = getBit(8);
  modules[8][8] = getBit(7);
  modules[7][8] = getBit(6);
  for (let i = 0; i <= 5; i += 1) modules[5 - i][8] = getBit(5 - i);

  // Secondary copy along bottom-left and top-right finders
  for (let i = 0; i <= 6; i += 1) modules[size - 1 - i][8] = getBit(14 - i);
  for (let i = 0; i <= 7; i += 1) modules[8][size - 8 + i] = getBit(7 - i);
}

function applyMask(baseModules, reserved, mask) {
  const size = baseModules.length;
  const fn = MASK_FNS[mask];
  return baseModules.map((row, r) => row.map((dark, c) => (reserved[r][c] ? dark : fn(r, c) ? !dark : dark)));
}

function penaltyScore(modules) {
  const size = modules.length;
  let score = 0;

  // Rule 1: runs of 5+ same-color modules in rows and columns
  const countRuns = (getter) => {
    for (let i = 0; i < size; i += 1) {
      let runColor = getter(i, 0);
      let runLen = 1;
      for (let j = 1; j < size; j += 1) {
        const color = getter(i, j);
        if (color === runColor) {
          runLen += 1;
        } else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runColor = color;
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }
  };
  countRuns((r, c) => modules[r][c]);
  countRuns((c, r) => modules[r][c]);

  // Rule 2: 2x2 blocks of the same color
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = modules[r][c];
      if (modules[r][c + 1] === v && modules[r + 1][c] === v && modules[r + 1][c + 1] === v) {
        score += 3;
      }
    }
  }

  // Rule 3: finder-like patterns 1:1:3:1:1 with 4 light modules on either side
  const matchPattern = (getter, line) => {
    const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (let start = 0; start <= size - 11; start += 1) {
      let m1 = true;
      let m2 = true;
      for (let k = 0; k < 11; k += 1) {
        const bit = getter(line, start + k) ? 1 : 0;
        if (bit !== p1[k]) m1 = false;
        if (bit !== p2[k]) m2 = false;
        if (!m1 && !m2) break;
      }
      if (m1 || m2) score += 40;
    }
  };
  for (let i = 0; i < size; i += 1) {
    matchPattern((r, c) => modules[r][c], i);
    matchPattern((c, r) => modules[r][c], i);
  }

  // Rule 4: proportion of dark modules
  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) darkCount += 1;
    }
  }
  const percent = (darkCount * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;

  return score;
}

export function encodeQR(text, ecLevel = 'H') {
  if (typeof text !== 'string' || !text.length) {
    throw new Error('QR payload must be a non-empty string.');
  }
  const bytes = new TextEncoder().encode(text);
  const version = chooseVersion(bytes.length, ecLevel);
  const spec = EC_TABLES[ecLevel][version];
  const dataCodewords = encodeDataCodewords(bytes, version, spec);
  const interleaved = interleaveCodewords(dataCodewords, spec);
  const { size, modules: base, reserved } = createMatrix(version);
  placeData(base, reserved, interleaved);

  let bestMask = 0;
  let bestScore = Infinity;
  let bestModules = null;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = applyMask(base, reserved, mask);
    applyFormatInfo(candidate, ecLevel, mask);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  return { size, version, ecLevel, mask: bestMask, modules: bestModules };
}

export function isFinderModule(row, col, size) {
  return (row < 7 && col < 7) || (row < 7 && col >= size - 7) || (row >= size - 7 && col < 7);
}

export function communityInviteUrl(communityId, inviteCode, origin = typeof window !== 'undefined' ? window.location.origin : '') {
  return `${origin}/join/${communityId}/${encodeURIComponent(inviteCode)}`;
}
