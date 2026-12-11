# mysterPou

Videojuego de mascota virtual 3D en forma de PWA, pensado para el móvil. El repositorio, la URL de GitHub Pages y los identificadores internos mantienen el nombre original `testPWA`.

**App:** https://guillermoriveragallego.github.io/testPWA/

## Stack

React 19 · TypeScript 6 · Vite 8 · pnpm · Three.js · React Three Fiber · Drei · Tailwind CSS 4 · vite-plugin-pwa (Workbox) · Supabase (`@supabase/supabase-js`) · ESLint · Prettier.

> TypeScript está fijado en 6.0.x porque `typescript-eslint` todavía no es compatible con TypeScript 7.

## Desarrollo

Requisitos: Node 24 (ver `.nvmrc`) y pnpm 12 (`corepack enable` o `npm i -g pnpm`).

```bash
pnpm install
cp .env.example .env.local   # y rellena los datos de Supabase (ver sección Supabase)
pnpm dev                      # http://localhost:5173/testPWA/
```

Desde el móvil en la misma wifi: `http://<IP-del-PC>:5173/testPWA/`.

| Comando               | Qué hace                                                            |
| --------------------- | ------------------------------------------------------------------- |
| `pnpm dev`            | Servidor de desarrollo con recarga en caliente (sin service worker) |
| `pnpm build`          | Comprueba tipos y compila en `dist/` (con `404.html` y `.nojekyll`) |
| `pnpm preview`        | Sirve el build en http://localhost:4173/testPWA/ (con SW)           |
| `pnpm run deploy`     | Compila y publica el build en la raíz del repo para GitHub Pages    |
| `pnpm typecheck`      | TypeScript                                                          |
| `pnpm lint`           | ESLint                                                              |
| `pnpm format`         | Formatea con Prettier                                               |
| `pnpm format:check`   | Comprueba el formato                                                |
| `pnpm check`          | `typecheck` + `lint` + `format:check`                               |
| `pnpm icons`          | Regenera los iconos de la PWA a partir del PNG del personaje        |
| `pnpm supabase:check` | Comprueba la conexión con Supabase usando `.env.local`              |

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
    App.tsx                      Elige la pantalla según la sesión (arranque, acceso o juego)
    auth/                        Autenticación: AuthProvider (estado de sesión), arranque, validación y mensajes de error
    screens/                     Pantallas: arranque (BootScreen), acceso (AuthScreen) y juego (GameScreen)
    components/                  Interfaz: AppShell, carga, respaldo, menú de cuenta, aviso sin conexión, corazones, título de habitación
    components/hud/              Barra superior: nivel y experiencia, monedas, cuenta y necesidades
    components/nav/              Navegación inferior entre habitaciones
    components/icons/            Iconos del juego (SVG propios, estilo común)
    game/                        Datos del juego: habitaciones (rooms.ts) y valores provisionales (placeholderStats.ts)
    rooms/                       Habitaciones en CSS/SVG: base común, colocación (roomLayout.ts) y una escena por habitación
    hooks/                       Hooks reutilizables (estado de conexión)
    scene/                       Escena 3D: Canvas, cámara con encuadre automático, iluminación y sombra
    character/                   Personaje: carga/normalización del GLB, componente, animador (PetAnimator) y eventos
    config/app.ts                Nombre, colores y base path (compartido con vite.config.ts)
    config/pwa.ts                Manifest y service worker (vite-plugin-pwa)
    pwa/registerServiceWorker.ts Registro del SW y comprobación de actualizaciones
    styles/index.css             Tailwind y estilos base (sin scroll, zoom ni selección)
    services/supabase/           Backend: cliente de Supabase, configuración, tipos de la BD y comprobación de conexión
    utils/                       Detección de WebGL y bloqueo de gestos de zoom en iOS
scripts/
  generate-icons.mjs             Genera los iconos desde el PNG del personaje
  copy-draco.mjs                 Copia el decodificador Draco de three a client/public/draco/
  check-supabase.mjs             Comprueba la conexión con Supabase (`pnpm supabase:check`)
  spa-fallback.mjs               Post-build: 404.html y .nojekyll
  publish-root.mjs               Copia dist/ a la raíz del repo
