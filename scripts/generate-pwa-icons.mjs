// Generate PWA icons from public/logo-just-logo.svg → public/icons/ — white logo on brand red
// (owner 8 Dec 2026; was red on white). Logo red = #ef443a (the SVG's own fill).
// Usage: node scripts/generate-pwa-icons.mjs
import sharp from 'sharp';
import { mkdirSync } from 'fs';

const SRC = 'public/logo-just-logo.svg';
const OUT = 'public/icons';
mkdirSync(OUT, { recursive: true });
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
const RED = { r: 0xef, g: 0x44, b: 0x3a, alpha: 1 };

// logo shape filled white (transparent around it)
async function whiteLogo(px) {
  const shape = await sharp(SRC, { density: 600 })
    .resize(px, px, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp({ create: { width: px, height: px, channels: 4, background: WHITE } })
    .composite([{ input: shape, blend: 'dest-in' }]).png().toBuffer();
}

async function icon(size, ratio, file) {
  const logoSize = Math.round(size * ratio);
  const logo = await whiteLogo(logoSize);
  await sharp({ create: { width: size, height: size, channels: 4, background: RED } })
    .composite([{ input: logo, gravity: 'center' }]).png().toFile(`${OUT}/${file}`);
  console.log(`✓ ${file}`);
}

// Android status-bar badge: white silhouette on transparent
async function badge(size, file) {
  const logo = await sharp(SRC, { density: 600 }).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: WHITE } })
    .composite([{ input: logo, blend: 'dest-in' }]).png().toFile(`${OUT}/${file}`);
  console.log(`✓ ${file}`);
}

// Logo is ~1200×1070 (wide): its corners reach ~0.67 × width from the centre → maskable safe circle
// (Ø80%) fits a logo ≤ 0.6 of the canvas.
await icon(192, 0.66, 'icon-192.png');
await icon(512, 0.66, 'icon-512.png');
await icon(512, 0.58, 'maskable-512.png');
await icon(180, 0.64, 'apple-touch-icon.png');
await badge(96, 'badge-96.png');
