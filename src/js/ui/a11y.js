/**
 * ui/a11y.js
 * --------------------------------------------------------------------------
 * Propósito: Utilidades de accesibilidad compartidas.
 *
 *  announce(message)  Lee un mensaje a los lectores de pantalla (región
 *                     aria-live "polite" #a11y-live de index.html) sin moverle
 *                     el foco al usuario. Se usa para confirmar acciones hechas
 *                     con el teclado (p. ej. mover una tarjeta del Kanban).
 */

let timer = 0;

export function announce(message) {
  const region = document.getElementById('a11y-live');
  if (!region || !message) return;
  // Vaciar y volver a escribir garantiza que se repita el mismo mensaje.
  region.textContent = '';
  clearTimeout(timer);
  timer = setTimeout(() => {
    region.textContent = message;
  }, 60);
}
