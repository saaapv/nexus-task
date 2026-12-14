# QA · Verificación final

Informe de la verificación de cierre (fase 10) de **Nexus Tasks 1.0.0**, hecha el 13 de diciembre de 2026.

## Resumen

| Comprobación | Resultado |
| --- | --- |
| Requisitos de las fases 1–9, uno por uno | **61 / 61** ✅ |
| Recorrido end-to-end por la interfaz (tarea → subtareas → progreso → recordatorio → completar → confeti → hábito → gráfico → recarga) | **36 / 36** ✅, sin errores en consola |
| Lighthouse · escritorio | **100 · 100 · 100 · 100** (Performance · Accessibility · Best Practices · SEO) |
| Lighthouse · móvil | **92–93** · 100 · 100 · 100 (estándar); 89 con ralentización real |
| Accesibilidad (axe-core, WCAG 2.2 AA) en 3 tamaños × 2 temas × todas las vistas y diálogos | **0 incidencias** ✅ |
| Teclado, foco, responsive y preferencias del sistema | **65 / 65** ✅ |
| Peticiones a servidores externos con `npm run dev`, con el build y con `dist/` servido por Python | **0** ✅ (funciona con la red externa bloqueada) |
| JSON Schema: estado real tras el recorrido y datos de `npm run seed` | Válidos ✅ |
| Pruebas de regresión de las fases 4–7 | 137 / 139 ✅ (los 2 fallos son expectativas desactualizadas de la propia prueba; ver abajo) |

## 1. Requisitos de cada fase

Cada punto pedido en las fases 1–9 se comprobó automáticamente: en el código (estructura, APIs, tokens, documentación) o en el navegador (comportamiento). Las fases 7 y 8 tienen además baterías propias (rendimiento, teclado y axe; secciones 4 y 5).

