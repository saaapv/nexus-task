/**
 * modules/tasks.js
 * --------------------------------------------------------------------------
 * Propósito: Dominio de tareas en la interfaz.
 *
 * Contiene:
 *  - Acciones globales sobre tareas (delegación en document):
 *      [data-action="new-task"]           abre el formulario (data-status opcional)
 *      [data-task-action="edit"]          abre la tarea para editar
 *      [data-task-action="menu"]          menú ⋮ (editar, mover, duplicar, eliminar)
 *      [data-task-action="toggle-done"]   casilla de la vista de lista / panel
 *      [data-task-action="progress"]      slider 0–100 (en vivo al arrastrar, se guarda al soltar)
 *      [data-task-action="toggle-subtasks"] despliega la lista de subtareas
 *      [data-task-action="toggle-subtask"]  marca una subtarea (recalcula el progreso)
 *  - Filtros compartidos por Tablero y Lista (estado, categoría, prioridad,
 *    búsqueda con debounce de 250 ms).
 *  - Vista Tablero: Kanban de 3 columnas con SortableJS (mover entre columnas
 *    cambia el estado; mover dentro de una columna reordena).
 *  - Vista Lista agrupada por fecha.
 *  - Confeti cuando una tarea pasa a "Hecha" por cualquier vía (casilla,
 *    slider al 100 %, última subtarea, arrastrar a "Hecha", menú…).
 *
 * API:
 *  - initTaskActions()              instala la delegación global (una vez)
 *  - openNewTask(defaults)          abre el formulario de creación
 *  - openEditTask(id)               abre una tarea (lo usan también los avisos)
 *  - boardView · listView           vistas para el router
 *  - filterTasks(tasks, filters)    selector reutilizable
 *  - expandedIds                    Set de tareas con las subtareas desplegadas
 *
 * Depende de: core/store.js, ui/*, utils/*
 */

// SortableJS se carga bajo demanda, al abrir el Tablero por primera vez.
let sortableModule = null;
const loadSortable = () => (sortableModule ??= import('sortablejs').then((m) => m.default));
import { store } from '../core/store.js';
import { debounce } from '../utils/helpers.js';
import { dateGroup, parseDate } from '../utils/dates.js';
import { TASK_STATUSES } from '../utils/validators.js';
import {
  renderTaskToolbar,
  renderKanban,
  renderListView,
  renderEmptyState,
  isFiltering,
  progressText,
  STATUS_META,
} from '../ui/render.js';
import { openTaskForm } from '../ui/forms.js';
import { openMenu } from '../ui/modals.js';
import { flash, staggerIn, celebrate } from '../ui/animations.js';
import { toast } from './notifications.js';
import { announce } from '../ui/a11y.js';
import { icon } from '../../icons/icons.js';

/* ==========================================================================
 * Filtros
 * ========================================================================== */

const DEFAULT_FILTERS = Object.freeze({ status: 'all', category: 'all', priority: 'all', query: '' });
let filters = { ...DEFAULT_FILTERS };

function matchesQuery(task, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (q.startsWith('#')) return task.tags.some((t) => t.includes(q.slice(1)));
  return (
    task.title.toLowerCase().includes(q) ||
    task.description.toLowerCase().includes(q) ||
    task.tags.some((t) => t.includes(q)) ||
    task.subtasks.some((s) => s.title.toLowerCase().includes(q))
  );
}

export function filterTasks(tasks, f = filters, { ignoreStatus = false } = {}) {
  return tasks.filter(
    (t) =>
      (ignoreStatus || f.status === 'all' || t.status === f.status) &&
      (f.category === 'all' || (f.category === 'none' ? !t.category : t.category === f.category)) &&
      (f.priority === 'all' || t.priority === f.priority) &&
      matchesQuery(t, f.query),
  );
}

const PRIORITY_WEIGHT = { high: 0, medium: 1, low: 2 };

function byDueThenPriority(a, b) {
  if (a.dueDate !== b.dueDate) {
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] || a.order - b.order;
}

/* ==========================================================================
 * Acciones sobre tareas
 * ========================================================================== */

