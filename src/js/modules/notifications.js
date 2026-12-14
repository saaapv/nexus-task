/**
 * modules/notifications.js
 * --------------------------------------------------------------------------
 * Propósito: Recordatorios y notificaciones al usuario.
 *
 * Flujo:
 *   initNotifications()
 *     ├─ checkReminders() al cargar, cada 60 s y al volver a la pestaña
 *     │    └─ para cada tarea con reminderAt vencido y sin avisar → fire(task)
 *     └─ además programa un setTimeout exacto para el próximo recordatorio
 *        (si cae antes del siguiente ciclo de 60 s), así el aviso llega a su hora.
 *
 *   fire(task)
 *     1. store.fireReminder(): marca reminderFired y guarda la entrada en el
 *        historial (store.notifications, últimas 20, persistido)
 *     2. Notificación nativa (si hay soporte, permiso y está activada en Ajustes)
 *     3. Toast dentro de la app (siempre; es el fallback si no hay Notification)
 *     4. Sonido corto con Web Audio API (si está activado en Ajustes)
 *
 * Permiso: requestPermission() se llama en el PRIMER clic en la campana (o al
 * activar el interruptor en Ajustes), nunca al cargar la página. Si el navegador
 * ya tenía el permiso concedido, ese primer clic activa las nativas sin
 * preguntar. Se registra en meta.notificationsPrompted para no reactivarlas
 * si luego las apagas en Ajustes.
 *
 * API:
 *  - initNotifications({ onOpenTask, onOpenSettings })
 *  - checkReminders(now) · fire(task, { late }) · sendTestNotification()
 *  - requestPermission() → 'granted' | 'denied' | 'default' | 'unsupported'
 *  - isSupported() · permission()
 *  - playSound() · unlockAudio()
 *  - toast(message, options)
 *  - toggleNotificationPanel(anchor)
 */

import { store } from '../core/store.js';
import { eventBus } from '../core/eventBus.js';
import { escapeHtml as e } from '../utils/helpers.js';
import { formatDateTime, formatRelative, formatTimeAgo, parseDate } from '../utils/dates.js';
import { openPopover, closePopover, isPopoverOpen } from '../ui/modals.js';
import { renderNotificationPanel } from '../ui/render.js';
import { icon } from '../../icons/icons.js';

const CHECK_INTERVAL = 60_000;
const LATE_AFTER = 5 * 60_000; // > 5 min tarde = "atrasado"
const MAX_NATIVE_BURST = 3; // más avisos atrasados que esto se agrupan en uno

/* ==========================================================================
 * Toasts
 * ========================================================================== */

const MAX_TOASTS = 4;
const TOAST_ICONS = { success: 'checkCircle', info: 'info', warning: 'alert', danger: 'alert', reminder: 'bell' };

/**
 * @param {string} message
 * @param {string | { type?, duration?, title?, action?: { label, onClick } }} [options]
 */
export function toast(message, options = {}) {
  const { type = 'info', duration = 4000, action, title } = typeof options === 'string' ? { type: options } : options;
  const root = document.getElementById('toast-root');
  if (!root) return () => {};

  while (root.children.length >= MAX_TOASTS) root.firstElementChild.remove();

  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'danger' || type === 'reminder' ? 'alert' : 'status');
  el.innerHTML = `
    ${icon(TOAST_ICONS[type] ?? 'info')}
    <span class="toast-message">${title ? `<strong>${e(title)}</strong>` : ''}${e(message)}</span>
    ${action ? `<button type="button" class="btn btn-ghost btn-sm toast-action">${e(action.label)}</button>` : ''}
    <button type="button" class="btn btn-icon btn-sm" data-toast-close aria-label="Cerrar aviso">${icon('x')}</button>`;

  let timer;
  let gone = false;
  const dismiss = () => {
    if (gone) return;
    gone = true;
    clearTimeout(timer);
    el.classList.add('is-leaving');
    el.addEventListener('animationend', () => el.remove(), { once: true });
    setTimeout(() => el.remove(), 400);
  };
  const start = () => {
    clearTimeout(timer);
    timer = setTimeout(dismiss, duration);
  };

  el.querySelector('[data-toast-close]').addEventListener('click', dismiss);
  el.querySelector('.toast-action')?.addEventListener('click', () => {
    action.onClick?.();
    dismiss();
  });
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('mouseleave', start);
  el.addEventListener('focusin', () => clearTimeout(timer));
  el.addEventListener('focusout', start);

  root.append(el);
  start();
  return dismiss;
}

