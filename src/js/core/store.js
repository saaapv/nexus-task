/**
 * core/store.js
 * --------------------------------------------------------------------------
 * Propósito: Estado único de la app con patrón pub/sub y reglas de negocio.
 *
 * Principios:
 *  - El estado es inmutable: cada cambio crea objetos nuevos (y se congelan).
 *    Nunca modifiques lo que devuelve getState(); usa los métodos del store.
 *  - Cada método que cambia datos llama a emit(), que notifica a los
 *    suscriptores y programa el guardado (debounce de 200 ms).
 *  - Los métodos que validan devuelven { ok, errors, … } en lugar de lanzar.
 *
 * API:
 *  Ciclo de vida  init · getState · subscribe · emit · flush · reset
 *  Tareas         addTask · updateTask · deleteTask · restoreTask · reorderTasks · getTask
 *                 setTaskStatus (reglas de negocio) · setTaskProgress (sincroniza estado)
 *                 toggleSubtask (recalcula el progreso)
 *  Hábitos        addHabit · updateHabit · deleteHabit · toggleHabitDay · toggleHabitToday
 *                 computeStreak (actual) · computeLongestStreak (récord)
 *  Recordatorios  getDueReminders · getNextReminder · fireReminder
 *  Notificaciones markNotificationRead · markAllNotificationsRead · clearNotifications
 *  Ajustes        updateSettings
 *
 * El modelo de datos está documentado en docs/DATA_MODEL.md.
 *
 * Depende de: core/storage.js, utils/helpers.js, utils/dates.js, utils/validators.js
 */

import { storage } from './storage.js';
import { uuid, debounce, clamp } from '../utils/helpers.js';
import { todayKey, addDaysKey, isValidDateKey } from '../utils/dates.js';
import { validateTask, validateHabit, TASK_STATUSES, TASK_PRIORITIES, TASK_CATEGORIES } from '../utils/validators.js';

/* ==========================================================================
 * Configuración
 * ========================================================================== */

const STORAGE_KEY = 'state';
export const STATE_VERSION = 3;
export const MAX_NOTIFICATIONS = 20;
const PERSIST_DELAY = 200;

/** Progreso que toma una tarea al pasar a "en curso" desde 0 % o desde 100 %. */
const PROGRESS_ON_START = 10;
const PROGRESS_ON_REOPEN = 90;

/**
 * Migraciones del estado guardado: { versiónDestino: (data) => data }.
 *  v0 → v1  datos sin sobre de versión.
 *  v1 → v2  tareas: `notes` pasa a `description`; nuevos `category`,
 *           `reminderAt` y `subtasks`.
 *  v2 → v3  tareas: nuevos `reminderFired` / `reminderFiredAt`; historial
 *           `notifications`; ajuste `sound`. Se elimina `reminders` (los
 *           recordatorios viven en cada tarea).
 */
const MIGRATIONS = {
  1: (data) => ({ ...createInitialState(), ...(data && typeof data === 'object' ? data : {}) }),
  2: (data) => ({
    ...data,
    tasks: (data.tasks ?? []).map(({ notes, ...task }) => ({
      ...task,
      description: task.description ?? notes ?? '',
      category: task.category ?? null,
      reminderAt: task.reminderAt ?? null,
      subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
    })),
  }),
  3: ({ reminders: _unused, ...data }) => ({
    ...data,
    tasks: (data.tasks ?? []).map((task) => ({ ...task, reminderFired: false, reminderFiredAt: null })),
    notifications: [],
    settings: { sound: true, ...(data.settings ?? {}) },
  }),
};

/* ==========================================================================
 * Estado inicial (ver docs/DATA_MODEL.md)
 * ========================================================================== */

export function createInitialState() {
  return {
    tasks: [],
    habits: [],
    notifications: [], // historial de avisos (últimos 20)
    settings: {
      theme: 'system', // 'system' | 'dark' | 'light'
      notifications: false, // notificaciones nativas del sistema (requieren permiso)
      sound: true, // sonido al dispararse un recordatorio
      motion: 'system', // 'system' (sigue prefers-reduced-motion) | 'reduce'
      sidebarCollapsed: false, // escritorio: menú lateral contraído a iconos
      shortcuts: true, // atajos de una tecla (N, T, /, ?, 1–4) — WCAG 2.1.4
      weekStartsOn: 1, // 0 = domingo, 1 = lunes
    },
    meta: {
      createdAt: new Date().toISOString(),
      seededAt: null,
      notificationsPrompted: false, // ya se pidió permiso (primer clic en la campana)
    },
  };
}

