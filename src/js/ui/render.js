/**
 * ui/render.js
 * --------------------------------------------------------------------------
 * Propósito: Plantillas HTML de la interfaz (funciones puras → string).
 *
 * Reglas:
 *  - Las funciones NO leen el store ni tocan el DOM: reciben un "modelo"
 *    ya calculado por los módulos y devuelven HTML.
 *  - TODO texto que venga del usuario pasa por escapeHtml() (alias `e`).
 *  - Las acciones se declaran con atributos data-*; los módulos las escuchan
 *    por delegación de eventos:
 *      data-action="…"        acciones de la vista o del shell
 *      data-task-action="…"   acciones sobre una tarea (data-task-id)
 *      data-habit-action="…"  acciones sobre un hábito (data-habit-id)
 *
 * API:
 *  renderSidebar · renderTopbar · renderDashboard · renderTaskToolbar
 *  renderKanban · renderListView · renderHabits · renderTaskCard
 *  renderTaskModal · renderSubtaskRow · renderTagChip · renderHabitForm
 *  renderNotificationPanel · renderSettings · renderEmptyState
 *  Metadatos: STATUS_META · PRIORITY_META · CATEGORY_META · HABIT_COLORS
 */

import { escapeHtml as e } from '../utils/helpers.js';
import { formatRelative, formatDateTime, isOverdue, isToday, toDateTimeInput } from '../utils/dates.js';
import { TASK_CATEGORIES, TASK_LIMITS } from '../utils/validators.js';
import { icon } from '../../icons/icons.js';

/* ==========================================================================
 * Metadatos de presentación
 * ========================================================================== */

export const STATUS_META = {
  todo: { label: 'Por hacer', icon: 'circle', tone: 'neutral' },
  in_progress: { label: 'En curso', icon: 'play', tone: 'info' },
  done: { label: 'Hecha', icon: 'checkCircle', tone: 'success' },
};

export const PRIORITY_META = {
  high: { label: 'Alta', tone: 'danger' },
  medium: { label: 'Media', tone: 'warning' },
  low: { label: 'Baja', tone: 'success' },
};

export const CATEGORY_META = {
  trabajo: { label: 'Trabajo', color: '#7c6cff' },
  personal: { label: 'Personal', color: '#f472b6' },
  estudio: { label: 'Estudio', color: '#22d3ee' },
  salud: { label: 'Salud', color: '#34d399' },
  hogar: { label: 'Hogar', color: '#fbbf24' },
  finanzas: { label: 'Finanzas', color: '#60a5fa' },
};

export const HABIT_COLORS = [
  ['#7c6cff', 'Violeta'],
  ['#22d3ee', 'Cian'],
  ['#34d399', 'Verde'],
  ['#fbbf24', 'Ámbar'],
  ['#f87171', 'Coral'],
  ['#f472b6', 'Rosa'],
  ['#60a5fa', 'Azul'],
];

const cx = (...classes) => classes.filter(Boolean).join(' ');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/* ==========================================================================
 * Estado vacío
 * ========================================================================== */

/**
 * @param {{ icon?: string, title: string, text?: string, action?: string, compact?: boolean }} opts
 * `action` es HTML de confianza (un botón generado por la app).
 */
export function renderEmptyState({ icon: iconName = 'sparkles', title, text = '', action = '', compact = false }) {
  return `
    <div class="${cx('empty-state', compact && 'is-compact')}">
      <span class="empty-state-icon">${icon(iconName)}</span>
      <p class="empty-state-title">${e(title)}</p>
      ${text ? `<p>${e(text)}</p>` : ''}
      ${action}
    </div>`;
}

/* ==========================================================================
 * Shell: sidebar y topbar
 * ========================================================================== */

/**
 * @param {{ route: string, routes: Array<{ name, title, icon, count?, alert? }> }} model
 */
export function renderSidebar({ route, routes }) {
  const items = routes
    .map(
      (r) => `
      <a class="sidebar-item" href="#/${r.name}" ${r.name === route ? 'aria-current="page"' : ''}
         data-tooltip="${e(r.title)}" data-tooltip-pos="right">
        ${icon(r.icon)}
        <span class="sidebar-item-label">${e(r.title)}</span>
        ${r.count ? `<span class="${cx('badge', r.alert && 'badge-danger')}">${r.count}</span>` : ''}
      </a>`,
    )
    .join('');

  return `
    <div class="sidebar-head">
      <a class="sidebar-brand" href="#/dashboard">
        <span class="brand-mark" aria-hidden="true">${icon('logo')}</span>
        <span class="brand-name"><strong>Nexus</strong> <small>tasks</small><span class="sr-only">, ir al panel</span></span>
      </a>
      <button type="button" class="btn btn-icon btn-sm sidebar-toggle" data-action="toggle-sidebar"
        aria-controls="sidebar" aria-expanded="true" aria-label="Contraer menú lateral" data-tooltip="Contraer menú lateral" data-tooltip-pos="right">
        ${icon('sidebar')}
      </button>
    </div>
    <nav class="sidebar-section" aria-label="Secciones">
      <p class="sidebar-label">Espacio</p>
      ${items}
    </nav>
    <div class="sidebar-footer">
      <button type="button" class="sidebar-item" data-action="new-task" data-tooltip="Nueva tarea" data-tooltip-pos="right">
        ${icon('plus')}<span class="sidebar-item-label">Nueva tarea</span><kbd class="kbd sidebar-item-label">N</kbd>
      </button>
      <button type="button" class="sidebar-item" data-action="open-settings" data-tooltip="Ajustes" data-tooltip-pos="right">
        ${icon('settings')}<span class="sidebar-item-label">Ajustes</span>
      </button>
      <div class="profile">
        <span class="avatar" aria-hidden="true">TU</span>
        <span class="profile-info"><strong>Tu espacio</strong><span>Plan personal</span></span>
      </div>
    </div>`;
}