function flashTask(id) {
  requestAnimationFrame(() => {
    document.querySelectorAll(`[data-task-id="${id}"].task-card`).forEach((el) => flash(el));
  });
}

export function openNewTask(defaults = {}) {
  openTaskForm({
    defaults,
    onSubmit: (values) => {
      const result = store.addTask({ ...values, status: defaults.status });
      if (result.ok) {
        toast('Tarea creada', 'success');
        flashTask(result.task.id);
      }
      return result;
    },
  });
}

export function openEditTask(id) {
  const task = store.getTask(id);
  if (!task) return;
  openTaskForm({
    task,
    onSubmit: (values) => {
      const result = store.updateTask(id, values);
      if (result.ok) {
        toast('Cambios guardados', 'success');
        flashTask(id);
      }
      return result;
    },
    onDelete: () => deleteWithUndo(id),
  });
}

function deleteWithUndo(id) {
  const removed = store.deleteTask(id);
  if (!removed) return;
  toast(`“${removed.task.title}” eliminada`, {
    duration: 6000,
    action: {
      label: 'Deshacer',
      onClick: () => {
        store.restoreTask(removed.task, removed.index);
        flashTask(removed.task.id);
      },
    },
  });
}

/** Cambia el estado. Devuelve false si la regla de negocio lo impide (y avisa). */
function setStatus(id, status, { quiet = false } = {}) {
  const before = store.getTask(id);
  const result = store.setTaskStatus(id, status);
  if (!result.ok) {
    toast(result.errors.status ?? 'No se pudo cambiar el estado.', { type: 'warning', duration: 5000 });
    return false;
  }
  if (before && before.status !== status) {
    if (!quiet) toast(`Movida a “${STATUS_META[status].label}”`, { type: 'info', duration: 2500 });
    if (status === 'done') toast('¡Tarea completada!', { type: 'success', duration: 2500 });
    flashTask(id);
  }
  return true;
}

/* ---------- Slider de progreso y subtareas ---------- */

export const expandedIds = new Set();

/** Actualización visual mientras se arrastra (sin tocar el store). */
function previewProgress(input) {
  const value = Number(input.value);
  input.style.setProperty('--value', `${value}%`);
  input.setAttribute('aria-valuetext', progressText(value));
  const card = input.closest('.task-card');
  const out = card?.querySelector('[data-progress-output]');
  if (out) out.textContent = `${value}%`;
  card?.querySelector('.task-progress')?.classList.toggle('is-complete', value >= 100);
  const badge = card?.querySelector('[data-status-badge]');
  if (badge) {
    const status = value >= 100 ? 'done' : value <= 0 ? 'todo' : 'in_progress';
    badge.className = `badge badge-${STATUS_META[status].tone}`;
    badge.lastChild.textContent = STATUS_META[status].label;
  }
}

/** Guarda el progreso al soltar el slider (o con cada pulsación de teclado). */
function commitProgress(input) {
  const id = input.dataset.taskId;
  const before = store.getTask(id);
  const result = store.setTaskProgress(id, Number(input.value));
  if (!result.ok) {
    toast(result.errors.progress ?? 'No se pudo cambiar el progreso.', 'warning');
    return;
  }
  const after = result.task;
  if (before && before.status !== after.status) {
    if (after.status === 'done') toast('¡Tarea completada!', { type: 'success', duration: 2500 });
    else toast(`Ahora está “${STATUS_META[after.status].label}”`, { type: 'info', duration: 2500 });
    flashTask(id);
  }
}

function toggleSubtasksPanel(button) {
  const id = button.dataset.taskId;
  const list = document.getElementById(button.getAttribute('aria-controls'));
  const open = button.getAttribute('aria-expanded') !== 'true';
  if (open) expandedIds.add(id);
  else expandedIds.delete(id);
  button.setAttribute('aria-expanded', String(open));
  if (list) list.hidden = !open;
}

