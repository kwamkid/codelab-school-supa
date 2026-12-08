// Generate PWA icons from public/logo-just-logo.svg → public/icons/ (red logo on white — iOS dark mode
// darkens the white background and keeps the logo colour, lesson from aoocommerce).
// Usage: node scripts/generate-pwa-icons.mjs
import sharp from 'sharp';
import { mkdirSync } from 'fs';

const SRC = 'public/logo-just-logo.svg';
const OUT = 'public/icons';
mkdirSync(OUT, { recursive: true });
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };

async function icon(size, ratio, file) {
  const logoSize = Math.round(size * ratio);
  const logo = await sharp(SRC, { density: 600 })
    .resize(logoSize, logoSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: WHITE } })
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
await icon(192, 0.8, 'icon-192.png');
await icon(512, 0.8, 'icon-512.png');
await icon(512, 0.58, 'maskable-512.png');
await icon(180, 0.7, 'apple-touch-icon.png');
await badge(96, 'badge-96.png');