/** @param {{ title: string, eyebrow: string, theme: 'dark'|'light', unread?: number }} model */
export function renderTopbar({ title, eyebrow, theme, unread = 0 }) {
  const next = theme === 'dark' ? 'claro' : 'oscuro';
  return `
    <button type="button" class="btn btn-icon is-bordered menu-btn" data-action="toggle-sidebar"
      aria-controls="sidebar" aria-expanded="false" aria-label="Abrir menú">
      ${icon('menu')}
    </button>
    <div class="topbar-title">
      <p class="topbar-eyebrow">${e(eyebrow)}</p>
      <h1>${e(title)}</h1>
    </div>
    <div class="topbar-actions">
      <button type="button" class="${cx('btn btn-icon is-bordered bell-btn', unread && 'has-unread')}" data-action="toggle-notifications"
        aria-haspopup="dialog" aria-expanded="false" aria-label="${unread ? `Notificaciones: ${unread} sin leer` : 'Notificaciones'}">
        ${icon('bell')}
        <span class="bell-count" data-bell-count ${unread ? '' : 'hidden'}>${unread > 9 ? '9+' : unread}</span>
      </button>
      <button type="button" class="btn btn-icon is-bordered theme-toggle" data-theme-toggle
        data-tooltip="Tema ${next}" data-tooltip-pos="bottom" aria-label="Cambiar a tema ${next}" aria-pressed="${theme === 'light'}">
        <span class="icon-sun">${icon('sun')}</span><span class="icon-moon">${icon('moon')}</span>
      </button>
      <button type="button" class="btn btn-primary topbar-new" data-action="new-task" aria-keyshortcuts="N">
        ${icon('plus')}<span class="hide-mobile">Nueva tarea</span>
      </button>
    </div>`;
}

/* ==========================================================================
 * Tarjeta de tarea
 * ========================================================================== */

function categoryChip(category) {
  const meta = CATEGORY_META[category];
  if (!meta) return '<span class="chip chip-muted">Sin categoría</span>';
  return `<span class="chip" style="--chip:${meta.color}"><i aria-hidden="true"></i>${e(meta.label)}</span>`;
}

function priorityPill(priority) {
  const meta = PRIORITY_META[priority] ?? PRIORITY_META.medium;
  return `<span class="priority priority-${priority}" title="Prioridad ${meta.label.toLowerCase()}"><i aria-hidden="true"></i>${meta.label}</span>`;
}

function dueBadge(task, today) {
  if (!task.dueDate) return '';
  const overdue = isOverdue(task.dueDate, { done: task.status === 'done', now: today });
  const dueToday = task.status !== 'done' && isToday(task.dueDate);
  const tone = overdue ? 'badge-danger' : dueToday ? 'badge-warning' : '';
  const label = formatRelative(task.dueDate, today);
  return `<span class="${cx('badge', tone)}" title="Fecha límite: ${e(task.dueDate)}">${icon('calendar')}${overdue ? 'Vencida · ' : ''}${e(label)}</span>`;
}

function taskMetaBadges(task, today, { tags = true } = {}) {
  return [
    dueBadge(task, today),
    task.reminderAt
      ? task.reminderFired
        ? `<span class="badge badge-outline is-fired" title="Recordatorio enviado: ${e(formatDateTime(task.reminderAt, today))}">${icon('check')}Avisado · ${e(formatDateTime(task.reminderAt, today))}</span>`
        : `<span class="badge badge-outline" title="Recordatorio: ${e(formatDateTime(task.reminderAt, today))}">${icon('bell')}${e(formatDateTime(task.reminderAt, today))}</span>`
      : '',
    tags ? task.tags.slice(0, 3).map((t) => `<span class="tag">#${e(t)}</span>`).join('') : '',
    tags && task.tags.length > 3 ? `<span class="tag">+${task.tags.length - 3}</span>` : '',
  ]
    .filter(Boolean)
    .join('');
}

function menuButton(task) {
  return `
    <button type="button" class="btn btn-icon btn-sm task-menu-btn" data-task-action="menu" data-task-id="${task.id}"
      aria-haspopup="menu" aria-expanded="false" aria-label="Acciones de ${e(task.title)}">${icon('more')}</button>`;
}

/** Texto que acompaña al valor del slider (lo usan render y la actualización en vivo). */
export function progressText(progress, hasSubtasks = false) {
  const status = progress >= 100 ? 'done' : progress <= 0 && !hasSubtasks ? 'todo' : progress <= 0 ? null : 'in_progress';
  return status ? `${progress} %, ${STATUS_META[status].label}` : `${progress} %`;
}

/**
 * Slider de progreso 0–100. Con subtareas queda deshabilitado:
 * el progreso se calcula solo a partir de ellas.
 */
function progressSlider(task) {
  const locked = task.subtasks.length > 0;
  const done = task.subtasks.filter((s) => s.done).length;
  const title = locked ? `Calculado con las subtareas (${done}/${task.subtasks.length})` : 'Arrastra para cambiar el progreso';
  return `
    <div class="${cx('task-progress', locked && 'is-locked', task.status === 'done' && 'is-complete')}" title="${title}">
      <input type="range" class="range" min="0" max="100" step="5" value="${task.progress}"
        style="--value:${task.progress}%" data-task-action="progress" data-task-id="${task.id}"
        aria-label="Progreso de ${e(task.title)}" aria-valuetext="${progressText(task.progress, locked)}"
        ${locked ? 'disabled aria-describedby="locked-hint"' : ''}>
      <output class="text-mono" data-progress-output>${task.progress}%</output>
    </div>`;
}

/** Lista de subtareas desplegable dentro de la tarjeta. */
function subtaskChecklist(task, expanded) {
  if (!task.subtasks.length) return '';
  const done = task.subtasks.filter((s) => s.done).length;
  const listId = `st-${task.id}`;
  return `
    <div class="task-subtasks">
      <button type="button" class="subtasks-toggle" data-task-action="toggle-subtasks" data-task-id="${task.id}"
        aria-expanded="${expanded}" aria-controls="${listId}">
        ${icon('subtasks')}<span>${done}/${task.subtasks.length} subtareas</span>${icon('chevronDown', { className: 'chevron' })}
      </button>
      <ul class="subtask-checklist" id="${listId}" ${expanded ? '' : 'hidden'}>
        ${task.subtasks
          .map(
            (s) => `
            <li>
              <label class="checkbox checkbox-sm">
                <input type="checkbox" data-task-action="toggle-subtask" data-task-id="${task.id}" data-subtask-id="${e(s.id)}" ${s.done ? 'checked' : ''}>
                <span class="checkbox-box">${icon('check')}</span>
                <span class="checkbox-label">${e(s.title)}</span>
              </label>
            </li>`,
          )
          .join('')}
      </ul>
    </div>`;
}

/**
 * Tarjeta de tarea.
 * @param {object} task
 * @param {{ variant?: 'card'|'row', today?: Date, expanded?: boolean }} [opts]
 *   card → Kanban y panel · row → vista de lista (con casilla para completar)
 *   expanded → muestra la lista de subtareas desplegada
 */