function toggleSubtaskFromCard(input) {
  const { taskId, subtaskId } = input.dataset;
  const before = store.getTask(taskId);
  const result = store.toggleSubtask(taskId, subtaskId);
  if (!result.ok) return;
  if (before?.status !== 'done' && result.task.status === 'done') {
    toast('¡Todas las subtareas hechas! Tarea completada.', { type: 'success', duration: 3000 });
    flashTask(taskId);
  }
}

function duplicateTask(id) {
  const t = store.getTask(id);
  if (!t) return;
  const result = store.addTask({
    title: `${t.title} (copia)`.slice(0, 120),
    description: t.description,
    category: t.category,
    priority: t.priority,
    dueDate: t.dueDate,
    tags: t.tags,
    subtasks: t.subtasks.map(({ title }) => ({ title, done: false })),
  });
  if (result.ok) {
    toast('Tarea duplicada', 'success');
    flashTask(result.task.id);
  }
}

function openTaskMenu(anchor, id) {
  const task = store.getTask(id);
  if (!task) return;
  openMenu(anchor, [
    { label: 'Editar', icon: 'edit', onSelect: () => openEditTask(id) },
    'separator',
    ...TASK_STATUSES.map((status) => ({
      label: `Mover a ${STATUS_META[status].label}`,
      icon: STATUS_META[status].icon,
      checked: task.status === status,
      disabled: task.status === status,
      onSelect: () => setStatus(id, status),
    })),
    'separator',
    { label: 'Duplicar', icon: 'copy', onSelect: () => duplicateTask(id) },
    { label: 'Eliminar', icon: 'trash', danger: true, onSelect: () => deleteWithUndo(id) },
  ]);
}

/* ---------- Confeti al completar ---------- */

const COMPLETION_CHANGES = new Set(['task:status', 'task:progress', 'task:subtask', 'task:updated']);

/**
 * Observa el store y celebra cuando una tarea EXISTENTE pasa a "done".
 * (Crear, restaurar o importar tareas ya hechas no lanza confeti.)
 */
function watchCompletions() {
  let previous = new Map(store.getState().tasks.map((t) => [t.id, t.status]));
  store.subscribe((state, change) => {
    const next = new Map(state.tasks.map((t) => [t.id, t.status]));
    if (COMPLETION_CHANGES.has(change.type)) {
      for (const [id, status] of next) {
        const before = previous.get(id);
        if (status === 'done' && before && before !== 'done') {
          celebrate({ element: document.querySelector(`.task-card[data-task-id="${id}"]`) });
          break;
        }
      }
    }
    previous = next;
  });
}

let actionsInstalled = false;

/** Delegación global: funciona en cualquier vista que pinte tarjetas de tarea. */
export function initTaskActions() {
  if (actionsInstalled) return;
  actionsInstalled = true;
  watchCompletions();

  document.addEventListener('click', (ev) => {
    const newBtn = ev.target.closest('[data-action="new-task"]');
    if (newBtn) {
      const defaults = newBtn.dataset.status ? { status: newBtn.dataset.status } : {};
      openNewTask(defaults);
      return;
    }

    const el = ev.target.closest('[data-task-action]');
    if (!el) return;
    const id = el.dataset.taskId;
    switch (el.dataset.taskAction) {
      case 'edit':
        return openEditTask(id);
      case 'menu':
        return openTaskMenu(el, id);
      case 'toggle-subtasks':
        return toggleSubtasksPanel(el);
    }
  });

  // Slider: vista previa en vivo mientras se arrastra…
  document.addEventListener('input', (ev) => {
    if (ev.target.matches('[data-task-action="progress"]')) previewProgress(ev.target);
  });

  // …y se guarda al soltar (change). Casillas de tarea y de subtarea.
  document.addEventListener('change', (ev) => {
    const el = ev.target.closest('[data-task-action]');
    if (!el) return;
    switch (el.dataset.taskAction) {
      case 'progress':
        return commitProgress(el);
      case 'toggle-subtask':
        return toggleSubtaskFromCard(el);
      case 'toggle-done': {
        const ok = setStatus(el.dataset.taskId, el.checked ? 'done' : 'todo', { quiet: true });
        if (!ok) el.checked = !el.checked;
        return;
      }
    }
  });
}