index.html, 404.html, assets/,   Build publicado (lo genera `pnpm run deploy`; no se edita a mano)
icons/, sw.js, …  .pages-manifest.json
```

El código fuente está en `client/` para que el build publicado en la raíz no pise el `index.html` fuente.

### Escena 3D

- **Encuadre automático**: el modelo se normaliza (centrado en el origen, altura 1, escala uniforme) y la cámara frontal fija se coloca a la distancia justa para que ocupe como máximo el 44 % del alto y el 56 % del ancho del escenario (la zona entre la barra superior y la navegación). Se ajusta en `src/scene/sceneConfig.ts`.
- **Una sola instancia**: el lienzo WebGL está memorizado; cambiar de habitación no lo vuelve a renderizar ni recarga el GLB.
- **Iluminación**: entorno procedural de Drei (`Lightformer`, sin descargar HDR, funciona offline), luz principal, relleno y contraluz; tone mapping neutro.
- **Sombra suave**: textura de degradado generada en memoria, sobre el suelo; se encoge y aclara al saltar.
- **Batería**: `frameloop="demand"`; el personaje pide fotogramas a **30 FPS en reposo** y **60 FPS** mientras se interactúa (y nada con la app en segundo plano). `dpr` limitado a 2, sin shadow maps.
- **Suelo de la habitación**: la escena publica la posición de los pies y el tamaño de la mascota como variables CSS (`--floor-y`, `--pet-h`) y los fondos se colocan respecto a ellas, sin re-renderizar React.
- **Respaldo**: si WebGL no está disponible o el GLB falla al cargar, se muestra `personaje.png`.

### Vida de la mascota (`character/PetAnimator.ts`)

El GLB no tiene huesos: el rig son nodos con pivote (`Gatito`, `Oreja_D/I`, `Iris_D/I`, `Pupila_D/I`, `Parpado_D/I`) y la boca tiene morph targets (`Abierta`, `O`, `Triste`). El modelo no se modifica: solo se mueven esos nodos.

| Comportamiento                             | Cómo                                                                                                            |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Respiración                                | Clip `Respirar` en bucle, **aditivo** (se suma a cualquier otro clip)                                           |
| Parpadeo                                   | Clip `Parpadeo` cada 2,4–6,2 s al azar, a veces doble                                                           |
| Mirada                                     | Los iris siguen al dedo o al cursor en toda la pantalla (giro suavizado y limitado)                             |
| Miradas espontáneas                        | Sin interacción: movimientos rápidos de ojos a puntos aleatorios y, de vez en cuando, el clip `Mirar_alrededor` |
| Orejas                                     | Clip `Orejas` de vez en cuando y al cambiar de habitación                                                       |
| Tocarla                                    | Clip `Feliz` (aplastar/estirar, boca abierta, pupilas dilatadas) + saltito + corazón                            |
| Acariciarla (arrastrar el dedo sobre ella) | Ojos cerrados de gusto, boca sonriente, orejas relajadas, se inclina hacia la mano y salen corazones            |
| Transiciones                               | Fundidos entre clips y suavizado exponencial de las capas procedurales                                          |

Cada fotograma se restaura lo que escribió el mixer en el fotograma anterior antes de aplicar las capas procedurales, así nunca se acumulan ni deforman el modelo. Con «Reducir movimiento» activado en el sistema no hay saltitos ni miradas espontáneas.

Clips del GLB aún sin usar, reservados para cuando haya necesidades: `Comer`, `Triste`, `Sorpresa`, `Dormir`.

### Interfaz del juego

- **Barra superior**: nivel y experiencia, monedas (el «+» lleva a la Tienda), cuenta y las cuatro necesidades (hambre, higiene, felicidad, energía) con anillos de progreso; una necesidad baja (< 30 %) late en rojo. **Valores provisionales** en `src/game/placeholderStats.ts`: todavía no hay lógica ni persistencia.
- **Navegación inferior**: Cocina, Baño, Juegos, Dormitorio y Tienda, cada una con su color; el botón activo se eleva y se rellena.
- **Habitaciones** (`src/rooms/`): solo CSS y SVG propios, sin imágenes externas. Pared con papel pintado, suelo en perspectiva, muebles y un detalle animado (vapor, burbujas, estrellas, destellos). Al cambiar, la nueva aparece con un fundido; nunca hay más de dos montadas.

## PWA

- Manifest con `start_url`, `scope` e `id` en `/testPWA/`, modo `standalone`, orientación vertical e iconos normales y _maskable_.
- `apple-touch-icon` de 180×180 con fondo opaco para iOS.
- Service worker de Workbox que precachea **todo** el build, incluidos `personaje.glb` y `personaje.png`: tras la primera carga completa la app funciona sin conexión.
- **Actualizaciones** (`registerType: 'autoUpdate'`): la app comprueba si hay un despliegue nuevo al abrirse, al volver a primer plano y cada hora. Si lo hay, el nuevo service worker toma el control y la página se recarga sola. No hace falta borrar y reinstalar la app.
  - Los ficheros sin hash en el nombre (como el GLB) se versionan por contenido: si sustituyes el modelo, la app instalada descargará el nuevo en el siguiente despliegue.
  - Cuando el juego tenga estado en memoria (partidas, etc.), conviene cambiar a `registerType: 'prompt'` y mostrar un aviso «Actualizar».

## Supabase (backend)

Supabase será el backend del juego (jugadores, mascotas, progreso, monedas, inventario…), sin servidor propio. De momento hay **autenticación con correo y contraseña** (ver sección siguiente) y **todavía no hay tablas**.

### Configuración

Las variables viven en `.env.local` en la raíz del repo (no se versiona; la plantilla es `.env.example`):

```env
VITE_SUPABASE_URL=https://wloyjhrurbidsxfvkxjp.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
```

Se obtienen en Supabase → _Project Settings → API Keys_ (o el botón _Connect_). Vite las **incrusta en el bundle al compilar**, así que `.env.local` tiene que existir en el equipo desde el que se ejecuta `pnpm run deploy`. Si falta, el build avisa y la app funciona igual, pero sin Supabase.

Comprobar la conexión: `pnpm supabase:check` (valida la configuración, el servicio de Auth y la API REST).

### Uso en el código

```ts
import { getSupabase, isSupabaseConfigured } from '../services/supabase';