export function renderTaskCard(task, { variant = 'card', today = new Date(), expanded = false, keyboard = false } = {}) {
  const status = STATUS_META[task.status] ?? STATUS_META.todo;
  const overdue = isOverdue(task.dueDate, { done: task.status === 'done', now: today });
  const classes = cx(
    'task-card',
    `task-card--${variant}`,
    `is-${task.status.replace('_', '-')}`,
    `prio-${task.priority}`,
    overdue && 'is-overdue',
  );

  if (variant === 'row') {
    return `
      <article class="${classes}" data-task-id="${task.id}">
        <label class="checkbox task-check" title="${task.status === 'done' ? 'Marcar como pendiente' : 'Marcar como hecha'}">
          <input type="checkbox" data-task-action="toggle-done" data-task-id="${task.id}" ${task.status === 'done' ? 'checked' : ''}
            aria-label="${task.status === 'done' ? 'Marcar como pendiente' : 'Completar'}: ${e(task.title)}">
          <span class="checkbox-box">${icon('check')}</span>
        </label>
        <div class="task-main">
          <button type="button" class="task-title" data-task-action="edit" data-task-id="${task.id}">${e(task.title)}</button>
          <div class="task-meta">
            ${categoryChip(task.category)}
            ${priorityPill(task.priority)}
            <span class="badge badge-${status.tone}" data-status-badge>${icon(status.icon)}${status.label}</span>
            ${taskMetaBadges(task, today)}
          </div>
          ${subtaskChecklist(task, expanded)}
        </div>
        <div class="task-side">${progressSlider(task)}</div>
        ${menuButton(task)}
      </article>`;
  }

  // En el Kanban la tarjeta entera es enfocable (flechas para moverse y moverla).
  const kb = keyboard
    ? ` tabindex="-1" aria-labelledby="title-${task.id}" aria-describedby="card-meta-${task.id} kanban-help"`
    : '';
  return `
    <article class="${classes}" data-task-id="${task.id}"${kb}>
      <header class="task-card-head">
        ${categoryChip(task.category)}
        ${priorityPill(task.priority)}
        ${menuButton(task)}
      </header>
      <button type="button" class="task-title" id="title-${task.id}" data-task-action="edit" data-task-id="${task.id}">${e(task.title)}</button>
      ${task.description ? `<p class="task-desc">${e(task.description)}</p>` : ''}
      ${progressSlider(task)}
      ${subtaskChecklist(task, expanded)}
      <div class="task-meta" id="card-meta-${task.id}">${taskMetaBadges(task, today)}</div>
    </article>`;
}

/* ==========================================================================
 * Panel (dashboard)
 * ========================================================================== */

function statCard({ key, label, value, foot, iconName, tone = '', emoji = '' }) {
  return `
    <div class="card stat-card ${tone}" data-reveal>
      <div class="stat-head"><span>${e(label)}</span><span class="card-icon">${icon(iconName)}</span></div>
      <strong class="stat-value">${emoji ? `<span class="stat-emoji" aria-hidden="true">${emoji}</span>` : ''}<span data-count="${value}" data-count-key="${key}">${value}</span></strong>
      <span class="stat-foot">${e(foot)}</span>
    </div>`;
}

/** Fila del widget de hábitos: nombre, racha 🔥 y botón "Hecho hoy". */
function habitWidgetRow(h) {
  return `
    <div class="${cx('habit-widget-row', h.doneToday && 'is-done')}" style="--habit:${e(h.color)}" data-habit-id="${h.id}">
      <span class="habit-swatch" aria-hidden="true"></span>
      <span class="habit-widget-name">${e(h.name)}</span>
      <span class="${cx('fire-streak', !h.streak && 'is-cold')}" title="Racha actual">
        <span aria-hidden="true">🔥</span>${h.streak}<span class="sr-only"> ${h.streak === 1 ? 'día seguido' : 'días seguidos'}</span>
      </span>
      ${habitDoneButton(h, { size: 'sm' })}
    </div>`;
}

/** Botón "Hecho hoy" (alterna). */
export function habitDoneButton(h, { size = '' } = {}) {
  return `
    <button type="button" class="${cx('btn', 'habit-done-btn', size === 'sm' && 'btn-sm', h.doneToday && 'is-done')}"
      data-habit-action="toggle-today" data-habit-id="${h.id}" aria-pressed="${h.doneToday}"
      aria-label="${h.doneToday ? 'Hecho hoy, pulsa para desmarcar' : 'Marcar como hecho hoy'}: ${e(h.name)}">
      ${h.doneToday ? `${icon('check')}Hecho` : 'Hecho hoy'}
    </button>`;
}

/**
 * @param {object} m
 *   greeting, dateLabel, summary, ringPct, today
 *   kpis: { todayCount, overdue, inProgress, doneThisWeek, doneLastWeek, maxStreak, maxStreakHabit, record }
 *   chart: { days: [{ label, longLabel, count, isToday }], total }
 *   todayTasks, inProgressTasks, habits, expandedIds: Set
 */
