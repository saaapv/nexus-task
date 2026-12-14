/**
 * scripts/seed.js
 * --------------------------------------------------------------------------
 * Propósito: Generar un estado de demostración completo (tareas, hábitos con
 * rachas, recordatorios e historial de avisos) con fechas relativas a hoy.
 *
 * Uso (Node 20+):
 *   npm run seed                      → imprime el JSON (sobre versionado)
 *   npm run seed -- --snippet         → imprime una línea para pegar en la
 *                                       consola del navegador (F12) y recargar
 *   npm run seed -- --out demo.json   → lo guarda en un archivo
 *
 * El resultado tiene la misma forma que guarda la app en localStorage
 * (clave "nexus-tasks:state") y cumple docs/schema/state.schema.json.
 * Cargarlo REEMPLAZA los datos actuales de la app en ese navegador.
 */

import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const STATE_VERSION = 3; // debe coincidir con STATE_VERSION de src/js/core/store.js

/* ---------- Fechas relativas a hoy (hora local) ---------- */
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (offset = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const localDateTime = (offsetDays, hh, mm = 0) => `${dayKey(offsetDays)}T${pad(hh)}:${pad(mm)}`;
/** Recordatorio dentro de `hours` horas (siempre futuro: no salta al cargar). */
const inHours = (hours) => {
  const d = new Date(now.getTime() + hours * 3600e3);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const iso = (offsetDays = 0, hours = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offsetDays);
  d.setHours(d.getHours() + hours);
  return d.toISOString();
};

/* ---------- Tareas ---------- */
let order = 0;
function task(t) {
  const subtasks = (t.subtasks ?? []).map(([title, done]) => ({ id: randomUUID(), title, done }));
  const progress = subtasks.length
    ? Math.round((subtasks.filter((s) => s.done).length / subtasks.length) * 100)
    : t.progress ?? { todo: 0, in_progress: 40, done: 100 }[t.status ?? 'todo'];
  const status = t.status ?? 'todo';
  const created = iso(t.createdDaysAgo ? -t.createdDaysAgo : -3);
  return {
    id: randomUUID(),
    title: t.title,
    description: t.description ?? '',
    category: t.category ?? null,
    status,
    progress,
    priority: t.priority ?? 'medium',
    dueDate: t.due == null ? null : dayKey(t.due),
    reminderAt: t.reminder ?? null,
    reminderFired: Boolean(t.reminderFired),
    reminderFiredAt: t.reminderFired ? iso(0, -1) : null,
    tags: t.tags ?? [],
    subtasks,
    order: order++,
    createdAt: created,
    updatedAt: iso(0, -2),
    startedAt: status === 'todo' ? null : iso(-2),
    completedAt: status === 'done' ? iso(t.doneDaysAgo ? -t.doneDaysAgo : 0, -3) : null,
  };
}

const tasks = [
  task({ title: 'Preparar la presentación del sprint', category: 'trabajo', priority: 'high', due: 0, status: 'in_progress',
    description: 'Resultados, bloqueos y próximos pasos.', tags: ['sprint'], reminder: inHours(2),
    subtasks: [['Recopilar métricas', true], ['Diapositivas', true], ['Ensayar', false]] }),
  task({ title: 'Pagar la factura de internet', category: 'finanzas', priority: 'high', due: -1, tags: ['hogar'] }),
  task({ title: 'Repasar el capítulo 4 de estadística', category: 'estudio', priority: 'medium', due: 1, status: 'in_progress', progress: 35,
    reminder: inHours(26) }),
  task({ title: 'Cita con el dentista', category: 'salud', priority: 'medium', due: 3, reminder: localDateTime(3, 8) }),
  task({ title: 'Ordenar el armario', category: 'hogar', priority: 'low', due: null, tags: ['finde'] }),
  task({ title: 'Llamar a la abuela', category: 'personal', priority: 'medium', due: 0, reminder: inHours(1) }),
  task({ title: 'Revisar el pull request de autenticación', category: 'trabajo', priority: 'medium', due: 2, status: 'in_progress', progress: 60,
    tags: ['código', 'review'] }),
  task({ title: 'Planear el menú de la semana', category: 'hogar', priority: 'low', due: 5,
    subtasks: [['Lista de la compra', false], ['Recetas nuevas', false]] }),
  task({ title: 'Enviar el informe mensual', category: 'trabajo', priority: 'high', status: 'done', due: -1, doneDaysAgo: 1, tags: ['informe'] }),
  task({ title: 'Renovar el seguro del coche', category: 'finanzas', priority: 'medium', status: 'done', due: -2, doneDaysAgo: 2,
    reminderFired: true, reminder: localDateTime(-2, 10) }),
  task({ title: 'Correr 5 km', category: 'salud', priority: 'low', status: 'done', doneDaysAgo: 3 }),
  task({ title: 'Terminar el curso de accesibilidad web', category: 'estudio', priority: 'medium', status: 'done', doneDaysAgo: 0,
    subtasks: [['Módulo 1', true], ['Módulo 2', true]] }),
];

/* ---------- Hábitos (historial de los últimos 30 días) ---------- */
function habit(name, color, targetPerWeek, isDone) {
  const history = {};
  for (let i = 0; i < 30; i++) if (isDone(i)) history[dayKey(-i)] = true;
  return { id: randomUUID(), name, color, targetPerWeek, history, createdAt: iso(-30), updatedAt: iso(0, -1) };
}

const habits = [
  habit('Leer 20 minutos', '#7c6cff', 7, (i) => i >= 1 && i <= 12), // racha de 12 (hoy aún sin marcar)
  habit('Beber 2 litros de agua', '#22d3ee', 7, (i) => i <= 5 || (i >= 8 && i <= 20)), // racha 6, récord 13
  habit('Meditar', '#34d399', 5, (i) => i % 3 !== 2), // con huecos
];

/* ---------- Historial de avisos ---------- */
const fired = tasks.find((t) => t.reminderFired);
const notifications = [
  { id: randomUUID(), type: 'reminder', taskId: fired.id, title: fired.title, body: 'Recordatorio · Media · venció hace 2 días',
    createdAt: fired.reminderFiredAt, read: false },
];

/* ---------- Estado completo dentro del sobre versionado ---------- */
const envelope = {
  version: STATE_VERSION,
  savedAt: now.toISOString(),
  data: {
    tasks,
    habits,
    notifications,
    settings: { theme: 'system', notifications: false, sound: true, motion: 'system', sidebarCollapsed: false, shortcuts: true, weekStartsOn: 1 },
    meta: { createdAt: iso(-30), seededAt: now.toISOString(), notificationsPrompted: false },
  },
};

const args = process.argv.slice(2);
const json = JSON.stringify(envelope, null, 2);

if (args.includes('--snippet')) {
  console.log(`localStorage.setItem('nexus-tasks:state', ${JSON.stringify(JSON.stringify(envelope))}); location.reload();`);
} else if (args.includes('--out')) {
  const file = args[args.indexOf('--out') + 1] || 'demo-state.json';
  writeFileSync(file, json);
  console.log(`Estado de demostración guardado en ${file} (${tasks.length} tareas, ${habits.length} hábitos).`);
} else {
  console.log(json);
}
