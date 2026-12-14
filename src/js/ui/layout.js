/**
 * ui/layout.js
 * --------------------------------------------------------------------------
 * Propósito: Modo de la navegación lateral según el ancho de pantalla.
 *
 *   desktop (> 1200px)   sidebar completo; se puede contraer a iconos (rail).
 *                        La preferencia la guarda app.js (settings.sidebarCollapsed).
 *   tablet  (768–1200)   rail de iconos; ☰ lo despliega ENCIMA del contenido.
 *   mobile  (< 768px)    oculto; ☰ del topbar lo abre como cajón (drawer).
 *
 * Expone el estado en <html>:  data-layout · .nav-rail · .nav-open
 *
 * Accesibilidad del cajón / overlay:
 *  - Los botones que lo controlan llevan aria-controls="sidebar" y aria-expanded.
 *  - Al abrirlo el foco entra en él; Tab queda atrapado dentro; Esc, la capa
 *    oscura o elegir una sección lo cierran y el foco vuelve al botón ☰.
 *  - El resto de la página queda `inert` mientras está abierto.
 */

const desktopQuery = window.matchMedia('(min-width: 1200.02px)');
const mobileQuery = window.matchMedia('(max-width: 767.98px)');

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

let collapsed = false;
let open = false;
let returnFocus = null;
let onCollapse = () => {};

const html = document.documentElement;
const sidebar = () => document.getElementById('sidebar');
const main = () => document.querySelector('.app-main');

/** @returns {'desktop'|'tablet'|'mobile'} */
export function layoutMode() {
  if (desktopQuery.matches) return 'desktop';
  if (mobileQuery.matches) return 'mobile';
  return 'tablet';
}

export const isNavOverlay = () => layoutMode() !== 'desktop';
export const isNavOpen = () => open;

function apply() {
  const mode = layoutMode();
  if (mode === 'desktop') open = false; // en escritorio nunca es overlay
  html.dataset.layout = mode;
  html.classList.toggle('nav-open', open);
  html.classList.toggle('nav-rail', (mode === 'desktop' && collapsed) || (mode === 'tablet' && !open));

  const content = main();
  if (content) {
    if (open) content.setAttribute('inert', '');
    else content.removeAttribute('inert');
  }
  // En mobile cerrado, el sidebar está fuera de pantalla: que no se lea.
  const side = sidebar();
  if (side) {
    if (mode === 'mobile' && !open) side.setAttribute('aria-hidden', 'true');
    else side.removeAttribute('aria-hidden');
  }
  syncToggles();
}

/** Actualiza etiquetas y aria-expanded de los botones (tras cada re-render). */
export function syncToggles() {
  const mode = layoutMode();
  const expanded = mode === 'desktop' ? !collapsed : open;
  for (const btn of document.querySelectorAll('[data-action="toggle-sidebar"]')) {
    btn.setAttribute('aria-controls', 'sidebar');
    btn.setAttribute('aria-expanded', String(expanded));
    let label;
    if (btn.classList.contains('menu-btn')) label = open ? 'Cerrar menú' : 'Abrir menú';
    else if (mode === 'desktop') label = collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral';
    else label = open ? 'Cerrar menú' : 'Abrir menú';
    btn.setAttribute('aria-label', label);
    if (btn.dataset.tooltip !== undefined) btn.dataset.tooltip = label;
    btn.classList.toggle('is-collapsed', mode === 'desktop' ? collapsed : !open);
  }
}

function focusables() {
  return [...(sidebar()?.querySelectorAll(FOCUSABLE) ?? [])].filter((el) => el.getClientRects().length);
}

export function openNav() {
  if (!isNavOverlay() || open) return;
  returnFocus = document.activeElement;
  open = true;
  apply();
  // Foco al enlace de la sección actual (o al primero).
  requestAnimationFrame(() => {
    const target = sidebar()?.querySelector('[aria-current="page"]') ?? focusables()[0];
    target?.focus({ preventScroll: true });
  });
}

export function closeNav({ restoreFocus = true } = {}) {
  if (!open) return;
  open = false;
  apply();
  if (restoreFocus) {
    const back = returnFocus?.isConnected ? returnFocus : document.querySelector('.menu-btn, .sidebar-toggle');
    back?.focus({ preventScroll: true });
  }
  returnFocus = null;
}

export function toggleSidebar() {
  if (layoutMode() === 'desktop') {
    collapsed = !collapsed;
    apply();
    onCollapse(collapsed);
  } else if (open) closeNav();
  else openNav();
}

function onKeydown(event) {
  if (!open) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeNav();
    return;
  }
  if (event.key !== 'Tab') return;
  const items = focusables();
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  } else if (!sidebar().contains(document.activeElement)) {
    event.preventDefault();
    first.focus();
  }
}

function onClick(event) {
  const toggle = event.target.closest('[data-action="toggle-sidebar"]');
  if (toggle) {
    event.preventDefault();
    toggleSidebar();
    return;
  }
  if (event.target.closest('.nav-scrim')) {
    closeNav();
    return;
  }
  // Elegir una sección (o una acción) dentro del cajón lo cierra.
  // Un enlace lleva el foco a la vista nueva; una acción (nueva tarea, ajustes)
  // abre un modal, que devolverá el foco al botón ☰ al cerrarse.
  if (open && event.target.closest('#sidebar a[href]')) closeNav({ restoreFocus: false });
  else if (open && event.target.closest('#sidebar [data-action]')) closeNav({ restoreFocus: true });
}

/**
 * @param {{ collapsed?: boolean, onCollapseChange?: (collapsed: boolean) => void }} [opts]
 */
export function initLayout({ collapsed: initial = false, onCollapseChange } = {}) {
  collapsed = Boolean(initial);
  if (onCollapseChange) onCollapse = onCollapseChange;
  const onModeChange = () => {
    if (!isNavOverlay()) open = false;
    apply();
  };
  desktopQuery.addEventListener('change', onModeChange);
  mobileQuery.addEventListener('change', onModeChange);
  document.addEventListener('keydown', onKeydown, true);
  document.addEventListener('click', onClick, true);
  apply();
}

/** Sincroniza la preferencia guardada (p. ej. tras restablecer datos). */
export function setCollapsed(value) {
  if (Boolean(value) === collapsed) return;
  collapsed = Boolean(value);
  apply();
}