export function renderDashboard(m) {
  const { kpis, chart } = m;
  const exp = (t) => m.expandedIds?.has(t.id) ?? false;
  const weekDelta = kpis.doneThisWeek - kpis.doneLastWeek;
  const weekFoot = kpis.doneLastWeek || kpis.doneThisWeek
    ? `${weekDelta >= 0 ? '+' : ''}${weekDelta} vs. semana pasada`
    : 'desde el lunes';

  return `
    <div class="hero">
      <div class="hero-bg" aria-hidden="true"></div>
      <div class="hero-grid" aria-hidden="true"></div>
      <div class="hero-cursor" aria-hidden="true"></div>
      <div class="hero-content">
        <span class="hero-eyebrow" data-hero-fade><span class="pulse-dot" aria-hidden="true"></span>${e(m.dateLabel)}</span>
        <h2 data-split>${e(m.greeting)}</h2>
        <p data-hero-fade>${e(m.summary)}</p>
        <div class="hero-actions" data-hero-fade>
          <button type="button" class="btn btn-primary btn-lg" data-action="new-task" data-magnetic><span class="magnetic-label">${icon('plus')}Nueva tarea</span></button>
          <a class="btn btn-ghost btn-lg" href="#/board">Ver tablero</a>
        </div>
      </div>
      <div class="hero-visual" style="--ring:${m.ringPct}" role="img" aria-label="Progreso de hoy: ${m.ringPct}%">
        <div><strong><span data-count="${m.ringPct}" data-count-key="ring">${m.ringPct}</span>%</strong><span>de hoy</span></div>
      </div>
    </div>

    <div class="grid grid-stats" aria-label="Indicadores">
      ${statCard({ key: 'today', label: 'Tareas hoy', value: kpis.todayCount, foot: kpis.overdue ? `${kpis.overdue} vencida${kpis.overdue === 1 ? '' : 's'} incluida${kpis.overdue === 1 ? '' : 's'}` : 'vencen hoy', iconName: 'target', tone: kpis.overdue ? 'tone-danger' : '' })}
      ${statCard({ key: 'progress', label: 'En progreso', value: kpis.inProgress, foot: kpis.inProgress === 1 ? 'tarea avanzando' : 'tareas avanzando', iconName: 'play', tone: 'tone-info' })}
      ${statCard({ key: 'week', label: 'Completadas · semana', value: kpis.doneThisWeek, foot: weekFoot, iconName: 'checkCircle', tone: 'tone-success' })}
      ${statCard({ key: 'streak', label: 'Racha máxima', value: kpis.maxStreak, emoji: '🔥', foot: kpis.maxStreakHabit ? `${kpis.maxStreakHabit} · récord ${kpis.record}` : 'sin hábitos aún', iconName: 'flame', tone: 'tone-warning' })}
    </div>

    <div class="grid grid-dashboard">
      <section class="card panel-card" aria-labelledby="chart-title" data-reveal>
        <div class="card-header">
          <h2 class="card-title" id="chart-title">${icon('trending')}Completadas · últimos 7 días</h2>
          <span class="badge badge-primary">${chart.total} en total</span>
        </div>
        <div class="chart-box">
          <canvas id="weekly-chart" role="img"
            aria-label="Tareas completadas por día: ${chart.days.map((d) => `${d.longLabel} ${d.count}`).join(', ')}"></canvas>
        </div>
        <details class="chart-table">
          <summary>Ver como tabla</summary>
          <table>
            <thead><tr><th scope="col">Día</th><th scope="col">Completadas</th></tr></thead>
            <tbody>${chart.days.map((d) => `<tr><th scope="row">${e(d.longLabel)}</th><td>${d.count}</td></tr>`).join('')}</tbody>
          </table>
        </details>
      </section>

      <section class="card panel-card" aria-labelledby="habits-title" data-reveal>
        <div class="card-header">
          <h2 class="card-title" id="habits-title">${icon('flame')}Hábitos de hoy</h2>
          <a class="link-more" href="#/habits">Ver todos ${icon('arrowRight')}</a>
        </div>
        ${
          m.habits.length
            ? `<div class="habit-widget">${m.habits.map(habitWidgetRow).join('')}</div>`
            : renderEmptyState({
                icon: 'flame',
                title: 'Sin hábitos',
                text: 'Crea uno para empezar tu racha.',
                action: `<button type="button" class="btn btn-secondary btn-sm" data-action="new-habit">${icon('plus')}Crear hábito</button>`,
                compact: true,
              })
        }
      </section>

      <section class="card panel-card" aria-labelledby="today-title" data-reveal>
        <div class="card-header">
          <h2 class="card-title" id="today-title">${icon('target')}Para hoy</h2>
          <a class="link-more" href="#/list">Ver lista ${icon('arrowRight')}</a>
        </div>
        ${
          m.todayTasks.length
            ? `<div class="task-stack">${m.todayTasks.map((t) => renderTaskCard(t, { variant: 'row', today: m.today, expanded: exp(t) })).join('')}</div>`
            : renderEmptyState({ icon: 'checkCircle', title: 'Nada urgente', text: 'No tienes tareas para hoy ni vencidas.', compact: true })
        }
      </section>

      <section class="card panel-card" aria-labelledby="progress-title" data-reveal>
        <div class="card-header">
          <h2 class="card-title" id="progress-title">${icon('play')}En curso</h2>
          <a class="link-more" href="#/board">Ver tablero ${icon('arrowRight')}</a>
        </div>
        ${
          m.inProgressTasks.length
            ? `<div class="task-stack">${m.inProgressTasks.map((t) => renderTaskCard(t, { today: m.today, expanded: exp(t) })).join('')}</div>`
            : renderEmptyState({ icon: 'play', title: 'Nada en curso', text: 'Mueve una tarea a "En curso" o sube su progreso.', compact: true })
        }
      </section>
    </div>
    <p class="sr-only" id="locked-hint">El progreso de esta tarea se calcula con sus subtareas.</p>`;
}

/* ==========================================================================
 * Barra de filtros (Kanban y Lista)
 * ========================================================================== */

/**
 * @param {{ filters: { status, category, priority, query }, showStatus?: boolean }} m
 */
export function renderTaskToolbar({ filters, showStatus = true }) {
  const option = (value, label, selected) => `<option value="${value}" ${selected === value ? 'selected' : ''}>${e(label)}</option>`;
  return `
    <div class="toolbar" role="search">
      <label class="input-group search">
        ${icon('search')}
        <span class="sr-only">Buscar tareas</span>
        <input class="input" type="search" name="query" placeholder="Buscar por título, descripción o #etiqueta"
          value="${e(filters.query)}" data-filter="query" autocomplete="off">
        <kbd class="kbd hide-mobile">/</kbd>
      </label>
      <div class="filter-group">
        ${
          showStatus
            ? `<label class="filter"><span class="sr-only">Estado</span>
                <select class="select select-sm" data-filter="status">
                  ${option('all', 'Todos los estados', filters.status)}
                  ${Object.entries(STATUS_META).map(([k, s]) => option(k, s.label, filters.status)).join('')}
                </select></label>`
            : ''
        }
        <label class="filter"><span class="sr-only">Categoría</span>
          <select class="select select-sm" data-filter="category">
            ${option('all', 'Todas las categorías', filters.category)}
            ${option('none', 'Sin categoría', filters.category)}
            ${TASK_CATEGORIES.map((c) => option(c, CATEGORY_META[c].label, filters.category)).join('')}
          </select></label>
        <label class="filter"><span class="sr-only">Prioridad</span>
          <select class="select select-sm" data-filter="priority">
            ${option('all', 'Todas las prioridades', filters.priority)}
            ${Object.entries(PRIORITY_META).map(([k, p]) => option(k, p.label, filters.priority)).join('')}
          </select></label>
        <button type="button" class="btn btn-ghost btn-sm" data-action="clear-filters" ${isFiltering(filters) ? '' : 'hidden'}>
          ${icon('x')}Limpiar
        </button>
      </div>
      <p class="toolbar-summary text-muted" data-results-summary aria-live="polite"></p>
    </div>`;
}

