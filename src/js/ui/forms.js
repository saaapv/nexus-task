/**
 * ui/forms.js
 * --------------------------------------------------------------------------
 * Propósito: Formularios de tarea y hábito dentro de un modal.
 *
 * Validación en vivo:
 *  - Mientras escribes: contador de caracteres y, si el campo ya se tocó,
 *    el mensaje de error se actualiza al instante. Superar el límite de
 *    caracteres avisa siempre, aunque no se haya tocado.
 *  - Al salir del campo (blur): se valida solo si escribiste en él. Un campo
 *    vacío que solo atravesaste no muestra "obligatorio" (evita que el error
 *    aparezca de golpe, desplace el formulario y haga fallar el siguiente clic).
 *  - Al enviar: se validan todos, se enfoca el primero con error y el modal
 *    "tiembla". Los errores que devuelva el store también se muestran inline.
 *  - Usa las mismas reglas que el store (utils/validators.js).
 *
 * Extras del formulario de tarea:
 *  - Subtareas dinámicas: añadir (Enter o botón), editar, marcar y quitar.
 *  - Etiquetas como chips: Enter o coma para añadir, Retroceso para borrar.
 *  - Atajos de recordatorio: "En 5 min", "En 1 h", "Mañana 9:00", quitar.
 *  - Clic fuera del modal no lo cierra si hay cambios sin guardar.
 *
 * API:
 *  - openTaskForm({ task?, defaults?, onSubmit(values) → { ok, errors }, onDelete? })
 *  - openHabitForm({ habit?, onSubmit(values) → { ok, errors } })
 */

import { openModal, closeModal } from './modals.js';
import { renderTaskModal, renderSubtaskRow, renderTagChip, renderHabitForm } from './render.js';
import { validateTaskField, validateHabit, TASK_LIMITS } from '../utils/validators.js';
import { parseDate, toDateTimeInput } from '../utils/dates.js';
import { icon } from '../../icons/icons.js';

/* ==========================================================================
 * Utilidades comunes
 * ========================================================================== */

function showFieldError(form, name, message) {
  const wrap = form.querySelector(`[data-field="${name}"]`);
  if (!wrap) return;
  const errorEl = wrap.querySelector('.field-error');
  wrap.classList.toggle('has-error', Boolean(message));
  if (errorEl) errorEl.textContent = message || '';
  wrap.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]), textarea, select').forEach((el) => {
    if (message) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
  });
}

function focusFirstError(form) {
  const wrap = form.querySelector('.has-error');
  const target = wrap?.querySelector('input:not([type="checkbox"]), textarea, select');
  target?.focus();
}

function shake(form) {
  const dialog = form.closest('.modal');
  if (!dialog) return;
  dialog.classList.remove('shake');
  void dialog.offsetWidth; // reinicia la animación
  dialog.classList.add('shake');
}

/* ==========================================================================
 * Formulario de tarea
 * ========================================================================== */

/**
 * @param {{ task?: object, defaults?: object, onSubmit: (values) => { ok: boolean, errors?: object }, onDelete?: () => void }} opts
 */
