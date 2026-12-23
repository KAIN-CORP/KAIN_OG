// Generates clean 256x256 assets/icon.png and assets/icon.ico with zero external deps.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const size = 256;
const rgba = Buffer.alloc(size * size * 4);

function setPx(x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const i = (y * size + x) * 4;
  if (a === 255) {
    rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = 255;
    return;
  }
  const srcA = a / 255;
  const dstA = rgba[i + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  rgba[i] = Math.round((r * srcA + rgba[i] * dstA * (1 - srcA)) / outA);
  rgba[i + 1] = Math.round((g * srcA + rgba[i + 1] * dstA * (1 - srcA)) / outA);
  rgba[i + 2] = Math.round((b * srcA + rgba[i + 2] * dstA * (1 - srcA)) / outA);
  rgba[i + 3] = Math.round(outA * 255);
}

function insideRoundedRect(x, y, rx, ry, rw, rh, rad) {
  const cx = Math.max(rx + rad, Math.min(x, rx + rw - rad));
  const cy = Math.max(ry + rad, Math.min(y, ry + rh - rad));
  return Math.hypot(x - cx, y - cy) <= rad;
}

function distEllipse(x, y, cx, cy, rx, ry) {
  return Math.hypot((x - cx) / rx, (y - cy) / ry);
}

for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    // Rounded warm amber-to-teal app tile
    if (insideRoundedRect(x, y, 8, 8, 240, 240, 56)) {
      const t = (x + y) / (size * 2);
      const r = Math.round(250 - t * 210);
      const g = Math.round(166 - t * 20);
      const b = Math.round(84 + t * 80);
      setPx(x, y, r, g, b, 255);
    }

    // Subtle soft white inner halo
    const halo = Math.hypot(x - 128, y - 128);
    if (halo < 96 && insideRoundedRect(x, y, 16, 16, 224, 224, 48)) {
      setPx(x, y, 255, 250, 240, Math.round((1 - halo / 96) * 48));
    }

    // Floppy ears (soft cream-brown)
    if (distEllipse(x, y, 82, 114, 22, 42) <= 1.0 || distEllipse(x, y, 174, 114, 22, 42) <= 1.0) {
      setPx(x, y, 228, 220, 208, 255);
    }

    // Upright dog head (warm cream white)
    if (distEllipse(x, y, 128, 112, 54, 50) <= 1.0) {
      setPx(x, y, 252, 248, 242, 255);
    }

    // Collar + golden tag
    if (y >= 156 && y <= 174 && x >= 88 && x <= 168 && distEllipse(x, y, 128, 160, 48, 22) <= 1.0) {
      setPx(x, y, 217, 66, 56, 255);
    }
    if (Math.hypot(x - 128, y - 184) <= 14) {
      setPx(x, y, 247, 207, 96, 255);
    }

    // Expressive eyes
    if (distEllipse(x, y, 108, 104, 10, 13) <= 1.0 || distEllipse(x, y, 148, 104, 10, 13) <= 1.0) {
      setPx(x, y, 38, 30, 36, 255);
    }
    // Eye sparkle
    if (Math.hypot(x - 105, y - 99) <= 3.5 || Math.hypot(x - 145, y - 99) <= 3.5) {
      setPx(x, y, 255, 255, 255, 255);
    }

    // Snout & dark nose
    if (distEllipse(x, y, 128, 132, 28, 19) <= 1.0) {
      setPx(x, y, 255, 255, 255, 255);
    }
    if (distEllipse(x, y, 128, 126, 13, 9) <= 1.0) {
      setPx(x, y, 42, 34, 36, 255);
    }
    if (Math.hypot(x - 124, y - 123) <= 2.8) {
      setPx(x, y, 255, 255, 255, 210);
    }
  }
}

// Encode PNG
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([len, name, data, crc]);
}

const rawRows = Buffer.alloc(size * (size * 4 + 1));
for (let y = 0; y < size; y++) {
  rawRows[y * (size * 4 + 1)] = 0;
  rgba.copy(rawRows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(rawRows)),
  chunk('IEND', Buffer.alloc(0)),
]);

// Wrap PNG inside a valid single-image Windows .ICO (Vista+ PNG-in-ICO)
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0);
icoHeader.writeUInt16LE(1, 2); // icon type
icoHeader.writeUInt16LE(1, 4); // 1 image

const icoEntry = Buffer.alloc(16);
icoEntry[0] = 0; // 256px
icoEntry[1] = 0; // 256px
icoEntry[2] = 0;
icoEntry[3] = 0;
icoEntry.writeUInt16LE(1, 4); // planes
icoEntry.writeUInt16LE(32, 6); // bpp
icoEntry.writeUInt32LE(png.length, 8);
icoEntry.writeUInt32LE(22, 12); // offset

const ico = Buffer.concat([icoHeader, icoEntry, png]);

const outDir = path.join(__dirname, '..', 'assets');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon.png'), png);
fs.writeFileSync(path.join(outDir, 'icon.ico'), ico);
console.log('Generated assets/icon.png and assets/icon.ico');
