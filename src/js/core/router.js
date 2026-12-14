/**
 * core/router.js
 * --------------------------------------------------------------------------
 * Propósito: Router de vistas basado en hash (#/dashboard, #/board…).
 * No necesita configuración de servidor y funciona con python -m http.server.
 *
 * API:
 *  - router.register(name, view)   el orden de registro es el orden del menú
 *  - router.start()                escucha hashchange y resuelve la ruta inicial
 *  - router.go(name)               navega a una vista
 *  - router.current                { name, view } | null
 *  - router.routes()               [[name, view], …]
 *  - router.onChange(fn)           fn({ current, previous }) → función para desuscribir
 *
 * Una "vista" es un objeto con: { title, icon, mount(root), update?(state), unmount?() }
 */

const routes = new Map();
const listeners = new Set();
let fallback = null;
let current = null;
let started = false;

function parseHash() {
  const [name = ''] = location.hash.replace(/^#\/?/, '').split(/[/?]/);
  return decodeURIComponent(name);
}

function resolve() {
  let name = parseHash();
  if (!routes.has(name)) {
    name = fallback ?? routes.keys().next().value;
    if (!name) return;
    history.replaceState(null, '', `#/${name}`);
  }
  if (current?.name === name) return;
  const previous = current;
  current = { name, view: routes.get(name) };
  for (const fn of [...listeners]) fn({ current, previous });
}

export const router = {
  register(name, view) {
    routes.set(name, view);
    if (!fallback) fallback = name;
    return this;
  },

  start() {
    if (started) return;
    started = true;
    window.addEventListener('hashchange', resolve);
    resolve();
  },

  go(name) {
    if (!routes.has(name)) return console.warn(`[router] Ruta desconocida: ${name}`);
    if (parseHash() !== name) location.hash = `#/${name}`;
  },

  get current() {
    return current;
  },

  routes() {
    return [...routes.entries()];
  },

  onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