export function openTaskForm({ task = null, defaults = {}, onSubmit, onDelete }) {
  const mode = task ? 'edit' : 'create';
  let initialSnapshot = '';
  let submitted = false;
  const touched = new Set(); // campos que el usuario ya editó (input/change)
  const originalReminder = task?.reminderAt ?? '';
  // Se asigna en onOpen (que corre dentro de openModal), por eso va antes.
  let isDirtyRef = () => false;
  const isDirty = () => isDirtyRef();

  openModal({
    title: mode === 'edit' ? 'Editar tarea' : 'Nueva tarea',
    size: 'lg',
    body: renderTaskModal({ mode, task, defaults }),
    footer: `
      ${mode === 'edit' && onDelete ? `<button type="button" class="btn btn-danger-soft modal-footer-start" data-delete>${icon('trash')}Eliminar</button>` : ''}
      <button type="button" class="btn btn-ghost" data-modal-close>Cancelar</button>
      <button type="submit" class="btn btn-primary" form="task-form">${mode === 'edit' ? 'Guardar cambios' : 'Crear tarea'}</button>`,
    beforeClose: (reason) => !(reason === 'backdrop' && isDirty()),
    onOpen: (dialog) => {
      const form = dialog.querySelector('#task-form');
      const subtaskList = form.querySelector('[data-subtask-list]');
      const subtaskNew = form.querySelector('[data-subtask-new]');
      const tagList = form.querySelector('[data-tag-list]');
      const tagInput = form.querySelector('#tf-tags');
      let tags = [...(task?.tags ?? defaults.tags ?? [])];

      /* ---------- Lectura de valores ---------- */

      const readSubtasks = () =>
        [...subtaskList.querySelectorAll('.subtask-row')].map((row) => ({
          id: row.dataset.subtaskId || '',
          title: row.querySelector('[data-subtask-title]').value.trim(),
          done: row.querySelector('[data-subtask-done]').checked,
        }));

      const values = () => {
        const fd = new FormData(form);
        return {
          title: String(fd.get('title') ?? ''),
          description: String(fd.get('description') ?? ''),
          category: String(fd.get('category') ?? '') || null,
          priority: String(fd.get('priority') ?? 'medium'),
          dueDate: String(fd.get('dueDate') ?? '') || null,
          reminderAt: String(fd.get('reminderAt') ?? '') || null,
          tags: [...tags],
          subtasks: readSubtasks().filter((s) => s.title),
        };
      };

      isDirtyRef = () => JSON.stringify(values()) !== initialSnapshot;

      /* ---------- Validación ---------- */

      const extraRules = {
        reminderAt(value) {
          if (!value || value === originalReminder) return null;
          const d = parseDate(value);
          return d && d.getTime() < Date.now() ? 'El recordatorio debe ser en el futuro.' : null;
        },
      };

      const validateField = (name, v = values()) =>
        validateTaskField(name, v[name]) ?? extraRules[name]?.(v[name]) ?? null;

      const FIELDS = ['title', 'description', 'category', 'dueDate', 'reminderAt', 'tags', 'subtasks'];

      const validateAll = () => {
        const v = values();
        const errors = {};
        for (const name of FIELDS) {
          const message = validateField(name, v);
          showFieldError(form, name, message);
          if (message) errors[name] = message;
        }
        return errors;
      };

      /* ---------- Contadores ---------- */

      const updateCount = (name) => {
        const el = form.querySelector(`[data-count-for="${name}"]`);
        if (!el) return;
        const len = form.elements[name].value.length;
        const limit = TASK_LIMITS[name];
        el.textContent = `${len}/${limit}`;
        el.classList.toggle('is-over', len > limit);
        el.classList.toggle('is-near', len > limit * 0.9 && len <= limit);
      };

      const updateSubtaskSummary = () => {
        const list = readSubtasks().filter((s) => s.title);
        const el = form.querySelector('[data-subtask-summary]');
        if (!list.length) {
          el.textContent = '';
          return;
        }
        const done = list.filter((s) => s.done).length;
        el.textContent = `${done}/${list.length} · ${Math.round((done / list.length) * 100)}%`;
      };

      /* ---------- Eventos de campos ---------- */

      form.addEventListener('input', (ev) => {
        const name = ev.target.name;
        if (name) touched.add(name);
        if (name === 'title' || name === 'description') {
          updateCount(name);
          const message = validateField(name);
          // Al escribir, el mensaje se actualiza; si borras todo, "obligatorio" aparece.
          showFieldError(form, name, message);
        } else if (name && (touched.has(name) || submitted)) {
          showFieldError(form, name, validateField(name));
        }
        if (ev.target.matches('[data-subtask-title], [data-subtask-done]')) {
          updateSubtaskSummary();
          if (submitted) showFieldError(form, 'subtasks', validateField('subtasks'));
        }
      });

      form.addEventListener('change', (ev) => {
        const name = ev.target.name;
        if (name) {
          touched.add(name);
          showFieldError(form, name, validateField(name));
        }
      });

      form.addEventListener('focusout', (ev) => {
        const name = ev.target.name;
        if (name && name !== 'priority' && (touched.has(name) || submitted)) {
          showFieldError(form, name, validateField(name));
        }
      });

      /* ---------- Subtareas ---------- */

      const addSubtask = (title = '') => {
        const text = title.trim();
        if (!text) return;
        if (readSubtasks().length >= TASK_LIMITS.subtasks) {
          showFieldError(form, 'subtasks', `Máximo ${TASK_LIMITS.subtasks} subtareas.`);
          return;
        }
        subtaskList.insertAdjacentHTML('beforeend', renderSubtaskRow({ id: '', title: text, done: false }));
        subtaskNew.value = '';
        showFieldError(form, 'subtasks', null);
        updateSubtaskSummary();
      };

      form.querySelector('[data-subtask-add]').addEventListener('click', () => {
        addSubtask(subtaskNew.value);
        subtaskNew.focus();
      });

      subtaskNew.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          addSubtask(subtaskNew.value);
        }
      });

      subtaskList.addEventListener('keydown', (ev) => {
        // Enter en una subtarea salta a "añadir"; Retroceso en una vacía la elimina.
        if (!ev.target.matches('[data-subtask-title]')) return;
        if (ev.key === 'Enter') {
          ev.preventDefault();
          subtaskNew.focus();
        } else if (ev.key === 'Backspace' && ev.target.value === '') {
          ev.preventDefault();
          const row = ev.target.closest('.subtask-row');
          const prev = row.previousElementSibling?.querySelector('[data-subtask-title]');
          row.remove();
          (prev ?? subtaskNew).focus();
          updateSubtaskSummary();
        }
      });

      subtaskList.addEventListener('click', (ev) => {
        const remove = ev.target.closest('[data-subtask-remove]');
        if (!remove) return;
        const row = remove.closest('.subtask-row');
        const next = row.nextElementSibling ?? row.previousElementSibling;
        row.remove();
        (next?.querySelector('[data-subtask-title]') ?? subtaskNew).focus();
        updateSubtaskSummary();
      });

      /* ---------- Etiquetas ---------- */

      const renderTags = () => {
        tagList.innerHTML = tags.map(renderTagChip).join('');
        tagInput.placeholder = tags.length ? '' : 'Escribe y pulsa Enter o coma';
      };

      const commitTag = () => {
        const raw = tagInput.value.replace(/,/g, '').trim().replace(/^#/, '').toLowerCase();
        if (!raw) return true;
        if (raw.length > TASK_LIMITS.tag) {
          showFieldError(form, 'tags', `Cada etiqueta debe tener máximo ${TASK_LIMITS.tag} caracteres.`);
          return false;
        }
        if (tags.includes(raw)) {
          tagInput.value = '';
          const chip = tagList.querySelector(`[data-tag="${CSS.escape(raw)}"]`);
          chip?.classList.remove('flash');
          void chip?.offsetWidth;
          chip?.classList.add('flash');
          return true;
        }
        if (tags.length >= TASK_LIMITS.tags) {
          showFieldError(form, 'tags', `Máximo ${TASK_LIMITS.tags} etiquetas.`);
          return false;
        }
        tags.push(raw);
        tagInput.value = '';
        renderTags();
        showFieldError(form, 'tags', null);
        return true;
      };

      tagInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ',') {
          ev.preventDefault();
          commitTag();
        } else if (ev.key === 'Backspace' && tagInput.value === '' && tags.length) {
          tags.pop();
          renderTags();
          showFieldError(form, 'tags', null);
        }
      });
      tagInput.addEventListener('blur', () => commitTag());

      tagList.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-tag-remove]');
        if (!btn) return;
        const tag = btn.closest('[data-tag]').dataset.tag;
        tags = tags.filter((t) => t !== tag);
        renderTags();
        showFieldError(form, 'tags', null);
        tagInput.focus();
      });

      form.querySelector('[data-tag-input]').addEventListener('click', (ev) => {
        if (ev.target === ev.currentTarget || ev.target.matches('[data-tag-list]')) tagInput.focus();
      });

      /* ---------- Atajos de recordatorio ---------- */

      form.querySelector('.quick-picks')?.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-reminder-quick]');
        if (!btn) return;
        const input = form.elements.reminderAt;
        const kind = btn.dataset.reminderQuick;
        if (kind === 'clear') {
          input.value = '';
        } else {
          const d = new Date();
          if (kind === 'tomorrow') {
            d.setDate(d.getDate() + 1);
            d.setHours(9, 0, 0, 0);
          } else {
            d.setMinutes(d.getMinutes() + Number(kind), 0, 0);
          }
          input.value = toDateTimeInput(d);
        }
        touched.add('reminderAt');
        showFieldError(form, 'reminderAt', validateField('reminderAt'));
        input.focus();
      });

      /* ---------- Envío ---------- */

      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        submitted = true;
        if (!commitTag()) {
          focusFirstError(form);
          return shake(form);
        }
        const errors = validateAll();
        if (Object.keys(errors).length) {
          focusFirstError(form);
          return shake(form);
        }
        const result = onSubmit(values());
        if (result?.ok) {
          closeModal({ force: true });
        } else {
          for (const [name, message] of Object.entries(result?.errors ?? {})) showFieldError(form, name, message);
          focusFirstError(form);
          shake(form);
        }
      });

      dialog.querySelector('[data-delete]')?.addEventListener('click', () => {
        closeModal({ force: true });
        onDelete?.();
      });

      updateSubtaskSummary();
      initialSnapshot = JSON.stringify(values());
    },
    onClose: () => {
      isDirtyRef = () => false;
    },
  });
}