export const isFiltering = (f) => f.status !== 'all' || f.category !== 'all' || f.priority !== 'all' || f.query.trim() !== '';

/* ==========================================================================
 * Kanban
 * ========================================================================== */

/**
 * @param {{ columns: Array<{ status, tasks, total }>, today: Date, filtering: boolean, expandedIds?: Set }} m
 */
export function renderKanban({ columns, today, filtering, expandedIds = new Set() }) {
  return `
    <div class="kanban" style="--columns:${columns.length}">
      ${columns
        .map((col) => {
          const meta = STATUS_META[col.status];
          const count = filtering && col.tasks.length !== col.total ? `${col.tasks.length}/${col.total}` : col.tasks.length;
          return `
          <section class="kanban-col kanban-col--${col.status.replace('_', '-')}" data-status="${col.status}" aria-labelledby="col-${col.status}">
            <header class="kanban-col-head">
              <h2 id="col-${col.status}">${icon(meta.icon)}${meta.label}</h2>
              <span class="badge" title="Tareas en la columna">${count}</span>
              <button type="button" class="btn btn-icon btn-sm" data-action="new-task" data-status="${col.status}"
                aria-label="Nueva tarea en ${meta.label}">${icon('plus')}</button>
            </header>
            <div class="kanban-list" data-dropzone="${col.status}" role="group" aria-label="Tareas en ${meta.label}">
              ${
                col.tasks.length
                  ? col.tasks.map((t) => renderTaskCard(t, { today, expanded: expandedIds.has(t.id), keyboard: true })).join('')
                  : `<div class="kanban-empty">${filtering ? 'Sin resultados con estos filtros' : 'Arrastra tareas aquí'}</div>`
              }
            </div>
          </section>`;
        })
        .join('')}
    </div>
    <p class="sr-only" id="locked-hint">El progreso de esta tarea se calcula con sus subtareas.</p>
    <p class="kanban-help" id="kanban-help">
      <span aria-hidden="true">⌨</span> Flechas: moverte entre tarjetas · <kbd class="kbd">Mayús</kbd> + flechas: mover la tarea · <kbd class="kbd">Intro</kbd>: editar · <kbd class="kbd">Supr</kbd>: eliminar
    </p>`;
}

/* ==========================================================================
 * Lista agrupada por fecha
 * ========================================================================== */

/** @param {{ groups: Array<{ key, label, tasks }>, today: Date, expandedIds?: Set }} m */
export function renderListView({ groups, today, expandedIds = new Set() }) {
  return `
    <div class="list-view">
      ${groups
        .map(
          (g) => `
          <section class="list-group list-group--${g.key}" aria-labelledby="group-${g.key}">
            <header class="list-group-head">
              <h2 id="group-${g.key}">${e(g.label)}</h2>
              <span class="badge ${g.key === 'overdue' ? 'badge-danger' : ''}">${g.tasks.length}</span>
            </header>
            <div class="task-stack">
              ${g.tasks.map((t) => renderTaskCard(t, { variant: 'row', today, expanded: expandedIds.has(t.id) })).join('')}
            </div>
          </section>`,
        )
        .join('')}
    </div>
    <p class="sr-only" id="locked-hint">El progreso de esta tarea se calcula con sus subtareas.</p>`;
}

/* ==========================================================================
 * Hábitos
 * ========================================================================== */

/**
 * Heatmap de los últimos 30 días, alineado por día de la semana.
 * @param {{ id, name, heatmap: { weekdays: string[], offset: number, days: Array<{ key, label, done, isToday }> } }} h
 */
function habitHeatmap(h) {
  const { weekdays, offset, days } = h.heatmap;
  const done = days.filter((d) => d.done).length;
  return `
    <div class="heatmap" role="group" aria-label="Últimos 30 días de ${e(h.name)}: ${done} cumplidos">
      ${weekdays.map((w) => `<span class="heatmap-head" aria-hidden="true">${w}</span>`).join('')}
      ${'<span class="heatmap-pad" aria-hidden="true"></span>'.repeat(offset)}
      ${days
        .map(
          (d) => `
          <button type="button" class="${cx('heatmap-cell', d.done && 'is-done', d.isToday && 'is-today')}"
            data-habit-action="toggle-day" data-habit-id="${h.id}" data-date="${d.key}" aria-pressed="${d.done}"
            aria-label="${e(d.label)}: ${d.done ? 'cumplido' : 'sin marcar'}" title="${e(d.label)}${d.done ? ' ✓' : ''}"></button>`,
        )
        .join('')}
    </div>
    <div class="heatmap-legend" aria-hidden="true">
      <span>Últimos 30 días · ${done}/30</span>
      <span class="heatmap-key"><i></i>Sin marcar <i class="is-done"></i>Cumplido</span>
    </div>`;
}

/**
 * @param {{ habits: Array<{ id, name, color, targetPerWeek, streak, record, weekCount, doneToday, heatmap }> }} m
 */
export function renderHabits({ habits }) {
  return `
    <div class="habit-grid">
      ${habits
        .map((h) => {
          const pct = Math.min(100, Math.round((h.weekCount / h.targetPerWeek) * 100));
          return `
          <article class="card habit-card" style="--habit:${e(h.color)}" data-habit-id="${h.id}">
            <header class="habit-card-head">
              <span class="habit-icon">${icon('flame')}</span>
              <div class="habit-card-title">
                <h2>${e(h.name)}</h2>
                <p>${h.targetPerWeek === 7 ? 'Todos los días' : `${h.targetPerWeek} días por semana`}</p>
              </div>
              <button type="button" class="btn btn-icon btn-sm" data-habit-action="edit" data-habit-id="${h.id}" aria-label="Editar ${e(h.name)}">${icon('edit')}</button>
              <button type="button" class="btn btn-icon btn-sm" data-habit-action="delete" data-habit-id="${h.id}" aria-label="Eliminar ${e(h.name)}">${icon('trash')}</button>
            </header>

            <div class="habit-hero">
              <div class="${cx('habit-fire', !h.streak && 'is-cold')}">
                <span class="habit-fire-emoji" aria-hidden="true">🔥</span>
                <div>
                  <strong>${h.streak}</strong>
                  <span>${h.streak === 1 ? 'día seguido' : 'días seguidos'}</span>
                </div>
              </div>
              ${habitDoneButton(h)}
            </div>

            <div class="habit-stats-line">
              <span>Récord: <strong>${h.record}</strong> ${h.record === 1 ? 'día' : 'días'}</span>
              <span>Semana: <strong>${h.weekCount}/${h.targetPerWeek}</strong></span>
            </div>
            <div class="progress progress-sm habit-progress" style="--progress:${pct}%" role="progressbar"
              aria-valuemin="0" aria-valuemax="${h.targetPerWeek}" aria-valuenow="${h.weekCount}" aria-label="Meta semanal"></div>

            ${habitHeatmap(h)}
          </article>`;
        })
        .join('')}
    </div>`;
}

