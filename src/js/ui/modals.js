/**
 * ui/modals.js
 * --------------------------------------------------------------------------
 * Propósito: Capas superpuestas accesibles: modales y menús contextuales.
 *
 * Modal (en #modal-root):
 *  - role="dialog" + aria-modal + aria-labelledby
 *  - Focus trap: Tab / Shift+Tab nunca salen del modal
 *  - Se cierra con ESC, con clic fuera (en el fondo) o con [data-modal-close].
 *    beforeClose(reason) recibe 'escape' | 'backdrop' | 'button' | 'api'.
 *  - Al cerrar, el foco vuelve al elemento que lo abrió
 *  - Bloquea el scroll de la página y marca el resto como inert
 *
 * Menú contextual (⋮):
 *  - role="menu" / "menuitem", navegación con flechas, Home/End, ESC
 *  - Se posiciona junto al botón y se ajusta si no cabe en pantalla
 *
 * API:
 *  - openModal({ title, body, footer, size, onOpen, onClose, beforeClose }) → { element, close }
 *  - closeModal()
 *  - confirmDialog(message, { title, confirmLabel, danger }) → Promise<boolean>
 *  - isModalOpen()
 *  - openMenu(anchor, items) · closeMenu()
 *      items: [{ label, icon, onSelect, danger?, disabled?, checked? } | 'separator']
 *  - openPopover(anchor, { render, onClick, onClose, className, label }) · closePopover() · isPopoverOpen()
 *      Panel no modal anclado a un botón (p. ej. notificaciones). ESC y clic
 *      fuera lo cierran; el foco vuelve al botón.
 */

import { escapeHtml as e } from '../utils/helpers.js';
import { icon } from '../../icons/icons.js';
import { prefersReducedMotion, lockScroll } from './animations.js';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

// Respeta tanto el sistema como la preferencia de Ajustes.
const reducedMotion = () => prefersReducedMotion();

/* ==========================================================================
 * Modal
 * ========================================================================== */

let active = null; // { backdrop, dialog, options, returnFocus, onKeydown }
let modalCounter = 0;

function getModalRoot() {
  let root = document.getElementById('modal-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'modal-root';
    document.body.append(root);
  }
  return root;
}

function focusableIn(container) {
  return [...container.querySelectorAll(FOCUSABLE)].filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  );
}

function setBackgroundInert(inert) {
  for (const id of ['app']) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (inert) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }
  document.documentElement.classList.toggle('modal-open', inert);
  lockScroll(inert); // pausa el smooth scroll (Lenis) bajo el modal
}

