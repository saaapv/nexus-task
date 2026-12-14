# Arquitectura

Nexus Tasks es una SPA en JavaScript vanilla con módulos ES, sin framework ni build obligatorio. Todo el estado vive en **un store** inmutable con pub/sub. La interfaz se pinta con **plantillas puras** (modelo → HTML) y los eventos se manejan por **delegación** con atributos `data-*`.

## Capas

Las dependencias van en una sola dirección: cada capa puede usar las de debajo, nunca las de arriba.

```
┌─────────────────────────────────────────────────────────────────┐
│ app.js            arranque, router, suscripción al store,       │
│                   tema, atajos, Ajustes                         │
├─────────────────────────────────────────────────────────────────┤
│ modules/          dominio + vistas                              │
│   tasks · habits · dashboard · notifications · (reminders)      │
├─────────────────────────────────────────────────────────────────┤
│ ui/               presentación genérica (sin reglas de negocio) │
│   render · modals · forms · layout · animations · a11y          │
├─────────────────────────────────────────────────────────────────┤
│ core/             infraestructura                               │
│   store · storage · router · eventBus                           │
├─────────────────────────────────────────────────────────────────┤
│ utils/            funciones puras                               │
│   dates · validators · helpers          (+ src/icons/icons.js)  │
└─────────────────────────────────────────────────────────────────┘
```

| Capa | Puede importar | No puede importar |
| --- | --- | --- |
| `app.js` | todo | — |
| `modules/` | `core/`, `ui/`, `utils/`, `icons/` y otros módulos | `app.js` |
| `ui/` | `core/`, `utils/`, `icons/` y otros `ui/` | `modules/`, `app.js` |
| `core/` | `utils/` y otros `core/` | `ui/`, `modules/`, `app.js` |
| `utils/` | otros `utils/` y librerías (date-fns) | todo lo demás |

> `ui/` nunca conoce el dominio: recibe modelos ya calculados y devuelve HTML o abre capas. Quien sabe qué es una "tarea" es `modules/`.

### `core/`: infraestructura

| Archivo | Responsabilidad |
| --- | --- |
| `store.js` | Estado único e inmutable (congelado con `Object.freeze`). Métodos que validan y aplican las reglas de negocio (`addTask`, `setTaskStatus`, `toggleHabitToday`…), `subscribe(fn)` y persistencia con debounce. |
| `storage.js` | Envoltorio de `localStorage`: prefijo `nexus-tasks:`, JSON con try/catch, sobre versionado `{ version, savedAt, data }`, migraciones, copia de seguridad `*.backup` y respaldo en memoria si no se puede guardar. |
| `router.js` | Router por hash (`#/board`). `register(name, view)` (el orden es el del menú), `start()`, `go(name)`, `current`, `routes()` y `onChange(fn)`. |
| `eventBus.js` | Pub/sub para eventos de interfaz que no son datos: `app:ready`, `reminder:fired` y `notifications:permission`. |

### `modules/`: dominio y vistas

| Archivo | Responsabilidad |
| --- | --- |
| `tasks.js` | Vistas **Tablero** y **Lista**, filtros, formulario de tarea, menú ⋮, slider, subtareas, SortableJS, teclado en el Kanban, confeti al completar, estadísticas para el menú. |
| `habits.js` | Vista **Hábitos**: heatmap, "Hecho hoy", rachas y avisos de hitos. |
| `dashboard.js` | Vista **Panel**: KPIs, gráfico (Chart.js) y entrada animada. Solo lee datos. |
| `notifications.js` | Toasts, recordatorios (revisión periódica y `fire()`), permiso, sonido, panel de la campana. |
| `reminders.js` | Solo una nota de referencia: los recordatorios viven en cada tarea y los avisos en `notifications.js`. |

### `ui/`: presentación

