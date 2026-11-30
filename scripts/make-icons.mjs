// Erzeugt alle App-Icons aus dem Logo public/icons/logo-surfer.png (Surfer mit Hantel, Neongelb
// auf Schwarz). Ohne Abhängigkeiten: PNG lesen und schreiben mit node:zlib.
// Aufruf: node scripts/make-icons.mjs
//
// - Der Hintergrund des Originals ist nur fast schwarz und leicht verrauscht. Jeder Pixel wird
//   deshalb als Mischung aus Hintergrund und Logo-Gelb gelesen (Deckkraft 0 bis 1) und auf eine
//   einheitliche, deckende Fläche in --bg neu gesetzt. Kein Icon hat Transparenz.
// - Das Motiv sitzt im Original nicht mittig. Es wird an seinem Begrenzungsrahmen ausgerichtet.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';

const BG = [0x0a, 0x0a, 0x0b]; // --bg
const SOURCE = new URL('../public/icons/logo-surfer.png', import.meta.url);

// Farben im Original: Hintergrund und Logo-Gelb (Median der Flächen)
const SRC_BG = [18, 17, 18];
const SRC_FG = [209, 249, 57];

/** Anteil des Motivs (längere Seite, beim maskierbaren Icon die Diagonale) an der Kante des Icons. */
const FILL = {
  // iOS rundet die Ecken ab: genug Rand rundum
  regular: 0.72,
  // Maskierbar: Die Diagonale des Motivrahmens ist 78 % der Kante, so liegt der ganze Rahmen
  // im sicheren Kreis (80 % Durchmesser)
  maskable: 0.78,
  // Favicon: so groß wie möglich, sonst ist bei 16 bis 32 px nichts mehr zu erkennen
  favicon: 0.9,
};

// ---------- PNG lesen (8 Bit, RGB oder RGBA, ohne Interlacing) ----------

function readPng(buffer) {
  let pos = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const data = [];
  while (pos < buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const body = buffer.subarray(pos + 8, pos + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[12] !== 0) throw new Error('Nur 8 Bit ohne Interlacing');
      channels = { 2: 3, 6: 4 }[body[9]];
      if (!channels) throw new Error('Nur RGB oder RGBA');
    } else if (type === 'IDAT') {
      data.push(body);
    }
    pos += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? pixels[y * stride + x - channels] : 0;
      const b = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? pixels[(y - 1) * stride + x - channels] : 0;
      let value = line[x];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      pixels[y * stride + x] = value & 0xff;
    }
  }
  return { width, height, channels, pixels };
}

// ---------- PNG schreiben (RGB, deckend) ----------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function writePng(size, rgb) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) rgb.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // Bittiefe
  header[9] = 2; // RGB, ohne Transparenz (iOS füllt transparente Flächen sonst schwarz oder weiß)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Motiv freistellen ----------

const source = readPng(readFileSync(SOURCE));
const { width: W, height: H } = source;

/** Deckkraft des Motivs pro Pixel: Lage auf der Linie Hintergrund → Gelb, Rauschen abgeschnitten. */
const alpha = new Float32Array(W * H);
const dir = SRC_FG.map((v, c) => v - SRC_BG[c]);
const len2 = dir.reduce((sum, v) => sum + v * v, 0);
let minX = W;
let maxX = 0;
let minY = H;
let maxY = 0;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * source.channels;
    let t = 0;
    for (let c = 0; c < 3; c++) t += (source.pixels[i + c] - SRC_BG[c]) * dir[c];
    t /= len2;
    // Unter 10 % ist Rauschen im Hintergrund, über 90 % volle Fläche
    const a = Math.min(1, Math.max(0, (t - 0.1) / 0.8));
    alpha[y * W + x] = a;
    if (a > 0.5) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
}
const centerX = (minX + maxX + 1) / 2;
const centerY = (minY + maxY + 1) / 2;
const motif = Math.max(maxX - minX + 1, maxY - minY + 1);
const diagonal = Math.hypot(maxX - minX + 1, maxY - minY + 1);

/** Ein Icon: quadratischer Ausschnitt um die Mitte des Motivs, Mittelung über die Fläche jedes Pixels. */
function render(size, fill, { fitDiagonal = false } = {}) {
  const side = (fitDiagonal ? diagonal : motif) / fill;
  const scale = side / size;
  const left = centerX - side / 2;
  const top = centerY - side / 2;
  const samples = Math.max(2, Math.ceil(scale));
  const rgb = Buffer.alloc(size * size * 3);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let sum = 0;
      for (let sy = 0; sy < samples; sy++) {
        const y = Math.floor(top + (j + (sy + 0.5) / samples) * scale);
        if (y < 0 || y >= H) continue;
        for (let sx = 0; sx < samples; sx++) {
          const x = Math.floor(left + (i + (sx + 0.5) / samples) * scale);
          if (x >= 0 && x < W) sum += alpha[y * W + x];
        }
      }
      const a = sum / (samples * samples);
      for (let c = 0; c < 3; c++) rgb[(j * size + i) * 3 + c] = Math.round(BG[c] + (SRC_FG[c] - BG[c]) * a);
    }
  }
  return writePng(size, rgb);
}

const out = (path) => new URL(`../public/${path}`, import.meta.url);
writeFileSync(out('apple-touch-icon.png'), render(180, FILL.regular));
writeFileSync(out('icons/icon-192.png'), render(192, FILL.regular));
writeFileSync(out('icons/icon-512.png'), render(512, FILL.regular));
writeFileSync(out('icons/icon-maskable-192.png'), render(192, FILL.maskable, { fitDiagonal: true }));
writeFileSync(out('icons/icon-maskable-512.png'), render(512, FILL.maskable, { fitDiagonal: true }));
writeFileSync(out('favicon.png'), render(64, FILL.favicon));
console.log(`Motiv ${maxX - minX + 1} × ${maxY - minY + 1} px, Icons geschrieben nach public/`);
