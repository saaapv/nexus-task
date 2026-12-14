/**
 * modules/dashboard.js
 * --------------------------------------------------------------------------
 * Propósito: Panel principal (resumen del día).
 *
 * Contiene:
 *  - KPIs calculados: tareas hoy, en progreso, completadas esta semana
 *    (vs. la anterior) y racha máxima de hábitos.
 *  - Gráfico semanal con Chart.js: tareas completadas por día (últimos 7 días).
 *    Una sola serie → sin leyenda; valor sobre cada barra; tooltip al pasar;
 *    tabla equivalente en "Ver como tabla" para lectores de pantalla.
 *  - Widget de hábitos con botón "Hecho hoy" y racha 🔥.
 *  - "Para hoy" y "En curso".
 *
 * Movimiento (ui/animations.js), solo al montar la vista:
 *  - Reveal de secciones con GSAP + ScrollTrigger (stagger). Si se llega con
 *    una View Transition, solo se revelan las secciones bajo el pliegue.
 *  - Título del hero palabra por palabra (SplitType), al cargar la página.
 *  - Contadores de KPIs y del anillo; en cada actualización cuentan desde el
 *    valor anterior (p. ej. al completar una tarea).
 *  - Cursor glow y botón magnético en el hero.
 * Los re-renders que llegan durante la entrada se agrupan y se aplican al
 * terminar; si el modelo no cambió, no se re-pinta (ni se rehace el gráfico).
 *
 * Las acciones de las tarjetas las resuelve la delegación global de
 * modules/tasks.js; las de hábitos, modules/habits.js.
 *
 * API:
 *  - dashboardView: { title, icon, mount(root), update(state), unmount() }
 *  - computeKpis(state), completedPerDay(tasks, days)
 */

// Chart.js se carga bajo demanda (import dinámico): no retrasa el primer pintado
// ni pesa en las vistas que no tienen gráfico.
let chartModule = null;
// Solo los componentes que usa el gráfico de barras (no todo 'chart.js/auto').
const loadChart = () =>
  (chartModule ??= import('chart.js').then((m) => {
    m.Chart.register(m.BarController, m.BarElement, m.CategoryScale, m.LinearScale, m.Tooltip);
    return m.Chart;
  }));

const idle = () => new Promise((r) => (window.requestIdleCallback ?? setTimeout)(r, { timeout: 600 }));

/** Se resuelve cuando el elemento está a ≤ 200px de entrar en pantalla. */
function whenNearViewport(el) {
  if (!('IntersectionObserver' in window)) return Promise.resolve();
  return new Promise((resolve) => {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          resolve();
        }
      },
      { rootMargin: '200px 0px' },
    );
    io.observe(el);
  });
}
import { renderDashboard } from '../ui/render.js';
import {
  prefersReducedMotion,
  revealDashboard,
  killReveals,
  animateHeroTitle,
  animateCounters,
  bindHeroEffects,
  isViewTransitioning,
} from '../ui/animations.js';
import { formatDate, dateGroup, todayKey, toDateKey, addDaysKey } from '../utils/dates.js';
import { store } from '../core/store.js';
import { taskStats, expandedIds } from './tasks.js';

/* ==========================================================================
 * Cálculos
 * ========================================================================== */

function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Primer día (YYYY-MM-DD) de la semana que contiene `date`. */
function weekStartKey(date = new Date(), weekStartsOn = 1) {
  const offset = (date.getDay() - weekStartsOn + 7) % 7;
  return addDaysKey(toDateKey(date), -offset);
}