/* ==========================================================================
 * Formulario de hábito
 * ========================================================================== */

export function openHabitForm({ habit = null, onSubmit }) {
  openModal({
    title: habit ? 'Editar hábito' : 'Nuevo hábito',
    size: 'sm',
    body: renderHabitForm(habit),
    footer: `
      <button type="button" class="btn btn-ghost" data-modal-close>Cancelar</button>
      <button type="submit" class="btn btn-primary" form="habit-form">${habit ? 'Guardar' : 'Crear hábito'}</button>`,
    onOpen: (dialog) => {
      const form = dialog.querySelector('#habit-form');
      let touched = false;
      const values = () => {
        const fd = new FormData(form);
        return { name: String(fd.get('name') ?? ''), targetPerWeek: Number(fd.get('targetPerWeek')), color: String(fd.get('color')) };
      };
      const check = () => {
        const { errors } = validateHabit(values());
        showFieldError(form, 'name', errors.name);
        return errors;
      };
      form.elements.name.addEventListener('input', () => {
        touched = true;
        check();
      });
      form.elements.name.addEventListener('blur', () => touched && check());
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        touched = true;
        if (Object.keys(check()).length) {
          focusFirstError(form);
          return shake(form);
        }
        const result = onSubmit(values());
        if (result?.ok) closeModal({ force: true });
        else {
          for (const [name, message] of Object.entries(result?.errors ?? {})) showFieldError(form, name, message);
          shake(form);
        }
      });
    },
  });
}