const supabase = getSupabase(); // cliente único, creado la primera vez que se pide
```

- `client/src/services/supabase/keys.ts`: valida URL y clave (también la usan `vite.config.ts` y el script de comprobación).
- `env.ts`: lee las variables de entorno.
- `client.ts`: cliente único tipado con `Database`. supabase-js guarda la sesión en `localStorage` (clave `testpwa-auth`) y renueva los tokens solo.
- `database.types.ts`: tipos de la base de datos. Cuando haya tablas, se regeneran con:
  ```bash
  pnpm dlx supabase gen types typescript --project-id wloyjhrurbidsxfvkxjp > client/src/services/supabase/database.types.ts
  ```
- `health.ts`: `checkSupabaseConnection()` consulta el estado del servicio sin necesitar tablas.

### Offline y service worker

El service worker **nunca cachea** peticiones a Supabase (`*.supabase.co` → `NetworkOnly`): los datos del jugador y las sesiones siempre vienen de la red. La escena del personaje sigue funcionando sin conexión; lo que dependa de Supabase tendrá que gestionar el modo offline explícitamente.

### Seguridad

- El repositorio y la web son públicos: **solo** se usa la _Publishable key_ (`sb_publishable_…`), pública por diseño.
- **Nunca** la _Secret key_ (`sb_secret_…`) ni la antigua `service_role`: la app y el build se niegan a usarlas (el build falla si aparecen en `.env.local`).
- Todas las tablas futuras deben tener **RLS** activado con políticas específicas (cada jugador solo accede a sus datos).
- Las operaciones sensibles (conceder monedas, recompensas, subir de nivel…) se validarán **en Supabase** (funciones SQL/RPC o Edge Functions), nunca confiando en el cliente.

## Autenticación de jugadores (correo y contraseña)

Supabase Auth nativo con **correo y contraseña**, sin proveedores externos ni envío de correos: todo funciona solo con este código, Supabase y GitHub Pages. Las contraseñas las gestiona Supabase Auth (nunca se guardan en tablas propias). El identificador del jugador es `user.id` (UUID de Supabase Auth): es el que usarán las futuras mascotas y partidas.

### Flujo

1. `BootScreen` (indicador de carga) mientras se comprueba la sesión guardada. Si hay sesión, nunca se llega a pintar la pantalla de acceso.
2. Con sesión → `GameScreen` (la escena 3D + botón de cuenta arriba a la derecha).
3. Sin sesión → `AuthScreen`, con dos pestañas:
   - **Entrar**: correo y contraseña.
   - **Crear cuenta**: correo, contraseña y repetir contraseña. Al registrarse se entra directamente al juego.
4. Validación en el formulario antes de llamar a Supabase: correo con formato válido (se guarda en minúsculas y sin espacios), contraseña de **8 a 72 caracteres** y confirmación igual. Supabase vuelve a validarlo todo.

### Sesión, conexión y seguridad

- **Persistencia y renovación** (como Clash Royale): se entra una vez; supabase-js guarda la sesión en el dispositivo (`persistSession`) y renueva los tokens sola (`autoRefreshToken`). No se guardan tokens a mano.
- **Validación**: al arrancar, al recuperar la conexión y al volver a primer plano tras 10 min se valida la sesión con el servidor (`getUser`), así se detectan sesiones revocadas.
- **Sin conexión**: los errores de red **no** cierran la sesión; el jugador sigue jugando. Solo se cierra si el jugador lo pide o si el servidor rechaza la sesión (caducada, revocada, usuario eliminado), mostrando «Tu sesión ha caducado».
- **Recuperación**: si el token caducó estando sin red, supabase-js reintenta la renovación como mucho una vez por minuto, así que puede tardar hasta ~60 s en revalidarse al volver la conexión. Si el token seguía vigente, es inmediato.
- **Operaciones remotas**: solo con sesión validada **y** conexión. Toda futura llamada autenticada debe usar `requireRemoteSession()` (o comprobar `remoteAvailable`) de `useAuth()`; si no, lanza `RemoteUnavailableError`. Sin conexión tampoco se puede entrar ni registrarse.
- **Errores**: credenciales incorrectas, cuenta ya existente, contraseña débil (con el motivo que indique Supabase), demasiados intentos, sin conexión… se muestran con mensajes claros (`client/src/auth/authErrors.ts`). Ante credenciales incorrectas no se indica si el correo existe.
- **Intentos abusivos**: los limita Supabase Auth (límites por IP de inicio de sesión y registro, configurables en _Authentication → Rate Limits_). La app muestra «Demasiados intentos» y desactiva el botón mientras hay una petición en curso.
- **Cerrar sesión**: menú de cuenta → «Cerrar sesión». Cierra solo este dispositivo (`scope: 'local'`) y funciona también sin conexión.

```ts
import { useAuth } from '../auth';

