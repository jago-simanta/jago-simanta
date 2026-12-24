// Jago Simanta — minimal QR encoder written for this project (no external API,
// no dependency). Byte mode, error-correction level M, versions 1–10 auto.
// Returns a 0/1 module matrix (1 = dark), without quiet zone.
const EC_M = {
  // version: [ecCodewordsPerBlock, [[blockCount, dataCodewordsPerBlock], ...], alignmentCenters, remainderBits]
  1: [10, [[1, 16]], [], 0],
  2: [16, [[1, 28]], [6, 18], 7],
  3: [26, [[1, 44]], [6, 22], 7],
  4: [18, [[2, 32]], [6, 26], 7],
  5: [24, [[2, 43]], [6, 30], 7],
  6: [16, [[4, 27]], [6, 34], 7],
  7: [18, [[4, 31]], [6, 22, 38], 0],
  8: [22, [[2, 38], [2, 39]], [6, 24, 42], 0],
  9: [22, [[3, 36], [2, 37]], [6, 26, 46], 0],
  10: [26, [[4, 43], [1, 44]], [6, 28, 50], 0],
};
export const QR_MAX_BYTES = 213; // version 10-M byte capacity

// GF(256), primitive polynomial x^8+x^4+x^3+x^2+1 (0x11d), generator 2
const EXP = new Array(512), LOG = new Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}
const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function rsGenerator(degree) {
  // coefficients in descending degree order; g(x) = prod_{i=0}^{degree-1} (x - alpha^i)
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];                      // multiply by x
      next[j + 1] ^= gfMul(poly[j], EXP[i]);   // multiply by alpha^i
    }
    poly = next;
  }
  return poly;
}
function rsErrorCorrection(data, degree) {
  const gen = rsGenerator(degree);
  const work = [...data, ...new Array(degree).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const coef = work[i];
    if (!coef) continue;
    for (let j = 0; j <= degree; j++) work[i + j] ^= gfMul(gen[j], coef);
  }
  return work.slice(data.length);
}

function dataCodewords(bytes, version) {
  const [, groups] = EC_M[version];
  const capacity = groups.reduce((a, [n, d]) => a + n * d, 0);
  const bits = [];
  const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  push(0b0100, 4);                                // byte mode
  push(bytes.length, version >= 10 ? 16 : 8);     // character count
  for (const b of bytes) push(b, 8);
  const capBits = capacity * 8;
  push(0, Math.min(4, capBits - bits.length));    // terminator
  while (bits.length % 8) bits.push(0);
  const out = [];
  for (let i = 0; i < bits.length; i += 8)
    out.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; out.length < capacity; pad ^= 0xec ^ 0x11) out.push(pad);
  return out;
}

function interleave(data, version) {
  const [ecLen, groups] = EC_M[version];
  const blocks = []; let off = 0;
  for (const [count, len] of groups)
    for (let i = 0; i < count; i++) {
      const block = data.slice(off, off + len); off += len;
      blocks.push({ data: block, ec: rsErrorCorrection(block, ecLen) });
    }
  const out = [];
  const maxData = Math.max(...blocks.map((b) => b.data.length));
  for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.data.length) out.push(b.data[i]);
  for (let i = 0; i < ecLen; i++) for (const b of blocks) out.push(b.ec[i]);
  return out;
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function formatBits(mask) {
  const data = (0b00 << 3) | mask; // EC level M indicator = 00
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ (((rem >> 9) & 1) ? 0x537 : 0);
  return ((data << 10) | (rem & 0x3ff)) ^ 0x5412;
}
function versionBits(version) {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ (((rem >> 11) & 1) ? 0x1f25 : 0);
  return (version << 12) | (rem & 0xfff);
}