/** Formulario de hábito (para el modal). */
export function renderHabitForm(habit = null) {
  const color = habit?.color ?? HABIT_COLORS[0][0];
  const target = String(habit?.targetPerWeek ?? 7);
  return `
    <form class="form-grid" id="habit-form" novalidate>
      <div class="field span-2" data-field="name">
        <label class="label" for="hf-name">Nombre <span class="req" aria-hidden="true">*</span></label>
        <input class="input" id="hf-name" name="name" value="${e(habit?.name ?? '')}" placeholder="Ej. Leer 20 minutos"
          aria-describedby="hf-name-error" autocomplete="off" autofocus>
        <p class="field-error" id="hf-name-error" aria-live="polite"></p>
      </div>
      <div class="field" data-field="targetPerWeek">
        <label class="label" for="hf-target">Meta semanal</label>
        <select class="select" id="hf-target" name="targetPerWeek">
          ${[1, 2, 3, 4, 5, 6, 7]
            .map((n) => `<option value="${n}" ${String(n) === target ? 'selected' : ''}>${n === 7 ? 'Todos los días' : `${n} ${n === 1 ? 'día' : 'días'} por semana`}</option>`)
            .join('')}
        </select>
      </div>
      <fieldset class="field" data-field="color">
        <legend class="label">Color</legend>
        <div class="swatches">
          ${HABIT_COLORS.map(
            ([value, label]) => `
            <label title="${label}"><input type="radio" name="color" value="${value}" ${value === color ? 'checked' : ''} aria-label="${label}">
            <span style="--swatch:${value}"></span></label>`,
          ).join('')}
        </div>
      </fieldset>
    </form>`;
}

/* ==========================================================================
 * Panel de notificaciones (campana)
 * ========================================================================== */

/**
 * @param {{ items: Array<{ id, taskId, title, body, ago, read }>, unread: number,
 *           permission: 'granted'|'denied'|'default'|'unsupported', nativeOn: boolean,
 *           soundOn: boolean, next: { title, when } | null }} m
 */
