/**
 * Gera um ícone .ico para o Aion Prospect (256x256, 32bpp).
 * Uso: node scripts/generate-icon.js
 * Saída: build/icon.ico
 */
const { writeFileSync, mkdirSync } = require("node:fs");
const { resolve, dirname } = require("node:path");

const OUT = resolve(__dirname, "../build/icon.ico");
const SIZE = 256;
const BG = [37, 99, 235];
const FG = [255, 255, 255];

const letterA = [
  "01110",
  "11011",
  "10001",
  "11111",
  "10001",
  "10001",
  "10001",
];

function makePixels() {
  const buf = Buffer.alloc(SIZE * SIZE * 4);
  const scale = 22;
  const ox = Math.floor((SIZE - letterA[0].length * scale) / 2);
  const oy = Math.floor((SIZE - letterA.length * scale) / 2);

  const r = SIZE / 2;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const cx = x - r, cy = y - r;
      const inside = Math.sqrt(cx * cx + cy * cy) < r * 0.42;

      if (!inside) {
        buf[i] = buf[i + 1] = buf[i + 2] = buf[i + 3] = 0;
        continue;
      }

      const ly = Math.floor((y - oy) / scale);
      const lx = Math.floor((x - ox) / scale);
      const isLetter =
        ly >= 0 && ly < letterA.length &&
        lx >= 0 && lx < letterA[0].length &&
        letterA[ly][lx] === "1";

      const [b, g, rc] = isLetter ? FG : BG;
      buf[i] = b;
      buf[i + 1] = g;
      buf[i + 2] = rc;
      buf[i + 3] = 255;
    }
  }
  return buf;
}

function makeAndMask() {
  const rowBytes = ((SIZE + 31) >> 5) << 2;
  const buf = Buffer.alloc(rowBytes * SIZE);
  const r = SIZE / 2;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const cx = x - r, cy = y - r;
      if (Math.sqrt(cx * cx + cy * cy) >= r * 0.42) {
        const byteIdx = y * rowBytes + Math.floor(x / 8);
        buf[byteIdx] |= 1 << (7 - (x % 8));
      }
    }
  }
  return buf;
}

const xorPixels = makePixels();
const andMask = makeAndMask();
const bmpSize = 40 + xorPixels.length + andMask.length;
const offset = 6 + 16;

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);

const dir = Buffer.alloc(16);
dir.writeUInt8(0, 0);   // 0 = 256
dir.writeUInt8(0, 1);
dir.writeUInt8(0, 2);
dir.writeUInt8(0, 3);
dir.writeUInt16LE(1, 4);
dir.writeUInt16LE(32, 6);
dir.writeUInt32LE(bmpSize, 8);
dir.writeUInt32LE(offset, 12);

const bih = Buffer.alloc(40);
bih.writeUInt32LE(40, 0);
bih.writeInt32LE(SIZE, 4);
bih.writeInt32LE(SIZE * 2, 8);
bih.writeUInt16LE(1, 12);
bih.writeUInt16LE(32, 14);
bih.writeUInt32LE(0, 16);
bih.writeUInt32LE(xorPixels.length, 20);
bih.writeInt32LE(0, 24);
bih.writeInt32LE(0, 28);
bih.writeUInt32LE(0, 32);
bih.writeUInt32LE(0, 36);

mkdirSync(dirname(OUT), { recursive: true });
const ico = Buffer.concat([header, dir, bih, xorPixels, andMask]);
writeFileSync(OUT, ico);
console.log(`Ícone gerado: ${OUT} (${ico.length} bytes, ${SIZE}x${SIZE})`);