function buildMatrix(codewords, version, mask) {
  const size = version * 4 + 17;
  const m = Array.from({ length: size }, () => new Array(size).fill(null));
  const set = (r, c, v) => { if (r >= 0 && r < size && c >= 0 && c < size) m[r][c] = v; };
  // finder patterns + separators
  const finder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
      const dark = (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6))
        || (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6))
        || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
      set(r0 + dr, c0 + dc, dark ? 1 : 0);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  // timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (m[6][i] === null) m[6][i] = i % 2 === 0 ? 1 : 0;
    if (m[i][6] === null) m[i][6] = i % 2 === 0 ? 1 : 0;
  }
  // alignment patterns
  const centers = EC_M[version][2];
  for (const r of centers) for (const c of centers) {
    // skip only the three combinations overlapping finder patterns;
    // patterns centred on timing lines are still drawn
    const first = centers[0], last = centers[centers.length - 1];
    if ((r === first && c === first) || (r === first && c === last)
      || (r === last && c === first)) continue;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++)
      m[r + dr][c + dc] = (Math.max(Math.abs(dr), Math.abs(dc)) !== 1) ? 1 : 0;
  }
  // reserve format information areas (filled after masking) + dark module
  const reserve = (r, c) => { if (m[r][c] === null) m[r][c] = 0; };
  for (let i = 0; i < 9; i++) { reserve(8, i); reserve(i, 8); }
  for (let i = 0; i < 8; i++) { reserve(8, size - 1 - i); reserve(size - 1 - i, 8); }
  m[size - 8][8] = 1; // dark module
  // version information (versions >= 7)
  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (bits >> i) & 1;
      m[Math.floor(i / 3)][size - 11 + (i % 3)] = bit;
      m[size - 11 + (i % 3)][Math.floor(i / 3)] = bit;
    }
  }
  // data placement, two-column zigzag from bottom-right, skipping column 6
  const bits = [];
  for (const cw of codewords) for (let i = 7; i >= 0; i--) bits.push((cw >> i) & 1);
  for (let i = 0; i < EC_M[version][3]; i++) bits.push(0); // remainder bits
  let bi = 0, upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col = 5;
    for (let n = 0; n < size; n++) {
      const row = upward ? size - 1 - n : n;
      for (const c of [col, col - 1]) {
        if (m[row][c] !== null) continue;
        let bit = bi < bits.length ? bits[bi++] : 0;
        if (MASKS[mask](row, c)) bit ^= 1;
        m[row][c] = bit;
      }
    }
    upward = !upward;
  }
  // format information
  const fmt = formatBits(mask);
  const bitAt = (i) => (fmt >> i) & 1;
  const pos1 = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  pos1.forEach(([r, c], i) => { m[r][c] = bitAt(14 - i); });
  for (let i = 0; i < 8; i++) m[8][size - 1 - i] = bitAt(14 - i);
  for (let i = 8; i < 15; i++) m[size - 15 + i][8] = bitAt(14 - i);
  m[size - 8][8] = 1;
  return m;
}

function penalty(m) {
  const size = m.length;
  let score = 0;
  const lines = [...m, ...m[0].map((_, c) => m.map((row) => row[c]))];
  for (const line of lines) {
    // rule 1: runs of >=5 same colour
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++;
      else { if (run >= 5) score += 3 + (run - 5); run = 1; }
    }
    // rule 3: finder-like pattern with 4-module light area on either side
    const s = line.join('');
    for (const pat of ['00001011101', '10111010000']) {
      let idx = s.indexOf(pat);
      while (idx !== -1) { score += 40; idx = s.indexOf(pat, idx + 1); }
    }
  }
  // rule 2: 2x2 same-colour blocks
  for (let r = 0; r < size - 1; r++) for (let c = 0; c < size - 1; c++)
    if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
  // rule 4: proportion of dark modules
  const dark = m.flat().reduce((a, b) => a + b, 0);
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

export function qrMatrix(text) {
  const bytes = [...Buffer.from(String(text), 'utf8')];
  if (!bytes.length) throw new Error('empty');
  if (bytes.length > QR_MAX_BYTES) throw new Error('too_long');
  let version = 0;
  for (let v = 1; v <= 10; v++) {
    const capacity = EC_M[v][1].reduce((a, [n, d]) => a + n * d, 0);
    if (4 + (v >= 10 ? 16 : 8) + bytes.length * 8 <= capacity * 8) { version = v; break; }
  }
  if (!version) throw new Error('too_long');
  const codewords = interleave(dataCodewords(bytes, version), version);
  let best = null, bestScore = Infinity, bestMask = 0;
  for (let mask = 0; mask < 8; mask++) {
    const m = buildMatrix(codewords, version, mask);
    const s = penalty(m);
    if (s < bestScore) { bestScore = s; best = m; bestMask = mask; }
  }
  return { matrix: best, size: best.length, version, mask: bestMask, ec_level: 'M', mode: 'byte' };
}
