// Copia el decodificador Draco (WebAssembly) de three a client/public/draco/.
// Se sirve desde la propia app (y se precachea) para que el modelo comprimido con Draco cargue
// también sin conexión, sin depender del CDN de Google que usa Drei por defecto.
// Se ejecuta antes de `pnpm dev` y `pnpm build`; así siempre coincide con la versión de three.
import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// three no exporta package.json, así que se resuelve el propio fichero del decodificador.
const source = path.dirname(
  fileURLToPath(import.meta.resolve('three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js')),
);
const target = path.join(root, 'client/public/draco');

// Solo la variante WebAssembly: la soportan todos los navegadores objetivo (iOS Safari incluido).
const FILES = ['draco_wasm_wrapper.js', 'draco_decoder.wasm'];

mkdirSync(target, { recursive: true });
for (const file of FILES) copyFileSync(path.join(source, file), path.join(target, file));
console.log(`✓ Decodificador Draco copiado en client/public/draco/ (${FILES.join(', ')})`);
