// Genera los iconos de la PWA a partir del PNG del personaje.
// Uso: pnpm icons
//
// - pwa-192 / pwa-512 (purpose "any"): personaje sobre el fondo de la app, con margen.
// - maskable-512: margen amplio para que el personaje quede dentro de la zona segura (círculo del 80 %).
// - apple-touch-icon (180×180): fondo opaco, iOS rellena la transparencia de negro.
// - favicon.png (64×64): personaje sin fondo.
// Los iconos se escriben en client/public/.
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'client/public/assets/character/personaje.png');
const publicDir = path.join(root, 'client/public');
const iconsDir = path.join(publicDir, 'icons');
mkdirSync(iconsDir, { recursive: true });

// Debe coincidir con APP_COLORS.background (client/src/config/app.ts).
const BACKGROUND = '#efebe6';

// Recorta los bordes transparentes para que el margen se calcule sobre el personaje real.
const trimmed = await sharp(source).trim({ threshold: 1 }).png().toBuffer();

/**
 * @param {number} size  Lado del icono en píxeles.
 * @param {number} padding  Margen a cada lado, como fracción del lado.
 * @param {string | null} background  Color de fondo o null para transparente.
 * @param {string} file  Ruta relativa a public/.
 */
async function icon(size, padding, background, file) {
  const inner = Math.round(size * (1 - padding * 2));
  const character = await sharp(trimmed)
    .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: background ?? { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: character, gravity: 'center' }])
    .flatten(background ? { background } : false)
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicDir, file));

  console.log('✓', file);
}

await icon(192, 0.1, BACKGROUND, 'icons/pwa-192.png');
await icon(512, 0.1, BACKGROUND, 'icons/pwa-512.png');
await icon(512, 0.2, BACKGROUND, 'icons/maskable-512.png');
await icon(180, 0.1, BACKGROUND, 'icons/apple-touch-icon.png');
await icon(64, 0.02, null, 'favicon.png');