| Fase | Requisito | Estado |
| --- | --- | --- |
| 1 · Esqueleto | Estructura de carpetas y archivos pedida | ✅ |
| 1 · Esqueleto | meta viewport, charset, theme-color y favicon SVG inline | ✅ |
| 1 · Esqueleto | Space Grotesk, Inter y JetBrains Mono cargadas (locales desde la fase 8, en lugar de Google Fonts) | ✅ |
| 1 · Esqueleto | HTML semántico (aside, header, main) y contenedores #app #sidebar #topbar #view-root #modal-root #toast-root | ✅ |
| 1 · Esqueleto | section[data-view="dashboard"] en el panel | ✅ |
| 1 · Esqueleto | script type="module" → /src/js/app.js | ✅ |
| 1 · Esqueleto | Cada .js/.css empieza con comentario de propósito | ✅ |
| 1 · Esqueleto | package.json con Vite + README con Python / Live Server | ✅ |
| 1 · Esqueleto | ARCHITECTURE explica las capas core, modules, ui, utils | ✅ |
| 2 · Sistema de diseño | Tokens: colores, espaciado 4/8/12/16/24/32/48/64, radios, sombras, z-index, transiciones, fuentes | ✅ |
| 2 · Sistema de diseño | base.css: reset, tipografía, ::selection, scrollbar, :focus-visible | ✅ |
| 2 · Sistema de diseño | layout.css: grid sidebar + main, topbar sticky, breakpoints <768 / 768–1200 / >1200 | ✅ |
| 2 · Sistema de diseño | Componentes: botones primary/ghost/danger/icon, inputs, cards, badges, progreso, checkbox animado, modales, toasts, tooltips, sidebar items | ✅ |
| 2 · Sistema de diseño | Keyframes fadeUp, fadeIn, scaleIn, pulse, glow, shimmer, gradientShift | ✅ |
| 2 · Sistema de diseño | main.css importa en orden de cascada | ✅ |
| 3 · Datos y estado | storage: get/set/remove/clear, try/catch, versionado y migraciones | ✅ |
| 3 · Datos y estado | store: los 14 métodos pedidos | ✅ |
| 3 · Datos y estado | Persistencia con debounce de 200 ms | ✅ |
| 3 · Datos y estado | eventBus: on / off / emit | ✅ |
| 3 · Datos y estado | dates: formatRelative, isToday, isOverdue (date-fns) | ✅ |
| 3 · Datos y estado | validators: título obligatorio y fecha válida | ✅ |
| 3 · Datos y estado | helpers: uuid, debounce, throttle, formatNumber, clamp | ✅ |
| 4 · Interfaz de tareas | render.js: las 9 funciones pedidas | ✅ |
| 4 · Interfaz de tareas | Template literals + escape de HTML del usuario | ✅ |
| 4 · Interfaz de tareas | Formulario: título, descripción, categoría, prioridad, dueDate, reminderAt, subtareas, tags | ✅ |
| 9 · Documentación | README: descripción, capturas, características, stack, cómo ejecutar, cómo personalizar, roadmap | ✅ |
| 9 · Documentación | ARCHITECTURE: diagrama ASCII UI → store → storage | ✅ |
| 9 · Documentación | DATA_MODEL: JSON Schema + reglas de negocio | ✅ |
| 9 · Documentación | COMPONENTS: inventario con props | ✅ |
| 9 · Documentación | CONTRIBUTING: estilo, commits, añadir una vista | ✅ |
| 9 · Documentación | docs/CHANGELOG.md con los bugs corregidos de todas las fases | ✅ |
| 1 · Esqueleto | La página carga sin errores y con fondo degradado | ✅ |
| 2 · Sistema de diseño | Hero con gradiente animado | ✅ |
| 2 · Sistema de diseño | Toggle claro/oscuro con clase en <html> y persistencia | ✅ |
| 3 · Datos y estado | Consola muestra el estado inicial y se siembran 3 tareas | ✅ |
| 4 · Interfaz de tareas | Validación en vivo: título vacío muestra error inline | ✅ |
| 4 · Interfaz de tareas | Crear, editar y eliminar persisten tras recargar | ✅ |
| 4 · Interfaz de tareas | Modal: focus trap, cierre con ESC y con clic fuera | ✅ |
| 4 · Interfaz de tareas | Kanban de 3 columnas con contadores | ✅ |
| 4 · Interfaz de tareas | Lista agrupada: Hoy, Mañana, Esta semana, Sin fecha | ✅ |
| 4 · Interfaz de tareas | Filtros por estado/categoría/prioridad y búsqueda con debounce | ✅ |
| 5 · Interacción y métricas | SortableJS activo en las 3 columnas | ✅ |
| 5 · Interacción y métricas | Arrastrar entre columnas cambia el estado (con confeti al llegar a Hecha) | ✅ |
| 5 · Interacción y métricas | Hábitos: "Hecho hoy", racha 🔥 y heatmap de 30 días | ✅ |
| 5 · Interacción y métricas | KPIs (hoy, en progreso, semana, racha) y gráfico semanal con Chart.js | ✅ |
| 6 · Recordatorios y notificaciones | checkReminders al cargar → toast + historial + reminderFired (fallback sin permiso) | ✅ |
| 6 · Recordatorios y notificaciones | Badge contador en la campana | ✅ |
| 6 · Recordatorios y notificaciones | Panel de notificaciones con "marcar todas como leídas" | ✅ |
| 6 · Recordatorios y notificaciones | Sonido Web Audio de 0,15 s y revisión cada 60 s; fallback si no existe Notification | ✅ |
| 6 · Recordatorios y notificaciones | Ajustes: interruptores de notificaciones y sonido | ✅ |
| 7 · Movimiento | SplitType en el título del hero | ✅ |
| 7 · Movimiento | Lenis activo (smooth scroll) | ✅ |
| 7 · Movimiento | GSAP + ScrollTrigger cargados (reveal) | ✅ |
| 7 · Movimiento | Fondo: malla + 3 orbes + ruido; cursor glow y botón magnético | ✅ |
| 7 · Movimiento | View Transitions al cambiar de vista | ✅ |
| 7 · Movimiento | prefers-reduced-motion desactiva lo no esencial | ✅ |
| 8 · Responsive y accesibilidad | Móvil: menú lateral con overlay y topbar compacto | ✅ |
| 8 · Responsive y accesibilidad | Móvil: Kanban apilado sin scroll horizontal | ✅ |
| 8 · Responsive y accesibilidad | Móvil: modal a pantalla completa | ✅ |
| 8 · Responsive y accesibilidad | prefers-color-scheme: light → tema claro | ✅ |
| 10 · Global | Sin errores de consola durante la auditoría | ✅ |

