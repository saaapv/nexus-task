/**
 * modules/reminders.js
 * --------------------------------------------------------------------------
 * Propósito: Punto de referencia del dominio de recordatorios.
 *
 * Desde la fase 6 los recordatorios viven en cada tarea (`task.reminderAt`,
 * `task.reminderFired`, `task.reminderFiredAt`) y no en una colección aparte.
 *
 * Dónde está cada pieza:
 *  - Datos y reglas    core/store.js
 *                      getDueReminders · getNextReminder · fireReminder
 *                      (cambiar reminderAt en updateTask lo vuelve a dejar pendiente)
 *  - Avisos            modules/notifications.js
 *                      checkReminders (al cargar, cada 60 s y al volver a la pestaña),
 *                      fire → Notification nativa + toast + sonido + historial
 *  - Formulario        ui/forms.js (campo "Recordatorio" y atajos En 5 min / 1 h / Mañana)
 *
 * Reservado para una vista futura de "Recordatorios" (agenda de próximos avisos).
 */

export {};
