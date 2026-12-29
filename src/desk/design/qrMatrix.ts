/**
 * Sapira Desk — Design Studio Phase 2
 * Pure, zero-dependency, local-first QR Code encoder (ISO/IEC 18004, Byte mode, ECC Level M, Versions 1–10).
 */

export interface QrMatrix {
  version: number;
  size: number;
  /** Row-major boolean grid (`size * size`): true = dark module, false = light module. */
  modules: boolean[];
}

// Byte-mode data codewords capacity & ECC block structure for Level M, Versions 1..10
// Format: [totalDataCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCenters[]]
const VERSION_SPECS: Array<[number, number, number, number, number, number, number[]]> = [
  [0, 0, 0, 0, 0, 0, []],
  [16, 10, 1, 16, 0, 0, []],                        // V1 (21x21)
  [28, 16, 1, 28, 0, 0, [6, 18]],                   // V2 (25x25)
  [44, 26, 1, 44, 0, 0, [6, 22]],                   // V3 (29x29)
  [64, 18, 2, 32, 0, 0, [6, 26]],                   // V4 (33x33)
  [86, 24, 2, 43, 0, 0, [6, 30]],                   // V5 (37x37)
  [108, 16, 4, 27, 0, 0, [6, 34]],                  // V6 (41x41)
  [124, 18, 4, 31, 0, 0, [6, 22, 38]],              // V7 (45x45)
  [154, 22, 2, 38, 2, 39, [6, 24, 42]],             // V8 (49x49)
  [182, 22, 3, 36, 2, 37, [6, 26, 46]],             // V9 (53x53)
  [216, 26, 4, 43, 1, 44, [6, 28, 50]],             // V10 (57x57)
];

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function formatBitsBch(formatData5: number): number {
  let d = formatData5 << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i -= 1) {
    if ((d >> i) & 1) d ^= poly << (i - 10);
  }
  return ((formatData5 << 10) | d) ^ 0x5412;
}

function versionBitsBch(version: number): number {
  let d = version << 12;
  const poly = 0x1f25;
  for (let i = 17; i >= 12; i -= 1) {
    if ((d >> i) & 1) d ^= poly << (i - 12);
  }
  return (version << 12) | d;
}

function maskBit(maskId: number, r: number, c: number): boolean {
  switch (maskId) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

export function encodeQrMatrix(input: string): QrMatrix {
  const text = input.trim() || 'https://sapira.ro';
  const rawBytes = new TextEncoder().encode(text);

  // Pick smallest version 1..10 that fits Byte mode header + payload
  let version = 1;
  for (let v = 1; v <= 10; v += 1) {
    const countBits = v >= 10 ? 16 : 8;
    const neededBytes = Math.ceil((4 + countBits + rawBytes.length * 8) / 8);
    if (neededBytes <= VERSION_SPECS[v][0]) {
      version = v;
      break;
    }
    if (v === 10) version = 10;
  }

  const [totalData, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCenters] = VERSION_SPECS[version];
  const countBits = version >= 10 ? 16 : 8;
  const maxPayload = Math.max(1, totalData - Math.ceil((4 + countBits) / 8));
  const payload = rawBytes.length > maxPayload ? rawBytes.slice(0, maxPayload) : rawBytes;

  // Build bit stream
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode indicator
  pushBits(payload.length, countBits);
  for (const b of payload) pushBits(b, 8);
  const totalBits = totalData * 8;
  const term = Math.min(4, totalBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(totalData);
  const filledBytes = bits.length / 8;
  for (let i = 0; i < filledBytes; i += 1) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) byte = (byte << 1) | bits[i * 8 + b];
    dataBytes[i] = byte;
  }
  const padBytes = [0xec, 0x11];
  for (let i = filledBytes; i < totalData; i += 1) {
    dataBytes[i] = padBytes[(i - filledBytes) % 2];
  }

  // Split into blocks & compute Reed-Solomon EC
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < g1Blocks; i += 1) {
    const blk = dataBytes.slice(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEc(blk, ecPerBlock));
  }
  for (let i = 0; i < g2Blocks; i += 1) {
    const blk = dataBytes.slice(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEc(blk, ecPerBlock));
  }

  // Interleave data + EC codewords
  const finalCodewords: number[] = [];
  const maxDataLen = Math.max(g1Data, g2Data);
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) finalCodewords.push(blk[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (const ec of ecBlocks) finalCodewords.push(ec[i]);
  }

  // Build matrix
  const size = 21 + 4 * (version - 1);
  const grid = new Int8Array(size * size).fill(-1); // -1 = free, 0 = light, 1 = dark
  const isFn = new Uint8Array(size * size);

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r * size + c] = dark ? 1 : 0;
    isFn[r * size + c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inFinder = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        setFn(r, c, inFinder && (inBorder || inCenter));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  for (const ar of alignCenters) {
    for (const ac of alignCenters) {
      const overlapsFinder =
        (ar <= 8 && ac <= 8) ||
        (ar <= 8 && ac >= size - 9) ||
        (ar >= size - 9 && ac <= 8);
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Dark module
  setFn(4 * version + 9, 8, true);

  // Reserve format info strips
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      setFn(8, i, false);
      setFn(i, 8, false);
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    setFn(8, i, false);
    setFn(i, 8, false);
  }

  // Version info blocks (versions >= 7)
  if (version >= 7) {
    const vBits = versionBitsBch(version);
    for (let i = 0; i < 18; i += 1) {
      const bit = ((vBits >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }

  // Place data bits in zigzag columns
  let bitIdx = 0;
  const totalDataBits = finalCodewords.length * 8;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col -= 1; // skip vertical timing column
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (isFn[r * size + c]) continue;
        let dark = false;
        if (bitIdx < totalDataBits) {
          const cw = finalCodewords[bitIdx >> 3];
          dark = ((cw >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx += 1;
        }
        grid[r * size + c] = dark ? 1 : 0;
      }
    }
    upward = !upward;
  }

  // Apply Mask 0 (clean & universally valid) and write Format Info for ECC M (00) + Mask 0 (000)
  const maskId = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isFn[r * size + c] && maskBit(maskId, r, c)) {
        grid[r * size + c] ^= 1;
      }
    }
  }

  // ECC Level M = 00 (2 bits), maskId = 000 (3 bits) -> 5-bit formatData = 0
  const fBits = formatBitsBch((0b00 << 3) | maskId);
  const fCoords1: Array<[number, number]> = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const fCoords2: Array<[number, number]> = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  for (let i = 0; i < 15; i += 1) {
    const bit = ((fBits >> i) & 1) === 1;
    const [r1, c1] = fCoords1[i];
    const [r2, c2] = fCoords2[i];
    grid[r1 * size + c1] = bit ? 1 : 0;
    grid[r2 * size + c2] = bit ? 1 : 0;
  }

  return {
    version,
    size,
    modules: Array.from(grid, (v) => v === 1),
  };
}
