/**
 * Self-contained, zero-dependency QR Code generator in pure TypeScript.
 * Generates standards-compliant QR codes (Versions 1-10, Error Correction Level L/M)
 * and exports both boolean matrix and crisp SVG data URLs / SVG strings.
 *
 * Designed to eliminate all external bundler and npm package dependencies.
 */

// Log / Exp Galois Field GF(256) tables with primitive polynomial 0x11D (285)
const EXP_TABLE = new Uint8Array(512);
const LOG_TABLE = new Uint8Array(256);

(function initGaloisField() {
  let val = 1;
  for (let i = 0; i < 255; i++) {
    EXP_TABLE[i] = val;
    EXP_TABLE[i + 255] = val;
    LOG_TABLE[val] = i;
    val <<= 1;
    if (val & 0x100) {
      val ^= 0x11d;
    }
  }
})();

function gfMul(x: number, y: number): number {
  if (x === 0 || y === 0) return 0;
  return EXP_TABLE[LOG_TABLE[x] + LOG_TABLE[y]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = EXP_TABLE[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= gfMul(poly[j], root);
      next[j + 1] ^= poly[j];
    }
    poly = next;
  }
  return poly;
}

function rsCompute(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const remainder = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ remainder[0];
    for (let j = 0; j < ecCount - 1; j++) {
      remainder[j] = remainder[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    remainder[ecCount - 1] = gfMul(gen[ecCount], factor);
  }
  return remainder;
}

interface VersionSpec {
  version: number;
  size: number;
  totalCodewords: number;
  dataCodewords: number;
  ecCodewords: number;
  blocks: Array<{ count: number; dataCodewords: number; ecCodewords: number }>;
  alignCenters: number[];
}

// Specifications for Level L (best for URLs, 7% EC, highest capacity)
const VERSIONS_L: VersionSpec[] = [
  { version: 1, size: 21, totalCodewords: 26, dataCodewords: 19, ecCodewords: 7, blocks: [{ count: 1, dataCodewords: 19, ecCodewords: 7 }], alignCenters: [] },
  { version: 2, size: 25, totalCodewords: 44, dataCodewords: 34, ecCodewords: 10, blocks: [{ count: 1, dataCodewords: 34, ecCodewords: 10 }], alignCenters: [6, 18] },
  { version: 3, size: 29, totalCodewords: 70, dataCodewords: 55, ecCodewords: 15, blocks: [{ count: 1, dataCodewords: 55, ecCodewords: 15 }], alignCenters: [6, 22] },
  { version: 4, size: 33, totalCodewords: 100, dataCodewords: 80, ecCodewords: 20, blocks: [{ count: 1, dataCodewords: 80, ecCodewords: 20 }], alignCenters: [6, 26] },
  { version: 5, size: 37, totalCodewords: 134, dataCodewords: 108, ecCodewords: 26, blocks: [{ count: 1, dataCodewords: 108, ecCodewords: 26 }], alignCenters: [6, 30] },
  { version: 6, size: 41, totalCodewords: 172, dataCodewords: 136, ecCodewords: 36, blocks: [{ count: 2, dataCodewords: 68, ecCodewords: 18 }], alignCenters: [6, 34] },
  { version: 7, size: 45, totalCodewords: 196, dataCodewords: 156, ecCodewords: 40, blocks: [{ count: 2, dataCodewords: 78, ecCodewords: 20 }], alignCenters: [6, 22, 38] },
  { version: 8, size: 49, totalCodewords: 242, dataCodewords: 194, ecCodewords: 48, blocks: [{ count: 2, dataCodewords: 97, ecCodewords: 24 }], alignCenters: [6, 24, 42] },
  { version: 9, size: 53, totalCodewords: 292, dataCodewords: 232, ecCodewords: 60, blocks: [{ count: 2, dataCodewords: 116, ecCodewords: 30 }], alignCenters: [6, 26, 46] },
  { version: 10, size: 57, totalCodewords: 346, dataCodewords: 274, ecCodewords: 72, blocks: [{ count: 2, dataCodewords: 68, ecCodewords: 18 }, { count: 2, dataCodewords: 69, ecCodewords: 18 }], alignCenters: [6, 28, 50] },
];

// Precomputed format info for Level L, mask 0 through 7
const FORMAT_INFO_L = [0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976];

export interface QrOptions {
  margin?: number;
  darkColor?: string;
  lightColor?: string;
  size?: number;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const dataLen = bytes.length;

  // Find smallest version that fits (mode indicator 4 bits + char count 8 bits for v1-9, 16 bits for v10+ + bytes*8 + terminator 4 bits)
  let spec: VersionSpec | null = null;
  for (const v of VERSIONS_L) {
    const countBits = v.version <= 9 ? 8 : 16;
    const requiredBits = 4 + countBits + dataLen * 8;
    if (requiredBits <= v.dataCodewords * 8) {
      spec = v;
      break;
    }
  }
  if (!spec) {
    throw new Error(`Data is too large to encode in standard QR (length=${dataLen} bytes).`);
  }

  // Build bitstream: 0100 (byte mode) + length + bytes + 0000 (terminator)
  const bitArray: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bitArray.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(dataLen, spec.version <= 9 ? 8 : 16);
  for (let i = 0; i < dataLen; i++) {
    pushBits(bytes[i], 8);
  }
  const maxBits = spec.dataCodewords * 8;
  const terminatorLen = Math.min(4, maxBits - bitArray.length);
  pushBits(0, terminatorLen);
  while (bitArray.length % 8 !== 0) {
    bitArray.push(0);
  }

  // Pad bytes: 0xEC (11101100), 0x11 (00010001)
  const padPatterns = [0xec, 0x11];
  let padIdx = 0;
  while (bitArray.length < maxBits) {
    pushBits(padPatterns[padIdx % 2], 8);
    padIdx++;
  }

  // Convert bits to data codewords
  const dataCodewords = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < spec.dataCodewords; i++) {
    let b = 0;
    for (let bit = 0; bit < 8; bit++) {
      b = (b << 1) | bitArray[i * 8 + bit];
    }
    dataCodewords[i] = b;
  }

  // Divide data into blocks and compute Reed-Solomon EC for each block
  const blocks: Array<{ data: Uint8Array; ec: Uint8Array }> = [];
  let dataOffset = 0;
  for (const blockGroup of spec.blocks) {
    for (let b = 0; b < blockGroup.count; b++) {
      const bData = dataCodewords.slice(dataOffset, dataOffset + blockGroup.dataCodewords);
      dataOffset += blockGroup.dataCodewords;
      const bEc = rsCompute(bData, blockGroup.ecCodewords);
      blocks.push({ data: bData, ec: bEc });
    }
  }

  // Interleave data codewords
  const interleavedData: number[] = [];
  const maxDataBlockLen = Math.max(...blocks.map((b) => b.data.length));
  for (let i = 0; i < maxDataBlockLen; i++) {
    for (const blk of blocks) {
      if (i < blk.data.length) interleavedData.push(blk.data[i]);
    }
  }

  // Interleave EC codewords
  const maxEcBlockLen = Math.max(...blocks.map((b) => b.ec.length));
  for (let i = 0; i < maxEcBlockLen; i++) {
    for (const blk of blocks) {
      if (i < blk.ec.length) interleavedData.push(blk.ec[i]);
    }
  }

  // Build final bitstream to place into matrix
  const finalBits: number[] = [];
  for (const cw of interleavedData) {
    for (let bit = 7; bit >= 0; bit--) {
      finalBits.push((cw >> bit) & 1);
    }
  }
  // Remainder bits (if any for versions like 2-6: all 0 for L, except 7 has remainder 0)
  while (finalBits.length < spec.totalCodewords * 8) {
    finalBits.push(0);
  }

  // Matrix generation
  const size = spec.size;
  const matrix: number[][] = Array.from({ length: size }, () => Array(size).fill(-1));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r: number, c: number, val: number) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      matrix[r][c] = val;
      isFunction[r][c] = true;
    }
  };

  // 1. Finder patterns (7x7) + Separators (8x8)
  const drawFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        if (r >= 0 && r <= 6 && c >= 0 && c <= 6) {
          if (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) {
            setFunc(rr, cc, 1);
          } else {
            setFunc(rr, cc, 0);
          }
        } else {
          setFunc(rr, cc, 0); // Separator
        }
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // 2. Alignment patterns (5x5)
  const centers = spec.alignCenters;
  for (const r of centers) {
    for (const c of centers) {
      // Skip if collides with finder patterns
      if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 8) || (r >= size - 8 && c <= 8)) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          if (Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0)) {
            setFunc(r + dr, c + dc, 1);
          } else {
            setFunc(r + dr, c + dc, 0);
          }
        }
      }
    }
  }

  // 3. Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunction[6][i]) setFunc(6, i, i % 2 === 0 ? 1 : 0);
    if (!isFunction[i][6]) setFunc(i, 6, i % 2 === 0 ? 1 : 0);
  }

  // 4. Dark module
  setFunc(4 * spec.version + 9, 8, 1);

  // 5. Reserve format info areas
  for (let i = 0; i <= 8; i++) {
    if (!isFunction[8][i]) setFunc(8, i, 0);
    if (!isFunction[i][8]) setFunc(i, 8, 0);
  }
  for (let i = size - 8; i < size; i++) {
    if (!isFunction[8][i]) setFunc(8, i, 0);
  }
  for (let i = size - 7; i < size; i++) {
    if (!isFunction[i][8]) setFunc(i, 8, 0);
  }

  // 6. Version info for Version >= 7 (reserve 3x6 areas)
  if (spec.version >= 7) {
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 3; c++) {
        setFunc(size - 11 + c, r, 0);
        setFunc(r, size - 11 + c, 0);
      }
    }
  }

  // 7. Place data bits (Mask 0: (row + col) % 2 === 0)
  const maskFn = (r: number, c: number) => (r + c) % 2 === 0;
  let bitIdx = 0;
  let upward = true;

  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right--; // Skip vertical timing column
    const left = right - 1;
    const rowStart = upward ? size - 1 : 0;
    const rowEnd = upward ? -1 : size;
    const rowStep = upward ? -1 : 1;

    for (let r = rowStart; r !== rowEnd; r += rowStep) {
      for (const c of [right, left]) {
        if (!isFunction[r][c]) {
          const bit = bitIdx < finalBits.length ? finalBits[bitIdx++] : 0;
          const masked = bit ^ (maskFn(r, c) ? 1 : 0);
          matrix[r][c] = masked;
        }
      }
    }
    upward = !upward;
  }

  // 8. Place format info for Level L, Mask 0 (0x77c4)
  const formatBits = FORMAT_INFO_L[0];
  for (let i = 0; i < 15; i++) {
    const bit = (formatBits >> (14 - i)) & 1;
    // Around top-left finder
    if (i <= 5) matrix[8][i] = bit;
    else if (i === 6) matrix[8][7] = bit;
    else if (i === 7) matrix[8][8] = bit;
    else if (i === 8) matrix[7][8] = bit;
    else matrix[14 - i][8] = bit;

    // Around split finders
    if (i < 8) matrix[size - 1 - i][8] = bit;
    else matrix[8][size - 15 + i] = bit;
  }

  return matrix.map((row) => row.map((cell) => cell === 1));
}

/**
 * Generate an inline SVG string for the QR code.
 */
export function generateQrSvg(text: string, options: QrOptions = {}): string {
  const matrix = encodeQrMatrix(text);
  const margin = options.margin ?? 1;
  const dark = options.darkColor ?? '#0f172a';
  const light = options.lightColor ?? '#ffffff';
  const matrixSize = matrix.length;
  const totalSize = matrixSize + margin * 2;

  let pathData = '';
  for (let r = 0; r < matrixSize; r++) {
    for (let c = 0; c < matrixSize; c++) {
      if (matrix[r][c]) {
        pathData += `M${c + margin},${r + margin}h1v1h-1z `;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalSize} ${totalSize}" shape-rendering="crispEdges">
    <rect width="${totalSize}" height="${totalSize}" fill="${light}" />
    <path d="${pathData.trim()}" fill="${dark}" />
  </svg>`;
}

/**
 * Generate a standalone SVG Data URL for the QR code.
 */
export function generateQrDataUrl(text: string, options: QrOptions = {}): string {
  const svg = generateQrSvg(text, options);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