/* ==========================================================================
 * Notification API (con fallback)
 * ========================================================================== */

export const isSupported = () => typeof window !== 'undefined' && 'Notification' in window;

export const permission = () => (isSupported() ? Notification.permission : 'unsupported');

/**
 * Pide permiso para notificaciones nativas. Si se concede, las activa en Ajustes.
 * Debe llamarse desde un gesto del usuario (clic), como exigen los navegadores.
 */
export async function requestPermission() {
  if (!isSupported()) return 'unsupported';
  let result = Notification.permission;
  if (result === 'default') {
    try {
      result = await Notification.requestPermission();
    } catch {
      result = Notification.permission;
    }
  }
  if (result === 'granted' && !store.getState().settings.notifications) {
    store.updateSettings({ notifications: true });
  }
  eventBus.emit('notifications:permission', { permission: result });
  return result;
}

/** ¿Se debe mostrar la notificación nativa ahora? */
const nativeEnabled = () => isSupported() && Notification.permission === 'granted' && store.getState().settings.notifications;

function faviconUrl() {
  return document.querySelector('link[rel="icon"]')?.href ?? undefined;
}

function showNative(task, { title, body }) {
  if (!nativeEnabled()) return false;
  try {
    const n = new Notification(title, {
      body,
      tag: `reminder-${task.id}`, // evita duplicados de la misma tarea
      icon: faviconUrl(),
      requireInteraction: false,
    });
    n.onclick = () => {
      window.focus();
      handlers.onOpenTask?.(task.id);
      n.close();
    };
    return true;
  } catch (err) {
    // Algunos navegadores móviles solo permiten notificaciones vía Service Worker.
    console.warn('[notifications] No se pudo mostrar la notificación nativa', err);
    return false;
  }
}

/* ==========================================================================
 * Sonido (Web Audio API)
 * ========================================================================== */

let audioCtx = null;

/** Crea/reanuda el AudioContext en un gesto del usuario (política de autoplay). */
export function unlockAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

/**
 * "Ding" suave: oscilador senoidal de 0,15 s con envolvente (ataque corto y
 * caída exponencial) y un leve descenso de tono, para que no resulte agresivo.
 */
export function playSound() {
  const ctx = unlockAudio();
  if (!ctx) return false;
  const t0 = ctx.currentTime + 0.01;
  const duration = 0.15;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(880, t0);
  osc.frequency.exponentialRampToValueAtTime(660, t0 + duration);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
  return true;
}

/* ==========================================================================
 * Disparo de recordatorios
 * ========================================================================== */

let handlers = {};

function reminderMessage(task, { late }) {
  const at = parseDate(task.reminderAt);
  const parts = [];
  if (late && at) parts.push(`Atrasado · era ${formatDateTime(at).toLowerCase()}`);
  if (task.dueDate) parts.push(`Vence: ${formatRelative(task.dueDate).toLowerCase()}`);
  if (task.description) parts.push(task.description.slice(0, 90));
  return { title: `⏰ ${task.title}`, body: parts.join(' · ') || 'Recordatorio de tarea' };
}

/**
 * Dispara el recordatorio de una tarea.
 * @param {object} task
 * @param {{ late?: boolean, native?: boolean, sound?: boolean, toast?: boolean }} [opts]
 */
