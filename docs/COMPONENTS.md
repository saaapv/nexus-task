# Componentes de UI

Inventario de la interfaz y de las "props" de cada componente. En este proyecto un componente es una **función pura** que recibe un modelo y devuelve HTML (`ui/render.js`), o una **función que abre una capa** (`ui/modals.js`, `ui/forms.js`, `toast`). No hay estado interno en los componentes: el estado está en el store y los eventos se manejan por **delegación** con atributos `data-*`.

Convenciones de las tablas:
- `?` = opcional.
- Valor por defecto tras `=`.
- Todas las plantillas escapan el texto del usuario con `escapeHtml`.

## Mapa de la pantalla

```
#app
├── Sidebar ─────────────── renderSidebar()            ui/render.js · modo en ui/layout.js
│   ├── Marca + botón contraer (.sidebar-toggle)
│   ├── Navegación (enlace por vista registrada en el router, con contador)
│   └── Pie: Nueva tarea · Ajustes · Perfil
└── .app-main
    ├── Topbar ──────────── renderTopbar()
    │   ├── ☰ (.menu-btn, solo móvil) · Título y fecha
    │   └── Campana (Popover: renderNotificationPanel) · Tema · Nueva tarea
    └── #view-root ──────── vista activa (router)
        ├── Panel ──────── renderDashboard()  → Hero · StatCard ×4 · Gráfico · HabitWidget · TaskCard ×n
        ├── Tablero ────── renderTaskToolbar() + renderKanban()   → TaskCard (variant "card", keyboard)
        ├── Lista ──────── renderTaskToolbar() + renderListView() → TaskCard (variant "row")
        └── Hábitos ────── renderHabits()     → HabitCard (HabitDoneButton · Heatmap)

Capas (#modal-root / #toast-root)
├── Modal ─────────────── openModal()  → TaskForm · HabitForm · Ajustes · Ayuda de atajos · Confirmación
├── Menú contextual ───── openMenu()   → menú ⋮ de la tarjeta
├── Popover ───────────── openPopover() → panel de la campana
└── Toast ─────────────── toast()
```

## Vistas

Una vista es un objeto registrado en el router (`app.js`). El orden de registro decide el orden del menú, la tecla `1`–`9` y la dirección de la transición.

| Ruta | Objeto | Archivo | Contenido |
| --- | --- | --- | --- |
| `#/dashboard` | `dashboardView` | `modules/dashboard.js` | Hero, 4 KPIs, gráfico semanal, widget de hábitos, "Para hoy", "En curso" |
| `#/board` | `boardView` | `modules/tasks.js` | Filtros + Kanban (SortableJS y teclado) |
| `#/list` | `listView` | `modules/tasks.js` | Filtros + tareas agrupadas por fecha |
| `#/habits` | `habitsView` | `modules/habits.js` | Tarjetas de hábito con heatmap |

**Contrato de una vista**

| Propiedad | Tipo | Obligatoria | Uso |
| --- | --- | --- | --- |
| `title` | `string` | sí | Topbar, menú, `<title>` del documento |
| `icon` | `string` | sí | Nombre de un icono de `src/icons/icons.js` |
| `eyebrow` | `string` | no | Línea pequeña sobre el título del topbar |
| `mount(root)` | `(HTMLElement) => void` | sí | Pinta la estructura dentro de `#view-root` y enlaza eventos locales |
| `update(state)` | `(state) => void` | no | Se llama en **cada** cambio del store mientras la vista está montada |
| `unmount()` | `() => void` | no | Limpia timers, instancias (Sortable, Chart) y listeners locales |

