# Nexus Tasks

Gestor personal de **tareas**, **hábitos** y **recordatorios**. Hecho con HTML, CSS y JavaScript vanilla (módulos ES), sin frameworks. Funciona en el navegador y guarda todo en `localStorage`: sin servidor, sin cuentas y sin enviar datos a ningún sitio.

> 🌐 **Pruébala en línea:** https://saaapv.github.io/nexus-task/
>
> **Versión 1.0.0.** Funciona sin conexión y sin servidor propio. Calidad verificada en [docs/QA.md](docs/QA.md) (Lighthouse 100 en escritorio, 0 incidencias de accesibilidad, recorrido completo de punta a punta). Cambios por versión en [docs/CHANGELOG.md](docs/CHANGELOG.md).

## Capturas

| Panel (tema oscuro) | Tablero Kanban |
| --- | --- |
| ![Panel con saludo, KPIs, gráfico semanal y hábitos de hoy](docs/screenshots/dashboard-dark.webp) | ![Tablero con las columnas Por hacer, En curso y Hecha](docs/screenshots/board-dark.webp) |
| **Lista agrupada por fecha (tema claro)** | **Hábitos con racha y calendario de 30 días** |
| ![Lista de tareas agrupada en Vencidas, Hoy, Mañana y Más adelante](docs/screenshots/list-light.webp) | ![Tres hábitos con racha, récord, meta semanal y heatmap](docs/screenshots/habits-dark.webp) |
| **Formulario de tarea** | **Panel (tema claro)** |
| ![Modal de edición con título, categoría, prioridad, fechas y subtareas](docs/screenshots/task-form-dark.webp) | ![Panel en tema claro](docs/screenshots/dashboard-light.webp) |

| Móvil: tablero apilado | Móvil: menú lateral |
| --- | --- |
| <img src="docs/screenshots/mobile-board.webp" alt="Tablero en móvil con las columnas apiladas" width="280"> | <img src="docs/screenshots/mobile-menu.webp" alt="Menú lateral abierto como cajón en móvil" width="280"> |

> Las capturas están en `docs/screenshots/` y se hicieron con los datos de `npm run seed`. Para sustituirlas, guarda tus imágenes con el mismo nombre (WebP o PNG; si cambias la extensión, cambia también el enlace aquí).

## Características

**Tareas**
- Título, descripción, categoría (trabajo, personal, estudio, salud, hogar, finanzas), prioridad, fecha límite, recordatorio, subtareas y etiquetas.
- **Tablero Kanban** de 3 columnas: se arrastra con SortableJS o se usa el teclado (flechas para moverse, Mayús + flechas para mover la tarea).
- **Lista** agrupada en Vencidas, Hoy, Mañana, Esta semana, Más adelante, Sin fecha y Completadas.
- **Progreso** con un slider 0–100 que sincroniza el estado. Con subtareas, el progreso es el % hecho y se marcan desde la tarjeta.
- **Filtros** por estado, categoría y prioridad, más búsqueda (también `#etiqueta`).
- Duplicar, mover desde el menú ⋮ y **deshacer** al eliminar.

**Hábitos**
- Botón "Hecho hoy", racha 🔥, récord y meta semanal.
- Calendario de 30 días en el que se puede corregir cualquier día pasado.

**Panel**
- Saludo con el resumen del día y anillo de progreso.
- KPIs: tareas de hoy, en progreso, completadas esta semana y racha máxima.
- Gráfico de completadas por día (con tabla equivalente) y widget de hábitos.

**Recordatorios**
- A la hora indicada llega una notificación del sistema, un aviso en la app y un sonido suave.
- La campana guarda el historial (últimos 20).
- Atajos para programar: "En 5 min", "En 1 h" y "Mañana 9:00".

**Interfaz**
- Tema claro / oscuro / del sistema.
- Responsive desde 320 px: cajón lateral en móvil, menú compacto en tablet y contraíble en escritorio.
- Animaciones con GSAP, scroll suave, confeti al completar y transiciones entre vistas, todo desactivable.
- **Accesible:** uso completo con teclado, foco visible, contraste WCAG AA y lectores de pantalla. Lighthouse 100 en accesibilidad.
- Atajos: `N` nueva tarea · `/` buscar · `T` tema · `1`–`4` secciones · `?` ayuda.