export function fire(task, { late = false, native = true, sound = true, toast: showToast = true } = {}) {
  const message = reminderMessage(task, { late });
  const result = store.fireReminder(task.id, message);
  if (!result.ok) return false;

  if (native) showNative(task, message);
  if (showToast) {
    toast(message.body, {
      type: 'reminder',
      title: task.title,
      duration: 10_000,
      action: { label: 'Abrir', onClick: () => handlers.onOpenTask?.(task.id) },
    });
  }
  if (sound && store.getState().settings.sound) playSound();
  eventBus.emit('reminder:fired', { task, notification: result.notification });
  return true;
}

/** Aviso de prueba desde Ajustes: nativo (si procede) + toast + sonido. No se guarda en el historial. */
export function sendTestNotification() {
  const title = '⏰ Aviso de prueba';
  const body = 'Así te llegarán los recordatorios de Nexus Tasks.';
  let native = false;
  if (nativeEnabled()) {
    try {
      new Notification(title, { body, tag: 'nexus-test', icon: faviconUrl() });
      native = true;
    } catch {
      native = false;
    }
  }
  toast(body, { type: 'reminder', title: 'Aviso de prueba', duration: 5000 });
  if (store.getState().settings.sound) playSound();
  return { native };
}

/** Revisa los recordatorios vencidos y los dispara. Devuelve cuántos disparó. */
export function checkReminders(now = new Date()) {
  const due = store.getDueReminders(now);
  if (!due.length) {
    scheduleNext(now);
    return 0;
  }

  const late = due.filter((t) => now - new Date(t.reminderAt) > LATE_AFTER);
  const onTime = due.filter((t) => !late.includes(t));

  onTime.forEach((t) => fire(t));

  if (late.length > MAX_NATIVE_BURST) {
    // Muchos atrasados (p. ej. la app estuvo cerrada): se registran todos en el
    // historial, pero se avisa una sola vez para no saturar.
    late.forEach((t) => fire(t, { late: true, native: false, sound: false, toast: false }));
    const summary = `Tienes ${late.length} recordatorios atrasados. Revísalos en la campana.`;
    toast(summary, { type: 'reminder', duration: 10_000, action: { label: 'Ver', onClick: () => openPanelFromToast() } });
    if (nativeEnabled()) {
      try {
        new Notification('⏰ Recordatorios atrasados', { body: summary, tag: 'reminders-late', icon: faviconUrl() });
      } catch {
        /* sin notificación nativa */
      }
    }
    if (store.getState().settings.sound) playSound();
  } else {
    late.forEach((t, i) => fire(t, { late: true, sound: i === 0 && !onTime.length }));
  }

  scheduleNext(now);
  return due.length;
}

let intervalId = null;
let exactTimer = null;

/** Si el próximo recordatorio cae antes del siguiente ciclo, programa un aviso exacto. */
function scheduleNext(now = new Date()) {
  clearTimeout(exactTimer);
  const next = store.getNextReminder(now);
  if (!next) return;
  const wait = next.at - now;
  if (wait <= CHECK_INTERVAL) exactTimer = setTimeout(() => checkReminders(), Math.max(wait, 0) + 50);
}

/* ==========================================================================
 * Panel de la campana
 * ========================================================================== */

let panelAnchor = null;

function panelModel() {
  const { notifications, settings } = store.getState();
  const next = store.getNextReminder();
  return {
    items: notifications.map((n) => ({ ...n, ago: formatTimeAgo(n.createdAt) })),
    unread: notifications.filter((n) => !n.read).length,
    permission: permission(),
    nativeOn: settings.notifications,
    soundOn: settings.sound,
    next: next ? { title: next.task.title, when: formatDateTime(next.at) } : null,
  };
}

function renderPanelInto(container) {
  container.innerHTML = renderNotificationPanel(panelModel());
}

