/**
 * utils/validators.js
 * --------------------------------------------------------------------------
 * Propósito: Validación de datos del dominio (tareas y hábitos).
 *
 * API:
 *  - validateTask(task)                → { valid, errors: { campo: mensaje } }
 *  - validateTaskField(name, value)    → mensaje | null (para validación en vivo)
 *  - validateHabit(habit)              → { valid, errors }
 *  - TASK_STATUSES, TASK_PRIORITIES, TASK_CATEGORIES, TASK_LIMITS
 *
 * Las reglas coinciden con docs/DATA_MODEL.md. El formulario y el store usan
 * exactamente las mismas funciones, así que la validación en vivo y la final
 * nunca se contradicen.
 */

import { isValidDateKey, isValidDateTime } from './dates.js';

export const TASK_STATUSES = ['todo', 'in_progress', 'done'];
export const TASK_PRIORITIES = ['low', 'medium', 'high'];
export const TASK_CATEGORIES = ['trabajo', 'personal', 'estudio', 'salud', 'hogar', 'finanzas'];
export const TASK_LIMITS = { title: 120, description: 2000, tags: 8, tag: 24, subtasks: 30, subtask: 120 };

const isBlank = (v) => v == null || (typeof v === 'string' && v.trim() === '');
const result = (errors) => ({ valid: Object.keys(errors).length === 0, errors });

/** Reglas por campo. Cada una devuelve un mensaje de error o null. */
const TASK_RULES = {
  title(value) {
    const title = typeof value === 'string' ? value.trim() : '';
    if (!title) return 'El título es obligatorio.';
    if (title.length > TASK_LIMITS.title) return `Máximo ${TASK_LIMITS.title} caracteres (tienes ${title.length}).`;
    return null;
  },

  description(value) {
    if (isBlank(value)) return null;
    return String(value).length > TASK_LIMITS.description
      ? `Máximo ${TASK_LIMITS.description} caracteres.`
      : null;
  },

  category(value) {
    if (isBlank(value)) return null;
    return TASK_CATEGORIES.includes(value) ? null : 'Categoría no válida.';
  },

  priority(value) {
    if (value == null) return null;
    return TASK_PRIORITIES.includes(value) ? null : 'Prioridad no válida.';
  },

  status(value) {
    if (value == null) return null;
    return TASK_STATUSES.includes(value) ? null : 'Estado no válido.';
  },

  progress(value) {
    if (value == null) return null;
    const p = Number(value);
    return Number.isFinite(p) && p >= 0 && p <= 100 ? null : 'El progreso debe estar entre 0 y 100.';
  },

  dueDate(value) {
    if (isBlank(value)) return null;
    return isValidDateKey(value) ? null : 'Fecha no válida.';
  },

  reminderAt(value) {
    if (isBlank(value)) return null;
    return isValidDateTime(value) ? null : 'Fecha y hora no válidas.';
  },

  tags(value) {
    if (value == null) return null;
    if (!Array.isArray(value)) return 'Las etiquetas deben ser una lista.';
    if (value.length > TASK_LIMITS.tags) return `Máximo ${TASK_LIMITS.tags} etiquetas.`;
    if (value.some((t) => typeof t !== 'string' || !t.trim() || t.length > TASK_LIMITS.tag)) {
      return `Cada etiqueta debe tener entre 1 y ${TASK_LIMITS.tag} caracteres.`;
    }
    return null;
  },

  subtasks(value) {
    if (value == null) return null;
    if (!Array.isArray(value)) return 'Las subtareas deben ser una lista.';
    if (value.length > TASK_LIMITS.subtasks) return `Máximo ${TASK_LIMITS.subtasks} subtareas.`;
    const bad = value.findIndex(
      (s) => !s || typeof s.title !== 'string' || !s.title.trim() || s.title.length > TASK_LIMITS.subtask,
    );
    if (bad !== -1) return `La subtarea ${bad + 1} necesita un texto de 1 a ${TASK_LIMITS.subtask} caracteres.`;
    return null;
  },
};

/** Valida un solo campo (lo usa el formulario mientras escribes). */
export function validateTaskField(name, value) {
  const rule = TASK_RULES[name];
  return rule ? rule(value) : null;
}

/** Valida la tarea completa (o el resultado de aplicar un cambio). */
export function validateTask(task = {}) {
  const errors = {};
  for (const [name, rule] of Object.entries(TASK_RULES)) {
    // El título se valida siempre; el resto solo si el campo existe.
    if (name !== 'title' && !(name in task)) continue;
    const message = rule(task[name]);
    if (message) errors[name] = message;
  }
  return result(errors);
}

export function validateHabit(habit = {}) {
  const errors = {};
  const name = typeof habit.name === 'string' ? habit.name.trim() : '';
  if (!name) errors.name = 'El nombre es obligatorio.';
  else if (name.length > 60) errors.name = 'Máximo 60 caracteres.';

  if (habit.targetPerWeek != null) {
    const n = Number(habit.targetPerWeek);
    if (!Number.isInteger(n) || n < 1 || n > 7) errors.targetPerWeek = 'La meta semanal debe ser de 1 a 7 días.';
  }
  if (habit.color != null && !/^#[0-9a-f]{6}$/i.test(habit.color)) errors.color = 'Color no válido.';

  return result(errors);
}
