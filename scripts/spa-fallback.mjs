// Post-build para GitHub Pages ("Deploy from a branch"):
// - 404.html: copia de index.html, así cualquier ruta bajo /testPWA/ carga la app (Pages no tiene
//   reescrituras). Una vez instalado el service worker, la navegación offline usa su propio fallback.
// - .nojekyll: Pages publica los ficheros tal cual, sin procesarlos con Jekyll.
import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

if (!existsSync(path.join(dist, 'index.html'))) {
  console.error('✗ No existe dist/index.html. Ejecuta antes vite build.');
  process.exit(1);
}

copyFileSync(path.join(dist, 'index.html'), path.join(dist, '404.html'));
writeFileSync(path.join(dist, '.nojekyll'), '');
console.log('✓ dist/404.html y dist/.nojekyll generados');