export function renderNotificationPanel(m) {
  const status = {
    unsupported: { tone: 'warning', text: 'Tu navegador no soporta notificaciones del sistema: verás los avisos dentro de la app.' },
    denied: { tone: 'warning', text: 'Bloqueaste las notificaciones del sistema. Puedes permitirlas desde el candado de la barra de direcciones.' },
    default: { tone: 'info', text: 'Activa las notificaciones del sistema para recibir avisos aunque estés en otra pestaña.', action: 'Activar' },
    granted: m.nativeOn ? null : { tone: 'info', text: 'Las notificaciones del sistema están desactivadas en Ajustes.' },
  }[m.permission];

  return `
    <header class="notif-head">
      <h2>Notificaciones ${m.unread ? `<span class="badge badge-primary">${m.unread} nuevas</span>` : ''}</h2>
      <button type="button" class="btn btn-ghost btn-sm" data-notif-action="read-all" ${m.unread ? '' : 'disabled'}>${icon('checkCircle')}Marcar todas como leídas</button>
    </header>
    ${
      status
        ? `<div class="notif-status notif-status--${status.tone}">${icon(status.tone === 'warning' ? 'alert' : 'info')}<p>${e(status.text)}</p>${
            status.action ? `<button type="button" class="btn btn-primary btn-sm" data-notif-action="enable">${status.action}</button>` : ''
          }</div>`
        : ''
    }
    ${
      m.items.length
        ? `<ul class="notif-list" role="list">
            ${m.items
              .map(
                (n) => `
                <li>
                  <button type="button" class="${cx('notif-item', !n.read && 'is-unread')}" data-notif-action="open" data-id="${n.id}" data-task-id="${e(n.taskId ?? '')}">
                    <span class="notif-icon">${icon('bell')}</span>
                    <span class="notif-text">
                      <strong>${e(n.title)}</strong>
                      ${n.body ? `<span>${e(n.body)}</span>` : ''}
                      <time datetime="${e(n.createdAt)}">${e(n.ago)}</time>
                    </span>
                    ${n.read ? '' : '<span class="notif-dot" aria-label="Sin leer"></span>'}
                  </button>
                </li>`,
              )
              .join('')}
          </ul>`
        : renderEmptyState({ icon: 'bell', title: 'Sin notificaciones', text: 'Cuando se cumpla un recordatorio aparecerá aquí.', compact: true })
    }
    <footer class="notif-foot">
      <span>${m.next ? `Próximo: <strong>${e(m.next.title)}</strong> · ${e(m.next.when)}` : 'No hay recordatorios pendientes'}</span>
      <span class="notif-foot-actions">
        ${m.items.length ? `<button type="button" class="btn btn-ghost btn-sm" data-notif-action="clear">Vaciar</button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" data-notif-action="settings">${icon('settings')}Ajustes</button>
      </span>
    </footer>`;
}

/* ==========================================================================
 * Ajustes
 * ========================================================================== */

function switchRow({ name, label, help, checked, disabled = false }) {
  return `
    <label class="switch-row ${disabled ? 'is-disabled' : ''}">
      <span class="switch-text"><strong>${e(label)}</strong><small>${e(help)}</small></span>
      <input type="checkbox" role="switch" class="switch" name="${name}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
    </label>`;
}

/**
 * @param {{ theme: 'system'|'dark'|'light', notifications: boolean, sound: boolean,
 *           permission: string, weekStartsOn: number, motion: 'system'|'reduce', systemReduced: boolean }} m
 */
export function renderSettings(m) {
  const permText = {
    granted: 'Permiso concedido por el navegador.',
    denied: 'El navegador las bloqueó: permítelas desde el candado de la barra de direcciones.',
    default: 'Al activarlas, el navegador te pedirá permiso.',
    unsupported: 'Tu navegador no las soporta; recibirás los avisos dentro de la app.',
  }[m.permission];
  const radio = (name, value, label, current) =>
    `<label class="segmented-option"><input type="radio" name="${name}" value="${value}" ${String(current) === String(value) ? 'checked' : ''}><span>${label}</span></label>`;

  return `
    <form class="settings" id="settings-form" novalidate>
      <section class="settings-group">
        <h3>Apariencia</h3>
        <div class="settings-row">
          <span class="switch-text"><strong>Tema</strong><small>"Sistema" sigue la preferencia de tu equipo.</small></span>
          <div class="segmented" role="radiogroup" aria-label="Tema">
            ${radio('theme', 'system', 'Sistema', m.theme)}${radio('theme', 'light', 'Claro', m.theme)}${radio('theme', 'dark', 'Oscuro', m.theme)}
          </div>
        </div>
        <div class="settings-row">
          <span class="switch-text"><strong>La semana empieza el</strong><small>Afecta a "Esta semana", KPIs y hábitos.</small></span>
          <div class="segmented" role="radiogroup" aria-label="Inicio de semana">
            ${radio('weekStartsOn', 1, 'Lunes', m.weekStartsOn)}${radio('weekStartsOn', 0, 'Domingo', m.weekStartsOn)}
          </div>
        </div>
        <div class="settings-row">
          <span class="switch-text"><strong>Animaciones</strong><small>${
            m.systemReduced
              ? 'Tu sistema pide reducir el movimiento: las animaciones no esenciales están desactivadas.'
              : '"Reducidas" quita el scroll suave, las entradas, el confeti y los efectos del puntero.'
          }</small></span>
          <div class="segmented" role="radiogroup" aria-label="Animaciones">
            ${radio('motion', 'system', 'Completas', m.motion)}${radio('motion', 'reduce', 'Reducidas', m.motion)}
          </div>
        </div>
      </section>

      <section class="settings-group">
        <h3>Recordatorios</h3>
        ${switchRow({
          name: 'notifications',
          label: 'Notificaciones del sistema',
          help: permText,
          checked: m.notifications && m.permission === 'granted',
          disabled: m.permission === 'unsupported' || m.permission === 'denied',
        })}
        ${switchRow({ name: 'sound', label: 'Sonido', help: 'Un aviso corto y suave al dispararse un recordatorio.', checked: m.sound })}
        <div class="settings-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-settings-action="test-sound">${icon('bell')}Probar sonido</button>
          <button type="button" class="btn btn-secondary btn-sm" data-settings-action="test-notification">${icon('sparkles')}Enviar aviso de prueba</button>
        </div>
        <p class="hint">Los avisos dentro de la app (toast y campana) funcionan siempre. Los recordatorios se revisan al abrir la app y cada minuto mientras está abierta.</p>
      </section>

      <section class="settings-group">
        <h3>Teclado</h3>
        ${switchRow({
          name: 'shortcuts',
          label: 'Atajos de una tecla',
          help: 'N, T, /, ? y 1–4. Desactívalos si usas dictado por voz o te saltan sin querer.',
          checked: m.shortcuts,
        })}
        <div class="settings-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-settings-action="shortcuts">${icon('info')}Ver atajos de teclado</button>
        </div>
      </section>
    </form>`;
}

/* ==========================================================================
 * Ayuda de teclado
 * ========================================================================== */

const SHORTCUT_GROUPS = [
  ['General', [
    [['N'], 'Nueva tarea'],
    [['/'], 'Buscar tareas'],
    [['T'], 'Cambiar tema claro / oscuro'],
    [['1', '–', '4'], 'Ir a Panel, Tablero, Lista o Hábitos'],
    [['?'], 'Mostrar esta ayuda'],
    [['Esc'], 'Cerrar diálogo, menú o panel'],
  ]],
  ['Navegar', [
    [['Tab'], 'Siguiente elemento'],
    [['Mayús', 'Tab'], 'Elemento anterior'],
    [['Intro'], 'Activar botón o enlace; en una tarjeta, editarla'],
    [['Espacio'], 'Marcar casillas e interruptores'],
    [['←', '→'], 'Ajustar el progreso (slider) · cambiar opción'],
  ]],
  ['Tablero (con una tarjeta enfocada)', [
    [['↑', '↓'], 'Tarjeta anterior / siguiente'],
    [['←', '→'], 'Columna anterior / siguiente'],
    [['Inicio', 'Fin'], 'Primera / última de la columna'],
    [['Mayús', '↑ ↓'], 'Subir o bajar la tarea'],
    [['Mayús', '← →'], 'Mover la tarea de columna'],
    [['Supr'], 'Eliminar (se puede deshacer)'],
    [['Mayús', 'F10'], 'Menú de acciones'],
  ]],
];

/** @param {{ enabled: boolean }} m */
export function renderShortcutsHelp({ enabled }) {
  const keys = (list) => list.map((k) => (k === '–' ? '–' : `<kbd class="kbd">${e(k)}</kbd>`)).join(' ');
  return `
    ${enabled ? '' : '<p class="hint">Los atajos de una tecla (N, T, /, ?, 1–4) están desactivados en Ajustes.</p>'}
    <div class="shortcuts">
      ${SHORTCUT_GROUPS.map(([title, rows]) => `
        <section class="shortcuts-group">
          <h3>${e(title)}</h3>
          <dl>
            ${rows.map(([k, label]) => `<div class="shortcut-row"><dt>${keys(k)}</dt><dd>${e(label)}</dd></div>`).join('')}
          </dl>
        </section>`).join('')}
    </div>`;
}

/* ==========================================================================
 * Formulario de tarea
 * ========================================================================== */

/** Fila de subtarea del formulario. */
export function renderSubtaskRow(subtask = { id: '', title: '', done: false }) {
  return `
    <li class="subtask-row" data-subtask-id="${e(subtask.id)}">
      <label class="checkbox">
        <input type="checkbox" data-subtask-done ${subtask.done ? 'checked' : ''} aria-label="Subtarea completada">
        <span class="checkbox-box">${icon('check')}</span>
      </label>
      <input class="input input-sm" type="text" data-subtask-title value="${e(subtask.title)}"
        placeholder="Describe la subtarea" maxlength="${TASK_LIMITS.subtask}" aria-label="Texto de la subtarea">
      <button type="button" class="btn btn-icon btn-sm" data-subtask-remove aria-label="Quitar subtarea">${icon('x')}</button>
    </li>`;
}

/** Chip de etiqueta del formulario. */
export function renderTagChip(tag) {
  return `
    <span class="tag-chip" data-tag="${e(tag)}">#${e(tag)}
      <button type="button" data-tag-remove aria-label="Quitar etiqueta ${e(tag)}">${icon('x')}</button>
    </span>`;
}

function fieldError(id) {
  return `<p class="field-error" id="${id}-error" aria-live="polite"></p>`;
}

/**
 * Cuerpo del modal de tarea.
 * @param {{ mode: 'create'|'edit', task?: object, defaults?: object }} m
 */
export function renderTaskModal({ mode, task = null, defaults = {} }) {
  const t = {
    title: '',
    description: '',
    category: '',
    priority: 'medium',
    dueDate: '',
    reminderAt: '',
    tags: [],
    subtasks: [],
    ...defaults,
    ...(task ?? {}),
  };
  const statusNote =
    mode === 'edit'
      ? `<p class="form-note">${icon(STATUS_META[t.status].icon)}Estado: <strong>${STATUS_META[t.status].label}</strong> · ${t.progress}% — cámbialo desde el menú ⋮ o arrastrando en el tablero.</p>`
      : '';

  return `
    <form class="form-grid task-form" id="task-form" novalidate data-mode="${mode}">
      ${statusNote}
      <div class="field span-2" data-field="title">
        <div class="label-row">
          <label class="label" for="tf-title">Título <span class="req" aria-hidden="true">*</span></label>
          <span class="char-count" data-count-for="title">${t.title.length}/${TASK_LIMITS.title}</span>
        </div>
        <input class="input" id="tf-title" name="title" value="${e(t.title)}" placeholder="¿Qué hay que hacer?"
          aria-describedby="tf-title-error" aria-required="true" autocomplete="off" autofocus>
        ${fieldError('tf-title')}
      </div>

      <div class="field span-2" data-field="description">
        <div class="label-row">
          <label class="label" for="tf-description">Descripción</label>
          <span class="char-count" data-count-for="description">${t.description.length}/${TASK_LIMITS.description}</span>
        </div>
        <textarea class="textarea" id="tf-description" name="description" rows="3"
          placeholder="Detalles, contexto o enlaces" aria-describedby="tf-description-error">${e(t.description)}</textarea>
        ${fieldError('tf-description')}
      </div>

      <div class="field" data-field="category">
        <label class="label" for="tf-category">Categoría</label>
        <select class="select" id="tf-category" name="category" aria-describedby="tf-category-error">
          <option value="">Sin categoría</option>
          ${TASK_CATEGORIES.map((c) => `<option value="${c}" ${t.category === c ? 'selected' : ''}>${CATEGORY_META[c].label}</option>`).join('')}
        </select>
        ${fieldError('tf-category')}
      </div>

      <fieldset class="field" data-field="priority">
        <legend class="label">Prioridad</legend>
        <div class="segmented" role="radiogroup">
          ${['low', 'medium', 'high']
            .map(
              (p) => `
              <label class="segmented-option priority-${p}">
                <input type="radio" name="priority" value="${p}" ${t.priority === p ? 'checked' : ''}>
                <span><i aria-hidden="true"></i>${PRIORITY_META[p].label}</span>
              </label>`,
            )
            .join('')}
        </div>
      </fieldset>

      <div class="field" data-field="dueDate">
        <label class="label" for="tf-dueDate">Fecha límite</label>
        <input class="input" type="date" id="tf-dueDate" name="dueDate" value="${e(t.dueDate ?? '')}" aria-describedby="tf-dueDate-error">
        ${fieldError('tf-dueDate')}
      </div>

      <div class="field" data-field="reminderAt">
        <label class="label" for="tf-reminderAt">Recordatorio</label>
        <input class="input" type="datetime-local" id="tf-reminderAt" name="reminderAt"
          value="${e(t.reminderAt ? toDateTimeInput(t.reminderAt) : '')}" aria-describedby="tf-reminderAt-hint tf-reminderAt-error">
        <div class="quick-picks" role="group" aria-label="Atajos de recordatorio">
          <button type="button" class="chip-btn" data-reminder-quick="5">En 5 min</button>
          <button type="button" class="chip-btn" data-reminder-quick="60">En 1 h</button>
          <button type="button" class="chip-btn" data-reminder-quick="tomorrow">Mañana 9:00</button>
          <button type="button" class="chip-btn" data-reminder-quick="clear" aria-label="Quitar recordatorio">${icon('x')}</button>
        </div>
        <p class="hint" id="tf-reminderAt-hint">${t.reminderFired ? 'Ya se avisó. Cambia la hora para volver a avisar.' : 'Recibirás un aviso a esa hora mientras la app esté abierta.'}</p>
        ${fieldError('tf-reminderAt')}
      </div>

      <fieldset class="field span-2" data-field="subtasks">
        <legend class="label-row">
          <span class="label">Subtareas</span>
          <span class="char-count" data-subtask-summary></span>
        </legend>
        <ul class="subtask-list" data-subtask-list>
          ${t.subtasks.map((s) => renderSubtaskRow(s)).join('')}
        </ul>
        <div class="subtask-add">
          <input class="input input-sm" type="text" data-subtask-new placeholder="Añadir subtarea y pulsar Enter"
            maxlength="${TASK_LIMITS.subtask}" aria-label="Nueva subtarea">
          <button type="button" class="btn btn-secondary btn-sm" data-subtask-add>${icon('plus')}Añadir</button>
        </div>
        <p class="hint">Si hay subtareas, el progreso se calcula con las que estén marcadas.</p>
        ${fieldError('tf-subtasks')}
      </fieldset>

      <div class="field span-2" data-field="tags">
        <label class="label" for="tf-tags">Etiquetas</label>
        <div class="tag-input" data-tag-input>
          <span data-tag-list>${t.tags.map(renderTagChip).join('')}</span>
          <input type="text" id="tf-tags" placeholder="${t.tags.length ? '' : 'Escribe y pulsa Enter o coma'}"
            aria-describedby="tf-tags-hint tf-tags-error" autocomplete="off">
        </div>
        <p class="hint" id="tf-tags-hint">Máximo ${TASK_LIMITS.tags}. Retroceso borra la última.</p>
        ${fieldError('tf-tags')}
      </div>
    </form>`;
}