/* ==========================================================================
 * Barra de filtros (compartida por Tablero y Lista)
 * ========================================================================== */

function mountToolbar(root, onChange) {
  const update = () => {
    root.querySelector('[data-action="clear-filters"]').hidden = !isFiltering(filters);
    onChange();
  };
  const onQuery = debounce((value) => {
    filters = { ...filters, query: value };
    update();
  }, 250);

  root.addEventListener('input', (ev) => {
    if (ev.target.matches('[data-filter="query"]')) onQuery(ev.target.value);
  });
  root.addEventListener('change', (ev) => {
    const key = ev.target.dataset.filter;
    if (key && key !== 'query') {
      filters = { ...filters, [key]: ev.target.value };
      update();
    }
  });
  root.addEventListener('click', (ev) => {
    if (!ev.target.closest('[data-action="clear-filters"]')) return;
    onQuery.cancel();
    filters = { ...DEFAULT_FILTERS };
    root.querySelector('[data-filter="query"]').value = '';
    root.querySelectorAll('select[data-filter]').forEach((s) => (s.value = 'all'));
    update();
    root.querySelector('[data-filter="query"]').focus();
  });
  return onQuery;
}

function setSummary(root, shown, total) {
  const el = root.querySelector('[data-results-summary]');
  if (!el) return;
  el.textContent = isFiltering(filters)
    ? `Mostrando ${shown} de ${total} ${total === 1 ? 'tarea' : 'tareas'}`
    : `${total} ${total === 1 ? 'tarea' : 'tareas'}`;
}

const emptyAllTasks = () =>
  renderEmptyState({
    icon: 'sparkles',
    title: 'Aún no tienes tareas',
    text: 'Crea la primera y empieza a organizar tu día.',
    action: `<button type="button" class="btn btn-primary" data-action="new-task">${icon('plus')}Nueva tarea</button>`,
  });

const emptyFiltered = () =>
  renderEmptyState({
    icon: 'search',
    title: 'Sin resultados',
    text: 'Ninguna tarea coincide con los filtros o la búsqueda.',
    action: `<button type="button" class="btn btn-secondary" data-action="clear-filters">${icon('x')}Limpiar filtros</button>`,
  });

/* ==========================================================================
 * Vista Tablero (Kanban)
 * ========================================================================== */

/**
 * Mueve una tarea a una columna y la coloca antes de `beforeId` (o al final de la columna).
 * Devuelve false si el cambio de estado no está permitido.
 */
function moveTask(id, status, beforeId = null) {
  const task = store.getTask(id);
  if (!task) return false;
  if (task.status !== status && !setStatus(id, status)) return false;

  const tasks = store.getState().tasks;
  const ordered = tasks.map((t) => t.id).filter((tid) => tid !== id);
  let index;
  if (beforeId && beforeId !== id) {
    index = ordered.indexOf(beforeId);
  } else {
    // Después de la última tarea de esa columna (en el orden global).
    const lastInColumn = [...tasks].reverse().find((t) => t.status === status && t.id !== id);
    index = lastInColumn ? ordered.indexOf(lastInColumn.id) + 1 : ordered.length;
  }
  ordered.splice(index < 0 ? ordered.length : index, 0, id);
  store.reorderTasks(ordered);
  return true;
}

/** Siguiente tarjeta de tarea hermana (ignora el placeholder de columna vacía). */
function nextCard(el) {
  let n = el.nextElementSibling;
  while (n && !n.matches('.task-card')) n = n.nextElementSibling;
  return n;
}

/**
 * Crea una instancia de SortableJS por columna. Las columnas comparten grupo,
 * así que se puede arrastrar entre ellas. Los controles de la tarjeta
 * (slider, botones, casillas) quedan excluidos del arrastre.
 */
