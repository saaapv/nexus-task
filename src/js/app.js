/**
 * js/app.js
 * --------------------------------------------------------------------------
 * Propósito: Punto de entrada de la aplicación (entry point).
 *
 * Arranque:
 *  1. store.init()            carga y migra el estado guardado
 *  2. Tema                     settings.theme → clase en <html>
 *  3. Rutas                    Panel · Tablero · Lista · Hábitos
 *  4. Shell                    renderSidebar / renderTopbar en #sidebar y #topbar
 *  5. Acciones globales        tareas y hábitos (delegación de eventos)
 *  6. router.start()           monta la vista inicial en #view-root
 *  7. Datos de ejemplo         solo en el primer arranque
 *  8. Notificaciones           revisa recordatorios al cargar y cada 60 s
 *
 * Movimiento: Lenis + GSAP (ui/animations.js). Al cambiar de vista se usa la
 * View Transitions API, con dirección según el orden del menú. Todo se
 * desactiva con prefers-reduced-motion o con "Animaciones: Reducidas".
 *
 * Atajos de teclado: N nueva tarea · / buscar · T tema · 1–4 secciones
 *
 * Depende de: core/*, ui/render.js, ui/modals.js, modules/*
 */

import { store } from './core/store.js';
import { router } from './core/router.js';
import { eventBus } from './core/eventBus.js';
import { renderSidebar, renderTopbar, renderSettings, renderShortcutsHelp } from './ui/render.js';
import { isModalOpen, openModal, closeModal } from './ui/modals.js';
import { initLayout, syncToggles, setCollapsed, isNavOpen, closeNav } from './ui/layout.js';
import {
  prefersReducedMotion,
  initMotion,
  setMotionPreference,
  withViewTransition,
  markViewEntering,
  scrollToTop,
} from './ui/animations.js';
import { todayKey, addDaysKey, formatDate, toDateTimeInput } from './utils/dates.js';
import { dashboardView } from './modules/dashboard.js';
import { boardView, listView, initTaskActions, openNewTask, openEditTask, taskStats } from './modules/tasks.js';
import { habitsView, initHabitActions } from './modules/habits.js';
import {
  initNotifications,
  requestPermission,
  permission,
  playSound,
  sendTestNotification,
  toast,
} from './modules/notifications.js';

/* ==========================================================================
 * Tema (settings.theme: 'system' | 'dark' | 'light')
 * ========================================================================== */

const THEME_COLORS = { dark: '#08090e', light: '#f4f5f9' };
const systemPrefersLight = window.matchMedia('(prefers-color-scheme: light)');

const resolveTheme = (setting) =>
  setting === 'light' || setting === 'dark' ? setting : systemPrefersLight.matches ? 'light' : 'dark';

export const getTheme = () => (document.documentElement.classList.contains('light') ? 'light' : 'dark');

