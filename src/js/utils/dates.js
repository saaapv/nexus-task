/**
 * utils/dates.js
 * --------------------------------------------------------------------------
 * Propósito: Utilidades de fecha basadas en date-fns (locale español).
 *
 * Convenciones del proyecto:
 *  - Días ("date key"): "YYYY-MM-DD" en hora local, sin zona horaria.
 *    Se usa para fechas límite y para el historial de hábitos.
 *  - Momentos exactos: ISO 8601 (createdAt, completedAt…).
 *
 * API:
 *  - toDateKey(date)                → "2026-12-12"
 *  - todayKey()                     → clave de hoy
 *  - parseDate(value)               → Date | null (acepta Date, ISO o date key)
 *  - isValidDateKey(value)          → boolean
 *  - isToday(value)                 → boolean
 *  - isOverdue(dueDate, { done })   → boolean (vencida y no completada)
 *  - formatRelative(value, base)    → "Hoy", "Mañana", "Ayer", "en 3 días", "hace 2 días", "12 dic"
 *  - formatTimeAgo(value)           → "hace 5 minutos"
 *  - formatDate(value, pattern)     → texto con formato date-fns
 *  - addDaysKey(key, n), daysBetween(a, b)
 *  - isValidDateTime(value)         → boolean ("YYYY-MM-DDTHH:mm")
 *  - toDateTimeInput(date)          → "2026-12-12T18:30" (para <input type="datetime-local">)
 *  - formatDateTime(value)          → "Hoy, 18:30" · "Mañana, 09:00" · "lun 14 dic, 18:30"
 *  - dateGroup(dueDate, opts)       → 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'none'
 *
 * date-fns llega por npm con Vite, o por CDN con el import map de index.html.
 */

import {
  format,
  parseISO,
  isValid,
  isToday as fnsIsToday,
  isBefore,
  startOfDay,
  addDays,
  differenceInCalendarDays,
  formatDistanceToNow,
  isSameWeek,
} from 'date-fns';
import { es } from 'date-fns/locale/es';

const DATE_KEY = 'yyyy-MM-dd';
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Convierte Date | ISO | date key en Date. Devuelve null si no es válida. */
export function parseDate(value) {
  if (value == null || value === '') return null;
  if (value instanceof Date) return isValid(value) ? value : null;
  if (typeof value === 'number') {
    const d = new Date(value);
    return isValid(d) ? d : null;
  }
  // parseISO interpreta "YYYY-MM-DD" como medianoche LOCAL (no UTC), que es lo que queremos.
  const d = parseISO(String(value));
  return isValid(d) ? d : null;
}

export function toDateKey(value = new Date()) {
  const d = parseDate(value);
  return d ? format(d, DATE_KEY) : null;
}

export const todayKey = () => toDateKey(new Date());

export function isValidDateKey(value) {
  if (typeof value !== 'string' || !DATE_KEY_RE.test(value)) return false;
  const d = parseISO(value);
  return isValid(d) && format(d, DATE_KEY) === value; // descarta 2026-02-30
}

export function isToday(value) {
  const d = parseDate(value);
  return d ? fnsIsToday(d) : false;
}

/**
 * true si la fecha límite ya pasó (antes de hoy) y la tarea no está terminada.
 * Una tarea que vence hoy NO está vencida.
 */
export function isOverdue(dueDate, { done = false, now = new Date() } = {}) {
  if (done) return false;
  const d = parseDate(dueDate);
  return d ? isBefore(startOfDay(d), startOfDay(now)) : false;
}

export function daysBetween(a, b) {
  const da = parseDate(a);
  const db = parseDate(b);
  return da && db ? differenceInCalendarDays(da, db) : null;
}

export function addDaysKey(key, n) {
  const d = parseDate(key);
  return d ? toDateKey(addDays(d, n)) : null;
}

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Fecha relativa a `base` en días naturales, pensada para fechas límite:
 *   0 → "Hoy" · 1 → "Mañana" · -1 → "Ayer"
 *   2..6 → "en 3 días" · -2..-6 → "hace 3 días"
 *   resto → "12 dic" (o "12 dic 2027" si es de otro año)
 */
export function formatRelative(value, base = new Date()) {
  const d = parseDate(value);
  if (!d) return '';
  const diff = differenceInCalendarDays(d, base);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Mañana';
  if (diff === -1) return 'Ayer';
  if (diff > 1 && diff < 7) return `en ${diff} días`;
  if (diff < -1 && diff > -7) return `hace ${-diff} días`;
  const sameYear = d.getFullYear() === base.getFullYear();
  return format(d, sameYear ? 'd MMM' : 'd MMM yyyy', { locale: es }).replace('.', '');
}

/** "hace 5 minutos", "en 2 horas". */
export function formatTimeAgo(value) {
  const d = parseDate(value);
  return d ? formatDistanceToNow(d, { addSuffix: true, locale: es }) : '';
}

/** Formato libre con patrones de date-fns: formatDate(d, "EEEE d 'de' MMMM"). */
export function formatDate(value, pattern = "EEEE d 'de' MMMM") {
  const d = parseDate(value);
  return d ? capitalize(format(d, pattern, { locale: es })) : '';
}

const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/** Fecha y hora local en el formato de <input type="datetime-local">. */
export function isValidDateTime(value) {
  if (typeof value !== 'string' || !DATETIME_RE.test(value)) return false;
  const d = parseISO(value);
  return isValid(d) && format(d, "yyyy-MM-dd'T'HH:mm") === value.slice(0, 16);
}

export function toDateTimeInput(value = new Date()) {
  const d = parseDate(value);
  return d ? format(d, "yyyy-MM-dd'T'HH:mm") : '';
}

/** "Hoy, 18:30" · "Mañana, 09:00" · "lun 14 dic, 18:30". */
export function formatDateTime(value, base = new Date()) {
  const d = parseDate(value);
  if (!d) return '';
  const diff = differenceInCalendarDays(d, base);
  const time = format(d, 'HH:mm');
  if (diff === 0) return `Hoy, ${time}`;
  if (diff === 1) return `Mañana, ${time}`;
  if (diff === -1) return `Ayer, ${time}`;
  const sameYear = d.getFullYear() === base.getFullYear();
  return `${format(d, sameYear ? 'EEE d MMM' : 'd MMM yyyy', { locale: es }).replace(/\./g, '')}, ${time}`;
}

/**
 * Grupo de una fecha límite para la vista de lista:
 *   overdue (antes de hoy) · today · tomorrow · week (resto de esta semana)
 *   later (después de esta semana) · none (sin fecha)
 */
export function dateGroup(dueDate, { now = new Date(), weekStartsOn = 1 } = {}) {
  const d = parseDate(dueDate);
  if (!d) return 'none';
  const diff = differenceInCalendarDays(d, now);
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  return isSameWeek(d, now, { weekStartsOn }) ? 'week' : 'later';
}
