# testPWA

Mascota virtual 3D en forma de PWA, pensada para el móvil. Versión **0.1.0**: base técnica que solo muestra el personaje 3D centrado en la pantalla.

**App:** https://guillermoriveragallego.github.io/testPWA/

## Stack

React 19 · TypeScript 6 · Vite 8 · pnpm · Three.js · React Three Fiber · Drei · Tailwind CSS 4 · vite-plugin-pwa (Workbox) · ESLint · Prettier.

> TypeScript está fijado en 6.0.x porque `typescript-eslint` todavía no es compatible con TypeScript 7.

## Desarrollo

Requisitos: Node 24 (ver `.nvmrc`) y pnpm 12 (`corepack enable` o `npm i -g pnpm`).

```bash
pnpm install
pnpm dev            # http://localhost:5173/testPWA/
```

Desde el móvil en la misma wifi: `http://<IP-del-PC>:5173/testPWA/`.

| Comando             | Qué hace                                                            |
| ------------------- | ------------------------------------------------------------------- |
| `pnpm dev`          | Servidor de desarrollo con recarga en caliente (sin service worker) |
| `pnpm build`        | Comprueba tipos y compila en `dist/` (con `404.html` y `.nojekyll`) |
| `pnpm preview`      | Sirve el build en http://localhost:4173/testPWA/ (con SW)           |
| `pnpm run deploy`   | Compila y publica el build en la raíz del repo para GitHub Pages    |
| `pnpm typecheck`    | TypeScript                                                          |
| `pnpm lint`         | ESLint                                                              |
| `pnpm format`       | Formatea con Prettier                                               |
| `pnpm format:check` | Comprueba el formato                                                |
| `pnpm check`        | `typecheck` + `lint` + `format:check`                               |
| `pnpm icons`        | Regenera los iconos de la PWA a partir del PNG del personaje        |

> Usa `pnpm run deploy`, no `pnpm deploy`: `pnpm deploy` es un comando propio de pnpm (para workspaces) y no ejecuta el script.

Para probar el service worker y el modo offline usa `pnpm build && pnpm preview`: en `pnpm dev` el service worker está desactivado.

## Arquitectura

```
client/                          Código fuente de la app (raíz de Vite)
  index.html
  public/
    assets/character/            Recursos del personaje: personaje.glb (3D) y personaje.png (respaldo 2D)
    icons/                       Iconos PWA y apple-touch-icon (generados con `pnpm icons`)
    favicon.png
  src/
    main.tsx                     Arranque: estilos, gestos, service worker y React
    App.tsx                      Elige entre escena 3D, carga y respaldo PNG
    components/                  Interfaz: AppShell (pantalla completa + safe areas), carga, respaldo, ErrorBoundary
    scene/                       Escena 3D: Canvas, cámara con encuadre automático, iluminación y sombra
    character/                   Personaje: rutas de recursos, carga/normalización del GLB y componente
    config/app.ts                Nombre, colores y base path (compartido con vite.config.ts)
    config/pwa.ts                Manifest y service worker (vite-plugin-pwa)
    pwa/registerServiceWorker.ts Registro del SW y comprobación de actualizaciones
    styles/index.css             Tailwind y estilos base (sin scroll, zoom ni selección)
    utils/                       Detección de WebGL y bloqueo de gestos de zoom en iOS
scripts/
  generate-icons.mjs             Genera los iconos desde el PNG del personaje
  copy-draco.mjs                 Copia el decodificador Draco de three a client/public/draco/
  spa-fallback.mjs               Post-build: 404.html y .nojekyll
  publish-root.mjs               Copia dist/ a la raíz del repo
index.html, 404.html, assets/,   Build publicado (lo genera `pnpm run deploy`; no se edita a mano)
icons/, sw.js, …  .pages-manifest.json
```

El código fuente está en `client/` para que el build publicado en la raíz no pise el `index.html` fuente.

### Escena 3D

- **Encuadre automático**: el modelo se normaliza (centrado en el origen, altura 1, escala uniforme) y la cámara frontal fija se coloca a la distancia justa para que ocupe como máximo el 55 % del alto y el 70 % del ancho de la pantalla, sea cual sea la relación de aspecto. Se ajusta en `src/scene/sceneConfig.ts`.
- **Iluminación**: entorno procedural de Drei (`Lightformer`, sin descargar HDR, funciona offline), luz principal, relleno y contraluz; tone mapping neutro para respetar los colores del modelo.
- **Sombra suave**: `ContactShadows` calculada una sola vez.
- **Batería**: `frameloop="demand"` (solo se renderiza al cargar o al cambiar el tamaño), `dpr` limitado a 2, sin shadow maps, `powerPreference: 'low-power'`.
- **Respaldo**: si WebGL no está disponible o el GLB falla al cargar, se muestra `personaje.png`.