## Stack

| | |
| --- | --- |
| Lenguaje | JavaScript (ES2022, módulos ES), HTML5, CSS con custom properties |
| Herramienta de desarrollo | [Vite 8](https://vite.dev) (opcional: también funciona sin build) |
| Fechas | [date-fns 4](https://date-fns.org) con locale `es` |
| Arrastrar y soltar | [SortableJS](https://sortablejs.github.io/Sortable/) |
| Gráfico | [Chart.js 4](https://www.chartjs.org) (solo barras, ejes y tooltip) |
| Animación | [GSAP 3](https://gsap.com) + ScrollTrigger, [Lenis](https://lenis.darkroom.engineering), [SplitType](https://github.com/lukePeavey/SplitType), [canvas-confetti](https://github.com/catdad/canvas-confetti) |
| Tipografías | Inter, Space Grotesk y JetBrains Mono (locales, licencia SIL OFL) |
| APIs del navegador | `localStorage`, Notifications, Web Audio, View Transitions, IntersectionObserver |

Las librerías, salvo date-fns, se cargan **bajo demanda**, así que el paquete inicial pesa unos 156 KB (49 KB comprimido). **Sin dependencias externas en ejecución:** con Vite o con el build, código, librerías y fuentes son locales; el único servidor externo (CDN jsDelivr) solo se usa en el modo opcional sin Node. Detalle en [docs/QA.md](docs/QA.md#4-dependencias-externas).

## Cómo ejecutarlo

> **Importante:** la app usa módulos ES, así que **no funciona abriendo `index.html` con doble clic** (`file://`): necesita un servidor local. Si lo haces, verás un aviso con las alternativas.

| Opción | Necesitas | Comandos | Internet |
| --- | --- | --- | --- |
| **A. Desarrollo con Vite** (recomendada) | Node.js 20+ | `npm install` y luego `npm run dev` → http://localhost:5173 | Solo para `npm install` |
| **B. Versión compilada** | Node.js 20+ para compilar; Python o cualquier servidor estático para servir | `npm run build` y luego `npm run preview` → http://localhost:4173, **o** `python -m http.server 8000 -d dist` → http://localhost:8000 | No |
| **C. Sin Node** | Python 3 (o Live Server de VS Code) | `python -m http.server 8000` en la carpeta del proyecto → http://localhost:8000 | **Sí**: las librerías se cargan del CDN jsDelivr |

### Opción A: Vite (recomendada)

```bash
git clone <url-del-repo> nexus-tasks   # o descarga y descomprime la carpeta
cd nexus-tasks
npm install
npm run dev                            # http://localhost:5173
```

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo con recarga al guardar |
| `npm run build` | Build de producción en `dist/`: archivos estáticos, todo local, librerías divididas para carga bajo demanda |
| `npm run preview` | Sirve `dist/` (para probar el build y para pasar Lighthouse) |
| `npm run seed` | Genera datos de demostración (ver abajo) |

### Opción B: versión compilada, sin Node en ejecución

```bash
npm install && npm run build           # una sola vez, con Node
python -m http.server 8000 -d dist     # http://localhost:8000
```

`dist/` es una carpeta estática autocontenida: se puede copiar a otro equipo o publicar en un hosting estático, y funciona sin internet.
- **En la raíz de un dominio** (p. ej. Netlify): `npm run build` tal cual.
- **En una subcarpeta** (p. ej. GitHub Pages de un proyecto, `usuario.github.io/nexus-tasks/`): compila con rutas relativas usando `npm run build -- --base=./`.
- **GitHub Pages automático:** `.github/workflows/deploy.yml` compila y publica en cada `push` a `main`. Solo hay que activarlo una vez en *Settings → Pages → Source: GitHub Actions*.

### Opción C: sin Node (Python o Live Server)

```bash
python -m http.server 8000             # en la carpeta del proyecto → http://localhost:8000
```

O en VS Code: clic derecho en `index.html` → **Open with Live Server**. En este modo las librerías se descargan de jsDelivr mediante el *import map* de `index.html` (versiones fijadas), así que necesitas internet; las fuentes son locales. Si no hay conexión, la app lo indica y sugiere las opciones A o B.

### Problemas frecuentes

| Síntoma | Causa y solución |
| --- | --- |
| Aviso "No se pudo iniciar Nexus Tasks" | Abriste el archivo con doble clic, o usas la opción C sin internet. Usa la opción A o B |
| `npm run dev` dice que el puerto 5173 está ocupado | Ya hay otro Vite abierto; ciérralo o usa `npm run dev -- --port 5174` |
| `'npm' no se reconoce…` | Instala Node.js 20+ desde nodejs.org y abre una terminal nueva |
| No llegan las notificaciones del sistema | Da permiso al hacer clic en la campana; en Windows revisa *Configuración → Sistema → Notificaciones*. Solo llegan con la app abierta |
| Quiero empezar de cero | En la consola del navegador (F12): `nexus.store.reset()` y recarga |

### Datos de demostración

En el primer arranque la app crea 3 tareas de ejemplo. Para un estado más completo (12 tareas, 3 hábitos con rachas, recordatorios e historial):

```bash
npm run seed -- --snippet
```

Copia la línea que imprime, pégala en la consola del navegador (F12) con la app abierta y pulsa Intro: la página se recarga con los datos de demostración. **Esto reemplaza tus datos en ese navegador.** También puedes generar el JSON con `npm run seed -- --out demo.json`.

### Probar el store desde la consola

```js
const { store } = nexus;                       // expuesto en window.nexus
const { task } = store.addTask({ title: 'Mi tarea', priority: 'high', category: 'trabajo' });
store.setTaskProgress(task.id, 60);            // → in_progress
store.setTaskStatus(task.id, 'done');          // → progreso 100
store.reset();                                 // borra todo
```

### Notificaciones del sistema

- Necesitan permiso del navegador y un origen seguro (`http://localhost` sirve).
- Solo llegan con la app abierta (aunque la pestaña esté en segundo plano). Si estaba cerrada, al abrirla llegan como "atrasadas".
- En Windows, revisa *Configuración → Sistema → Notificaciones* si no aparecen.
- Sin permiso o sin soporte, igual recibes el aviso dentro de la app.

## Cómo personalizar

| Quiero cambiar… | Dónde |
| --- | --- |
| **Colores, espaciado, radios, sombras** | `src/css/variables.css`: tokens del tema oscuro en `:root, html.dark` y del claro en `html.light`. Para el **texto** de color usa las tintas `--color-*-text`, que están calculadas para contraste ≥ 4,5:1; si cambias un color, revisa su contraste. |
| **Color de la barra del navegador móvil** | `THEME_COLORS` en `src/js/app.js` y `<meta name="theme-color">` en `index.html` |
| **Categorías de tarea** | Dos sitios que deben coincidir: `TASK_CATEGORIES` en `src/js/utils/validators.js` (los valores válidos) y `CATEGORY_META` en `src/js/ui/render.js` (etiqueta y color). Actualiza también el `enum` de `docs/schema/state.schema.json`. Las tareas con una categoría que ya no existe pasan a "Sin categoría" al cargar. |
| **Colores para hábitos** | `HABIT_COLORS` en `src/js/ui/render.js` |
| **Tipografías** | Archivos en `public/assets/fonts/`, `@font-face` en `src/css/fonts.css`, familias en `--font-display`, `--font-sans` y `--font-mono` (`variables.css`) y precarga en `index.html` |
| **Breakpoints** | Dos sitios que deben coincidir: las `@media` de `src/css/layout.css` (y algunas de `components.css`) y las consultas `desktopQuery` y `mobileQuery` de `src/js/ui/layout.js` |
| **Ancho del menú lateral, topbar, ancho máximo** | `--sidebar-width`, `--sidebar-width-collapsed`, `--topbar-height` y `--content-max` en `variables.css` |
| **Valores por defecto** (tema, sonido, inicio de semana, animaciones…) | `createInitialState()` en `src/js/core/store.js` |
| **Reglas de progreso** (10 % al empezar, 90 % al reabrir) | `PROGRESS_ON_START` y `PROGRESS_ON_REOPEN` en `store.js` |
| **Recordatorios** (cada cuánto se revisan, cuándo son "atrasados", agrupación) | `CHECK_INTERVAL`, `LATE_AFTER` y `MAX_NATIVE_BURST` en `src/js/modules/notifications.js`; el sonido en `playSound()` |
| **Hábitos** (días del calendario, hitos de racha) | `HEATMAP_DAYS` y `MILESTONES` en `src/js/modules/habits.js` |
| **Atajos de teclado** | `initShortcuts()` en `src/js/app.js` y la ayuda en `SHORTCUT_GROUPS` (`render.js`) |
| **Confeti** | `CONFETTI_COLORS` y `celebrate()` en `src/js/ui/animations.js` |
| **Datos del primer arranque** | `seedIfEmpty()` en `src/js/app.js`; los de demostración en `scripts/seed.js` |
| **Textos e idioma** | Las plantillas de `src/js/ui/render.js` y los mensajes de `validators.js` y `store.js`. Las fechas usan el locale de `src/js/utils/dates.js` |
| **Una vista nueva** | Guía paso a paso en [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md#añadir-una-vista-nueva) |
| **El modelo de datos** | [docs/DATA_MODEL.md](docs/DATA_MODEL.md#cambiar-el-modelo): sube la versión y añade una migración |

## Documentación

| Documento | Contenido |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Capas, flujo de datos (UI → store → storage), arranque, vistas, CSS, rendimiento |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | Estado, JSON Schema, reglas de negocio, eventos del store, persistencia y migraciones |
| [docs/COMPONENTS.md](docs/COMPONENTS.md) | Inventario de componentes de UI con sus props, delegación de eventos y clases CSS |
| [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) | Guía de estilo, commits, cómo añadir una vista y checklist antes de subir cambios |
| [docs/QA.md](docs/QA.md) | Verificación final: requisitos, recorrido end-to-end, Lighthouse, dependencias externas |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | Historial de versiones y bugs corregidos |
| [docs/schema/state.schema.json](docs/schema/state.schema.json) | JSON Schema del estado guardado |

## Árbol de archivos

```
nexus-tasks/
├── docs/                     Documentación
│   ├── qa/                       Capturas del informe de QA (10 imágenes WebP)
│   ├── schema/
│   │   └── state.schema.json         JSON Schema del estado guardado
│   ├── screenshots/              Capturas del README (8 imágenes WebP)
│   ├── ARCHITECTURE.md           Capas, flujo de datos, arranque, CSS, rendimiento
│   ├── CHANGELOG.md              Historial de versiones y bugs corregidos
│   ├── COMPONENTS.md             Inventario de componentes y sus props
│   ├── CONTRIBUTING.md           Estilo, commits, añadir una vista, checklist
│   ├── DATA_MODEL.md             Estado, JSON Schema, reglas de negocio, migraciones
│   └── QA.md                     Informe de verificación final (Lighthouse, e2e, dependencias)
├── public/                   Archivos estáticos (se copian tal cual al build)
│   ├── assets/
│   │   ├── fonts/                    Inter, Space Grotesk, JetBrains Mono (woff2 + licencias OFL)
│   │   └── README.md                 Qué hay en assets/
│   └── robots.txt
├── scripts/
│   └── seed.js                   npm run seed: datos de demostración
├── src/                      Código fuente
│   ├── css/
│   │   ├── animations.css            Keyframes, fondo animado, transiciones, movimiento reducido
│   │   ├── base.css                  Reset, tipografía, foco visible, utilidades
│   │   ├── components.css            Todos los componentes
│   │   ├── fonts.css                 @font-face de las fuentes locales
│   │   ├── layout.css                Shell: sidebar (rail / overlay / cajón), topbar, breakpoints
│   │   ├── main.css                  Importa las hojas en orden
│   │   └── variables.css             Tokens: colores (2 temas), espaciado, radios, sombras…
│   ├── icons/
│   │   └── icons.js                  Iconos SVG inline
│   └── js/
│       ├── core/                     Infraestructura
│       │   ├── eventBus.js               Eventos de interfaz
│       │   ├── router.js                 Router por hash
│       │   ├── storage.js                localStorage versionado + migraciones
│       │   └── store.js                  Estado único + reglas de negocio + persistencia
│       ├── modules/                  Dominio y vistas
│       │   ├── dashboard.js              Panel: KPIs, gráfico, entrada animada
│       │   ├── habits.js                 Vista Hábitos, rachas, heatmap
│       │   ├── notifications.js          Recordatorios, avisos, campana, toasts, sonido
│       │   ├── reminders.js              Nota de referencia
│       │   └── tasks.js                  Tablero, Lista, filtros, Kanban (arrastre y teclado), confeti
│       ├── ui/                       Presentación
│       │   ├── a11y.js                   announce() para lectores de pantalla
│       │   ├── animations.js             Movimiento (GSAP, Lenis, SplitType, confeti, View Transitions)
│       │   ├── forms.js                  Formularios de tarea y hábito
│       │   ├── layout.js                 Modo del menú lateral según el ancho
│       │   ├── modals.js                 Modal, confirmación, menú contextual, popover
│       │   └── render.js                 Plantillas puras (modelo → HTML)
│       ├── utils/                    Funciones puras
│       │   ├── dates.js                  Fechas (date-fns, es)
│       │   ├── helpers.js                uuid, debounce, escapeHtml…
│       │   └── validators.js             Validación y listas cerradas
│       └── app.js                    Arranque: store, router, tema, atajos, Ajustes, foco
├── node_modules/             (generado por npm install; no se versiona)
├── dist/                     (generado por npm run build; no se versiona)
├── .editorconfig             Estilo básico para editores
├── .gitignore
├── CHANGELOG.md              Historial de versiones y bugs corregidos
├── index.html                Shell semántico, import map (modo sin Vite), tema antes del primer pintado, aviso si no arranca
├── package-lock.json         Versiones exactas instaladas
├── package.json              Scripts (dev, build, preview, seed) y dependencias
└── README.md                 Este archivo
```

Capas y dependencias entre módulos: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Navegadores

Probado en Chrome (Chromium). Edge usa el mismo motor. Firefox 128+ y Safari 17+ deberían funcionar, porque todo lo que no soportan tiene alternativa (por ejemplo, sin View Transitions el cambio de vista es instantáneo). Aún no se han probado a mano: ver [docs/CHANGELOG.md](docs/CHANGELOG.md).

## Roadmap

**Próximo**
- [ ] Probar a mano en Firefox, Edge y Safari, y registrar lo encontrado en el CHANGELOG.
- [ ] Pruebas automáticas en el repositorio (Vitest para `store`, `validators` y `dates`; Playwright para los flujos principales) y CI.
- [ ] Exportar / importar los datos como JSON, validados con el JSON Schema.

**Después**
- [ ] PWA con Service Worker: uso sin conexión y recordatorios aunque la app esté cerrada.
- [ ] Tareas recurrentes (diaria, semanal, mensual).
- [ ] Hábitos con meta semanal en la racha (hoy la racha cuenta días seguidos).
- [ ] Vista calendario.
- [ ] Reordenar con teclado también en la Lista.

**Ideas**
- [ ] Sincronización opcional entre dispositivos.
- [ ] Textos extraídos para traducir (i18n).
- [ ] Estadísticas mensuales de hábitos.

## Licencia

Código bajo licencia MIT (ver `package.json`). Las tipografías están bajo SIL Open Font License 1.1 (`public/assets/fonts/OFL-*.txt`).