/* ==========================================================================
 * Estado interno
 * ========================================================================== */

let state = deepFreeze(createInitialState());
let initialized = false;
const subscribers = new Set();

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

/** Reemplaza el estado (siempre con objetos nuevos) y emite el cambio. */
function commit(nextState, change) {
  state = deepFreeze(nextState);
  store.emit(change);
}

const nowIso = () => new Date().toISOString();
const ok = (extra = {}) => ({ ok: true, errors: {}, ...extra });
const fail = (errors) => ({ ok: false, errors });
// 'Tarea' / 'Subtarea' → "no encontrada"; 'Hábito' → "no encontrado".
const notFound = (what) => fail({ id: `${what} no encontrad${what === 'Hábito' ? 'o' : 'a'}.` });

/* ==========================================================================
 * Persistencia
 * ========================================================================== */

const persist = debounce(() => {
  storage.saveVersioned(STORAGE_KEY, state, STATE_VERSION);
}, PERSIST_DELAY);

function flushOnExit() {
  window.addEventListener('pagehide', () => persist.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persist.flush();
  });
}

/* ==========================================================================
 * Normalización (tolera datos incompletos o editados a mano)
 * ========================================================================== */

function normalize(data) {
  const base = createInitialState();
  if (!data || typeof data !== 'object') return base;
  return {
    tasks: Array.isArray(data.tasks) ? data.tasks.map(normalizeTask) : base.tasks,
    habits: Array.isArray(data.habits) ? data.habits.map(normalizeHabit) : base.habits,
    notifications: Array.isArray(data.notifications)
      ? data.notifications.filter((n) => n && n.id && n.title).slice(0, MAX_NOTIFICATIONS)
      : base.notifications,
    settings: { ...base.settings, ...(data.settings ?? {}) },
    meta: { ...base.meta, ...(data.meta ?? {}) },
  };
}

function cleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  return tags
    .map((t) => String(t).trim().replace(/^#/, '').toLowerCase())
    .filter((t) => t && !seen.has(t) && seen.add(t));
}

function cleanSubtasks(subtasks) {
  if (!Array.isArray(subtasks)) return [];
  return subtasks
    .filter((s) => s && typeof s.title === 'string' && s.title.trim())
    .map((s) => ({ id: s.id || uuid(), title: s.title.trim(), done: Boolean(s.done) }));
}

function normalizeTask(t, index) {
  return {
    id: t.id ?? uuid(),
    title: String(t.title ?? 'Sin título'),
    description: String(t.description ?? t.notes ?? ''),
    category: TASK_CATEGORIES.includes(t.category) ? t.category : null,
    status: TASK_STATUSES.includes(t.status) ? t.status : 'todo',
    progress: clamp(Number.isFinite(Number(t.progress)) ? Math.round(t.progress) : 0, 0, 100),
    priority: TASK_PRIORITIES.includes(t.priority) ? t.priority : 'medium',
    dueDate: isValidDateKey(t.dueDate) ? t.dueDate : null,
    reminderAt: typeof t.reminderAt === 'string' && t.reminderAt ? t.reminderAt : null,
    reminderFired: Boolean(t.reminderFired),
    reminderFiredAt: t.reminderFiredAt ?? null,
    tags: cleanTags(t.tags),
    subtasks: cleanSubtasks(t.subtasks),
    order: Number.isFinite(t.order) ? t.order : index,
    createdAt: t.createdAt ?? nowIso(),
    updatedAt: t.updatedAt ?? t.createdAt ?? nowIso(),
    startedAt: t.startedAt ?? null,
    completedAt: t.completedAt ?? null,
  };
}

function normalizeHabit(h) {
  return {
    id: h.id ?? uuid(),
    name: String(h.name ?? 'Hábito'),
    color: h.color ?? '#7c6cff',
    targetPerWeek: Number(h.targetPerWeek) || 7,
    history: h.history && typeof h.history === 'object' ? h.history : {},
    createdAt: h.createdAt ?? nowIso(),
    updatedAt: h.updatedAt ?? h.createdAt ?? nowIso(),
  };
}

/* ==========================================================================
 * Reglas de negocio de tareas
 * ==========================================================================
 *
 * A) Tareas SIN subtareas: el progreso se fija a mano (slider) y el estado
 *    siempre es coherente con él.
 *      todo ⇔ 0 %   ·   in_progress ⇔ 1–99 %   ·   done ⇔ 100 %
 *
 *    setTaskStatus
 *      → todo         progress 0, se limpian startedAt/completedAt
 *      → in_progress  conserva 1–99; si era 0 pasa a 10, si era 100 (reabrir) pasa a 90
 *      → done         progress 100, completedAt = ahora
 *    setTaskProgress
 *      limita a 0–100 y deriva el estado: 0 → todo, 100 → done, resto → in_progress
 *
 * B) Tareas CON subtareas: el progreso es SIEMPRE el % de subtareas hechas
 *    (no se puede fijar a mano).
 *      done ⇔ 100 %   ·   todo ⇒ 0 %   ·   in_progress ⇒ 0–99 %
 *
 *    setTaskStatus
 *      → todo         desmarca todas las subtareas (0 %)
 *      → in_progress  progreso = % hecho. Se permite 0 % ("empezada"). Si TODAS
 *                     están hechas no se puede reabrir: hay que desmarcar una.
 *      → done         marca todas las subtareas (100 %)
 *    toggleSubtask / guardar subtareas
 *      recalcula el %: 100 → done, 0 → todo, resto → in_progress
 *    setTaskProgress
 *      no permitido (devuelve error)
 */

const PROGRESS_LOCKED = 'El progreso se calcula con las subtareas.';
const REOPEN_BLOCKED = 'Todas las subtareas están hechas: desmarca una para reabrir la tarea.';

function statusFromProgress(progress) {
  if (progress <= 0) return 'todo';
  if (progress >= 100) return 'done';
  return 'in_progress';
}

/** % de subtareas hechas, o null si la tarea no tiene subtareas. */
export function subtaskProgress(subtasks = []) {
  if (!subtasks.length) return null;
  return Math.round((subtasks.filter((s) => s.done).length / subtasks.length) * 100);
}

/** Aplica las fechas propias de cada estado. */
function stamp(task, status, now) {
  return {
    ...task,
    status,
    startedAt: status === 'todo' ? null : (task.startedAt ?? now),
    completedAt: status === 'done' ? (task.status === 'done' && task.completedAt ? task.completedAt : now) : null,
    updatedAt: now,
  };
}

/**
 * Devuelve la tarea con estado, progreso, fechas y subtareas coherentes,
 * o { error } si el cambio no está permitido.
 */
function applyStatus(task, status, progress, now = nowIso()) {
  if (task.subtasks.length) {
    if (status === 'todo') {
      return { ...stamp(task, 'todo', now), progress: 0, subtasks: task.subtasks.map((s) => (s.done ? { ...s, done: false } : s)) };
    }
    if (status === 'done') {
      return { ...stamp(task, 'done', now), progress: 100, subtasks: task.subtasks.map((s) => (s.done ? s : { ...s, done: true })) };
    }
    const p = subtaskProgress(task.subtasks);
    if (p === 100) return { error: REOPEN_BLOCKED };
    return { ...stamp(task, 'in_progress', now), progress: p };
  }

  switch (status) {
    case 'todo':
      return { ...stamp(task, 'todo', now), progress: 0 };
    case 'in_progress':
      return {
        ...stamp(task, 'in_progress', now),
        progress: progress <= 0 ? PROGRESS_ON_START : progress >= 100 ? PROGRESS_ON_REOPEN : progress,
      };
    case 'done':
      return { ...stamp(task, 'done', now), progress: 100 };
    default:
      return task;
  }
}

/** Recalcula estado y progreso a partir de las subtareas (si las hay). */
function syncWithSubtasks(task, now = nowIso()) {
  const p = subtaskProgress(task.subtasks);
  if (p === null) return task;
  const status = statusFromProgress(p);
  return { ...stamp(task, status, now), progress: p };
}

const sameSubtasks = (a, b) =>
  a.length === b.length && a.every((s, i) => s.title === b[i].title && s.done === b[i].done);

function sortByOrder(tasks) {
  return [...tasks].sort((a, b) => a.order - b.order);
}

function replaceTask(updated, change) {
  commit(
    { ...state, tasks: state.tasks.map((t) => (t.id === updated.id ? updated : t)) },
    { ...change, id: updated.id },
  );
  return ok({ task: updated });
}

/* ==========================================================================
 * Hábitos
 * ========================================================================== */

/**
 * Racha actual: días consecutivos cumplidos terminando hoy.
 * Si hoy aún no se marcó, la racha cuenta hasta ayer (no se rompe a mitad del día).
 */
function streakOf(habit, today = todayKey()) {
  const history = habit?.history ?? {};
  let day = history[today] ? today : addDaysKey(today, -1);
  let streak = 0;
  while (history[day]) {
    streak++;
    day = addDaysKey(day, -1);
  }
  return streak;
}

/** Racha más larga de la historia del hábito (récord). */
function longestStreakOf(habit) {
  const days = Object.keys(habit?.history ?? {}).filter((k) => habit.history[k]).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const day of days) {
    run = prev && addDaysKey(prev, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

/* ==========================================================================
 * API pública
 * ========================================================================== */

export const store = {
  /* ---------- Ciclo de vida ---------- */

  init() {
    if (initialized) return state;
    const { data, status, fromVersion } = storage.loadVersioned(STORAGE_KEY, {
      version: STATE_VERSION,
      migrations: MIGRATIONS,
      fallback: null,
    });

    const next = normalize(data);

    // Absorbe la preferencia de tema de la fase 2 (clave suelta "theme").
    const legacyTheme = storage.get('theme');
    if (legacyTheme === 'dark' || legacyTheme === 'light') {
      if (status === 'empty') next.settings.theme = legacyTheme;
      storage.remove('theme');
    }

    state = deepFreeze({ ...next, tasks: sortByOrder(next.tasks) });
    initialized = true;
    flushOnExit();

    this.lastLoad = { status, fromVersion, persistent: storage.isPersistent };
    if (status !== 'ok') persist();
    return state;
  },

  getState() {
    return state;
  },

  /** fn(state, change) en cada cambio. Devuelve una función para desuscribir. */
  subscribe(fn) {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  },

  emit(change = { type: 'state:changed' }) {
    for (const fn of [...subscribers]) {
      try {
        fn(state, change);
      } catch (err) {
        console.error('[store] Error en un suscriptor', err);
      }
    }
    if (initialized) persist();
  },

  flush() {
    persist.flush();
  },

  reset() {
    persist.cancel();
    storage.remove(STORAGE_KEY);
    commit(createInitialState(), { type: 'state:reset' });
  },

  /* ---------- Tareas ---------- */

  getTask(id) {
    return state.tasks.find((t) => t.id === id) ?? null;
  },

  /**
   * Crea una tarea. Va arriba de su lista.
   * Acepta: title, description, category, priority, dueDate, reminderAt, tags, subtasks, status, progress.
   */
  addTask(input = {}) {
    const now = nowIso();
    const minOrder = state.tasks.reduce((min, t) => Math.min(min, t.order), 0);
    const draft = {
      id: uuid(),
      title: typeof input.title === 'string' ? input.title.trim() : '',
      description: typeof input.description === 'string' ? input.description.trim() : '',
      category: input.category || null,
      status: 'todo',
      progress: 0,
      priority: input.priority ?? 'medium',
      dueDate: input.dueDate || null,
      reminderAt: input.reminderAt || null,
      reminderFired: false,
      reminderFiredAt: null,
      tags: cleanTags(input.tags),
      subtasks: cleanSubtasks(input.subtasks),
      order: minOrder - 1,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      completedAt: null,
    };

    const { valid, errors } = validateTask({ ...draft, status: input.status, progress: input.progress });
    if (!valid) return fail(errors);

    let task = draft;
    if (task.subtasks.length) {
      task = syncWithSubtasks(task, now);
      // Creada directamente en una columna (p. ej. "Hecha" o "En curso" del Kanban).
      if (input.status && input.status !== task.status) {
        const applied = applyStatus(task, input.status, task.progress, now);
        if (!applied.error) task = applied;
      }
    } else if (input.progress != null) {
      const p = Math.round(clamp(input.progress, 0, 100));
      task = applyStatus(draft, statusFromProgress(p), p, now);
    } else if (input.status && input.status !== 'todo') {
      task = applyStatus(draft, input.status, 0, now);
    }

    commit({ ...state, tasks: [task, ...state.tasks] }, { type: 'task:added', id: task.id });
    return ok({ task });
  },

  /**
   * Actualiza campos de una tarea y aplica las reglas de negocio:
   *  - subtareas cambiadas → progreso derivado de las subtareas
   *  - `progress`          → setTaskProgress
   *  - `status`            → setTaskStatus
   */
  updateTask(id, patch = {}) {
    const current = this.getTask(id);
    if (!current) return notFound('Tarea');

    const { id: _id, createdAt: _created, order: _order, ...changes } = patch;
    if (typeof changes.title === 'string') changes.title = changes.title.trim();
    if (typeof changes.description === 'string') changes.description = changes.description.trim();
    for (const key of ['dueDate', 'reminderAt', 'category']) {
      if (key in changes && !changes[key]) changes[key] = null;
    }
    if ('tags' in changes) changes.tags = cleanTags(changes.tags);
    if ('subtasks' in changes) changes.subtasks = cleanSubtasks(changes.subtasks);

    // Un recordatorio nuevo o cambiado vuelve a estar pendiente.
    if ('reminderAt' in changes && changes.reminderAt !== current.reminderAt) {
      changes.reminderFired = false;
      changes.reminderFiredAt = null;
    }

    const merged = { ...current, ...changes };
    const { valid, errors } = validateTask(merged);
    if (!valid) return fail(errors);

    const now = nowIso();
    let updated = { ...merged, status: current.status, progress: current.progress, updatedAt: now };
    const subtasksChanged = 'subtasks' in changes && !sameSubtasks(changes.subtasks, current.subtasks);

    if (subtasksChanged && updated.subtasks.length) {
      updated = syncWithSubtasks(updated, now);
    } else if (subtasksChanged) {
      // Se quitaron todas las subtareas: vuelve a progreso manual, coherente con el estado.
      updated = applyStatus(updated, updated.status, updated.progress, now);
    } else if ('progress' in changes) {
      if (updated.subtasks.length) return fail({ progress: PROGRESS_LOCKED });
      const p = Math.round(clamp(changes.progress, 0, 100));
      updated = applyStatus(updated, statusFromProgress(p), p, now);
    } else if ('status' in changes && changes.status !== current.status) {
      updated = applyStatus(updated, changes.status, current.progress, now);
    }
    if (updated.error) return fail({ status: updated.error });

    return replaceTask(updated, { type: 'task:updated', changes: Object.keys(changes) });
  },

  /** Elimina una tarea. Devuelve { task, index } para poder deshacer, o null. */
  deleteTask(id) {
    const index = state.tasks.findIndex((t) => t.id === id);
    if (index === -1) return null;
    const task = state.tasks[index];
    commit({ ...state, tasks: state.tasks.filter((t) => t.id !== id) }, { type: 'task:deleted', id, task });
    return { task, index };
  },

  /** Vuelve a insertar una tarea eliminada (deshacer). */
  restoreTask(task, index = 0) {
    if (!task?.id || this.getTask(task.id)) return false;
    const tasks = [...state.tasks];
    tasks.splice(clamp(index, 0, tasks.length), 0, task);
    commit({ ...state, tasks }, { type: 'task:restored', id: task.id });
    return true;
  },

  /**
   * Reordena según una lista de ids (arrastrar y soltar).
   * Las tareas que no estén en la lista van al final conservando su orden.
   */
  reorderTasks(orderedIds = []) {
    const byId = new Map(state.tasks.map((t) => [t.id, t]));
    const seen = new Set();
    const ordered = [];
    for (const id of orderedIds) {
      if (byId.has(id) && !seen.has(id)) {
        ordered.push(byId.get(id));
        seen.add(id);
      }
    }
    for (const t of state.tasks) if (!seen.has(t.id)) ordered.push(t);

    const tasks = ordered.map((t, index) => (t.order === index ? t : { ...t, order: index }));
    const changed = tasks.some((t, i) => t !== state.tasks[i]);
    if (!changed) return false;
    commit({ ...state, tasks }, { type: 'tasks:reordered', ids: tasks.map((t) => t.id) });
    return true;
  },

  setTaskStatus(id, status) {
    const current = this.getTask(id);
    if (!current) return notFound('Tarea');
    if (!TASK_STATUSES.includes(status)) return fail({ status: 'Estado no válido.' });
    if (current.status === status) return ok({ task: current });
    const updated = applyStatus(current, status, current.progress);
    if (updated.error) return fail({ status: updated.error });
    return replaceTask(updated, { type: 'task:status', from: current.status, to: status });
  },

  setTaskProgress(id, progress) {
    const current = this.getTask(id);
    if (!current) return notFound('Tarea');
    if (current.subtasks.length) return fail({ progress: PROGRESS_LOCKED });
    const n = Number(progress);
    if (!Number.isFinite(n)) return fail({ progress: 'El progreso debe ser un número.' });
    const p = Math.round(clamp(n, 0, 100));
    if (p === current.progress) return ok({ task: current });
    const updated = applyStatus(current, statusFromProgress(p), p);
    return replaceTask(updated, { type: 'task:progress', from: current.progress, to: p });
  },

  /** Marca/desmarca una subtarea y recalcula progreso y estado. */
  toggleSubtask(taskId, subtaskId) {
    const current = this.getTask(taskId);
    if (!current) return notFound('Tarea');
    if (!current.subtasks.some((s) => s.id === subtaskId)) return notFound('Subtarea');
    const subtasks = current.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s));
    const updated = syncWithSubtasks({ ...current, subtasks });
    return replaceTask(updated, { type: 'task:subtask', subtaskId });
  },

  /* ---------- Hábitos ---------- */

  addHabit(input = {}) {
    const now = nowIso();
    const habit = {
      id: uuid(),
      name: typeof input.name === 'string' ? input.name.trim() : '',
      color: input.color ?? '#7c6cff',
      targetPerWeek: input.targetPerWeek != null ? Number(input.targetPerWeek) : 7,
      history: {},
      createdAt: now,
      updatedAt: now,
    };
    const { valid, errors } = validateHabit(habit);
    if (!valid) return fail(errors);
    commit({ ...state, habits: [...state.habits, habit] }, { type: 'habit:added', id: habit.id });
    return ok({ habit });
  },

  updateHabit(id, patch = {}) {
    const current = state.habits.find((h) => h.id === id);
    if (!current) return notFound('Hábito');
    const { name, color, targetPerWeek } = patch;
    const updated = {
      ...current,
      ...(name !== undefined && { name: String(name).trim() }),
      ...(color !== undefined && { color }),
      ...(targetPerWeek !== undefined && { targetPerWeek: Number(targetPerWeek) }),
      updatedAt: nowIso(),
    };
    const { valid, errors } = validateHabit(updated);
    if (!valid) return fail(errors);
    commit({ ...state, habits: state.habits.map((h) => (h.id === id ? updated : h)) }, { type: 'habit:updated', id });
    return ok({ habit: updated });
  },

  deleteHabit(id) {
    const index = state.habits.findIndex((h) => h.id === id);
    if (index === -1) return null;
    const habit = state.habits[index];
    commit({ ...state, habits: state.habits.filter((h) => h.id !== id) }, { type: 'habit:deleted', id, habit });
    return { habit, index };
  },

  /** Marca o desmarca un día concreto (YYYY-MM-DD, no futuro). */
  toggleHabitDay(id, date = todayKey()) {
    const habit = state.habits.find((h) => h.id === id);
    if (!habit) return notFound('Hábito');
    if (!isValidDateKey(date) || date > todayKey()) return fail({ date: 'Fecha no válida.' });
    const history = { ...habit.history };
    const done = !history[date];
    if (done) history[date] = true;
    else delete history[date];

    const updated = { ...habit, history, updatedAt: nowIso() };
    commit(
      { ...state, habits: state.habits.map((h) => (h.id === id ? updated : h)) },
      { type: 'habit:toggled', id, date, done },
    );
    return ok({ done, streak: streakOf(updated) });
  },

  toggleHabitToday(id) {
    return this.toggleHabitDay(id, todayKey());
  },

  computeStreak(habitOrId, today = todayKey()) {
    const habit = typeof habitOrId === 'string' ? state.habits.find((h) => h.id === habitOrId) : habitOrId;
    return habit ? streakOf(habit, today) : 0;
  },

  /** Racha más larga registrada (récord histórico). */
  computeLongestStreak(habitOrId) {
    const habit = typeof habitOrId === 'string' ? state.habits.find((h) => h.id === habitOrId) : habitOrId;
    return habit ? longestStreakOf(habit) : 0;
  },

  /* ---------- Ajustes ---------- */

  updateSettings(patch = {}) {
    const settings = { ...state.settings, ...patch };
    if (!['system', 'dark', 'light'].includes(settings.theme)) settings.theme = state.settings.theme;
    if (!['system', 'reduce'].includes(settings.motion)) settings.motion = state.settings.motion ?? 'system';
    settings.sidebarCollapsed = Boolean(settings.sidebarCollapsed);
    settings.shortcuts = settings.shortcuts !== false;
    commit({ ...state, settings }, { type: 'settings:updated', changes: Object.keys(patch) });
    return settings;
  },

  /* ---------- Recordatorios y notificaciones ---------- */

  /** Tareas con recordatorio vencido y sin avisar (excluye las hechas). */
  getDueReminders(now = new Date()) {
    return state.tasks.filter((t) => {
      if (!t.reminderAt || t.reminderFired || t.status === 'done') return false;
      const at = new Date(t.reminderAt);
      return !Number.isNaN(at.getTime()) && at <= now;
    });
  },

  /** Próximo recordatorio pendiente (para programar un aviso exacto). */
  getNextReminder(now = new Date()) {
    let next = null;
    for (const t of state.tasks) {
      if (!t.reminderAt || t.reminderFired || t.status === 'done') continue;
      const at = new Date(t.reminderAt);
      if (at > now && (!next || at < next.at)) next = { task: t, at };
    }
    return next;
  },

  /**
   * Marca el recordatorio de una tarea como disparado y añade la notificación
   * al historial (se guardan las últimas 20). Todo en un único cambio.
   */
  fireReminder(taskId, notification) {
    const task = this.getTask(taskId);
    if (!task) return notFound('Tarea');
    const firedAt = nowIso();
    const entry = {
      id: uuid(),
      type: 'reminder',
      taskId,
      title: String(notification?.title ?? task.title),
      body: String(notification?.body ?? ''),
      createdAt: firedAt,
      read: false,
    };
    commit(
      {
        ...state,
        tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, reminderFired: true, reminderFiredAt: firedAt } : t)),
        notifications: [entry, ...state.notifications].slice(0, MAX_NOTIFICATIONS),
      },
      { type: 'reminder:fired', id: taskId, notificationId: entry.id },
    );
    return ok({ notification: entry });
  },

  markNotificationRead(id) {
    if (!state.notifications.some((n) => n.id === id && !n.read)) return false;
    commit(
      { ...state, notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) },
      { type: 'notifications:read', ids: [id] },
    );
    return true;
  },

  markAllNotificationsRead() {
    const unread = state.notifications.filter((n) => !n.read).map((n) => n.id);
    if (!unread.length) return 0;
    commit(
      { ...state, notifications: state.notifications.map((n) => (n.read ? n : { ...n, read: true })) },
      { type: 'notifications:read', ids: unread },
    );
    return unread.length;
  },

  clearNotifications() {
    if (!state.notifications.length) return;
    commit({ ...state, notifications: [] }, { type: 'notifications:cleared' });
  },

  updateMeta(patch = {}) {
    commit({ ...state, meta: { ...state.meta, ...patch } }, { type: 'meta:updated', changes: Object.keys(patch) });
  },

  markSeeded() {
    commit({ ...state, meta: { ...state.meta, seededAt: nowIso() } }, { type: 'meta:seeded' });
  },
};