function trapFocus(event) {
  if (event.key !== 'Tab' || !active) return;
  const items = focusableIn(active.dialog);
  if (!items.length) {
    event.preventDefault();
    active.dialog.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && (document.activeElement === first || !active.dialog.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !active.dialog.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Abre un modal. `body` y `footer` son HTML (escapa los datos del usuario antes).
 * `beforeClose()` puede devolver false para impedir el cierre (p. ej. cambios sin guardar).
 */
export function openModal({ title = '', body = '', footer = '', size = 'md', onOpen, onClose, beforeClose } = {}) {
  if (active) closeModal({ force: true, silent: true });
  closeMenu();

  const id = `modal-title-${++modalCounter}`;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal modal-${size}" role="dialog" aria-modal="true" aria-labelledby="${id}" tabindex="-1">
      <header class="modal-header">
        <h2 class="modal-title" id="${id}">${e(title)}</h2>
        <button type="button" class="btn btn-icon btn-sm" data-modal-close aria-label="Cerrar">${icon('x')}</button>
      </header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-footer">${footer}</footer>` : ''}
    </div>`;

  const dialog = backdrop.querySelector('.modal');
  const returnFocus = document.activeElement;

  // Clic fuera: solo si el clic empieza Y termina en el fondo (no al seleccionar texto y soltar fuera).
  let downOnBackdrop = false;
  backdrop.addEventListener('mousedown', (ev) => {
    downOnBackdrop = ev.target === backdrop;
  });
  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop && downOnBackdrop) closeModal({ reason: 'backdrop' });
    if (ev.target.closest('[data-modal-close]')) closeModal({ reason: 'button' });
  });

  const onKeydown = (ev) => {
    if (ev.key === 'Escape' && !document.querySelector('.context-menu')) {
      ev.preventDefault();
      closeModal({ reason: 'escape' });
    } else {
      trapFocus(ev);
    }
  };

  active = { backdrop, dialog, options: { onClose, beforeClose }, returnFocus, onKeydown };
  getModalRoot().append(backdrop);
  document.addEventListener('keydown', onKeydown, true);
  setBackgroundInert(true);

  onOpen?.(dialog);

  // Un cuerpo largo sin controles (p. ej. la ayuda de atajos) debe poder
  // desplazarse con el teclado: se hace enfocable como región con nombre.
  const bodyEl = dialog.querySelector('.modal-body');
  if (bodyEl && !bodyEl.querySelector(FOCUSABLE)) {
    bodyEl.tabIndex = 0;
    bodyEl.setAttribute('role', 'region');
    bodyEl.setAttribute('aria-labelledby', id);
  }

  const target =
    dialog.querySelector('[autofocus]') ||
    dialog.querySelector('.modal-body ' + FOCUSABLE) ||
    dialog.querySelector('.modal-footer .btn-primary, .modal-footer .btn-danger') ||
    dialog;
  requestAnimationFrame(() => target.focus());

  return { element: dialog, close: closeModal };
}

/**
 * Cierra el modal activo.
 * @param {{ force?: boolean, silent?: boolean, result?: any, reason?: string }} [opts]
 */
export function closeModal({ force = false, silent = false, result, reason = 'api' } = {}) {
  if (!active) return false;
  if (!force && active.options.beforeClose?.(reason) === false) {
    // Feedback visual: el modal "tiembla" para indicar que no se cerró.
    active.dialog.classList.remove('shake');
    void active.dialog.offsetWidth;
    active.dialog.classList.add('shake');
    return false;
  }

  const { backdrop, options, returnFocus, onKeydown } = active;
  active = null;
  document.removeEventListener('keydown', onKeydown, true);
  setBackgroundInert(false);

  const finish = () => backdrop.remove();
  if (silent || reducedMotion()) finish();
  else {
    backdrop.classList.add('is-closing');
    backdrop.addEventListener('animationend', finish, { once: true });
    setTimeout(finish, 300);
  }

  if (!silent) options.onClose?.(result);
  if (returnFocus && document.contains(returnFocus)) returnFocus.focus({ preventScroll: true });
  return true;
}

export const isModalOpen = () => Boolean(active);

/** Diálogo de confirmación accesible. */
export function confirmDialog(message, { title = '¿Estás seguro?', confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger = false } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    openModal({
      title,
      size: 'sm',
      body: `<p>${e(message)}</p>`,
      footer: `
        <button type="button" class="btn btn-ghost" data-modal-close>${e(cancelLabel)}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${e(confirmLabel)}</button>`,
      onOpen: (dialog) => {
        dialog.querySelector('[data-confirm]').addEventListener('click', () => {
          answer = true;
          closeModal();
        });
      },
      onClose: () => resolve(answer),
    });
  });
}

/* ==========================================================================
 * Menú contextual
 * ========================================================================== */

let menu = null; // { element, anchor, onDocPointer, onKeydown }

/**
 * Abre un menú junto a `anchor`.
 * @param {HTMLElement} anchor
 * @param {Array<object|'separator'>} items
 */
export function openMenu(anchor, items) {
  const wasOpenForAnchor = menu?.anchor === anchor;
  closeMenu({ restoreFocus: false });
  if (wasOpenForAnchor) {
    anchor.focus();
    return; // segundo clic en el mismo botón = cerrar
  }

  const element = document.createElement('div');
  element.className = 'context-menu';
  element.setAttribute('role', 'menu');
  element.setAttribute('aria-label', anchor.getAttribute('aria-label') ?? 'Acciones');

  const actions = [];
  element.innerHTML = items
    .map((item) => {
      if (item === 'separator') return '<div class="context-menu-sep" role="separator"></div>';
      actions.push(item);
      const idx = actions.length - 1;
      return `
        <button type="button" role="menuitem" class="context-menu-item ${item.danger ? 'is-danger' : ''} ${item.checked ? 'is-checked' : ''}"
          data-menu-index="${idx}" tabindex="-1" ${item.disabled ? 'aria-disabled="true" disabled' : ''}>
          ${item.icon ? icon(item.icon) : ''}<span>${e(item.label)}</span>${item.checked ? `<span class="context-menu-check">${icon('check')}</span>` : ''}
        </button>`;
    })
    .join('');

  (document.querySelector('.modal-backdrop') ?? document.body).append(element);
  position(element, anchor);
  anchor.setAttribute('aria-expanded', 'true');

  const buttons = () => [...element.querySelectorAll('.context-menu-item:not([disabled])')];
  const focusAt = (i) => {
    const list = buttons();
    if (list.length) list[(i + list.length) % list.length].focus();
  };

  element.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-menu-index]');
    if (!btn || btn.disabled) return;
    const item = actions[Number(btn.dataset.menuIndex)];
    closeMenu();
    item.onSelect?.();
  });

  const onKeydown = (ev) => {
    const list = buttons();
    const i = list.indexOf(document.activeElement);
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      closeMenu();
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      focusAt(i + 1);
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      focusAt(i - 1);
    } else if (ev.key === 'Home') {
      ev.preventDefault();
      focusAt(0);
    } else if (ev.key === 'End') {
      ev.preventDefault();
      focusAt(list.length - 1);
    } else if (ev.key === 'Tab') {
      closeMenu({ restoreFocus: false });
    }
  };

  const onDocPointer = (ev) => {
    if (!element.contains(ev.target) && !anchor.contains(ev.target)) closeMenu({ restoreFocus: false });
  };

  const onViewportChange = () => closeMenu({ restoreFocus: false });

  document.addEventListener('keydown', onKeydown, true);
  document.addEventListener('pointerdown', onDocPointer, true);
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('scroll', onViewportChange, true);

  menu = { element, anchor, onKeydown, onDocPointer, onViewportChange };
  requestAnimationFrame(() => focusAt(0));
}

export function closeMenu({ restoreFocus = true } = {}) {
  if (!menu) return;
  const { element, anchor, onKeydown, onDocPointer, onViewportChange } = menu;
  menu = null;
  document.removeEventListener('keydown', onKeydown, true);
  document.removeEventListener('pointerdown', onDocPointer, true);
  window.removeEventListener('resize', onViewportChange);
  window.removeEventListener('scroll', onViewportChange, true);
  element.remove();
  if (document.contains(anchor)) {
    anchor.setAttribute('aria-expanded', 'false');
    if (restoreFocus) anchor.focus({ preventScroll: true });
  }
}

function position(element, anchor) {
  const r = anchor.getBoundingClientRect();
  const margin = 8;
  element.style.position = 'fixed';
  element.style.visibility = 'hidden';
  const { width, height } = element.getBoundingClientRect();

  let left = r.right - width;
  if (left < margin) left = Math.min(r.left, window.innerWidth - width - margin);
  let top = r.bottom + 6;
  if (top + height > window.innerHeight - margin) top = Math.max(margin, r.top - height - 6);

  element.style.left = `${Math.max(margin, left)}px`;
  element.style.top = `${top}px`;
  element.style.visibility = '';
}

/* ==========================================================================
 * Popover (panel anclado, no modal)
 * ========================================================================== */

let popover = null; // { element, anchor, opts, cleanup }

export const isPopoverOpen = () => Boolean(popover);

/**
 * @param {HTMLElement} anchor
 * @param {{ render: (el) => void, onClick?: (ev) => void, onClose?: () => void, className?: string, label?: string }} opts
 */
export function openPopover(anchor, opts) {
  closePopover({ restoreFocus: false });
  closeMenu({ restoreFocus: false });

  const element = document.createElement('div');
  element.className = `popover ${opts.className ?? ''}`;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', opts.label ?? 'Panel');
  element.tabIndex = -1;
  document.body.append(element);
  opts.render(element);
  placePopover(element, anchor);
  anchor.setAttribute('aria-expanded', 'true');

  const onKeydown = (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closePopover();
    }
  };
  const onPointer = (ev) => {
    if (!element.contains(ev.target) && !anchor.contains(ev.target)) closePopover({ restoreFocus: false });
  };
  const onResize = () => placePopover(element, anchor);
  const onClick = (ev) => opts.onClick?.(ev);

  document.addEventListener('keydown', onKeydown, true);
  document.addEventListener('pointerdown', onPointer, true);
  window.addEventListener('resize', onResize);
  element.addEventListener('click', onClick);

  popover = {
    element,
    anchor,
    opts,
    cleanup: () => {
      document.removeEventListener('keydown', onKeydown, true);
      document.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('resize', onResize);
    },
  };
  requestAnimationFrame(() => (element.querySelector(FOCUSABLE) ?? element).focus({ preventScroll: true }));
  return element;
}

export function closePopover({ restoreFocus = true } = {}) {
  if (!popover) return;
  const { element, anchor, opts, cleanup } = popover;
  popover = null;
  cleanup();
  element.remove();
  // El topbar puede haberse re-pintado: busca de nuevo el botón si el original ya no está.
  const target = document.contains(anchor)
    ? anchor
    : document.querySelector(`[data-action="${anchor.dataset.action}"]`);
  target?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) target?.focus({ preventScroll: true });
  opts.onClose?.();
}

function placePopover(element, anchor) {
  const r = anchor.getBoundingClientRect();
  const margin = 8;
  const width = Math.min(380, window.innerWidth - margin * 2);
  element.style.position = 'fixed';
  element.style.width = `${width}px`;
  let left = r.right - width;
  left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
  element.style.left = `${left}px`;
  element.style.top = `${r.bottom + 8}px`;
  element.style.maxHeight = `${window.innerHeight - r.bottom - 24}px`;
}
