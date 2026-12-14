/**
 * modules/habits.js
 * --------------------------------------------------------------------------
 * Propósito: Dominio de hábitos en la interfaz.
 *
 * Contiene:
 *  - Acciones globales (delegación en document):
 *      [data-habit-action="toggle-today"]   marcar hoy (panel)
 *      [data-habit-action="toggle-day"]     marcar un día de los últimos 7
 *      [data-habit-action="edit" | "delete"]
 *      [data-action="new-habit"]
 *  - Vista Hábitos: tarjetas con botón "Hecho hoy", racha 🔥, récord, meta
 *    semanal y heatmap de los últimos 30 días (cada día se puede marcar).
 *
 * API:
 *  - initHabitActions()
 *  - habitsView: { title, icon, mount(root), update(state), unmount() }
 */

import { store } from '../core/store.js';
import { renderHabits, renderEmptyState } from '../ui/render.js';
import { openHabitForm } from '../ui/forms.js';
import { confirmDialog } from '../ui/modals.js';
import { staggerIn, flash } from '../ui/animations.js';
import { todayKey, addDaysKey, formatDate } from '../utils/dates.js';
import { toast } from './notifications.js';
import { icon } from '../../icons/icons.js';

const INITIALS = ['D', 'L', 'M', 'X', 'J', 'V', 'S']; // índice = getDay()
const HEATMAP_DAYS = 30;

const dayOfWeek = (key) => new Date(`${key}T12:00:00`).getDay();

function weekKeys(weekStartsOn = 1) {
  const offset = (new Date().getDay() - weekStartsOn + 7) % 7;
  const start = addDaysKey(todayKey(), -offset);
  return Array.from({ length: 7 }, (_, i) => addDaysKey(start, i));
}

/** Últimos 30 días alineados por día de la semana (columna = día). */
function heatmapModel(habit, weekStartsOn) {
  const today = todayKey();
  const first = addDaysKey(today, -(HEATMAP_DAYS - 1));
  return {
    weekdays: Array.from({ length: 7 }, (_, i) => INITIALS[(weekStartsOn + i) % 7]),
    offset: (dayOfWeek(first) - weekStartsOn + 7) % 7,
    days: Array.from({ length: HEATMAP_DAYS }, (_, i) => {
      const key = addDaysKey(first, i);
      return {
        key,
        label: formatDate(key, "EEEE d 'de' MMMM"),
        done: Boolean(habit.history[key]),
        isToday: key === today,
      };
    }),
  };
}

function buildModel(state) {
  const today = todayKey();
  const { weekStartsOn } = state.settings;
  const week = weekKeys(weekStartsOn);
  return {
    habits: state.habits.map((h) => ({
      ...h,
      doneToday: Boolean(h.history[today]),
      streak: store.computeStreak(h),
      record: store.computeLongestStreak(h),
      weekCount: week.filter((k) => h.history[k]).length,
      heatmap: heatmapModel(h, weekStartsOn),
    })),
  };
}

const MILESTONES = [3, 7, 14, 21, 30, 50, 100];

function toggle(id, date) {
  const result = store.toggleHabitDay(id, date);
  if (!result.ok) return;
  if (result.done && date === todayKey()) {
    toast(
      MILESTONES.includes(result.streak) ? `🔥 ¡${result.streak} días seguidos!` : `Hecho hoy · racha de ${result.streak} ${result.streak === 1 ? 'día' : 'días'}`,
      { type: 'success', duration: 2500 },
    );
  }
  requestAnimationFrame(() => {
    document
      .querySelectorAll(`.heatmap-cell[data-habit-id="${id}"][data-date="${date}"], [data-habit-action="toggle-today"][data-habit-id="${id}"]`)
      .forEach((el) => flash(el, 'pop-in'));
    if (result.done) {
      document.querySelectorAll(`[data-habit-id="${id}"] .habit-fire-emoji, [data-habit-id="${id}"] .fire-streak`).forEach((el) => flash(el, 'fire-pop'));
    }
  });
}

function newHabit() {
  openHabitForm({
    onSubmit: (values) => {
      const result = store.addHabit(values);
      if (result.ok) toast('Hábito creado', 'success');
      return result;
    },
  });
}

function editHabit(id) {
  const habit = store.getState().habits.find((h) => h.id === id);
  if (!habit) return;
  openHabitForm({
    habit,
    onSubmit: (values) => {
      const result = store.updateHabit(id, values);
      if (result.ok) toast('Hábito actualizado', 'success');
      return result;
    },
  });
}

async function deleteHabit(id) {
  const habit = store.getState().habits.find((h) => h.id === id);
  if (!habit) return;
  const ok = await confirmDialog(`Se eliminará “${habit.name}” y todo su historial.`, {
    title: 'Eliminar hábito',
    confirmLabel: 'Eliminar',
    danger: true,
  });
  if (ok) {
    store.deleteHabit(id);
    toast('Hábito eliminado', 'info');
  }
}

let installed = false;

export function initHabitActions() {
  if (installed) return;
  installed = true;
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-action="new-habit"]')) return newHabit();
    const el = ev.target.closest('[data-habit-action]');
    if (!el) return;
    const id = el.dataset.habitId;
    switch (el.dataset.habitAction) {
      case 'toggle-today':
        return toggle(id, todayKey());
      case 'toggle-day':
        return toggle(id, el.dataset.date);
      case 'edit':
        return editHabit(id);
      case 'delete':
        return deleteHabit(id);
    }
  });
}

export const habitsView = {
  title: 'Hábitos',
  icon: 'habits',
  eyebrow: 'Constancia diaria',
  root: null,

  mount(root) {
    this.root = root;
    root.innerHTML = `
      <div class="toolbar">
        <p class="text-muted">Pulsa "Hecho hoy" cada día. La racha 🔥 cuenta días seguidos; si hoy aún no lo marcas, no se rompe hasta mañana. Toca cualquier día del calendario para corregirlo.</p>
        <button type="button" class="btn btn-secondary" data-action="new-habit">${icon('plus')}Nuevo hábito</button>
      </div>
      <div data-results></div>`;
    this.update(store.getState());
    staggerIn(root.querySelector('.habit-grid'));
  },

  update(state) {
    const results = this.root?.querySelector('[data-results]');
    if (!results) return;
    results.innerHTML = state.habits.length
      ? renderHabits(buildModel(state))
      : renderEmptyState({
          icon: 'flame',
          title: 'Empieza tu primer hábito',
          text: 'Marca cada día que lo cumplas y mira crecer tu racha.',
          action: `<button type="button" class="btn btn-primary" data-action="new-habit">${icon('plus')}Nuevo hábito</button>`,
        });
  },

  unmount() {
    this.root = null;
  },
};
