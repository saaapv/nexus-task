# Changelog

Todos los cambios notables de Nexus Tasks, con los **bugs encontrados y corregidos** durante el desarrollo. Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versiones según [SemVer](https://semver.org/lang/es/) (en `0.x`, un cambio incompatible sube la minor).

El proyecto se construyó en 10 fases. Las versiones numeradas empiezan en la 0.3.0 (fase 6); las fases 1–5 se agrupan al final.

| Versión | Fase | Tema |
| --- | --- | --- |
| [1.0.0](#100--2026-12-13--fase-10-verificación-final) | 10 | Verificación final (QA) |
| [0.6.0](#060--2026-12-13--fase-9-documentación) | 9 | Documentación |
| [0.5.0](#050--2026-12-13--fase-8-responsive-accesibilidad-y-rendimiento) | 8 | Responsive, accesibilidad y rendimiento |
| [0.4.0](#040--fase-7-movimiento) | 7 | Movimiento |
| [0.3.0](#030--fase-6-recordatorios-y-notificaciones) | 6 | Recordatorios y notificaciones |
| [Fases 1–5](#fases-15) | 1–5 | Esqueleto, diseño, datos, interfaz e interacción |

## [1.0.0] — 2026-12-13 · Fase 10: verificación final

Primera versión estable. Informe completo en [QA.md](QA.md).

### Verificado

- **Requisitos de las fases 1–9:** 61 / 61, comprobados uno por uno en el código o en el navegador.
- **Recorrido end-to-end por la interfaz:** 36 / 36, sin errores en consola. Cubre crear una tarea con el formulario, subtareas con progreso automático, slider con teclado, un recordatorio que salta a su hora (notificación del sistema, aviso en la app y campana), completar con confeti, un hábito con racha, el gráfico y los KPIs actualizados, y la persistencia tras recargar.
- **Lighthouse:**
  - escritorio: 100 en Performance, Accessibility, Best Practices y SEO;
  - móvil: 92–93 en Performance (89 con ralentización real) y 100 en el resto.
- **Accesibilidad (axe):** 0 incidencias.
- **Teclado y layout:** 65 / 65.
- **Regresiones de las fases 4–7:** sin fallos de la app.
- **Sin dependencias externas en ejecución:** con `npm run dev`, con el build y con `dist/` servido por Python hay 0 peticiones externas, y la app funciona entera con la red externa bloqueada. jsDelivr solo se usa en el modo opcional sin Node.

### Añadido

- `docs/QA.md`, con capturas del recorrido en `docs/qa/`.
- **Aviso de arranque** (script inline en `index.html`):
  - cuándo aparece: si la app no puede iniciarse, porque se abrió con doble clic (`file://`) o porque se usa sin Vite y sin acceso al CDN;
  - qué hace: explica la causa y propone las alternativas locales, en lugar de dejar la página en blanco.
- **README:**
  - tabla de las tres formas de ejecutarla y la opción "versión compilada sin Node en ejecución" (`python -m http.server -d dist`), comprobada sin red;
  - cómo publicar en una subcarpeta (`npm run build -- --base=./`), comprobado sin red;
  - problemas frecuentes y árbol de archivos comentado.

### Corregido

| Problema | Arreglo |
| --- | --- |
| Abrir `index.html` con doble clic, o usar el modo sin Vite sin conexión, dejaba la página en blanco sin ninguna explicación | Aviso accesible (`role="alert"`) con la causa y las soluciones |

## [0.6.0] — 2026-12-13 · Fase 9: documentación

### Añadido

- **README** reescrito: descripción, capturas, características, stack, cómo ejecutar, cómo personalizar (tabla de "qué cambiar y dónde") y roadmap.
- **Capturas** en `docs/screenshots/` (WebP), hechas con los datos de `npm run seed`.
- **JSON Schema** del estado guardado: `docs/schema/state.schema.json` (draft 2020-12). Incluye las reglas de negocio expresables de forma declarativa (`done ⇒ 100 %`, `todo ⇒ 0 %`, subtareas coherentes con el estado, `reminderFired ⇒ reminderFiredAt`…). Validado con Ajv contra:
  - el estado real que guarda la app tras recorrer todas las transiciones;
  - la salida de `npm run seed`;
  - 18 casos inválidos, todos rechazados.
- **`npm run seed`** implementado (antes era un esqueleto vacío aunque el README lo citaba). Genera un estado de demostración (12 tareas, 3 hábitos con rachas, recordatorios futuros, historial) con fechas relativas a hoy. Opciones `--snippet` (línea para pegar en la consola) y `--out archivo.json`.
- **ARCHITECTURE.md:** diagrama del flujo de datos UI → store → storage, camino de carga con migraciones y secuencia de arranque.
- **COMPONENTS.md:** inventario de componentes con sus props (plantillas, capas, formularios, toast, utilidades) y mapa de la pantalla.
- **CONTRIBUTING.md:** guía de estilo, convención de commits (Conventional Commits), ramas, versiones, guía paso a paso para añadir una vista y checklist. La guía se comprobó aplicando sus bloques de código, tal cual, en una copia del proyecto: la vista nueva funciona con menú, tecla `5`, móvil y 0 incidencias de axe.
- **DATA_MODEL.md:** tablas de todos los campos, reglas de negocio, eventos, persistencia, migraciones, cómo cambiar el modelo y cómo validar con el schema.
- `.editorconfig`.
- `CHANGELOG.md` pasa a `docs/CHANGELOG.md` (el de la raíz solo enlaza aquí).

### Corregido

| Problema | Dónde | Arreglo |
| --- | --- | --- |
| Error en consola `canvas.getBoundingClientRect is not a function` si se activaba "Animaciones: Reducidas" mientras el confeti se animaba o terminaba de cargar: el canvas se ocultaba con `display: none`, medía 0×0 y fallaba el worker de canvas-confetti | `animations.css`, `ui/animations.js` | El canvas se oculta con `visibility: hidden` (conserva el tamaño), se vuelve a comprobar la preferencia tras la carga y se corta el confeti en curso al reducir movimiento |
| Si la tarjeta que tenía el foco desaparecía tras un cambio (p. ej. completar una tarea con el filtro "Por hacer" activo, o desmarcarla en una vista de completadas), el foco caía en `<body>` y el siguiente Tab no hacía nada visible (WCAG 2.4.3). Lo destapó la prueba de la guía "Añadir una vista" | `app.js` (`captureFocus` / `restoreFocus`) | El foco pasa a la tarjeta que ocupa su lugar o, si no queda ninguna, al contenido (`#view-root`) |
| `npm run seed` no hacía nada | `scripts/seed.js` | Implementado |
| Mensaje del store "Tarea no encontrado." (y "Subtarea no encontrado.") | `core/store.js` | Concordancia de género: "Tarea no encontrada." |
| Documentación desactualizada respecto al código | `docs/` | Corregido y comprobado contra el código fuente. Ejemplos: <ul><li>se decía que el router emitía `route:changed` (usa `onChange`);</li><li>que el estado tenía `reminders` (se eliminó en la v3);</li><li>que `core/` no usaba `utils/` (sí los usa);</li><li>que el hero tenía `data-reveal` y que en móvil los modales eran una hoja inferior;</li><li>que `renderSettings` y `renderTopbar` tenían otras props</li></ul> |

## [0.5.0] — 2026-12-13 · Fase 8: responsive, accesibilidad y rendimiento

### Añadido

- **Menú lateral según el tamaño de pantalla** (`ui/layout.js`):
  - **Escritorio (> 1200 px):** el menú se puede contraer a solo iconos con el botón junto al logo, y la preferencia se guarda.
  - **Tablet (768–1200 px):** columna de iconos; el mismo botón despliega el menú completo **encima** del contenido, con una capa oscura detrás.
  - **Móvil (< 768 px):** botón ☰ en el topbar que abre el menú como cajón lateral con capa oscura. Sustituye a la barra de navegación inferior.
  - Al abrirse en tablet o móvil, el foco entra en el menú y queda atrapado dentro, y el resto de la página queda `inert`. Se cierra con Esc, con un clic en la capa oscura o al elegir una sección; al cerrar, el foco vuelve al botón.
- **Topbar compacto en móvil:** ☰, título (sin la línea de fecha) y acciones solo con icono, todas con nombre accesible.
- **Kanban apilado en móvil:** las tres columnas pasan a una sola lista vertical, sin scroll horizontal y con la cabecera de cada columna fija al hacer scroll.
- **Modales a pantalla completa en móvil:** cabecera y pie fijos, el cuerpo hace scroll y se respeta la zona segura del iPhone.
- **Kanban con teclado** (alternativa a arrastrar, WCAG 2.1.1 y 2.5.7):
  - ↑ ↓ ← → para moverse entre tarjetas y columnas, e Inicio / Fin para ir a la primera o la última.
  - Mayús + flechas para mover la tarea, Intro para editarla, Supr para eliminarla (con deshacer) y Mayús + F10 para su menú.
  - Una sola tarjeta por columna entra en el orden de Tab (*roving tabindex*).
  - Cada movimiento se anuncia a los lectores de pantalla («Tarea: En curso, posición 2 de 3»).
- **Ayuda de atajos de teclado:** se abre con la tecla `?` o desde **Ajustes → Teclado**.
- **Ajuste "Atajos de una tecla"** para desactivar N, T, /, ? y 1–4 (WCAG 2.1.4; útil con dictado por voz).
- **Región `aria-live`** (`#a11y-live`, `ui/a11y.js`) para anunciar acciones hechas con el teclado.
- **Fuentes alojadas en el proyecto** (`public/assets/fonts`, `src/css/fonts.css`): Inter, Space Grotesk y JetBrains Mono en versión variable, solo el subconjunto latino, que cubre todo el español. Incluye licencia SIL OFL.
- `public/robots.txt`.
- `settings.sidebarCollapsed` y `settings.shortcuts` en el estado (sin migración: se completan con su valor por defecto).

### Cambiado

- **Foco visible unificado:** un contorno sólido de 2 px separado 2 px del elemento, en un color con ≥ 3:1 de contraste en ambos temas. Sobre el hero es blanco, y en el modo de alto contraste de Windows usa `Highlight`. Lo enfocado nunca queda tapado por el topbar fijo (`scroll-padding-top`).
- **Colores con contraste AA (≥ 4,5:1)** para todo el texto:
  - Nuevos tokens de "tinta" `--color-*-text` para textos de estado sobre fondos suaves.
  - `--color-text-subtle` más legible.
  - Fondo del botón primario `--color-primary-solid`.
  - Mezcla de las etiquetas de categoría ajustada por tema (`--chip-ink`).
- **Carga bajo demanda** (el paquete inicial pasa de 564 KB a 156 KB):
  - Chart.js (solo las piezas del gráfico de barras) se crea cuando el gráfico está a punto de verse.
  - SortableJS se carga al abrir el Tablero.
  - canvas-confetti se precarga cuando el navegador está libre.
  - GSAP, ScrollTrigger y SplitType se piden en paralelo y no bloquean el primer pintado.
  - Lenis solo se descarga con ratón o trackpad: en pantallas táctiles no aporta nada.
- Con movimiento reducido no se descargan GSAP, ScrollTrigger, SplitType ni Lenis.
- El fondo animado arranca cuando la página termina de cargar.
- Las secciones del panel que ya se ven al cargar entran sin crear disparadores de scroll; ScrollTrigger se usa solo para las de más abajo.
- Los recordatorios se inician cuando el navegador queda libre (como mucho 1 s después de cargar).

### Corregido

| Problema | Dónde | Arreglo |
| --- | --- | --- |
| Texto secundario con contraste 2,3–3,4:1 (por debajo de AA) | Pies de KPIs, fechas, etiquetas del menú, línea de fecha del topbar (ambos temas) | Nuevos valores de `--color-text-subtle` |
| Badges, etiquetas `#tag`, chips de categoría y botones secundarios con contraste 2,2–4,3:1 en tema claro | Tarjetas, lista, panel | Tintas `--color-*-text` y `--chip-ink` |
| Botón primario en tema oscuro: blanco sobre `#7c6cff` = 3,85:1 | Toda la app | Fondo `#6655f0` (5,1:1) |
| Tarjetas completadas con `opacity: 0.66`, que bajaba el contraste de todo su texto | Kanban y lista | Se atenúan con color de fondo y texto, sin opacidad |
| Los enlaces del menú compacto (tablet) no tenían nombre accesible: las etiquetas estaban con `display: none` | Sidebar en tablet | Etiquetas ocultas solo visualmente |
| El botón "Nueva tarea" del topbar en móvil no tenía nombre accesible | Topbar en móvil | Texto oculto solo visualmente |
| El nombre accesible del logo no coincidía con el texto visible (WCAG 2.5.3) | Sidebar | Texto visible + complemento solo para lectores |
| Saltos de nivel de encabezado (h1 → h3) | Hábitos y estados vacíos | `h2` en las tarjetas de hábito; el título del estado vacío deja de ser un encabezado |
| Foco poco visible o inconsistente: anillo semitransparente en botones, solo cambio de fondo en menús y avisos, y el foco cambiaba el radio de las esquinas | Botones, menú contextual, panel de avisos, sliders | Indicador único y sólido |
| El cuerpo de un diálogo sin controles (ayuda de atajos) no se podía desplazar con el teclado | Modales | Pasa a ser una región enfocable con nombre |
| Modales en móvil como hoja inferior al 92 %: el pie podía quedar bajo la barra del navegador | Móvil | Pantalla completa con zonas seguras |
| `theme-color` se quedaba en oscuro al cargar en tema claro | `<head>` / barra del navegador móvil | Se actualiza siempre al aplicar el tema |
| La transición de tema ignoraba "Animaciones: Reducidas" (solo miraba la preferencia del sistema) | Cambio de tema | Usa `prefersReducedMotion()` |
| En el primer arranque, los datos de ejemplo se creaban después de pintar y el panel se volvía a pintar entero al terminar la entrada, lo que retrasaba el LCP | Arranque | Se crean antes del primer pintado |
| Un `scrollTo` al montar la primera vista forzaba un cálculo de layout | Arranque | Solo al cambiar de vista |
| Chart.js creaba un `Intl.NumberFormat` (costoso la primera vez) para los números del eje | Gráfico del panel | Formato propio de los ticks |
| Google Fonts bloqueaba el primer pintado y dependía de un servidor externo | `<head>` | Fuentes locales con `font-display: swap` y precarga de Inter |
| Sin `robots.txt` (Lighthouse SEO 91) | Raíz | `public/robots.txt` |

### Resultados

**Lighthouse** (build de producción, `npm run build` + `npm run preview`, Chrome for Testing 158):

| | Performance | Accessibility | Best Practices | SEO |
| --- | --- | --- | --- | --- |
| Escritorio | 100 | 100 | 100 | 100 |
| Móvil (simulación estándar) | 90–100 | 100 | 100 | 100 |
| Móvil (ralentización real 4× CPU + 4G lento) | 88–91 | 100 | 100 | 100 |
| *Antes de esta fase, móvil* | *86* | *100* | *100* | *91* |

La máquina de pruebas era muy irregular: su índice de rendimiento varió entre 1266 y 2187 de una pasada a otra, así que el rendimiento en móvil oscila entre ejecuciones. Medido en el navegador con CPU y red ralentizadas, el LCP real fue de 0,9–1,3 s.

**axe-core 4** (WCAG 2.0/2.1/2.2 A y AA + buenas prácticas): **0 incidencias**. Se revisó en móvil (390 px), tablet (820 px) y escritorio (1440 px), con los temas claro y oscuro, en las cuatro vistas, el formulario, Ajustes, la ayuda de atajos y el menú desplegado.

**Teclado y layout:** 65 comprobaciones automáticas, 65 correctas. Incluyen:
- el cajón y la trampa de foco;
- el Kanban con flechas;
- los atajos;
- Ajustes y la campana;
- que no haya desbordamiento horizontal a 320, 360, 390, 820, 1024 y 1440 px;
- `prefers-color-scheme` y `prefers-reduced-motion`.

No hubo errores en consola.

### Navegadores

| Navegador | Estado |
| --- | --- |
| Chrome for Testing 158 (Chromium) | ✅ Todas las pruebas automáticas y las auditorías de Lighthouse |
| Microsoft Edge | ✅ por motor: usa el mismo Chromium. Sin probar en Edge en sí |
| Firefox | ⚠️ Revisado en el código; **pendiente de comprobar a mano** (ver abajo) |
| Safari | ⚠️ Sin probar |

En el entorno de pruebas no se pudo instalar Firefox (la red lo bloqueó). En su lugar se revisaron en el código todas las funciones que usa la app frente a Firefox 128+:
- **Soportadas:** `color-mix`, `@property`, `inert`, `:has`, `dvh`, `backdrop-filter`, `forced-colors` y los estilos `::-moz-range-*` del slider.
- **Con alternativa:** View Transitions (Firefox 144+; en versiones anteriores se cambia de vista al instante) y `requestIdleCallback`.

**Comprobación manual sugerida en Firefox y Edge** (pendiente):
1. Abrir con `npm run dev` y recorrer las cuatro vistas.
2. Probar Tab, Mayús+Tab y Esc en el menú, los modales y la campana.
3. En el Tablero, mover una tarjeta con Mayús + flechas.
4. Cambiar el ancho de la ventana por debajo de 768 px y abrir el cajón ☰.
5. Arrastrar una tarjeta y mover el slider de progreso.
6. Completar una tarea (debería salir confeti) y probar una notificación desde Ajustes.

## [0.4.0] — Fase 7: movimiento

### Añadido

- Scroll suave con **Lenis** sincronizado con el reloj de GSAP.
- **GSAP + ScrollTrigger:** las secciones del panel aparecen escalonadas al hacer scroll.
- **SplitType:** el saludo del hero entra palabra por palabra al cargar.
- Contadores animados en los KPIs y el anillo; al actualizarse cuentan desde el valor anterior.
- Barras de progreso y sliders que crecen al mostrar una vista.
- **Confeti** (canvas-confetti en un Web Worker) cuando una tarea pasa a "Hecha" por cualquier vía.
- Brillo que sigue al cursor y botón "Nueva tarea" magnético en el hero.
- Fondo con malla de gradientes animada, orbes flotantes y grano SVG.
- **View Transitions** entre vistas, con dirección según el orden del menú.
- Ajuste **Animaciones: Completas / Reducidas**, que se suma a `prefers-reduced-motion`.

### Corregido

| Problema | Arreglo |
| --- | --- |
| El fondo animado (orbes con `filter: blur` y malla de gran tamaño) bajaba la página a ~18 fps en reposo en el equipo de pruebas | Orbes con degradados radiales en lugar de `blur`, malla más pequeña y grano en una capa estática debajo: ~50 fps, el mismo nivel que antes de añadir el fondo |
| El gradiente del hero se animaba con `background-position` y se volvía a pintar en cada frame | Capa 3 veces más ancha que se desplaza con `transform` |
| Al añadir el contador al anillo, el `%` quedaba en otra línea (la regla `.hero-visual span` afectaba al nuevo `<span>`) | Selector más específico y cifras tabulares |
| El botón magnético podía desplazarse unos 35 px y tapar el botón vecino | Desplazamiento limitado a 14 × 10 px |
| El efecto del puntero leía medidas después de escribir estilos (*layout thrashing*) y usaba variables CSS heredadas que invalidaban todo el hero | Primero lecturas, luego escrituras; `transform` directo sobre la capa del brillo |
| Las View Transitions hacían fundido de toda la página (fondo, menú y topbar) | Solo se anima `#view-root`; el resto cambia sin fundido |
| Al llegar al panel desde otra vista se repetía el reveal de lo que ya estaba en pantalla | Con View Transition solo se revela lo que queda bajo el pliegue |
| Cambios del store durante la entrada del panel cortaban la animación | Se agrupan y se aplican al terminar (~1,3 s); sin cambios en el modelo no se re-pinta |

## [0.3.0] — Fase 6: recordatorios y notificaciones

### Añadido

- `notifications.js`:
  - revisión de recordatorios al cargar, cada 60 s, al volver a la pestaña y con un temporizador exacto para el siguiente;
  - `fire()`: notificación nativa + toast + sonido + historial;
  - fallback a solo toast si `Notification` no existe o está bloqueado.
- Sonido con Web Audio (oscilador senoidal de 880 a 660 Hz, 0,15 s).
- Campana con contador, panel desplegable, historial de las últimas 20 notificaciones y "Marcar todas como leídas".
- Ajustes: tema, inicio de semana, notificaciones del sistema y sonido, con botones de prueba.
- Atajos de recordatorio en el formulario ("En 5 min", "En 1 h", "Mañana 9:00").
- Más de 3 recordatorios atrasados se agrupan en un solo aviso.
- **Migración de datos a la v3** (`reminderFired`, `reminderFiredAt`, `notifications`, `settings.sound`; se elimina `reminders`).

### Corregido

| Problema | Arreglo |
| --- | --- |
| Si el navegador ya tenía concedido el permiso, el primer clic en la campana no activaba las notificaciones nativas | El primer clic siempre pasa por `requestPermission()` (marcado en `meta.notificationsPrompted`) |
| Al salir del título vacío aparecía un error que desplazaba el formulario, y el clic siguiente (p. ej. en un atajo de recordatorio) caía en otro sitio | El error al salir del campo solo se muestra si el usuario escribió en él, o al enviar (también en el formulario de hábito) |

## Fases 1–5

Sin número de versión propio.

### Fase 5: interacción y métricas

- **Añadido:**
  - SortableJS en el Kanban (mover entre columnas cambia el estado; dentro de una columna, el orden);
  - slider de progreso 0–100 en cada tarjeta, con estado sincronizado;
  - subtareas desde la tarjeta (el progreso es el % hecho);
  - hábitos con "Hecho hoy", racha 🔥, récord y heatmap de 30 días;
  - KPIs del panel y gráfico semanal con Chart.js (paleta validada para contraste y daltonismo).
- **Corregido:** el filtro de SortableJS excluía `button`, así que no se podía arrastrar una tarjeta cogiéndola por el título. Ahora solo se excluyen los controles (slider, casillas, menú ⋮, subtareas), y un clic sin movimiento sigue abriendo la edición (tolerancia de 4 px).

### Fase 4: interfaz de tareas

- **Añadido:**
  - router por hash y plantillas puras (`render.js`) con escape de HTML;
  - modal accesible (trampa de foco, Esc, clic fuera, `inert`) y menú contextual;
  - formulario de tarea con validación en vivo, subtareas y etiquetas;
  - Kanban de 3 columnas, lista agrupada por fecha y filtros con búsqueda (debounce).
- **Migración de datos a la v2:** `notes` → `description`; nuevos `category`, `reminderAt` y `subtasks`.
- **Corregido:** error de TDZ en `forms.js` (se usaba `isDirtyRef` antes de declararla) que impedía abrir el formulario. Se movió la declaración.

### Fase 3: datos y estado

- **Añadido:**
  - `storage.js` con versionado, migraciones, copia de seguridad y respaldo en memoria;
  - `store.js` (pub/sub, estado inmutable, reglas de negocio de estado ⇄ progreso, hábitos con racha, guardado con debounce de 200 ms);
  - `eventBus.js`;
  - utilidades de fechas (date-fns), validadores y helpers;
  - 3 tareas de ejemplo en el primer arranque.
- Estado en un sobre versionado (v1).

### Fase 2: sistema de diseño

- **Añadido:**
  - tokens CSS (colores, espaciado 4–64, radios, sombras, z-index, transiciones);
  - reset y tipografía; layout responsive (móvil < 768, tablet 768–1200, escritorio > 1200);
  - componentes base (botones, inputs, cards, badges, progreso, checkbox, modales, toasts, tooltips);
  - keyframes reutilizables;
  - tema claro / oscuro con persistencia y sin parpadeo al cargar.
- **Corregido:**
  - Las reglas responsive del sidebar no se aplicaban porque `components.css` (cargado después) las sobrescribía con la misma especificidad. Ahora las reglas de `layout.css` llevan el prefijo `.sidebar`.
  - Los tooltips del sidebar compacto en tablet se cortaban. Se arregló con `overflow: visible` en ese modo.
  - El anillo de progreso del hero se veía gris. Se rehízo con `conic-gradient` y máscara.

### Fase 1: esqueleto

- Estructura de carpetas y `index.html` semántico (`aside`, `header`, `main`, contenedores `#app`, `#sidebar`, `#topbar`, `#view-root`, `#modal-root`, `#toast-root`).
- Archivos CSS y JS con su comentario de propósito.
- `package.json` con Vite e instrucciones para servir sin Node.
- Primer `ARCHITECTURE.md`.
