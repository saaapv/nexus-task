# Contribuir

Esta guía contiene:
- cómo preparar el entorno;
- el estilo de código;
- la convención de commits;
- cómo añadir una vista nueva, paso a paso;
- qué comprobar antes de dar un cambio por terminado.

Para entender el diseño general, lee primero [ARCHITECTURE.md](ARCHITECTURE.md).

## Preparar el entorno

```bash
git clone <url-del-repo> nexus-tasks
cd nexus-tasks
npm install          # Node.js 20 o superior
npm run dev          # http://localhost:5173
```

- Para trabajar con datos realistas, usa `npm run seed -- --snippet` y pega la línea en la consola del navegador (reemplaza los datos de ese navegador).
- `window.nexus.store` está disponible en la consola para probar métodos.
- Si la carpeta no es todavía un repositorio: `git init && git add -A && git commit -m "chore: estado inicial"`.
- Hay un `.editorconfig`: la mayoría de editores lo aplican solos (indentación de 2 espacios, LF, UTF-8).

## Guía de estilo

### Idioma

- **Código en inglés:** nombres de variables, funciones, archivos y clases CSS (`setTaskStatus`, `.task-card`).
- **Español** para todo lo que lee una persona: textos de la interfaz, mensajes de error, comentarios y documentación.

### JavaScript

| Regla | Ejemplo |
| --- | --- |
| Módulos ES con **exports con nombre** (sin `export default`) | `export const boardView = {…}` |
| 2 espacios, comillas simples, punto y coma, coma final en listas multilínea | |
| `camelCase` para funciones y variables · `UPPER_SNAKE_CASE` para constantes de configuración · archivos en minúsculas | `const CHECK_INTERVAL = 60_000;` |
| `const` por defecto; `let` solo si se reasigna; nunca `var` | |
| Cada archivo empieza con un comentario que dice su **propósito** (y su API pública si exporta varias cosas) | ver cualquier archivo de `src/js` |
| JSDoc en las funciones exportadas que reciben objetos | `/** @param {{ title: string, … }} model */` |
| Funciones pequeñas y nombres explícitos antes que comentarios | |

**Reglas de arquitectura** (las comprueba la revisión, no un linter):

1. **Respeta las capas:** `utils` ← `core` ← `ui` ← `modules` ← `app.js`. `ui/` no importa `modules/`.
2. **El estado solo se cambia con métodos del store.** Nunca se muta `getState()` (está congelado).
3. **Los métodos del store no lanzan errores de validación:** devuelven `{ ok, errors, … }`. Una regla nueva va en `validators.js` (si es de formato) o en el método del store (si es de negocio).
4. **Las plantillas son puras:** reciben un modelo y devuelven un string. No leen el store ni el DOM. Todo texto del usuario pasa por `e()` (`escapeHtml`).
5. **Eventos por delegación:** nada de `onclick` en el HTML; usa `data-action`, `data-task-action`… y un listener en `document` o en la raíz de la vista.
6. **Librerías pesadas con `import()` dinámico** si no hacen falta para el primer pintado. Añádelas a `package.json` **y** al *import map* de `index.html` (con versión fijada).
7. **Animaciones:** solo `transform` y `opacity`, y siempre respetando `prefersReducedMotion()`.

### CSS

| Regla | Ejemplo |
| --- | --- |
| Solo **tokens**, nunca colores literales en componentes | `color: var(--color-text-muted)` |
| Texto de color con las **tintas** (`*-text`), no con el color base | `color: var(--color-success-text)` |
| Nombres por bloque y elemento con guion; estados con `.is-*`; variantes con modificador | `.task-card`, `.task-card-head`, `.is-done`, `.btn-primary` |
| Espaciado con la escala `--space-1` … `--space-8` | `gap: var(--space-3)` |
| Media queries al final de la sección del componente, con los mismos cortes (`1200px`, `767.98px`) | |
| No quites el `outline` de foco sin sustituirlo por el contorno común (`--color-focus`) | |
| Cada componente nuevo va en su sección numerada de `components.css` | `/* ---------- 27. Archivo ---------- */` |

### HTML y accesibilidad