| Archivo | Responsabilidad |
| --- | --- |
| `render.js` | Plantillas puras: modelo → HTML. Todo texto del usuario pasa por `escapeHtml`. Metadatos de presentación (`STATUS_META`, `CATEGORY_META`…). |
| `modals.js` | Modal accesible, confirmación, menú contextual y popover. |
| `forms.js` | Formularios de tarea y hábito con validación en vivo (mismas reglas que el store). |
| `layout.js` | Modo del menú lateral según el ancho: contraído, overlay y cajón con trampa de foco. |
| `animations.js` | Todo el movimiento y el estado "reducir movimiento". Carga las librerías de animación bajo demanda. |
| `a11y.js` | `announce()`: mensajes para lectores de pantalla. |

### `utils/`: funciones puras

| Archivo | Responsabilidad |
| --- | --- |
| `dates.js` | Claves de día `YYYY-MM-DD` en hora local, comparaciones y formatos en español (date-fns). |
| `validators.js` | Listas cerradas (`TASK_STATUSES`, `TASK_CATEGORIES`…), límites (`TASK_LIMITS`) y validación de tarea y hábito. |
| `helpers.js` | `uuid`, `debounce`, `throttle`, `clamp`, `formatNumber`, `escapeHtml`. |

## Flujo de datos: UI → store → storage

Un solo sentido: la interfaz **nunca** modifica el DOM a partir de lo que el usuario hizo; pide un cambio al store y se vuelve a pintar a partir del estado nuevo.

```
  ┌──────────────────────────── NAVEGADOR ────────────────────────────┐
  │                                                                   │
  │  ① El usuario hace clic, arrastra o pulsa una tecla               │
  │     <button data-task-action="toggle-done" data-task-id="…">      │
  │                     │                                             │
  │                     ▼                                             │
  │  ② modules/tasks.js  (listener delegado en document)              │
  │     lee los data-*  →  store.setTaskStatus(id, 'done')            │
  │                     │                                             │
  │                     ▼                                             │
  │  ③ core/store.js                                                  │
  │     ├─ validateTask()        ¿datos válidos?         ──✗──► { ok:false, errors }
  │     ├─ reglas de negocio     done ⇒ progreso 100,              │  (el módulo
  │     │                        completedAt, subtareas…           │   muestra un aviso)
  │     ├─ estado nuevo          objetos nuevos + deepFreeze       │
  │     └─ emit(change)          { type:'task:status', id, from, to }
  │            │                                     │                │
  │            │ ④ notifica a los suscriptores       │ ⑤ programa el guardado
  │            ▼                                     ▼                │
  │  app.js  subscribe(fn(state, change))      debounce 200 ms        │
  │   ├─ renderSidebarNow(state)  (contadores)       │  (o al instante│
  │   ├─ captureFocus()                              │   al ocultar o │
  │   ├─ view.update(state)  ──► render.js ──► DOM   │   cerrar)      │
  │   └─ restoreFocus()                              │                │
  │                                                  ▼                │
  │  tasks.js  subscribe  →  ¿pasó a done?     core/storage.js        │
  │            → celebrate() (confeti)         saveVersioned('state') │
  │                                                  │                │
  │                                                  ▼                │
  │                                   localStorage["nexus-tasks:state"]
  │                                   { version: 3, savedAt, data }   │
  └───────────────────────────────────────────────────────────────────┘
```

Al **cargar**, el camino es el inverso:

```
localStorage["nexus-tasks:state"]
   └─► storage.loadVersioned('state', { version: STATE_VERSION, migrations: MIGRATIONS })
          ├─ sin datos ............... estado inicial
          ├─ versión anterior ........ migraciones 1 → 2 → 3, se guarda
          ├─ versión futura / JSON roto ► estado inicial + copia en "nexus-tasks:state.backup"
          └─► normalize()  (interno de store.js: rellena campos que falten)  ──► store.getState()
```

Reglas que mantienen el flujo sencillo:

- **Una sola fuente de verdad:** el estado del store. El DOM es solo su reflejo.
- **El estado es inmutable:** `getState()` devuelve objetos congelados; asignarles algo lanza `TypeError` (los módulos ES son estrictos). Para cambiar datos, siempre un método del store.
- **Los métodos del store no lanzan errores** de validación: devuelven `{ ok, errors, … }`. La vista decide cómo mostrarlo.
- **Vista previa sin store:** el slider de progreso pinta en vivo durante el arrastre (`input`) y solo llama al store al soltar (`change`).
- **`eventBus`** no lleva datos de dominio; solo avisos de interfaz (`app:ready`, `reminder:fired`, `notifications:permission`).

## Arranque (`app.js → boot()`)

```
store.init()              carga + migra + normaliza el estado
initMotion()              "reducir movimiento"; pide GSAP/ScrollTrigger/SplitType en paralelo
initLayout()              modo del menú lateral (desktop / tablet / mobile)
applyTheme()              clase dark|light en <html> y theme-color
router.register(…)        dashboard · board · list · habits   (orden = menú y atajos 1–4)
initTaskActions()         listeners delegados de tareas
initHabitActions()        listeners delegados de hábitos
initShortcuts()           N, /, T, ?, 1–9
store.subscribe(…)        re-pintar sidebar + vista activa en cada cambio
seedIfEmpty()             3 tareas de ejemplo en el primer arranque (antes de pintar)
router.onChange(onRouteChange) + router.start()   monta la vista inicial
initNotifications()       cuando el navegador queda libre (máx. 1 s)
window.nexus = { store, router, eventBus }
```

## Vistas

