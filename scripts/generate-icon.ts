import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * Generates a crisp 256x256 terminal-themed PNG icon for M.L2TP without native image dependencies.
 */
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function roundedRectSdf(px: number, py: number, cx: number, cy: number, hw: number, hh: number, r: number): number {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

export function generateIconPng(outPath: string): void {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);

  const blend = (idx: number, r: number, g: number, b: number, a: number): void => {
    const alpha = Math.max(0, Math.min(1, a));
    const inv = 1 - alpha;
    pixels[idx] = Math.round(r * alpha + pixels[idx] * inv);
    pixels[idx + 1] = Math.round(g * alpha + pixels[idx + 1] * inv);
    pixels[idx + 2] = Math.round(b * alpha + pixels[idx + 2] * inv);
    pixels[idx + 3] = Math.min(255, Math.round(255 * alpha + pixels[idx + 3] * inv));
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dOuter = roundedRectSdf(x, y, 128, 128, 116, 116, 44);
      if (dOuter <= 1) {
        const aa = Math.max(0, Math.min(1, 0.5 - dOuter));
        const t = (x + y) / (size * 2);
        blend(idx, 13 * (1 - t) + 7 * t, 21 * (1 - t) + 10 * t, 32 * (1 - t) + 15 * t, aa);

        // Glowing gradient border
        const borderDist = Math.abs(dOuter + 4);
        if (borderDist < 4) {
          const ba = Math.max(0, Math.min(1, (4 - borderDist) / 1.5)) * aa;
          blend(idx, 0 * (1 - t) + 56 * t, 230 * (1 - t) + 189 * t, 118 * (1 - t) + 248 * t, ba);
        }
      }

      // Header bar inside terminal icon
      const dHeader = roundedRectSdf(x, y, 128, 46, 98, 16, 12);
      if (dHeader <= 1) {
        blend(idx, 17, 26, 39, Math.max(0, Math.min(1, 0.5 - dHeader)));
      }

      // Traffic lights
      const dots: Array<[number, number, number, number, number]> = [
        [52, 46, 251, 113, 133],
        [72, 46, 251, 191, 36],
        [92, 46, 0, 230, 118],
      ];
      for (const [dx, dy, r, g, b] of dots) {
        const dist = Math.hypot(x - dx, y - dy) - 6;
        if (dist <= 1) blend(idx, r, g, b, Math.max(0, Math.min(1, 0.5 - dist)));
      }

      // Shield outline segments
      const shieldPts: Array<[number, number, number, number]> = [
        [128, 86, 182, 106],
        [182, 106, 182, 152],
        [182, 152, 128, 216],
        [128, 216, 74, 152],
        [74, 152, 74, 106],
        [74, 106, 128, 86],
      ];
      for (const [x1, y1, x2, y2] of shieldPts) {
        const d = distToSegment(x, y, x1, y1, x2, y2) - 4.5;
        if (d <= 1) {
          const t = (y - 86) / 130;
          blend(idx, 0 * (1 - t) + 56 * t, 230 * (1 - t) + 189 * t, 118 * (1 - t) + 248 * t, Math.max(0, Math.min(1, 0.5 - d)));
        }
      }

      // Prompt '>' in emerald
      const dP1 = distToSegment(x, y, 104, 134, 122, 148) - 5.2;
      const dP2 = distToSegment(x, y, 122, 148, 104, 162) - 5.2;
      const dPrompt = Math.min(dP1, dP2);
      if (dPrompt <= 1) {
        blend(idx, 0, 230, 118, Math.max(0, Math.min(1, 0.5 - dPrompt)));
      }

      // Cursor '_' in cyan
      const dCursor = distToSegment(x, y, 130, 162, 154, 162) - 5.2;
      if (dCursor <= 1) {
        blend(idx, 56, 189, 248, Math.max(0, Math.min(1, 0.5 - dCursor)));
      }
    }
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const pngBuffer = encodePng(size, size, pixels);
  fs.writeFileSync(outPath, pngBuffer);
}

/**
 * Wraps a 256x256 PNG inside a standard Windows .ico container (supported on Win7/10/11).
 */
export function generateIconIco(pngPath: string, icoPath: string): void {
  const pngData = fs.readFileSync(pngPath);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = icon
  header.writeUInt16LE(1, 4); // image count

  const entry = Buffer.alloc(16);
  entry[0] = 0; // width 256 -> 0
  entry[1] = 0; // height 256 -> 0
  entry[2] = 0; // palette count
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(pngData.length, 8); // image size
  entry.writeUInt32LE(6 + 16, 12); // offset to image data

  fs.mkdirSync(path.dirname(icoPath), { recursive: true });
  fs.writeFileSync(icoPath, Buffer.concat([header, entry, pngData]));
}

if (import.meta.main) {
  const outPng = path.join(process.cwd(), 'assets', 'icon.png');
  const outIco = path.join(process.cwd(), 'assets', 'icon.ico');
  generateIconPng(outPng);
  generateIconIco(outPng, outIco);
  console.log(`Generated ${outPng} and ${outIco}`);
}