**Cambio deliberado frente al requisito original:** la fase 1 pedía cargar las fuentes desde Google Fonts. En la fase 8 pasaron a ser locales (`public/assets/fonts`), para no depender de un servidor externo y para mejorar el rendimiento. Las tres familias pedidas se mantienen.

## 2. Recorrido end-to-end

Se hizo en un navegador real (Chromium, 1440 × 900, zona horaria America/Bogota) **como lo haría una persona**:
- con clics y teclado sobre la interfaz, sin llamar al store por dentro;
- partiendo de un navegador sin datos;
- con permiso de notificaciones concedido.

El recordatorio se programó para el minuto siguiente y se **esperó a que saltara solo** (en las dos ejecuciones tardó 6 s y 47 s, según cuánto faltaba para el cambio de minuto). Duración total: 77 s.

| Paso | Comprobación | Estado |
| --- | --- | --- |
| 0 · Arranque | primer arranque: 3 tareas de ejemplo | ✅ |
| 0 · Arranque | panel con KPIs y tabla del gráfico <sub>(hoy=1, semana=1)</sub> | ✅ |
| 0 · Arranque | campana: primer clic activa las notificaciones del sistema | ✅ |
| 1 · Crear tarea | N abre "Nueva tarea" con el foco en el título | ✅ |
| 1 · Crear tarea | tarea creada con todos los campos <sub>({'category': 'trabajo', 'priority': 'high', 'dueDate': '2026-12-13', 'tags': ['demo', 'ent)</sub> | ✅ |
| 1 · Crear tarea | 3 subtareas, estado "Por hacer", 0 % | ✅ |
| 1 · Crear tarea | recordatorio programado (2026-12-13T20:59) | ✅ |
| 2 · Subtareas | la tarjeta aparece en "Por hacer" | ✅ |
| 2 · Subtareas | marcar 1/3 subtareas → 33 % y pasa a "En curso" | ✅ |
| 2 · Subtareas | la tarjeta cambia sola de columna | ✅ |
| 2 · Subtareas | marcar 2/3 → 67 % | ✅ |
| 2 · Subtareas | con subtareas el slider está bloqueado | ✅ |
| 3 · Progreso | slider con teclado: 4 × → = 20 % y "En curso" <sub>(20 % in_progress)</sub> | ✅ |
| 3 · Progreso | Fin → 100 % y "Hecha" | ✅ |
| 3 · Progreso | Inicio → 0 % y "Por hacer" | ✅ |
| 4 · Recordatorio | el recordatorio salta a su hora (esperados 47 s) | ✅ |
| 4 · Recordatorio | notificación nativa del sistema <sub>([{'title': '⏰ Preparar la demo final', 'body': 'Vence: hoy · Recorrido completo de la app )</sub> | ✅ |
| 4 · Recordatorio | toast de recordatorio en la app | ✅ |
| 4 · Recordatorio | campana con 1 aviso sin leer | ✅ |
| 4 · Recordatorio | historial con el aviso | ✅ |
| 5 · Completar | última subtarea → 100 % y "Hecha" | ✅ |
| 5 · Completar | confeti lanzado (canvas activo) | ✅ |
| 5 · Completar | toast "¡Tarea completada!" | ✅ |
| 5 · Completar | la tarjeta pasa a la columna "Hecha" | ✅ |
| 6 · Hábito | hábito creado | ✅ |
| 6 · Hábito | "Hecho hoy" → racha 🔥 1 <sub>(1)</sub> | ✅ |
| 6 · Hábito | heatmap marca hoy | ✅ |
| 7 · Panel y gráfico | gráfico: la barra de hoy sube en 1 <sub>(1 → 2)</sub> | ✅ |
| 7 · Panel y gráfico | gráfico dibujado (Chart.js cargado) | ✅ |
| 7 · Panel y gráfico | KPI "Completadas · semana" +1 <sub>(1 → 2)</sub> | ✅ |
| 7 · Panel y gráfico | KPI "Racha máxima" = 1 | ✅ |
| 7 · Panel y gráfico | widget de hábitos: "Hecho" | ✅ |
| 8 · Persistencia | tras recargar: tarea hecha, aviso dado y no repetido | ✅ |
| 8 · Persistencia | tras recargar: racha del hábito | ✅ |
| 8 · Persistencia | estado guardado con versión 3 | ✅ |
| 9 · Consola | sin errores ni avisos en la consola | ✅ |

| | |
| --- | --- |
| ![Panel inicial](qa/e2e-00-panel-inicial.webp) **0.** Panel al arrancar con los datos de ejemplo | ![Formulario](qa/e2e-01-formulario.webp) **1.** Formulario: categoría, prioridad, fecha, recordatorio, etiquetas y 3 subtareas |
| ![Subtareas](qa/e2e-02-subtareas-progreso.webp) **2.** Con 2 de 3 subtareas marcadas: 67 %, en "En curso" | ![Recordatorio](qa/e2e-03-recordatorio.webp) **4.** El recordatorio salta: notificación del sistema, aviso en la app y campana con 1 |
| ![Campana](qa/e2e-04-campana.webp) **4.** Historial de la campana | ![Confeti](qa/e2e-05-completada-confeti.webp) **5.** Última subtarea marcada: 100 %, "Hecha" y confeti |
| ![Hábito](qa/e2e-06-habito.webp) **6.** Hábito nuevo marcado hoy: racha 🔥 1 | ![Gráfico](qa/e2e-07-panel-grafico.webp) **7.** Gráfico (hoy 1 → 2), KPI de la semana +1 y racha máxima 1 |

## 3. Lighthouse

Build de producción (`npm run build` + `npm run preview`). Lighthouse 13.8.0, Chrome 158.0.0.0, almacenamiento limpio en cada pasada.

| Dispositivo | Medición | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Móvil | Estándar (simulada) | **92** | 100 | 100 | 100 | 0.9 s | 2.7 s | 230 ms | 0 | 1.2 s |
| Móvil | Estándar (simulada) | **93** | 100 | 100 | 100 | 0.9 s | 2.6 s | 210 ms | 0 | 1.3 s |
| Móvil | Ralentización real (devtools) | **89** | 100 | 100 | 100 | 1.6 s | 2.2 s | 360 ms | 0 | 3.1 s |
| Escritorio | Estándar (simulada) | **100** | 100 | 100 | 100 | 0.2 s | 0.5 s | 10 ms | 0.001 | 0.5 s |
| Escritorio | Estándar (simulada) | **100** | 100 | 100 | 100 | 0.2 s | 0.6 s | 30 ms | 0.001 | 0.5 s |
| Escritorio | Ralentización real (devtools) | **100** | 100 | 100 | 100 | 0.3 s | 0.4 s | 0 ms | 0.001 | 0.7 s |

**Cómo leer estos datos**
- **Medición estándar:** simula un móvil de gama media con 4G lento. Es la que usan PageSpeed Insights y DevTools.
- **Ralentización real:** frena de verdad la CPU (4×) y la red. Es más estricta, porque el ruido del equipo también se multiplica.
- **Equipo de pruebas:** contenedor de 2 núcleos sin GPU, con un índice de rendimiento (*benchmarkIndex*) de 1900–2200. Entre pasadas, el rendimiento en móvil varía unos ±5 puntos.
- **LCP real:** medido en el navegador con móvil lento simulado, el contenido principal aparece en 0,9–1,3 s.

**Repetirlo:**

```bash
npm run build && npm run preview          # http://localhost:4173
npx lighthouse http://localhost:4173 --view                    # móvil
npx lighthouse http://localhost:4173 --preset=desktop --view   # escritorio
```

O en Chrome: DevTools → Lighthouse → "Analyze page load", siempre sobre `npm run preview`, porque `npm run dev` no está optimizado.

## 4. Dependencias externas

**Conclusión:** la app no tiene dependencias externas críticas.
- Con Vite, o sirviendo el build, todo es local: código, librerías y fuentes.
- El único servidor externo es el CDN permitido **jsDelivr**, y solo en el modo opcional sin Node, para cargar las librerías.
- No hay analítica ni APIs remotas. Los datos no salen del navegador (`localStorage`).

### URLs externas en el código

| Dónde | URL | Cuándo se usa |
| --- | --- | --- |
| `index.html` · *import map* | `https://cdn.jsdelivr.net/npm/<librería>@<versión fija>/+esm` (date-fns, date-fns/locale/es, SortableJS, Chart.js, Lenis, GSAP, ScrollTrigger, SplitType, canvas-confetti) | **Solo** sin Vite (`python -m http.server` en la raíz o Live Server). Con Vite y en el build, el *import map* se ignora |

- El código no hace ninguna llamada de red propia: no hay `fetch`, `XMLHttpRequest`, `WebSocket` ni `sendBeacon`.
- Las notificaciones son del propio navegador (Notifications API), sin servidor de push.

### Prueba con la red externa bloqueada

Se bloqueó toda petición que no fuera a `localhost` y se recorrieron las 4 vistas: gráfico, arrastre, confeti, formulario y campana.

| Modo | Peticiones | Externas | ¿Funciona? |
| --- | --- | --- | --- |
| `npm run dev` | 36 | 0 | ✅ completo, con fuentes locales |
| `npm run build` + `npm run preview` | 13 | 0 | ✅ completo |
| `npm run build` + `python -m http.server -d dist` (sin Node en ejecución) | 13 | 0 | ✅ completo |
| `python -m http.server` en la raíz (sin Vite), **sin acceso al CDN** | 30 | jsDelivr (bloqueado) | ❌ no arranca. Muestra un aviso que explica la causa y las dos alternativas locales (ver captura) |
| `python -m http.server` en la raíz, **con acceso al CDN** | — | jsDelivr | ✅ completo |

![Aviso cuando las librerías no cargan](qa/aviso-arranque.webp)

El mismo aviso aparece si se abre `index.html` con doble clic (`file://`), adaptado a esa causa. Antes de esta fase, en los dos casos la página quedaba en blanco sin ninguna explicación.

## 5. Accesibilidad, teclado y responsive

| Batería | Alcance | Resultado |
| --- | --- | --- |
| axe-core 4 (WCAG 2.0/2.1/2.2 A y AA + buenas prácticas) | Móvil 390 px, tablet 820 px y escritorio 1440 px × tema claro y oscuro × Panel, Tablero, Lista, Hábitos, formulario, Ajustes, ayuda de atajos y menú desplegado | **0 incidencias** |
| Contraste | Todo el texto en ambos temas | ≥ 4,5:1 (incluido en axe) |
| Teclado y layout | Cajón con trampa de foco, Esc y devolución del foco; Kanban con flechas y Mayús+flechas; atajos y su ajuste; Ajustes; campana; foco visible; sin scroll horizontal a 320, 360, 390, 820, 1024 y 1440 px; modales a pantalla completa en móvil; `prefers-color-scheme` y `prefers-reduced-motion` | **65 / 65** |
| Foco tras cambios | Una tarjeta enfocada que desaparece (filtro activo, borrado) pasa el foco a la siguiente | ✅ |

## 6. Regresiones

| Batería | Comprobaciones | Resultado |
| --- | --- | --- |
| Fase 4 · CRUD, modal, filtros, lista, migraciones | 40 | 39 ✅ · 1 ⚠️ |
| Fase 5 · Kanban, slider, subtareas, hábitos, KPIs, gráfico | 35 | 34 ✅ · 1 ⚠️ |
| Fase 6 · recordatorios, fallback, ajustes, agrupación, historial | 21 | 21 ✅ |
| Fase 7 · animaciones y movimiento reducido (parte funcional) | 43 | 43 ✅ |
| Modo sin Vite (librerías del CDN, fuentes locales, carga bajo demanda) | 8 | 8 ✅ |

⚠️ Los 2 avisos vienen de expectativas de la propia prueba que quedaron desactualizadas cuando el modelo evolucionó de forma intencionada. No son fallos de la app:
- La prueba de la fase 4 espera que una migración deje los datos en la **versión 2**; desde la fase 6 la versión actual es la 3, y la migración llega correctamente a la 3.
- La prueba de la fase 5 espera una racha de **0** tras desmarcar hoy. La app muestra **1**, que es lo correcto según la regla documentada: si hoy no está marcado, la racha cuenta hasta ayer (que sí está marcado).

**Fluidez (fase 7):** en este equipo sin GPU, el scroll y el confeti van a 55–60 fps y las transiciones entre vistas a 20–30 fps. La comparación lado a lado con versiones anteriores, en el mismo momento, muestra el mismo rendimiento. En un equipo con GPU, esas transiciones las hace la tarjeta gráfica.

## 7. Limitaciones conocidas

| Tema | Estado |
| --- | --- |
| **Firefox y Safari** | Sin probar a mano. En el entorno de QA no se pudieron instalar. El código se revisó frente a Firefox 128+ y Safari 17+, y lo no soportado tiene alternativa. Lista de comprobación en [CHANGELOG.md](CHANGELOG.md) (0.5.0 → Navegadores). Edge usa el mismo motor que Chrome |
| **Recordatorios con la app cerrada** | No llegan: sin Service Worker, solo con la pestaña abierta (aunque esté en segundo plano). Al volver a abrir, llegan como "atrasados". En el roadmap: PWA |
| **Pruebas automáticas en el repositorio** | Las baterías de este informe se ejecutaron en el entorno de QA y no forman parte del repositorio. En el roadmap: Vitest + Playwright con CI |
| **Datos** | Viven en el `localStorage` de cada navegador: no se sincronizan ni hay copia en la nube. En el roadmap: exportar e importar JSON |

## 8. QA manual en 5 minutos

Para repetir el recorrido a mano tras un cambio:

1. `npm run dev`, abre http://localhost:5173 y, en la consola, `nexus.store.reset()` y recarga (vuelven los datos de ejemplo).
2. Pulsa `N` y crea una tarea con categoría, prioridad, fecha de hoy, recordatorio en el minuto siguiente, 2 etiquetas y 3 subtareas.
3. En el **Tablero**, despliega las subtareas y marca 2: debe pasar a "En curso" con 67 %.
4. Espera el recordatorio: notificación del sistema (si diste permiso), aviso en la app y la campana con 1.
5. Marca la última subtarea: 100 %, columna "Hecha" y confeti.
6. En **Hábitos**, crea uno y pulsa "Hecho hoy": racha 🔥 1.
7. En el **Panel**: la barra de hoy del gráfico y "Completadas · semana" suben en 1, y la racha máxima es 1.
8. Recarga: todo sigue igual y el recordatorio no se repite.
9. Repite los pasos 3 y 5 solo con teclado (Tab, Intro, Espacio, flechas en el Tablero).
10. Con una ventana estrecha (< 768 px): menú ☰, Kanban apilado y formulario a pantalla completa.