function applyTheme(theme, { animate = false } = {}) {
  const root = document.documentElement;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  if (getTheme() === theme && root.classList.contains(theme)) return;
  if (animate && !prefersReducedMotion()) {
    root.classList.add('theme-transition');
    setTimeout(() => root.classList.remove('theme-transition'), 450);
  }
  root.classList.remove('dark', 'light');
  root.classList.add(theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  renderTopbarNow();
}

const toggleTheme = () => store.updateSettings({ theme: getTheme() === 'dark' ? 'light' : 'dark' });

/* ==========================================================================
 * Shell: sidebar y topbar
 * ========================================================================== */

const els = {};
let sidebarSignature = '';

function sidebarModel(state) {
  const s = taskStats(state.tasks);
  const today = todayKey();
  return {
    route: router.current?.name,
    routes: router.routes().map(([name, view]) => {
      const counts = {
        dashboard: { count: s.dueToday + s.overdue, alert: s.overdue > 0 },
        board: { count: s.pending },
        list: { count: s.overdue, alert: true },
        habits: { count: state.habits.filter((h) => !h.history[today]).length },
      }[name] ?? {};
      return { name, title: view.title, icon: view.icon, ...counts };
    }),
  };
}

function renderSidebarNow(state = store.getState(), { force = false } = {}) {
  const model = sidebarModel(state);
  const signature = JSON.stringify(model);
  if (!force && signature === sidebarSignature) return; // evita re-pintar (y perder el foco) sin cambios
  sidebarSignature = signature;
  els.sidebar.innerHTML = renderSidebar(model);
  syncToggles(); // etiquetas y aria-expanded de ☰ / contraer
}

function renderTopbarNow() {
  const view = router.current?.view;
  if (!view || !els.topbar) return;
  els.topbar.innerHTML = renderTopbar({
    title: view.title,
    eyebrow: `${formatDate(new Date(), "EEEE d 'de' MMMM")} · ${view.eyebrow ?? ''}`,
    theme: getTheme(),
    unread: store.getState().notifications.filter((n) => !n.read).length,
  });
  syncToggles();
}

/* ==========================================================================
 * Vistas
 * ========================================================================== */

function mountView({ current, previous }) {
  previous?.view.unmount?.();
  els.view.innerHTML = '';
  els.view.dataset.view = current.name;
  if (previous) scrollToTop(); // al cargar ya estamos arriba: evita forzar un layout
  markViewEntering(els.view); // barras de progreso crecen desde 0
  current.view.mount(els.view);
  document.title = `${current.view.title} · Nexus Tasks`;
  renderTopbarNow();
  renderSidebarNow(store.getState(), { force: true });
  // Mueve el foco al contenido para lectores de pantalla, sin saltar el scroll.
  if (previous) els.view.focus({ preventScroll: true });
}

/** Cambia de vista con View Transition; la dirección sigue el orden del menú. */
function onRouteChange(change) {
  if (!change.previous) return mountView(change);
  const names = router.routes().map(([name]) => name);
  const direction = names.indexOf(change.current.name) >= names.indexOf(change.previous.name) ? 'forward' : 'back';
  withViewTransition(() => mountView(change), { direction });
}

/* ==========================================================================
 * Ajustes (modal)
 * ========================================================================== */

function settingsModel() {
  const { theme, notifications, sound, weekStartsOn, motion, shortcuts } = store.getState().settings;
  const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { theme, notifications, sound, weekStartsOn, motion, shortcuts, systemReduced, permission: permission() };
}

export function openSettings() {
  openModal({
    title: 'Ajustes',
    size: 'md',
    body: renderSettings(settingsModel()),
    footer: '<button type="button" class="btn btn-primary" data-modal-close>Listo</button>',
    onOpen: (dialog) => {
      const form = dialog.querySelector('#settings-form');
      const rerender = () => {
        const focused = document.activeElement?.name;
        dialog.querySelector('#settings-form').outerHTML = renderSettings(settingsModel());
        bind(dialog.querySelector('#settings-form'));
        if (focused) dialog.querySelector(`[name="${focused}"]`)?.focus();
      };

      const bind = (f) => {
        f.addEventListener('change', async (ev) => {
          const { name, value, checked } = ev.target;
          if (name === 'theme') store.updateSettings({ theme: value });
          if (name === 'weekStartsOn') store.updateSettings({ weekStartsOn: Number(value) });
          if (name === 'motion') store.updateSettings({ motion: value });
          if (name === 'shortcuts') store.updateSettings({ shortcuts: checked });
          if (name === 'sound') {
            store.updateSettings({ sound: checked });
            if (checked) playSound();
          }
          if (name === 'notifications') {
            if (checked) {
              const result = await requestPermission();
              if (result === 'granted') {
                store.updateSettings({ notifications: true });
                toast('Notificaciones del sistema activadas', 'success');
              } else {
                toast(result === 'denied' ? 'El navegador bloqueó las notificaciones.' : 'No se concedió el permiso.', 'warning');
              }
            } else {
              store.updateSettings({ notifications: false });
            }
            rerender();
          }
        });
        f.addEventListener('click', (ev) => {
          const action = ev.target.closest('[data-settings-action]')?.dataset.settingsAction;
          if (action === 'test-sound') playSound();
          if (action === 'test-notification') sendTestNotification();
          if (action === 'shortcuts') openShortcutsHelp();
        });
      };
      bind(form);
    },
  });
}

/* ==========================================================================
 * Conservar el foco entre renders
 * ========================================================================== */

const FOCUS_KEYS = ['data-task-action', 'data-task-id', 'data-habit-action', 'data-habit-id', 'data-date', 'data-filter', 'data-action', 'data-status'];

const CARD_SELECTOR = '.task-card, .habit-card';

/**
 * Describe el elemento enfocado (por sus atributos data-*) y la posición de su
 * tarjeta, para volver a encontrarlo tras re-pintar.
 * @returns {{ selector: string|null, cardIndex: number } | null}
 */
function captureFocus(container) {
  const el = document.activeElement;
  if (!el || !container.contains(el) || el === container) return null;
  const attrs = FOCUS_KEYS.filter((a) => el.hasAttribute(a)).map((a) => `[${a}="${CSS.escape(el.getAttribute(a))}"]`);
  const card = el.closest(CARD_SELECTOR);
  return {
    selector: attrs.length ? `${el.tagName.toLowerCase()}${attrs.join('')}` : null,
    cardIndex: card ? [...container.querySelectorAll(CARD_SELECTOR)].indexOf(card) : -1,
  };
}

/**
 * Devuelve el foco al mismo elemento. Si desapareció (la tarea se completó con
 * un filtro activo, se borró, cambió de vista…), lo lleva a la tarjeta que
 * ocupó su lugar o, si no queda ninguna, al contenido: el foco nunca se pierde
 * en <body> (WCAG 2.4.3).
 */
function restoreFocus(container, saved) {
  if (!saved || container.contains(document.activeElement)) return;
  const same = saved.selector && container.querySelector(saved.selector);
  if (same) {
    same.focus({ preventScroll: true });
    return;
  }
  // Si el foco ya está en otro sitio legítimo (un modal, un toast…), no se toca.
  if (document.activeElement && document.activeElement !== document.body) return;
  const cards = [...container.querySelectorAll(CARD_SELECTOR)];
  const card = saved.cardIndex >= 0 && cards.length ? cards[Math.min(saved.cardIndex, cards.length - 1)] : null;
  const target = card ? (card.tabIndex >= 0 ? card : card.querySelector('.task-title, button, a[href], input')) : null;
  (target ?? container).focus({ preventScroll: true });
}

/* ==========================================================================
 * Atajos de teclado
 * ========================================================================== */

/** Diálogo con todos los atajos (tecla ?, o Ajustes → Teclado). */
export function openShortcutsHelp() {
  const open = () =>
    openModal({
      title: 'Atajos de teclado',
      size: 'lg',
      body: renderShortcutsHelp({ enabled: store.getState().settings.shortcuts }),
      footer: '<button type="button" class="btn btn-primary" data-modal-close>Entendido</button>',
    });
  // Desde Ajustes: se cierra ese diálogo primero.
  if (isModalOpen()) {
    closeModal({ force: true, silent: true });
    requestAnimationFrame(open);
  } else open();
}

function initShortcuts() {
  document.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || isModalOpen()) return;
    if (!store.getState().settings.shortcuts) return; // desactivados en Ajustes (WCAG 2.1.4)
    if (ev.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (ev.target.closest('.kanban .task-card') && ev.key.startsWith('Arrow')) return;
    if (isNavOpen() && /^([nNtT/?]|[1-9])$/.test(ev.key)) closeNav({ restoreFocus: false });

    const routes = router.routes();
    if (ev.key === 'n' || ev.key === 'N') {
      ev.preventDefault();
      openNewTask();
    } else if (ev.key === '/') {
      ev.preventDefault();
      if (!['board', 'list'].includes(router.current?.name)) router.go('list');
      requestAnimationFrame(() => document.querySelector('[data-filter="query"]')?.focus());
    } else if (ev.key === 't' || ev.key === 'T') {
      toggleTheme();
    } else if (ev.key === '?') {
      ev.preventDefault();
      openShortcutsHelp();
    } else if (/^[1-9]$/.test(ev.key) && routes[Number(ev.key) - 1]) {
      router.go(routes[Number(ev.key) - 1][0]);
    }
  });
}