El router monta **una** vista en `main#view-root`. Una vista es un objeto con este contrato (detalle y ejemplo en [CONTRIBUTING.md](CONTRIBUTING.md#añadir-una-vista-nueva)):

```js
{
  title: 'Tablero',            // topbar, menú y <title>
  icon: 'board',               // nombre en src/icons/icons.js
  eyebrow: 'Kanban',           // línea pequeña del topbar
  mount(root) {},              // al entrar
  update(state) {},            // en cada cambio del store (mientras está montada)
  unmount() {},                // al salir
}
```

Al cambiar de vista, `app.js` llama a `onRouteChange`:
- envuelve el cambio en una **View Transition** (si hay soporte y movimiento completo), con dirección según el orden del menú;
- llama a `unmount()` de la anterior y a `mount()` de la nueva;
- re-pinta el topbar y el menú, y lleva el foco a `#view-root`.

Tras cada `update()`, `app.js` **restaura el foco** del elemento que lo tenía (lo encuentra por sus atributos `data-*`), así un re-render no hace perder el sitio a quien usa teclado.

## Mapa del HTML

```
body
├── a.skip-link                "Saltar al contenido"
├── .app-bg                    fondo decorativo (aria-hidden)
├── #app.app                   grid: sidebar + contenido
│   ├── aside#sidebar          ← renderSidebar()        (ui/layout.js decide su modo)
│   ├── .nav-scrim             capa oscura del menú desplegado
│   └── .app-main
│       ├── header#topbar      ← renderTopbar()
│       └── main#view-root     ← vista activa
├── #modal-root                ← ui/modals.js (modal, menú contextual, popover)
├── #toast-root                ← modules/notifications.js (aria-live)
└── #a11y-live                 ← ui/a11y.js announce()  (aria-live, oculto)
```

`index.html` también tiene:
- el *import map* para el modo sin Vite;
- un script inline que aplica el tema guardado **antes** del primer pintado (sin parpadeo);
- otro script inline, al final, que muestra un aviso (`.boot-error`) si la app no arranca: abierta con `file://` o sin acceso al CDN en el modo sin Vite;
- la precarga de la fuente Inter.

## Dependencias y carga

| Librería | Uso | Dónde | Cuándo se carga |
| --- | --- | --- | --- |
| date-fns + locale `es` | Fechas | `utils/dates.js` | En el paquete inicial |
| SortableJS | Arrastrar en el Kanban | `modules/tasks.js` | Al abrir el Tablero |
| Chart.js (barras, ejes, tooltip) | Gráfico del panel | `modules/dashboard.js` | Cuando el gráfico está a punto de verse |
| GSAP + ScrollTrigger, SplitType | Reveal, contadores, título, botón magnético | `ui/animations.js` | En paralelo al arrancar, sin bloquear el pintado; nunca con movimiento reducido |
| Lenis | Scroll suave | `ui/animations.js` | Solo con ratón o trackpad y movimiento completo |
| canvas-confetti | Confeti | `ui/animations.js` | Precarga cuando el navegador está libre |

- **Con Vite** se resuelven desde `node_modules`, y las de carga diferida (`import()`) van en archivos aparte.
- **Sin Vite**, el *import map* de `index.html` las pide a jsDelivr con versiones fijadas.

**Al añadir una librería**, ponla en `package.json` **y** en el *import map*.

## CSS

`src/css/main.css` importa en orden de cascada:

| Archivo | Contenido |
| --- | --- |
| `fonts.css` | `@font-face` de las fuentes locales (`font-display: swap`) |
| `variables.css` | Tokens: tipografía, espaciado 4/8/12/16/24/32/48/64, radios, layout, z-index, duraciones, colores y sombras de ambos temas |
| `base.css` | Reset, tipografía global, scrollbar, `:focus-visible`, skip link, utilidades (`.sr-only`) |
| `layout.css` | Grid del shell, sidebar (rail / overlay / cajón), topbar y breakpoints |
| `components.css` | Todos los componentes (numerados por secciones) |
| `animations.css` | Keyframes, fondo animado, hero, View Transitions, entrada de barras y movimiento reducido |

### Temas y contraste

- El tema oscuro va en `:root, html.dark`; `html.light` solo sobrescribe tokens.
- Los componentes nunca usan colores literales, siempre `var(--color-*)`.
- Cada color de estado tiene dos versiones:
  - la base (`--color-success`) para rellenos, bordes e iconos;
  - la **tinta** (`--color-success-text`) para texto, con ≥ 4,5:1 sobre todas las superficies.
- `--color-focus` es el contorno de foco (≥ 3:1).
- La preferencia se guarda en `settings.theme` (`system` | `dark` | `light`); "system" sigue `prefers-color-scheme` en vivo.

### Responsive

`ui/layout.js` decide el modo con `matchMedia` y lo expone en `<html>`. `layout.css` solo reacciona a esas clases:

| Atributo / clase | Cuándo |
| --- | --- |
| `data-layout="desktop\|tablet\|mobile"` | Siempre (> 1200 px · 768–1200 px · < 768 px) |
| `.nav-rail` | Menú compacto de iconos (escritorio contraído o tablet cerrado) |
| `.nav-open` | Menú desplegado como overlay (tablet) o cajón (móvil); `.app-main` queda `inert` |

## Rendimiento y movimiento

- **Compositor primero:** solo se animan `transform` y `opacity`. El fondo y el hero se trasladan, no se re-pintan.
- **Un solo bucle:** Lenis lo mueve `gsap.ticker`, y cada scroll actualiza ScrollTrigger.
- **Entradas una sola vez por vista.** Los cambios durante la entrada del panel (~1,3 s) se agrupan; si el modelo no cambió, no se re-pinta.
- **Pausas:** el fondo animado arranca tras la carga y se congela durante el scroll, el arrastre y el cambio de vista.
- **Puntero:** un único `pointermove` limitado con `requestAnimationFrame`, que lee y luego escribe (sin *layout thrashing*).
- **Movimiento reducido:** `prefersReducedMotion()` = sistema **o** `settings.motion === 'reduce'`. Se añade la clase `html.reduce-motion` y no se carga ni ejecuta ninguna animación no esencial.

Resultados de Lighthouse y accesibilidad: [CHANGELOG.md](CHANGELOG.md).