Patrón recomendado: pinta las partes fijas (barra de filtros) en `mount()` y en `update()` reemplaza solo un contenedor de resultados (`[data-results]`). Así un campo de búsqueda no pierde el foco mientras se escribe. Guía completa en [CONTRIBUTING.md](CONTRIBUTING.md#añadir-una-vista-nueva).

## Shell

### Sidebar · `renderSidebar(model)`

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `route` | `string` | Nombre de la vista activa (marca `aria-current="page"`) |
| `routes` | `Array<{ name, title, icon, count?, alert? }>` | Una entrada por vista registrada. `count` muestra un contador y `alert: true` lo pinta en rojo |

El modo (completo, compacto o cajón) no es una prop: lo decide `ui/layout.js` con clases en `<html>`. En modo compacto los textos se ocultan **solo visualmente**, de modo que los enlaces conservan su nombre accesible.

### Topbar · `renderTopbar(model)`

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `title` | `string` | `<h1>` de la página (título de la vista) |
| `eyebrow` | `string` | Fecha y subtítulo de la vista (oculto en móvil) |
| `theme` | `'dark' \| 'light'` | Icono y etiqueta del botón de tema |
| `unread` | `number = 0` | Contador de la campana (`9+` a partir de 10) |

### Menú lateral · `ui/layout.js`

| Función | Descripción |
| --- | --- |
| `initLayout({ collapsed?, onCollapseChange? })` | Arranca. `collapsed` = preferencia guardada (escritorio); `onCollapseChange(bool)` para guardarla |
| `layoutMode()` | `'desktop' \| 'tablet' \| 'mobile'` |
| `toggleSidebar()` · `openNav()` · `closeNav({ restoreFocus = true })` | Contraer en escritorio; abrir o cerrar el overlay o cajón en tablet y móvil |
| `isNavOpen()` · `isNavOverlay()` | Estado actual |
| `setCollapsed(bool)` | Aplica la preferencia (p. ej. tras `store.reset()`) |
| `syncToggles()` | Actualiza `aria-expanded` y las etiquetas de los botones tras re-pintar el sidebar o el topbar |

Cualquier botón con `data-action="toggle-sidebar"` controla el menú. En overlay o cajón:
- `.app-main` queda `inert` y Tab queda atrapado en el menú;
- Esc, la capa oscura (`.nav-scrim`) o elegir una sección lo cierran.

## Tareas

### TaskCard · `renderTaskCard(task, options)`

| Prop | Tipo | Por defecto | Descripción |
| --- | --- | --- | --- |
| `task` | `Task` | — | La tarea (ver [DATA_MODEL.md](DATA_MODEL.md#task)) |
| `options.variant` | `'card' \| 'row'` | `'card'` | `card`: Kanban y Panel. `row`: Lista, con casilla de completar y slider a la derecha |
| `options.today` | `Date` | `new Date()` | Referencia para "Vencida", "Hoy" y las fechas relativas |
| `options.expanded` | `boolean` | `false` | Muestra la lista de subtareas desplegada |
| `options.keyboard` | `boolean` | `false` | Hace la tarjeta enfocable para el teclado del Kanban (`tabindex`, `aria-labelledby`, `aria-describedby`) |

Contenido:
- chip de categoría, prioridad (punto y franja lateral), título (botón que abre la edición) y descripción (2 líneas);
- **slider de progreso** y **subtareas desplegables** ("2/3 subtareas ▾");
- fecha (roja si está vencida, ámbar si es hoy), recordatorio ("Avisado" si ya saltó), etiquetas y menú **⋮**.

Clases de estado en la tarjeta:
- estado: `.is-todo`, `.is-in-progress`, `.is-done`;
- prioridad: `.prio-low`, `.prio-medium`, `.prio-high`;
- `.is-overdue` si está vencida.

**Slider de progreso** (parte de la tarjeta): `<input type="range">` 0–100 en pasos de 5.
- `input` actualiza la vista en vivo **sin** tocar el store; `change` guarda con `setTaskProgress`.
- Teclado: ← → (±5), Inicio (0 %), Fin (100 %).
- Con subtareas queda deshabilitado (el progreso lo calculan ellas), con `aria-describedby="locked-hint"`.
- `progressText(progress, hasSubtasks)` genera su texto accesible ("40 %, En curso").

**Menú ⋮** (`openMenu`): Editar · Mover a Por hacer / En curso / Hecha (el estado actual aparece marcado y deshabilitado) · Duplicar · Eliminar (con "Deshacer").

### Toolbar de filtros · `renderTaskToolbar({ filters, showStatus })`

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `filters` | `{ status, category, priority, query }` | Valores actuales (`'all'` = sin filtro) |
| `showStatus` | `boolean = true` | Mostrar el filtro de estado |

Búsqueda con debounce de 250 ms en título, descripción, etiquetas y subtareas; `#texto` busca solo en etiquetas. El resumen "N tareas" se anuncia con `aria-live`. Los filtros se comparten entre Tablero y Lista (`filterTasks()` en `tasks.js`). `isFiltering(filters)` indica si hay alguno activo.

### Kanban · `renderKanban(model)`

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `columns` | `Array<{ status, tasks, total }>` | Una columna por estado visible; `total` sin filtros (el contador muestra `visibles/total` si difieren) |
| `today` | `Date` | Para las tarjetas |
| `filtering` | `boolean` | Cambia el texto de las columnas vacías |
| `expandedIds` | `Set<string> = new Set()` | Tarjetas con subtareas desplegadas |

Cada columna es `section.kanban-col[data-status]` con una lista `[data-dropzone="<status>"]` (`role="group"`). En móvil las columnas se apilan.

**Arrastre (SortableJS, cargado al abrir el Tablero):**
- entre columnas → `setTaskStatus` (con las reglas de negocio; si una regla lo impide, la tarjeta vuelve a su sitio y aparece un aviso);
- dentro de una columna → `reorderTasks`.

No inician arrastre el slider, las casillas, el menú ⋮ ni el botón de subtareas. En táctil hay que mantener pulsado 150 ms.

**Teclado** (con una tarjeta enfocada; un solo tab stop por columna, *roving tabindex*):

| Tecla | Acción |
| --- | --- |
| ↑ ↓ · Inicio / Fin | Tarjeta anterior / siguiente · primera / última de la columna |
| ← → | Columna anterior / siguiente (salta las vacías) |
| Mayús + ↑ ↓ | Subir / bajar la tarea |
| Mayús + ← → | Mover a la columna anterior / siguiente |
| Intro · Supr · Mayús+F10 | Editar · eliminar (con deshacer) · menú ⋮ |

Cada movimiento se anuncia con `announce()`, p. ej. «Tarea: En curso, posición 2 de 3».

### Lista · `renderListView(model)`

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `groups` | `Array<{ key, label, tasks }>` | `key`: `overdue`, `today`, `tomorrow`, `week`, `later`, `none`, `done` (solo los grupos con tareas) |
| `today` | `Date` | Para las tarjetas |
| `expandedIds` | `Set<string> = new Set()` | Tarjetas con subtareas desplegadas |

## Panel · `renderDashboard(model)`

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `greeting` | `string` | "Buenos días / tardes / noches" (título del hero, `[data-split]`) |
| `dateLabel` | `string` | Fecha larga del hero |
| `summary` | `string` | Resumen del día |
| `ringPct` | `number` 0–100 | Anillo "de hoy" |
| `kpis` | `object` | `todayCount`, `overdue`, `inProgress`, `doneThisWeek`, `doneLastWeek`, `maxStreak`, `maxStreakHabit`, `record` (de `computeKpis(state)`) |
| `chart` | `{ days, total }` | `days`: 7 × `{ key, label, longLabel, count, isToday }` (de `completedPerDay(tasks)`) |
| `habits` | `Array` | Hábitos con `doneToday` y `streak` para el widget |
| `todayTasks` · `inProgressTasks` | `Task[]` | Secciones "Para hoy" y "En curso" |
| `expandedIds` | `Set<string>` | Tarjetas desplegadas |
| `today` | `Date` | Referencia de fechas |

Subcomponentes internos:

| Subcomponente | Descripción |
| --- | --- |
| **Hero** | Saludo, resumen, botones "Nueva tarea" (`[data-magnetic]`) y "Ver tablero", anillo de progreso, brillo que sigue al cursor (`.hero-cursor`) |
| **StatCard** `statCard({ key, label, value, foot, iconName, tone?, emoji? })` | Tarjeta de KPI. `value` va en `[data-count]` para el contador animado; `tone`: `tone-danger`, `tone-info`, `tone-success`, `tone-warning` |
| **Gráfico semanal** | `<canvas id="weekly-chart">` con Chart.js (barras de máx. 24 px, valor encima, tooltip). Lleva `aria-label` con los 7 valores y una tabla equivalente ("Ver como tabla"). Los colores salen de los tokens CSS |
| **HabitWidget** | Una fila por hábito: color, racha `🔥 N` y `habitDoneButton` |

Atributos de movimiento (los usa `ui/animations.js`):
- `[data-reveal]`: secciones que entran al hacer scroll;
- `[data-split]`: título dividido en palabras al cargar;
- `[data-hero-fade]`: elementos del hero que entran después del título;
- `[data-count]` + `data-count-key`: números que cuentan hasta su valor.

## Hábitos · `renderHabits({ habits })`

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `habits` | `Array<Habit & { doneToday, streak, record, weekCount, heatmap }>` | `heatmap`: celdas `{ key, label, done, isToday, … }` de los últimos 30 días, alineadas por día de la semana (`settings.weekStartsOn`) |

**HabitCard**: racha grande con 🔥 (gris si es 0), botón Hecho hoy, récord, meta semanal con barra y heatmap. Cada celda es un botón (`data-habit-action="toggle-day"` + `data-date`), excepto los días futuros; hoy lleva anillo.

**HabitDoneButton** · `habitDoneButton(habit, { size })`

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `habit` | `{ id, name, color, doneToday }` | Alterna "Hecho hoy" ⇄ "✓ Hecho" (`aria-pressed`) |
| `size` | `'' \| 'sm' = ''` | Tamaño compacto para el widget del panel |

## Estado vacío · `renderEmptyState(props)`

| Prop | Tipo | Por defecto | Descripción |
| --- | --- | --- | --- |
| `icon` | `string` | `'sparkles'` | Icono |
| `title` | `string` | — | Texto principal (párrafo, no encabezado) |
| `text` | `string` | `''` | Explicación |
| `action` | `string` (HTML) | `''` | Botón opcional, p. ej. `<button data-action="new-task">` |
| `compact` | `boolean` | `false` | Versión pequeña para secciones del panel |

## Capas (`ui/modals.js`)

### Modal · `openModal(options)` → `{ element, close }`

| Opción | Tipo | Por defecto | Descripción |
| --- | --- | --- | --- |
| `title` | `string` | `''` | Título (`<h2>`, también `aria-labelledby`) |
| `body` | `string` (HTML) | `''` | Contenido |
| `footer` | `string` (HTML) | `''` | Botones. Un botón con `data-modal-close` cierra |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Ancho (400 / 540 / 760 px). En móvil siempre pantalla completa |
| `onOpen(dialog)` | `function` | — | Para enlazar eventos del contenido |
| `onClose(result)` | `function` | — | Tras cerrar |
| `beforeClose(reason)` | `function → boolean` | — | `reason`: `'escape' \| 'backdrop' \| 'button' \| 'api'`. Devuelve `false` para impedir el cierre (el modal "tiembla") |

Comportamiento:
- `role="dialog"` y `aria-modal`;
- el foco va a `[autofocus]`, al primer control del cuerpo o al botón principal, y queda atrapado dentro;
- el resto de la app queda `inert`;
- se cierra con Esc, con un clic fuera (que empiece y termine en el fondo) o con `[data-modal-close]`, y al cerrar devuelve el foco a quien lo abrió;
- si el cuerpo no tiene controles, se vuelve una región enfocable para poder desplazarlo con teclado.

| Función | Descripción |
| --- | --- |
| `closeModal({ force?, silent?, result?, reason? })` | `force` ignora `beforeClose`; `silent` no llama a `onClose` |
| `isModalOpen()` | `boolean` |
| `confirmDialog(message, { title?, confirmLabel?, cancelLabel?, danger? })` | `Promise<boolean>` |

### Menú contextual · `openMenu(anchor, items)`

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `anchor` | `HTMLElement` | Botón que lo abre (el menú toma su `aria-label`) |
| `items` | `Array<Item \| 'separator'>` | `Item = { label, icon?, onSelect, danger?, checked?, disabled? }` |

`role="menu"`. Se navega con ↑ ↓, Inicio y Fin; Esc cierra y devuelve el foco. Se recoloca si no cabe en la pantalla. Ver también `closeMenu({ restoreFocus = true })`.

### Popover · `openPopover(anchor, opts)`

| Opción | Tipo | Descripción |
| --- | --- | --- |
| `render(element)` | `function` | Pinta el contenido (se puede volver a llamar para refrescarlo) |
| `onClick(event)` | `function` | Clic dentro del panel (delegación) |
| `onClose()` | `function` | Al cerrar |
| `className` | `string` | Clase extra, p. ej. `notif-panel` |
| `label` | `string` | `aria-label` del panel |

Panel no modal anclado a un botón: Esc o un clic fuera lo cierran y el foco vuelve al botón. Ver también `closePopover({ restoreFocus })` e `isPopoverOpen()`.

### Panel de la campana · `renderNotificationPanel(model)`

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `items` | `Array<Notification & { ago }>` | Historial (`ago`: "hace 5 min") |
| `unread` | `number` | No leídas |
| `permission` | `'granted' \| 'denied' \| 'default' \| 'unsupported'` | Estado del permiso (muestra "Activar" o una explicación) |
| `nativeOn` · `soundOn` | `boolean` | Ajustes actuales |
| `next` | `{ title, when } \| null` | Próximo recordatorio |

Acciones (`data-notif-action`): `open` (marca como leído y abre la tarea), `read-all`, `clear`, `enable`, `settings`.

### Toast · `toast(message, options)` → `dismiss()`

| Opción | Tipo | Por defecto | Descripción |
| --- | --- | --- | --- |
| `type` | `'info' \| 'success' \| 'warning' \| 'danger' \| 'reminder'` | `'info'` | Icono y color. `danger` y `reminder` usan `role="alert"`; el resto `role="status"` |
| `duration` | `number` (ms) | `4000` | Se pausa al pasar el ratón o enfocar el toast |
| `title` | `string` | — | Línea en negrita |
| `action` | `{ label, onClick }` | — | Botón, p. ej. "Deshacer" |

Se acepta `toast(message, 'success')` como atajo. Como máximo hay 4 toasts a la vez.

## Formularios (`ui/forms.js`)

### TaskForm · `openTaskForm(options)`

| Opción | Tipo | Descripción |
| --- | --- | --- |
| `task` | `Task \| null` | `null` = nueva tarea; con tarea = edición |
| `defaults` | `Partial<Task>` | Valores iniciales de una nueva (p. ej. `{ status: 'in_progress' }` desde una columna) |
| `onSubmit(values)` | `function → { ok, errors }` | Debe devolver el resultado del store. Los `errors` se muestran junto a cada campo |
| `onDelete()` | `function` | Muestra el botón "Eliminar" (solo en edición) |

| Campo | Control | Validación |
| --- | --- | --- |
| Título | input + contador | Obligatorio, máx. 120. El error al salir solo aparece si escribiste en el campo (o al enviar) |
| Descripción | textarea + contador | Máx. 2000 |
| Categoría | select | Lista cerrada |
| Prioridad | control segmentado (radios) | — |
| Fecha límite | `date` | Fecha válida |
| Recordatorio | `datetime-local` + atajos (`data-reminder-quick` = `5`, `60`, `tomorrow`, `clear`) | Válido y, si cambia, en el futuro |
| Subtareas | lista dinámica (`renderSubtaskRow`) | Intro añade; Retroceso en una vacía la borra; máx. 30 |
| Etiquetas | chips (`renderTagChip`) | Intro o coma añade; sin duplicados; máx. 8 de 24 caracteres |

- Al enviar con errores: se muestran todos, se enfoca el primero y el modal tiembla.
- Los mensajes usan `aria-live` y los campos `aria-invalid` / `aria-describedby`.
- Si hay cambios sin guardar, un clic fuera no cierra (`beforeClose`).
- El cuerpo lo pinta `renderTaskModal({ mode: 'new' | 'edit', task, defaults })`.

### HabitForm · `openHabitForm({ habit, onSubmit })`

Nombre (obligatorio, máx. 60), meta semanal (1–7) y color (`HABIT_COLORS`, radios). El cuerpo lo pinta `renderHabitForm(habit)`.

### Ajustes · `renderSettings(model)` (abierto por `openSettings()` en `app.js`)

| Prop | Tipo | Descripción |
| --- | --- | --- |
| `theme` · `weekStartsOn` · `motion` | valores de `settings` | Controles segmentados (radios) |
| `notifications` · `sound` · `shortcuts` | `boolean` | Interruptores (`<input type="checkbox" role="switch">`) |
| `permission` | `string` | Explica y deshabilita "Notificaciones del sistema" si no hay soporte o están bloqueadas |
| `systemReduced` | `boolean` | El sistema pide reducir movimiento (cambia el texto de ayuda) |

Acciones (`data-settings-action`): `test-sound`, `test-notification` y `shortcuts` (abre la ayuda).

### Ayuda de atajos · `renderShortcutsHelp({ enabled })`

Tabla de atajos agrupada (`SHORTCUT_GROUPS`). Con `enabled: false` avisa de que los atajos de una tecla están desactivados. La abre `openShortcutsHelp()` (tecla `?` o Ajustes → Teclado).

## Utilidades de UI

| Función | Archivo | Descripción |
| --- | --- | --- |
| `icon(name, { size = 24, label?, className? })` | `src/icons/icons.js` | SVG inline. Sin `label` es decorativo (`aria-hidden`); con `label` lleva `role="img"`. `iconNames` lista los disponibles |
| `announce(message)` | `ui/a11y.js` | Lee un mensaje a los lectores de pantalla sin mover el foco |
| `flash(element, className = 'flash')` | `ui/animations.js` | Resalta un elemento una vez (respeta movimiento reducido) |
| `staggerIn(container, selector?)` | `ui/animations.js` | Entrada escalonada de los hijos |
| `celebrate({ x?, y?, element? })` | `ui/animations.js` | Confeti desde un punto, un elemento o el último clic |
| `prefersReducedMotion()` | `ui/animations.js` | `true` si el sistema o Ajustes piden reducir movimiento |

## Delegación de eventos

Las plantillas no llevan `onclick`: declaran atributos y un listener en `document` (o en la vista) los maneja.

| Atributo | Lo maneja | Acción |
| --- | --- | --- |
| `data-action="new-task"` (+ `data-status`?) | `modules/tasks.js` | Formulario de nueva tarea (en una columna, con ese estado) |
| `data-action="new-habit"` | `modules/habits.js` | Formulario de hábito |
| `data-action="clear-filters"` | vista activa | Quita los filtros |
| `data-action="open-settings"` | `app.js` | Ajustes |
| `data-action="toggle-notifications"` | `modules/notifications.js` | Panel de la campana |
| `data-action="toggle-sidebar"` | `ui/layout.js` | Contraer / abrir el menú lateral |
| `data-theme-toggle` | `app.js` | Cambia el tema |
| `data-task-action="edit"` · `"menu"` · `"toggle-done"` (+ `data-task-id`) | `modules/tasks.js` | Editar · menú ⋮ · completar ⇄ reabrir |
| `data-task-action="progress"` | `modules/tasks.js` | Slider: `input` = vista previa, `change` = guardar |
| `data-task-action="toggle-subtasks"` · `"toggle-subtask"` (+ `data-subtask-id`) | `modules/tasks.js` | Desplegar subtareas · marcar una |
| `data-habit-action="toggle-today"` · `"toggle-day"` (+ `data-date`) · `"edit"` · `"delete"` (+ `data-habit-id`) | `modules/habits.js` | Acciones de hábito |
| `data-filter="query" \| "status" \| "category" \| "priority"` | vista activa | Filtros |
| `data-notif-action` · `data-settings-action` · `data-reminder-quick` | campana · Ajustes · formulario | Ver cada componente |
| `data-modal-close` | `ui/modals.js` | Cierra el modal |

Tras cada `update()`, `app.js` restaura el foco buscando el elemento por estos atributos (`FOCUS_KEYS`). Si creas un control nuevo que se re-pinta, dale un `data-*` estable para que no pierda el foco.

## Clases CSS

| Grupo | Clases |
| --- | --- |
| Botones | `.btn` + `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-danger`, `.btn-danger-soft`, `.btn-icon`, `.is-bordered`, `.btn-sm`, `.btn-lg` |
| Formularios | `.form-grid` `.field` `.label` `.input` `.textarea` `.select` `.segmented` `.tag-input` `.tag-chip` `.subtask-row` `.char-count` `.field-error` `.has-error` `.switch` `.chip-btn` |
| Tarjetas y datos | `.card` `.stat-card` `.badge` (+ `-primary`, `-success`, `-warning`, `-danger`, `-info`) `.chip` `.priority` `.tag` `.progress` `.range` |
| Tareas | `.task-card` (`--card`, `--row`, `.is-done`, `.is-overdue`, `.prio-*`) `.task-title` `.task-meta` `.subtasks-toggle` `.subtask-checklist` |
| Kanban y Lista | `.kanban` `.kanban-col` `.kanban-list` `.kanban-help` `.sortable-ghost` `.is-drop-target` · `.list-view` `.list-group` |
| Panel | `.hero` `.hero-visual` `.chart-box` `.chart-table` `.habit-widget` `.fire-streak` |
| Hábitos | `.habit-card` `.habit-fire` `.habit-done-btn` `.heatmap` `.heatmap-cell` |
| Capas | `.modal-backdrop` `.modal` (`-sm`, `-lg`) `.context-menu` `.popover` `.toast` `.notif-panel` |
| Shell | `.sidebar` `.sidebar-item` `.sidebar-toggle` `.menu-btn` `.nav-scrim` `.topbar` `.view-root` |
| Estado y utilidades | `.empty-state` `.sr-only` `.hide-mobile` `.only-mobile` `.skip-link` |
| Animación | `.flash` `.shake` `.pop-in` `.fire-pop` `.view-entering` `.motion-pending` |

**Tokens** (`src/css/variables.css`):
- color de texto: `--color-text`, `--color-text-muted`, `--color-text-subtle`, y las tintas `--color-{primary,success,warning,danger,info,secondary}-text`;
- superficies: `--color-bg`, `--color-surface`, `--color-surface-2`, `--color-surface-3`;
- foco: `--color-focus`;
- espaciado: `--space-1` … `--space-8` (4–64 px);
- radios: `--radius-*`;
- duraciones: `--duration-*`.