/* ==========================================================================
 * Datos de ejemplo (solo primer arranque)
 * ========================================================================== */

function seedIfEmpty() {
  const { tasks, meta } = store.getState();
  if (tasks.length > 0 || meta.seededAt) return false;
  const today = todayKey();
  const tomorrowAt9 = new Date();
  tomorrowAt9.setDate(tomorrowAt9.getDate() + 1);
  tomorrowAt9.setHours(9, 0, 0, 0);

  // Se insertan en orden inverso porque addTask coloca cada una arriba.
  store.addTask({
    title: 'Configurar el store y la persistencia',
    description: 'storage con versionado, store pub/sub y guardado con debounce.',
    category: 'trabajo',
    priority: 'medium',
    tags: ['código'],
    status: 'done',
  });
  store.addTask({
    title: 'Planear los hábitos de la semana',
    category: 'personal',
    priority: 'low',
    dueDate: addDaysKey(today, 1),
    reminderAt: toDateTimeInput(tomorrowAt9),
    tags: ['personal'],
  });
  store.addTask({
    title: 'Revisar el diseño del panel',
    description: 'Comprobar el layout en móvil, tablet y escritorio.',
    category: 'trabajo',
    priority: 'high',
    dueDate: today,
    tags: ['diseño'],
    subtasks: [
      { title: 'Escritorio', done: true },
      { title: 'Tablet', done: true },
      { title: 'Móvil', done: false },
    ],
  });
  store.markSeeded();
  return true;
}