const { user, remoteAvailable, requireRemoteSession } = useAuth();
```

### Configuración en Supabase (una sola vez)

En el panel de Supabase del proyecto:

1. _Authentication → Sign In / Providers → **Email**_:
   - **Enable Email provider**: activado.
   - **Confirm email**: **desactivado**. Así el registro devuelve la sesión al momento y no se envía ningún correo (no hace falta servidor de correo).
   - **Secure email change** / **Secure password change**: pueden quedarse como estén (la app no los usa).
   - **Minimum password length**: **8**.
   - **Password requirements**: opcional (p. ej. letras y números). La app muestra el motivo que devuelva Supabase.
2. _Authentication → Sign In / Providers_ (ajustes generales): **Allow new users to sign up**: activado.
3. _Authentication → Rate Limits_: deja los valores por defecto (o ajústalos). Son la protección contra intentos abusivos.

Comprobación rápida (lectura pública de la configuración):

```bash
curl -s -H "apikey: <publishable key>" https://wloyjhrurbidsxfvkxjp.supabase.co/auth/v1/settings
```

Debe mostrar `"mailer_autoconfirm": true` (= «Confirm email» desactivado). Si sigue en `false`, el registro crea la cuenta pero no puede entrar: la app muestra «No se ha podido activar la cuenta».

### Limitaciones conocidas (por no usar correo)

- **No hay recuperación de contraseña.** Si un jugador la olvida, solo se puede resolver desde el panel de Supabase (_Authentication → Users_: borrar el usuario para que vuelva a registrarse). La pantalla de registro lo avisa.
- **Los correos no se verifican**: cualquiera puede registrarse con un correo que no sea suyo (aunque solo puede usarse una vez). Cuando haya proveedor de correo se podrá activar la confirmación y la recuperación.

### Notas sobre móviles

- **iPhone**: la app instalada en la pantalla de inicio tiene **su propio almacenamiento**, separado de Safari: hay que entrar una vez dentro de la app instalada (aunque ya se haya hecho en Safari).
- **Android**: la app instalada comparte almacenamiento con Chrome.

## Despliegue (GitHub Pages · Deploy from a branch)

GitHub Pages sirve tal cual los ficheros de la raíz de `main`, **sin GitHub Actions**. Por eso el build (`index.html`, `404.html`, `assets/`, `icons/`, `sw.js`, `manifest.webmanifest`, `.nojekyll`…) se versiona en la raíz, junto al código.

```bash
pnpm check
pnpm run deploy        # requiere .env.local (Supabase)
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
2. Espera a que aparezca el personaje (la primera vez se descargan ~4,6 MB en total, modelo 3D incluido).
3. Pulsa **Compartir** → **Añadir a pantalla de inicio** → **Añadir**.
4. Ábrela desde el icono: se ejecuta a pantalla completa, sin barras del navegador.
5. Crea tu cuenta o entra con tu correo y contraseña **dentro de la app instalada** (tiene su propio almacenamiento, separado de Safari). A partir de ahí entra directamente y funciona sin conexión.

### Android (Chrome)

1. Abre la URL en **Chrome**.
2. Menú **⋮** → **Instalar aplicación** (o **Añadir a pantalla de inicio**).

## Notas

- El modelo `personaje.glb` (~85 KB) tiene la geometría comprimida con **Draco** e incluye animaciones (respirar, parpadear, comer, emociones…) que todavía no se reproducen. Si lo vuelves a exportar, sustitúyelo en `client/public/assets/character/` (no en `assets/` de la raíz, que es el build publicado) y ejecuta `pnpm run deploy`.
- El decodificador Draco no se versiona: `scripts/copy-draco.mjs` lo copia desde `three` a `client/public/draco/` antes de cada `pnpm dev` y `pnpm build`. Se sirve desde la propia app y se precachea, así que funciona offline y no depende del CDN externo que usa Drei por defecto.
- La web es estática (GitHub Pages); el backend será Supabase (ver sección Supabase).