/** Tareas completadas por día en los últimos `days` días (incluye hoy). */
export function completedPerDay(tasks, days = 7) {
  const counts = new Map();
  for (const t of tasks) {
    if (t.status !== 'done' || !t.completedAt) continue;
    const key = toDateKey(t.completedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const today = todayKey();
  return Array.from({ length: days }, (_, i) => {
    const key = addDaysKey(today, i - (days - 1));
    return {
      key,
      label: formatDate(key, 'EEE d').replace('.', ''),
      longLabel: formatDate(key, "EEEE d 'de' MMMM"),
      count: counts.get(key) ?? 0,
      isToday: key === today,
    };
  });
}

export function computeKpis(state) {
  const stats = taskStats(state.tasks);
  const thisWeek = weekStartKey(new Date(), state.settings.weekStartsOn);
  const lastWeek = addDaysKey(thisWeek, -7);

  let doneThisWeek = 0;
  let doneLastWeek = 0;
  for (const t of state.tasks) {
    if (t.status !== 'done' || !t.completedAt) continue;
    const key = toDateKey(t.completedAt);
    if (key >= thisWeek) doneThisWeek++;
    else if (key >= lastWeek) doneLastWeek++;
  }

  let maxStreak = 0;
  let maxStreakHabit = '';
  let record = 0;
  for (const h of state.habits) {
    const current = store.computeStreak(h);
    if (current > maxStreak) {
      maxStreak = current;
      maxStreakHabit = h.name;
    }
    record = Math.max(record, store.computeLongestStreak(h));
  }
  if (!maxStreakHabit && state.habits.length) maxStreakHabit = 'ninguna activa';

  return {
    stats,
    todayCount: stats.dueToday + stats.overdue,
    overdue: stats.overdue,
    inProgress: stats.inProgress,
    doneThisWeek,
    doneLastWeek,
    maxStreak,
    maxStreakHabit,
    record,
  };
}

function summary(kpis, habitsPending) {
  const parts = [];
  if (kpis.todayCount) {
    parts.push(`tienes ${kpis.todayCount} ${kpis.todayCount === 1 ? 'tarea' : 'tareas'} para hoy${kpis.overdue ? ` (${kpis.overdue} vencida${kpis.overdue === 1 ? '' : 's'})` : ''}`);
  }
  if (kpis.inProgress) parts.push(`${kpis.inProgress} en curso`);
  if (habitsPending) parts.push(`${habitsPending} ${habitsPending === 1 ? 'hábito' : 'hábitos'} por marcar`);
  if (!parts.length) {
    return kpis.stats.total ? 'Nada urgente por hoy. Buen momento para adelantar lo que viene.' : 'Empieza creando tu primera tarea.';
  }
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0];
  return `Hoy ${text}.`;
}

function buildModel(state) {
  const now = new Date();
  const today = todayKey();
  const kpis = computeKpis(state);
  const days = completedPerDay(state.tasks, 7);
  const todayTasks = state.tasks
    .filter((t) => t.status !== 'done' && ['overdue', 'today'].includes(dateGroup(t.dueDate, { now })))
    .slice(0, 5);
  const inProgressTasks = state.tasks.filter((t) => t.status === 'in_progress').slice(0, 4);
  const habits = state.habits.map((h) => ({
    id: h.id,
    name: h.name,
    color: h.color,
    doneToday: Boolean(h.history[today]),
    streak: store.computeStreak(h),
  }));

  const s = kpis.stats;
  const dayTotal = s.doneToday + s.dueToday + s.overdue;
  const ringPct = dayTotal ? Math.round((s.doneToday / dayTotal) * 100) : s.doneToday ? 100 : 0;

  return {
    today: now,
    dateLabel: formatDate(now, "EEEE d 'de' MMMM"),
    greeting: greeting(now),
    summary: summary(kpis, habits.filter((h) => !h.doneToday).length),
    ringPct,
    kpis,
    chart: { days, total: days.reduce((n, d) => n + d.count, 0) },
    todayTasks,
    inProgressTasks,
    habits,
    expandedIds,
  };
}

/* ==========================================================================
 * Gráfico (Chart.js)
 * ========================================================================== */

/** Lee los tokens del tema activo para que el gráfico siga claro/oscuro. */
function chartTheme() {
  const css = getComputedStyle(document.documentElement);
  const v = (name) => css.getPropertyValue(name).trim();
  return {
    bar: v('--color-primary'),
    barHover: v('--color-primary-hover'),
    text: v('--color-text'),
    muted: v('--color-text-muted'),
    grid: v('--color-border'),
    tooltipBg: v('--color-surface-3'),
    tooltipBorder: v('--color-border-strong'),
    font: v('--font-sans') || 'Inter, system-ui, sans-serif',
    mono: v('--font-mono') || 'monospace',
  };
}

/** Plugin: dibuja el valor sobre cada barra (solo si es > 0), con color de texto. */
const valueLabels = {
  id: 'nexusValueLabels',
  afterDatasetsDraw(chart, _args, opts) {
    const { ctx } = chart;
    const meta = chart.getDatasetMeta(0);
    ctx.save();
    ctx.font = `600 11px ${opts.font}`;
    ctx.fillStyle = opts.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    meta.data.forEach((bar, i) => {
      const value = chart.data.datasets[0].data[i];
      if (value > 0) ctx.fillText(String(value), bar.x, bar.y - 6);
    });
    ctx.restore();
  },
};

function createWeeklyChart(Chart, canvas, days, { animate }) {
  const t = chartTheme();
  const max = Math.max(...days.map((d) => d.count));

  return new Chart(canvas, {
    type: 'bar',
    data: {
      labels: days.map((d) => d.label),
      datasets: [
        {
          label: 'Completadas',
          data: days.map((d) => d.count),
          backgroundColor: t.bar,
          hoverBackgroundColor: t.barHover,
          borderRadius: { topLeft: 4, topRight: 4, bottomLeft: 0, bottomRight: 0 },
          borderSkipped: false,
          maxBarThickness: 24,
          categoryPercentage: 0.7,
          barPercentage: 0.9,
          minBarLength: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: animate && !prefersReducedMotion() ? { duration: 600, easing: 'easeOutQuart' } : false,
      layout: { padding: { top: 20 } },
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: (ctx) => (days[ctx.index]?.isToday ? t.text : t.muted),
            font: (ctx) => ({ family: t.font, size: 11, weight: days[ctx.index]?.isToday ? '700' : '500' }),
          },
        },
        y: {
          beginAtZero: true,
          suggestedMax: Math.max(4, max + 1),
          border: { display: false },
          grid: { color: t.grid, drawTicks: false, lineWidth: 1 },
          // callback propio: evita que Chart.js cree un Intl.NumberFormat (caro la primera vez)
          ticks: { color: t.muted, precision: 0, padding: 8, maxTicksLimit: 5, font: { family: t.mono, size: 10 }, callback: (v) => String(v) },
        },
      },
      plugins: {
        legend: { display: false },
        nexusValueLabels: { color: t.text, font: t.font },
        tooltip: {
          backgroundColor: t.tooltipBg,
          borderColor: t.tooltipBorder,
          borderWidth: 1,
          titleColor: t.text,
          bodyColor: t.muted,
          titleFont: { family: t.font, weight: '600' },
          bodyFont: { family: t.font },
          padding: 10,
          cornerRadius: 8,
          displayColors: false,
          callbacks: {
            title: (items) => days[items[0].dataIndex].longLabel,
            label: (item) => `${item.raw} ${item.raw === 1 ? 'tarea completada' : 'tareas completadas'}`,
          },
        },
      },
    },
    plugins: [valueLabels],
  });
}