/* ==========================================================================
 * Consola
 * ========================================================================== */

const LOG_STYLE = 'background:linear-gradient(135deg,#7c6cff,#22d3ee);color:#fff;padding:2px 8px;border-radius:4px;font-weight:600';

function logInitialState(seeded) {
  const state = store.getState();
  const { status, fromVersion } = store.lastLoad;
  const origin = {
    empty: 'primer arranque',
    ok: 'cargado desde localStorage',
    migrated: `migrado desde la versión ${fromVersion}`,
    future: 'datos de una versión más nueva: valores por defecto',
    error: 'datos dañados: valores por defecto (copia en state.backup)',
  }[status];
  console.groupCollapsed('%cNexus Tasks', LOG_STYLE, `estado inicial · ${origin}`);
  console.log('Estado:', state);
  console.table(
    state.tasks.map((t) => ({ título: t.title, estado: t.status, progreso: `${t.progress}%`, categoría: t.category ?? '—', vence: t.dueDate ?? '—' })),
  );
  if (seeded) console.info('Se crearon 3 tareas de ejemplo.');
  console.info('Prueba el store desde la consola: window.nexus.store');
  console.groupEnd();
}

/* ==========================================================================
 * Arranque
 * ========================================================================== */

function boot() {
  store.init();
  initMotion({ preference: store.getState().settings.motion });
  initLayout({
    collapsed: store.getState().settings.sidebarCollapsed,
    onCollapseChange: (sidebarCollapsed) => store.updateSettings({ sidebarCollapsed }),
  });

  els.sidebar = document.getElementById('sidebar');
  els.topbar = document.getElementById('topbar');
  els.view = document.getElementById('view-root');

  applyTheme(resolveTheme(store.getState().settings.theme));

  router
    .register('dashboard', dashboardView)
    .register('board', boardView)
    .register('list', listView)
    .register('habits', habitsView);

  initTaskActions();
  initHabitActions();
  initShortcuts();

  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-theme-toggle]')) toggleTheme();
    if (ev.target.closest('[data-action="open-settings"]')) openSettings();
  });
  systemPrefersLight.addEventListener('change', () => {
    if (store.getState().settings.theme === 'system') applyTheme(resolveTheme('system'), { animate: true });
  });

  store.subscribe((state, change) => {
    if (change.type === 'settings:updated' || change.type === 'state:reset') {
      applyTheme(resolveTheme(state.settings.theme), { animate: true });
      setMotionPreference(state.settings.motion);
      setCollapsed(state.settings.sidebarCollapsed);
    }
    renderSidebarNow(state);
    const focus = captureFocus(els.view);
    router.current?.view.update?.(state);
    restoreFocus(els.view, focus);
  });

  // Datos de ejemplo ANTES del primer pintado: si se crearan después, el panel
  // se volvería a pintar entero al terminar la entrada (y el LCP se retrasaría).
  const seeded = seedIfEmpty();

  router.onChange(onRouteChange);
  router.start();
  logInitialState(seeded);

  // Los recordatorios no son necesarios para el primer pintado: se arrancan
  // cuando el navegador queda libre (como mucho 1 s después).
  const whenIdle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
  whenIdle(
    () =>
      initNotifications({
        onOpenTask: (id) => {
          if (isModalOpen()) closeModal({ force: true, silent: true });
          openEditTask(id);
        },
        onOpenSettings: openSettings,
      }),
    { timeout: 1000 },
  );
  document.getElementById('app').removeAttribute('aria-busy');

  window.nexus = { store, router, eventBus };
  eventBus.emit('app:ready', { state: store.getState() });
}

boot();
