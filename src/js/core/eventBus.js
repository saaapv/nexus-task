/**
 * core/eventBus.js
 * --------------------------------------------------------------------------
 * Propósito: Bus de eventos pub/sub simple para eventos de UI
 * (abrir un modal, mostrar un toast, cambiar de vista…).
 *
 * El estado de datos NO viaja por aquí: para eso está store.subscribe().
 *
 * API:
 *  - eventBus.on(event, handler)   → función para desuscribir
 *  - eventBus.off(event, handler)
 *  - eventBus.once(event, handler)
 *  - eventBus.emit(event, payload)
 *
 * Ejemplo:
 *  const off = eventBus.on('toast:show', ({ message }) => …);
 *  eventBus.emit('toast:show', { message: 'Guardado' });
 *  off();
 */

const listeners = new Map();

export const eventBus = {
  on(event, handler) {
    if (typeof handler !== 'function') throw new TypeError('eventBus.on: el handler debe ser una función');
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(handler);
    return () => this.off(event, handler);
  },

  off(event, handler) {
    const set = listeners.get(event);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) listeners.delete(event);
  },

  once(event, handler) {
    const off = this.on(event, (payload) => {
      off();
      handler(payload);
    });
    return off;
  },

  emit(event, payload) {
    const set = listeners.get(event);
    if (!set) return;
    // Copia: un handler puede desuscribirse durante el emit sin romper el bucle.
    for (const handler of [...set]) {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[eventBus] Error en un listener de "${event}"`, err);
      }
    }
  },
};
