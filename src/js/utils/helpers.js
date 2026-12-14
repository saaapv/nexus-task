/**
 * utils/helpers.js
 * --------------------------------------------------------------------------
 * Propósito: Utilidades genéricas sin dependencias del dominio.
 *
 * API:
 *  - uuid()                         → string único (UUID v4)
 *  - debounce(fn, wait)             → función con .flush() y .cancel()
 *  - throttle(fn, wait)             → función limitada a 1 llamada por intervalo
 *  - formatNumber(value, options)   → "1.234", "45 %", "1,5 mil"
 *  - clamp(value, min, max)         → número dentro del rango
 *  - escapeHtml(text)               → texto seguro para insertar en HTML
 */

/** UUID v4. Usa crypto.randomUUID si existe (contextos seguros) y si no, un fallback. */
export function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // versión 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variante RFC 4122
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Retrasa la ejecución hasta que pasen `wait` ms sin nuevas llamadas.
 * La función devuelta expone .flush() (ejecuta ya lo pendiente) y .cancel().
 */
export function debounce(fn, wait = 200) {
  let timer = null;
  let lastArgs = null;

  function debounced(...args) {
    lastArgs = args;
    clearTimeout(timer);
    timer = setTimeout(run, wait);
  }

  function run() {
    timer = null;
    const args = lastArgs;
    lastArgs = null;
    if (args) fn(...args);
  }

  debounced.flush = () => {
    if (timer !== null) {
      clearTimeout(timer);
      run();
    }
  };
  debounced.cancel = () => {
    clearTimeout(timer);
    timer = null;
    lastArgs = null;
  };
  debounced.pending = () => timer !== null;

  return debounced;
}

/**
 * Ejecuta como máximo una vez cada `wait` ms (primera llamada inmediata,
 * y una llamada final con los últimos argumentos).
 */
export function throttle(fn, wait = 200) {
  let last = 0;
  let timer = null;
  let lastArgs = null;

  return function throttled(...args) {
    const now = Date.now();
    const remaining = wait - (now - last);
    lastArgs = args;
    if (remaining <= 0) {
      clearTimeout(timer);
      timer = null;
      last = now;
      fn(...args);
    } else if (!timer) {
      timer = setTimeout(() => {
        last = Date.now();
        timer = null;
        fn(...lastArgs);
      }, remaining);
    }
  };
}

const LOCALE = 'es-CO';

/**
 * Formatea números con el locale de la app.
 *   formatNumber(1234.5)                         → "1.234,5"
 *   formatNumber(0.45, { style: 'percent' })     → "45 %"
 *   formatNumber(1500, { notation: 'compact' })  → "1,5 mil"
 */
export function formatNumber(value, options = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1, ...options }).format(n);
}

export function clamp(value, min, max) {
  return Math.min(Math.max(Number(value), min), max);
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapa texto del usuario antes de insertarlo como HTML. */
export function escapeHtml(text = '') {
  return String(text ?? '').replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}