- Botones para acciones y enlaces para navegar.
- Todo botón solo con icono lleva `aria-label`.
- Para ocultar un texto que da nombre a un control, usa `.sr-only` o `.hide-mobile`, nunca `display: none`.
- Encabezados sin saltos: `h1` es el título del topbar y las secciones de la vista usan `h2`.
- Diálogos con `openModal()` (foco atrapado, Esc y devolución del foco), nunca con un `div` a mano.
- Una acción de teclado que no mueve el foco se anuncia con `announce()`.

## Convención de commits

Seguimos [Conventional Commits 1.0](https://www.conventionalcommits.org/es/v1.0.0/), con la descripción en español:

```
<tipo>(<ámbito>): <descripción en imperativo, minúscula, sin punto final>

[cuerpo opcional: el porqué del cambio, líneas de ≤ 72 caracteres]

[pie opcional: BREAKING CHANGE: …  ·  Refs #12]
```

| Tipo | Cuándo | Versión |
| --- | --- | --- |
| `feat` | Funcionalidad nueva para el usuario | minor |
| `fix` | Corrección de un bug | patch |
| `perf` | Mejora de rendimiento sin cambio de comportamiento | patch |
| `a11y` | Mejora de accesibilidad | patch |
| `refactor` | Cambio interno sin efecto visible | — |
| `style` | Solo CSS visual o formato del código | patch / — |
| `docs` | Solo documentación | — |
| `test` | Pruebas | — |
| `build` | Vite, dependencias, `package.json` | — |
| `chore` | Mantenimiento que no encaja en lo anterior | — |

**Ámbitos:** `tasks`, `kanban`, `list`, `habits`, `dashboard`, `notifications`, `store`, `storage`, `router`, `forms`, `modals`, `layout`, `motion`, `css`, `deps`, `docs`.

Ejemplos:

```
feat(habits): permitir metas semanales en la racha
fix(kanban): devolver la tarjeta a su columna si la regla de subtareas lo impide
a11y(layout): atrapar el foco dentro del cajón lateral en móvil
perf(dashboard): crear el gráfico solo cuando está a punto de verse
docs(data-model): documentar la migración a la versión 4

feat(store)!: guardar las subtareas con fecha de completado

BREAKING CHANGE: STATE_VERSION pasa a 4; la migración 4 añade `completedAt` a cada subtarea.
```

Un commit = un cambio con sentido propio. Si cambias el modelo de datos, la migración, el JSON Schema y `DATA_MODEL.md` van en el **mismo** commit.

**Ramas:** `main` siempre funciona. Trabaja en `feat/…`, `fix/…` o `docs/…` y abre un PR con la checklist de abajo.

**Versiones:** [SemVer](https://semver.org/lang/es/). Mientras sea `0.x`, un cambio incompatible sube la minor. Al publicar una versión, actualiza `version` en `package.json` y añade la entrada en [CHANGELOG.md](CHANGELOG.md).

## Añadir una vista nueva

Ejemplo completo: una vista **"Completadas"** (`#/archive`) que lista las tareas hechas, de la más reciente a la más antigua. Son 5 pasos; el sidebar, el topbar, los atajos numéricos y las transiciones se adaptan solos.

### 1. La plantilla (`src/js/ui/render.js`)

Una función pura que recibe un modelo. Reutiliza los componentes que ya existen (`renderTaskCard`, `renderEmptyState`):

```js
/**
 * Vista "Completadas".
 * @param {{ tasks: object[], today: Date }} model
 */
export function renderArchive({ tasks, today }) {
  if (!tasks.length) {
    return renderEmptyState({
      icon: 'checkCircle',
      title: 'Aún no hay tareas completadas',
      text: 'Cuando completes una tarea aparecerá aquí.',
    });
  }
  return `
    <section class="view-stack" aria-labelledby="archive-title">
      <h2 id="archive-title" class="sr-only">Tareas completadas</h2>
      <div class="task-stack">
        ${tasks.map((t) => renderTaskCard(t, { variant: 'row', today })).join('')}
      </div>
    </section>`;
}
```

### 2. El módulo con la vista (`src/js/modules/archive.js`)

El módulo calcula el modelo a partir del estado y cumple el contrato de vista (`title`, `icon`, `eyebrow`, `mount`, `update`, `unmount`):

```js
/**
 * modules/archive.js
 * --------------------------------------------------------------------------
 * Propósito: Vista "Completadas" (#/archive): tareas hechas, la más reciente primero.
 */

import { store } from '../core/store.js';
import { renderArchive } from '../ui/render.js';
import { staggerIn } from '../ui/animations.js';

function buildModel(state) {
  const tasks = state.tasks
    .filter((t) => t.status === 'done')
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
  return { tasks, today: new Date() };
}

export const archiveView = {
  title: 'Completadas',
  icon: 'checkCircle',
  eyebrow: 'Historial',
  root: null,

  mount(root) {
    this.root = root;
    this.update(store.getState());
    staggerIn(root.querySelector('.task-stack'));
  },

  update(state) {
    if (!this.root) return;
    this.root.innerHTML = renderArchive(buildModel(state));
  },

  unmount() {
    this.root = null;
  },
};
```

Las acciones de la tarjeta (casilla, slider, menú ⋮, editar) ya funcionan, porque `initTaskActions()` las escucha en `document`. Al desmarcar una tarea, el store emite el cambio, `update()` vuelve a pintar y la tarea desaparece de la lista.

### 3. Registrar la ruta (`src/js/app.js`)

```js
import { archiveView } from './modules/archive.js';
// …
  router
    .register('dashboard', dashboardView)
    .register('board', boardView)
    .register('list', listView)
    .register('habits', habitsView)
    .register('archive', archiveView);   // ← orden del menú y tecla 5
```

Con esto ya:
- aparece en el menú lateral (todos los modos);
- se navega con `#/archive` y con la tecla `5`;
- tiene View Transition al entrar y salir;
- el foco se restaura tras cada re-render.

### 4. Contador en el menú (opcional, `sidebarModel()` en `src/js/app.js`)

```js
      const counts = {
        // …
        archive: { count: state.tasks.filter((t) => t.status === 'done').length },
      }[name] ?? {};
```

### 5. Documentación y ayuda

- Si la vista añade un atajo útil, actualiza `SHORTCUT_GROUPS` en `render.js` (p. ej. `['1', '–', '5']`) y el texto de Ajustes → Teclado.
- Si necesita estilos propios, añade una sección numerada en `components.css` usando tokens.
- Añade la vista a la tabla de [COMPONENTS.md](COMPONENTS.md#vistas) y a [CHANGELOG.md](CHANGELOG.md).

### Comprobar

- `npm run dev` → la vista aparece en el menú, se abre con `5` y con `#/archive`.
- Completa una tarea en el Tablero: aparece en "Completadas". Desmárcala allí: desaparece.
- Sin errores en la consola; Tab llega a todo y el foco se ve.
- En móvil (< 768 px) se abre desde el cajón ☰ sin scroll horizontal.

> **Vistas con filtros o campos de texto:** pinta la barra en `mount()` y en `update()` reemplaza solo un contenedor (`<div data-results>`), como `boardView` y `listView` en `modules/tasks.js`. Si re-pintas todo, el campo pierde el foco mientras se escribe.
>
> **Vistas con librerías** (gráficos, arrastre…): crea las instancias en `mount()` / `update()`, destrúyelas en `unmount()` y cárgalas con `import()` dinámico (ver `dashboard.js` y `tasks.js`).

## Antes de dar un cambio por terminado

### Funciona
- [ ] Sin errores ni avisos nuevos en la consola.
- [ ] `npm run build` termina sin errores y `npm run preview` funciona.
- [ ] Probado en Chrome/Edge y Firefox (y Safari si puedes).
- [ ] Si tocaste el modelo: versión, migración, `scripts/seed.js`, JSON Schema y `DATA_MODEL.md` actualizados, y el estado guardado sigue validando.

### Teclado y lectores de pantalla
- [ ] Todo se puede hacer con teclado: Tab y Mayús+Tab llegan, Intro y Espacio activan, Esc cierra.
- [ ] Los botones solo con icono tienen `aria-label`; los diálogos usan `openModal`.
- [ ] Los encabezados no saltan niveles.

### Visual
- [ ] Contraste ≥ 4,5:1 en el texto, en tema claro y oscuro.
- [ ] El foco se ve en todos los controles nuevos.
- [ ] Sin scroll horizontal a 320, 390, 820, 1024 y 1440 px.
- [ ] Con "Animaciones: Reducidas" no se mueve nada no esencial.

### Calidad
- [ ] Lighthouse (sobre `npm run preview`) ≥ 90 en Performance, Accessibility y Best Practices, en móvil y escritorio.
- [ ] Documentación y `CHANGELOG.md` actualizados.