/* ==========================================================================
 * Vista
 * ========================================================================== */

/** Firma del modelo para evitar re-pintar si nada visible cambió. */
function signature(model) {
  const { today: _today, expandedIds, ...rest } = model;
  return JSON.stringify({ ...rest, expanded: [...(expandedIds ?? [])] });
}

const counterValues = (m) => ({
  today: m.kpis.todayCount,
  progress: m.kpis.inProgress,
  week: m.kpis.doneThisWeek,
  streak: m.kpis.maxStreak,
  ring: m.ringPct,
});

const ENTRANCE_MS = 1300;

export const dashboardView = {
  title: 'Panel',
  icon: 'dashboard',
  eyebrow: 'Resumen del día',
  root: null,
  chart: null,
  lastSignature: '',
  lastCounts: null,
  busyUntil: 0,
  pendingTimer: 0,
  unbindHero: null,

  mount(root) {
    this.root = root;
    this.lastSignature = '';
    this.render(store.getState(), { animate: true });
    this.unbindHero = bindHeroEffects(root);
    if (!prefersReducedMotion()) {
      // Carga de la página: entrada completa. Llegando desde otra vista, la
      // View Transition ya anima el contenido: solo contadores y reveal de lo
      // que queda bajo el pliegue.
      const viaTransition = isViewTransitioning();
      this.busyUntil = performance.now() + ENTRANCE_MS;
      revealDashboard(root, { skipInView: viaTransition });
      if (!viaTransition) animateHeroTitle(root);
      animateCounters(root, {});
    }
  },

  update(state) {
    if (!this.root) return;
    // Durante la entrada, agrupa los cambios y re-pinta al terminar (sin cortar la animación).
    const wait = this.busyUntil - performance.now();
    if (wait > 0) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = setTimeout(() => this.update(store.getState()), wait + 20);
      return;
    }
    const previous = this.lastCounts;
    if (this.render(state, { animate: false }) && previous) animateCounters(this.root, previous);
  },

  /** Devuelve true si re-pintó. */
  render(state, { animate }) {
    if (!this.root) return false;
    const model = buildModel(state);
    const sig = signature(model);
    if (!animate && sig === this.lastSignature) return false;
    this.lastSignature = sig;
    this.lastCounts = counterValues(model);

    killReveals();
    this.chart?.destroy();
    this.root.innerHTML = `<section data-view="dashboard" class="view-stack">${renderDashboard(model)}</section>`;
    const canvas = this.root.querySelector('#weekly-chart');
    this.chart = null;
    if (canvas) {
      const token = (this.chartToken = (this.chartToken ?? 0) + 1);
      // Primer montaje: el gráfico se crea cuando está a punto de verse (en
      // móvil queda bajo el pliegue) y con el navegador libre.
      const ready = animate ? whenNearViewport(canvas).then(idle) : Promise.resolve();
      ready.then(loadChart).then((Chart) => {
        // Si mientras cargaba se re-pintó o se salió de la vista, se descarta.
        if (token !== this.chartToken || !canvas.isConnected) return;
        this.chart = createWeeklyChart(Chart, canvas, model.chart.days, { animate });
      });
    }
    return true;
  },

  unmount() {
    clearTimeout(this.pendingTimer);
    killReveals();
    this.unbindHero?.();
    this.unbindHero = null;
    this.chartToken = (this.chartToken ?? 0) + 1;
    this.chart?.destroy();
    this.chart = null;
    this.root = null;
  },
};