function createSortables(Sortable, root, onMove) {
  return [...root.querySelectorAll('[data-dropzone]')].map(
    (list) =>
      new Sortable(list, {
        group: 'kanban',
        draggable: '.task-card',
        filter: 'input, select, textarea, output, .task-menu-btn, .subtasks-toggle, .subtask-checklist',
        preventOnFilter: false,
        animation: 180,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        forceFallback: true, // mismo aspecto en todos los navegadores y en táctil
        fallbackTolerance: 4, // px antes de empezar a arrastrar (los clics siguen funcionando)
        delay: 150, // en táctil: mantener pulsado para arrastrar, así se puede hacer scroll
        delayOnTouchOnly: true,
        emptyInsertThreshold: 40,
        ghostClass: 'sortable-ghost',
        chosenClass: 'sortable-chosen',
        dragClass: 'sortable-drag',
        scroll: true,
        bubbleScroll: true,
        onStart: () => {
          document.documentElement.classList.add('is-sorting');
          root.querySelectorAll('.kanban-list').forEach((l) => l.classList.add('is-drop-target'));
        },
        onEnd: (evt) => {
          document.documentElement.classList.remove('is-sorting');
          root.querySelectorAll('.kanban-list').forEach((l) => l.classList.remove('is-drop-target'));
          if (evt.from === evt.to && evt.oldIndex === evt.newIndex) return;
          const id = evt.item.dataset.taskId;
          const status = evt.to.dataset.dropzone;
          const beforeId = nextCard(evt.item)?.dataset.taskId ?? null;
          // Fuera del callback de Sortable: el re-render destruye las instancias.
          setTimeout(() => onMove(id, status, beforeId), 0);
        },
      }),
  );
}

/* ---------- Kanban con teclado ---------- */

let lastCardId = null; // tarjeta que tiene el "tab stop" de su columna

/**
 * Tabindex itinerante (roving): una sola tarjeta por columna entra en el
 * orden de Tab; dentro de la columna se navega con flechas.
 */
function applyRoving(results) {
  for (const list of results.querySelectorAll('.kanban-list')) {
    const cards = [...list.querySelectorAll(':scope > .task-card')];
    const current = cards.find((c) => c.dataset.taskId === lastCardId) ?? cards[0];
    cards.forEach((c) => c.setAttribute('tabindex', c === current ? '0' : '-1'));
  }
}