/** Abre/cierra el panel. El primer clic pide permiso (si aún no se decidió). */
export async function toggleNotificationPanel(anchor) {
  unlockAudio(); // aprovecha el gesto del usuario para habilitar el sonido
  if (isPopoverOpen()) {
    closePopover();
    return;
  }
  panelAnchor = anchor;
  openPopover(anchor, {
    className: 'notif-panel',
    label: 'Notificaciones',
    render: renderPanelInto,
    onClick: onPanelClick,
    onClose: () => {
      panelAnchor = null;
    },
  });
  if (!store.getState().meta.notificationsPrompted && isSupported()) {
    store.updateMeta({ notificationsPrompted: true });
    await requestPermission();
    refreshPanel();
  }
}

function openPanelFromToast() {
  const bell = document.querySelector('[data-action="toggle-notifications"]');
  if (bell && !isPopoverOpen()) toggleNotificationPanel(bell);
}

function refreshPanel() {
  const panel = document.querySelector('.popover.notif-panel');
  if (panel) renderPanelInto(panel);
}

async function onPanelClick(ev) {
  const el = ev.target.closest('[data-notif-action]');
  if (!el) return;
  const { notifAction, id, taskId } = el.dataset;
  switch (notifAction) {
    case 'read-all':
      store.markAllNotificationsRead();
      break;
    case 'clear':
      store.clearNotifications();
      break;
    case 'open':
      store.markNotificationRead(id);
      closePopover({ restoreFocus: false });
      if (taskId && store.getTask(taskId)) handlers.onOpenTask?.(taskId);
      else toast('La tarea de este aviso ya no existe.', 'info');
      return;
    case 'enable':
      await requestPermission();
      break;
    case 'settings':
      closePopover({ restoreFocus: false });
      handlers.onOpenSettings?.();
      return;
  }
  refreshPanel();
}

/** Actualiza el contador de la campana (sin re-pintar el topbar). */
function updateBadge(state = store.getState()) {
  const unread = state.notifications.filter((n) => !n.read).length;
  document.querySelectorAll('[data-bell-count]').forEach((el) => {
    el.textContent = unread > 9 ? '9+' : String(unread);
    el.hidden = unread === 0;
  });
  document.querySelectorAll('[data-action="toggle-notifications"]').forEach((btn) => {
    btn.setAttribute('aria-label', unread ? `Notificaciones: ${unread} sin leer` : 'Notificaciones');
    btn.classList.toggle('has-unread', unread > 0);
  });
}

/* ==========================================================================
 * Arranque
 * ========================================================================== */

/**
 * @param {{ onOpenTask?: (id) => void, onOpenSettings?: () => void }} [opts]
 */
export function initNotifications(opts = {}) {
  handlers = opts;

  // Contador y panel siempre al día.
  updateBadge();
  store.subscribe((state, change) => {
    updateBadge(state);
    if (panelAnchor) refreshPanel();
    if (change.type === 'task:updated' || change.type === 'task:added' || change.type === 'task:restored') {
      scheduleNext();
    }
  });

  // Clic en la campana (delegado: el topbar se re-pinta).
  document.addEventListener('click', (ev) => {
    const bell = ev.target.closest('[data-action="toggle-notifications"]');
    if (bell) toggleNotificationPanel(bell);
  });

  // Desbloquea el audio en la primera interacción (requisito de autoplay).
  const unlockOnce = () => unlockAudio();
  document.addEventListener('pointerdown', unlockOnce, { once: true });
  document.addEventListener('keydown', unlockOnce, { once: true });

  // Revisión: al cargar, cada 60 s y al volver a la pestaña.
  checkReminders();
  clearInterval(intervalId);
  intervalId = setInterval(() => checkReminders(), CHECK_INTERVAL);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkReminders();
  });
}

export function stopNotifications() {
  clearInterval(intervalId);
  clearTimeout(exactTimer);
  intervalId = null;
}
