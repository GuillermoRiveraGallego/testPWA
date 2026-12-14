// Publica el build (dist/) en la RAÍZ del repositorio, porque GitHub Pages está configurado como
// "Deploy from a branch" → main → / (root).
//
// Seguridad: solo borra lo que este mismo script publicó la vez anterior (listado en
// .pages-manifest.json). Nunca toca el código fuente ni la configuración del proyecto.
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const manifestPath = path.join(root, '.pages-manifest.json');

// Entradas de la raíz que el build jamás debe sobrescribir ni borrar.
const PROTECTED = new Set([
  '.git',
  '.gitattributes',
  '.gitignore',
  '.nvmrc',
  '.pages-manifest.json',
  '.prettierignore',
  '.prettierrc.json',
  '.claude',
  'PROGRESS.md',
  'client',
  'dist',
  'eslint.config.js',
  'node_modules',
  'package.json',
  'pnpm-lock.yaml',
  'README.md',
  'scripts',
  'supabase',
  'tsconfig.app.json',
  'tsconfig.json',
  'tsconfig.node.json',
  'tsconfig.test.json',
  'vite.config.ts',
]);

if (!existsSync(path.join(dist, 'index.html'))) {
  console.error('✗ No existe dist/index.html. Ejecuta antes pnpm build.');
  process.exit(1);
}

const entries = readdirSync(dist);
const clash = entries.filter((entry) => PROTECTED.has(entry));
if (clash.length) {
  console.error(`✗ El build contiene entradas protegidas: ${clash.join(', ')}`);
  process.exit(1);
}

// 1) Retira la publicación anterior.
const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : [];
for (const entry of previous) {
  if (
    PROTECTED.has(entry) ||
    entry.includes('/') ||
    entry.includes('\\') ||
    entry.startsWith('..')
  ) {
    continue;
  }
  rmSync(path.join(root, entry), { recursive: true, force: true });
}

// 2) Copia el build nuevo.
for (const entry of entries) {
  cpSync(path.join(dist, entry), path.join(root, entry), { recursive: true });
}
writeFileSync(manifestPath, JSON.stringify(entries.sort(), null, 2) + '\n');

console.log(`✓ Publicadas ${entries.length} entradas en la raíz del repo: ${entries.join(', ')}`);
console.log('  Siguiente paso: git add -A && git commit -m "deploy: <cambios>" && git push');