function focusCard(card) {
  if (!card) return;
  const list = card.closest('.kanban-list');
  list?.querySelectorAll(':scope > .task-card').forEach((c) => c.setAttribute('tabindex', '-1'));
  card.setAttribute('tabindex', '0');
  lastCardId = card.dataset.taskId;
  card.focus();
  card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

const cardsOf = (list) => [...(list?.querySelectorAll(':scope > .task-card') ?? [])];

/** Tras re-pintar, vuelve a enfocar la tarjeta movida (o una vecina si quedó oculta por filtros). */
function refocusAfterMove(root, id, fallbackList) {
  requestAnimationFrame(() => {
    const card = root.querySelector(`.kanban .task-card[data-task-id="${CSS.escape(id)}"]`);
    if (card) {
      focusCard(card);
      return;
    }
    const status = fallbackList?.dataset.dropzone;
    const list = status && root.querySelector(`.kanban-list[data-dropzone="${status}"]`);
    focusCard(cardsOf(list)[0] ?? root.querySelector('.kanban .task-card'));
  });
}

function positionText(id) {
  const t = store.getTask(id);
  if (!t) return '';
  const column = store.getState().tasks.filter((x) => x.status === t.status);
  return `${STATUS_META[t.status].label}, posición ${column.findIndex((x) => x.id === id) + 1} de ${column.length}`;
}

/**
 * Teclado en el Kanban (con el foco en una tarjeta):
 *   ↑ ↓ ← →          moverse entre tarjetas y columnas · Inicio / Fin
 *   Mayús + ↑ ↓      cambiar el orden dentro de la columna
 *   Mayús + ← →      mover la tarea a la columna anterior / siguiente
 *   Intro            editar · Supr / Retroceso: eliminar (con deshacer)
 *   Mayús + F10 / tecla Menú: menú de acciones
 */
function onKanbanKeydown(event, root) {
  const card = event.target;
  if (!card.matches?.('.kanban .task-card')) return; // solo con la tarjeta (no sus controles) enfocada
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const id = card.dataset.taskId;
  const list = card.closest('.kanban-list');
  const lists = [...root.querySelectorAll('.kanban-list')];
  const col = lists.indexOf(list);
  const cards = cardsOf(list);
  const i = cards.indexOf(card);
  const key = event.key;
  const handled = () => event.preventDefault();

  if (key === 'Enter') {
    handled();
    openEditTask(id);
    return;
  }
  if (key === 'Delete' || key === 'Backspace') {
    handled();
    const neighbour = cards[i + 1] ?? cards[i - 1];
    if (neighbour) lastCardId = neighbour.dataset.taskId;
    deleteWithUndo(id);
    refocusAfterMove(root, neighbour?.dataset.taskId ?? '', list);
    return;
  }
  if (key === 'ContextMenu' || (key === 'F10' && event.shiftKey)) {
    handled();
    openTaskMenu(card.querySelector('[data-task-action="menu"]') ?? card, id);
    return;
  }

  if (!event.shiftKey) {
    let target = null;
    if (key === 'ArrowDown') target = cards[i + 1];
    else if (key === 'ArrowUp') target = cards[i - 1];
    else if (key === 'Home') target = cards[0];
    else if (key === 'End') target = cards[cards.length - 1];
    else if (key === 'ArrowRight' || key === 'ArrowLeft') {
      const step = key === 'ArrowRight' ? 1 : -1;
      for (let c = col + step; c >= 0 && c < lists.length; c += step) {
        const other = cardsOf(lists[c]);
        if (other.length) {
          target = other[Math.min(i, other.length - 1)];
          break;
        }
      }
    } else return;
    handled();
    focusCard(target);
    return;
  }

  // Mayús + flechas: mover la tarea
  const title = store.getTask(id)?.title ?? 'Tarea';
  let moved = false;
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    handled();
    if (key === 'ArrowUp' && i > 0) moved = moveTask(id, list.dataset.dropzone, cards[i - 1].dataset.taskId);
    if (key === 'ArrowDown' && i < cards.length - 1) moved = moveTask(id, list.dataset.dropzone, cards[i + 2]?.dataset.taskId ?? null);
    if (!moved) announce(i === 0 && key === 'ArrowUp' ? 'Ya está la primera de la columna' : 'Ya está la última de la columna');
  } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    handled();
    const targetList = lists[col + (key === 'ArrowRight' ? 1 : -1)];
    if (!targetList) {
      announce('No hay más columnas en esa dirección');
      return;
    }
    const before = cardsOf(targetList)[i]?.dataset.taskId ?? null;
    moved = moveTask(id, targetList.dataset.dropzone, before);
  } else return;

  if (moved) {
    lastCardId = id;
    announce(`${title}: ${positionText(id)}`);
    refocusAfterMove(root, id, list);
  }
}

export const boardView = {
  title: 'Tablero',
  icon: 'board',
  eyebrow: 'Kanban',
  root: null,

  mount(root) {
    this.root = root;
    root.innerHTML = `${renderTaskToolbar({ filters })}<div data-results></div>`;
    this.cancel = mountToolbar(root, () => this.update(store.getState()));
    this.sortables = [];
    this.onKeydown = (ev) => onKanbanKeydown(ev, root);
    this.onFocusIn = (ev) => {
      if (ev.target.matches?.('.kanban .task-card')) lastCardId = ev.target.dataset.taskId;
    };
    root.addEventListener('keydown', this.onKeydown);
    root.addEventListener('focusin', this.onFocusIn);
    this.update(store.getState());
    staggerIn(root.querySelector('.kanban'));
  },

  update(state) {
    const results = this.root?.querySelector('[data-results]');
    if (!results) return;
    const statuses = filters.status === 'all' ? TASK_STATUSES : [filters.status];
    const visible = filterTasks(state.tasks, filters, { ignoreStatus: true });
    const columns = statuses.map((status) => ({
      status,
      tasks: visible.filter((t) => t.status === status),
      total: state.tasks.filter((t) => t.status === status).length,
    }));
    const shown = columns.reduce((n, c) => n + c.tasks.length, 0);

    this.sortables.forEach((s) => s.destroy());
    this.sortables = [];
    results.innerHTML = state.tasks.length
      ? renderKanban({ columns, today: new Date(), filtering: isFiltering(filters), expandedIds })
      : emptyAllTasks();
    setSummary(this.root, shown, state.tasks.length);

    applyRoving(results);
    const token = (this.sortToken = (this.sortToken ?? 0) + 1);
    loadSortable().then((Sortable) => {
      if (token !== this.sortToken || !this.root) return; // hubo otro render o se salió
      this.sortables = createSortables(Sortable, results, (id, status, beforeId) => {
        // Si la regla de negocio lo impide, se vuelve a pintar para devolver la tarjeta a su sitio.
        if (!moveTask(id, status, beforeId)) this.update(store.getState());
      });
    });
  },

  unmount() {
    this.cancel?.cancel();
    this.root?.removeEventListener('keydown', this.onKeydown);
    this.root?.removeEventListener('focusin', this.onFocusIn);
    this.sortToken = (this.sortToken ?? 0) + 1;
    this.sortables?.forEach((s) => s.destroy());
    this.sortables = [];
    this.root = null;
  },
};