## PWA

- Manifest con `start_url`, `scope` e `id` en `/testPWA/`, modo `standalone`, orientación vertical e iconos normales y _maskable_.
- `apple-touch-icon` de 180×180 con fondo opaco para iOS.
- Service worker de Workbox que precachea **todo** el build, incluidos `personaje.glb` y `personaje.png`: tras la primera carga completa la app funciona sin conexión.
- **Actualizaciones** (`registerType: 'autoUpdate'`): la app comprueba si hay un despliegue nuevo al abrirse, al volver a primer plano y cada hora. Si lo hay, el nuevo service worker toma el control y la página se recarga sola. No hace falta borrar y reinstalar la app.
  - Los ficheros sin hash en el nombre (como el GLB) se versionan por contenido: si sustituyes el modelo, la app instalada descargará el nuevo en el siguiente despliegue.
  - Cuando el juego tenga estado en memoria (partidas, etc.), conviene cambiar a `registerType: 'prompt'` y mostrar un aviso «Actualizar».

## Despliegue (GitHub Pages · Deploy from a branch)

GitHub Pages sirve tal cual los ficheros de la raíz de `main`, **sin GitHub Actions**. Por eso el build (`index.html`, `404.html`, `assets/`, `icons/`, `sw.js`, `manifest.webmanifest`, `.nojekyll`…) se versiona en la raíz, junto al código.

```bash
pnpm check
pnpm run deploy
git add -A && git commit -m "deploy: <qué has cambiado>" && git push
```

`pnpm run deploy` compila `client/` con la base `/testPWA/` y copia `dist/` a la raíz del repo. Solo sustituye lo que publicó la vez anterior (lo apunta en `.pages-manifest.json`) y nunca toca el código fuente. Los ficheros compilados de la raíz no se editan a mano.

GitHub Pages publica el commit en 1–2 minutos. La app instalada se actualiza sola la próxima vez que se abra o vuelva a primer plano.

### Configurar GitHub Pages (una sola vez)

1. Abre https://github.com/GuillermoRiveraGallego/testPWA/settings/pages
2. **Build and deployment → Source**: **Deploy from a branch**.
3. **Branch**: `main` y carpeta **`/ (root)`** → **Save**.

Detalles:

- **Base path**: `vite.config.ts` usa `VITE_BASE` (por defecto `/testPWA/`) para assets, manifest, service worker y rutas.
- **Rutas inexistentes**: Pages no tiene reescrituras, así que el build copia `index.html` a `404.html`; cualquier URL bajo `/testPWA/` carga la app.
- **`.nojekyll`**: evita que Pages procese el sitio con Jekyll.

## Instalar en el móvil

### iPhone / iPad (Safari)

1. Abre https://guillermoriveragallego.github.io/testPWA/ en **Safari**.
2. Espera a que aparezca el personaje (la primera vez se descargan ~7 MB en total, modelo 3D incluido).
3. Pulsa **Compartir** → **Añadir a pantalla de inicio** → **Añadir**.
4. Ábrela desde el icono: se ejecuta a pantalla completa, sin barras del navegador, y funciona sin conexión.

### Android (Chrome)

1. Abre la URL en **Chrome**.
2. Menú **⋮** → **Instalar aplicación** (o **Añadir a pantalla de inicio**).

## Notas

- El modelo `personaje.glb` (~3 MB) está comprimido con **Draco** (geometría) y **WebP** (texturas). Si lo vuelves a exportar, sustitúyelo en `client/public/assets/character/` (no en `assets/` de la raíz, que es el build publicado) y ejecuta `pnpm run deploy`.
- El decodificador Draco no se versiona: `scripts/copy-draco.mjs` lo copia desde `three` a `client/public/draco/` antes de cada `pnpm dev` y `pnpm build`. Se sirve desde la propia app y se precachea, así que funciona offline y no depende del CDN de Google que usa Drei por defecto.
- Sin backend, base de datos ni autenticación: es una web estática.