/* ==========================================================================
 * Vista Lista (agrupada por fecha)
 * ========================================================================== */

const GROUPS = [
  ['overdue', 'Vencidas'],
  ['today', 'Hoy'],
  ['tomorrow', 'Mañana'],
  ['week', 'Esta semana'],
  ['later', 'Más adelante'],
  ['none', 'Sin fecha'],
  ['done', 'Completadas'],
];

function groupTasks(tasks, { weekStartsOn }) {
  const now = new Date();
  const buckets = Object.fromEntries(GROUPS.map(([key]) => [key, []]));
  for (const t of tasks) {
    const key = t.status === 'done' ? 'done' : dateGroup(t.dueDate, { now, weekStartsOn });
    buckets[key].push(t);
  }
  buckets.done.sort((a, b) => (parseDate(b.completedAt) ?? 0) - (parseDate(a.completedAt) ?? 0));
  for (const key of ['overdue', 'today', 'tomorrow', 'week', 'later', 'none']) buckets[key].sort(byDueThenPriority);
  return GROUPS.map(([key, label]) => ({ key, label, tasks: buckets[key] })).filter((g) => g.tasks.length);
}

export const listView = {
  title: 'Lista',
  icon: 'list',
  eyebrow: 'Agrupada por fecha',
  root: null,

  mount(root) {
    this.root = root;
    root.innerHTML = `${renderTaskToolbar({ filters })}<div data-results></div>`;
    this.cancel = mountToolbar(root, () => this.update(store.getState()));
    this.update(store.getState());
    staggerIn(root.querySelector('.list-view'));
  },

  update(state) {
    const results = this.root?.querySelector('[data-results]');
    if (!results) return;
    const visible = filterTasks(state.tasks, filters);
    const groups = groupTasks(visible, state.settings);

    if (!state.tasks.length) results.innerHTML = emptyAllTasks();
    else if (!visible.length) results.innerHTML = emptyFiltered();
    else results.innerHTML = renderListView({ groups, today: new Date(), expandedIds });
    setSummary(this.root, visible.length, state.tasks.length);
  },

  unmount() {
    this.cancel?.cancel();
    this.root = null;
  },
};

/** Para el panel y los contadores del sidebar. */
export function taskStats(tasks) {
  const now = new Date();
  let pending = 0, inProgress = 0, doneToday = 0, overdue = 0, dueToday = 0;
  for (const t of tasks) {
    if (t.status === 'done') {
      const c = parseDate(t.completedAt);
      if (c && c.toDateString() === now.toDateString()) doneToday++;
      continue;
    }
    pending++;
    if (t.status === 'in_progress') inProgress++;
    const g = dateGroup(t.dueDate, { now });
    if (g === 'overdue') overdue++;
    if (g === 'today') dueToday++;
  }
  return { total: tasks.length, pending, inProgress, doneToday, overdue, dueToday };
}
