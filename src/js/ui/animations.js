/**
 * ui/animations.js
 * --------------------------------------------------------------------------
 * Propósito: Todo el movimiento de la interfaz en un solo lugar.
 *
 * Reglas de rendimiento (objetivo: 60 fps sin jank):
 *  - Solo se animan `transform` y `opacity` (o propiedades CSS registradas
 *    sobre elementos pequeños, como el relleno de las barras).
 *  - Un único bucle: Lenis se mueve con el ticker de GSAP (un solo rAF).
 *  - Las entradas (reveal, título, contadores) ocurren UNA vez por vista,
 *    no en cada cambio del store.
 *  - Los listeners de puntero se limitan con requestAnimationFrame.
 *  - El confeti se dibuja en un Web Worker (canvas-confetti, useWorker).
 *
 * Movimiento reducido: si el sistema lo pide (prefers-reduced-motion) o el
 * usuario lo elige en Ajustes, se desactiva todo lo no esencial: smooth
 * scroll, reveals, división del título, contadores, confeti, glow, efecto
 * magnético y view transitions. Los valores finales se muestran al instante.
 *
 * API:
 *  initMotion({ getPreference })            arranca Lenis + GSAP y escucha cambios
 *  setMotionPreference('system'|'reduce')   aplica la preferencia de Ajustes
 *  prefersReducedMotion()                   estado efectivo
 *  lockScroll(locked)                       pausa Lenis (modales)
 *  scrollToTop()
 *  withViewTransition(update, { direction }) cambia de vista con View Transitions
 *  markViewEntering(root)                   barras de progreso crecen al montar
 *  revealDashboard(root) · animateHeroTitle(root) · animateCounters(root, prev)
 *  bindHeroEffects(root)                    cursor glow + botón magnético
 *  celebrate({ x, y })                      confeti
 *  staggerIn(container) · flash(element, className)
 */

/* ==========================================================================
 * Librerías de movimiento bajo demanda
 * --------------------------------------------------------------------------
 * GSAP, ScrollTrigger y SplitType (~120 KB) NO bloquean el primer pintado:
 * se piden en paralelo al arrancar y las animaciones empiezan en cuanto
 * llegan. Mientras tanto, las secciones que se revelan esperan ocultas
 * (clase .motion-pending) y el resto de la interfaz ya es usable.
 * Con movimiento reducido ni siquiera se descargan.
 * ========================================================================== */

let gsap = null;
let ScrollTrigger = null;
let SplitType = null;
let libsPromise = null;

function loadLibs() {
  libsPromise ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('split-type')]).then(
    ([g, st, sp]) => {
      gsap = g.default ?? g.gsap;
      ScrollTrigger = st.ScrollTrigger ?? st.default;
      SplitType = sp.default;
      gsap.registerPlugin(ScrollTrigger);
      return gsap;
    },
  );
  return libsPromise;
}

/** Ejecuta `fn` cuando las librerías estén listas, solo si llegan antes de `deadline` ms. */
function whenLibs(fn, deadline = Infinity) {
  if (gsap) return fn();
  const asked = performance.now();
  loadLibs()
    .then(() => {
      if (performance.now() - asked <= deadline) fn();
    })
    .catch(() => {});
  return undefined;
}
// canvas-confetti se carga la primera vez que se celebra algo.
let confettiModule = null;
const loadConfetti = () => (confettiModule ??= import('canvas-confetti').then((m) => m.create ?? m.default.create));


/* ==========================================================================
 * Movimiento reducido
 * ========================================================================== */

const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let preference = 'system'; // 'system' | 'reduce'
const listeners = new Set();

export function prefersReducedMotion() {
  return preference === 'reduce' || reduceQuery.matches;
}

function applyMotionClass() {
  document.documentElement.classList.toggle('reduce-motion', prefersReducedMotion());
}

function notifyMotionChange() {
  applyMotionClass();
  if (prefersReducedMotion()) confettiFn?.reset(); // corta un confeti en curso
  if (!prefersReducedMotion()) loadLibs().catch(() => {});
  syncLenis();
  for (const fn of listeners) fn(prefersReducedMotion());
}

export function onMotionChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setMotionPreference(value) {
  preference = value === 'reduce' ? 'reduce' : 'system';
  notifyMotionChange();
}

/* ==========================================================================
 * Smooth scroll (Lenis) sincronizado con GSAP / ScrollTrigger
 * ========================================================================== */

let lenis = null;
let scrollLocked = false;
let lenisLoading = null;

const tick = (time) => lenis?.raf(time * 1000);

// Lenis solo tiene sentido con rueda / trackpad: en pantallas táctiles el
// scroll nativo ya es suave (y Lenis no lo toca con syncTouch: false), así que
// ni siquiera se descarga. Se carga bajo demanda, después del primer pintado.
const finePointer = window.matchMedia('(pointer: fine)');

function startLenis() {
  if (lenis || !finePointer.matches) return;
  lenisLoading ??= Promise.all([import('lenis'), loadLibs()]).then(([m]) => m.default);
  lenisLoading.then((Lenis) => {
    if (lenis || prefersReducedMotion()) return;
    createLenis(Lenis);
  });
}

function createLenis(Lenis) {
  lenis = new Lenis({
    lerp: 0.12,
    wheelMultiplier: 1,
    smoothWheel: true,
    syncTouch: false, // en táctil, scroll nativo (más predecible)
    // Zonas con scroll propio: no las secuestra Lenis.
    prevent: (node) =>
      Boolean(node.closest?.('.modal, .popover, .context-menu, .notif-list, textarea, [data-lenis-prevent]')),
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
  if (scrollLocked) lenis.stop();
}

function stopLenis() {
  if (!lenis) return;
  gsap?.ticker.remove(tick);
  lenis.destroy();
  lenis = null;
}

function syncLenis() {
  if (prefersReducedMotion() || !finePointer.matches) stopLenis();
  else startLenis();
}

/** Pausa el smooth scroll mientras hay un modal abierto. */
export function lockScroll(locked) {
  scrollLocked = locked;
  if (!lenis) return;
  if (locked) lenis.stop();
  else lenis.start();
}

export function scrollToTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true });
  else window.scrollTo({ top: 0 });
}

/* ==========================================================================
 * View Transitions entre vistas
 * ========================================================================== */

/**
 * Ejecuta `update` (que cambia el DOM de la vista) dentro de una View Transition.
 * Sin soporte o con movimiento reducido, simplemente lo ejecuta.
 * @param {() => void} update
 * @param {{ direction?: 'forward'|'back' }} [opts]
 */
export function withViewTransition(update, { direction = 'forward' } = {}) {
  if (!document.startViewTransition || prefersReducedMotion()) {
    update();
    return null;
  }
  document.documentElement.dataset.navDir = direction;
  const transition = document.startViewTransition(() => update());
  transition.finished.finally(() => {
    delete document.documentElement.dataset.navDir;
  });
  return transition;
}

/** true mientras se monta una vista dentro de una View Transition. */
export const isViewTransitioning = () => Boolean(document.documentElement.dataset.navDir);

/* ==========================================================================
 * Entradas de vista
 * ========================================================================== */

/** Las barras de progreso y sliders crecen desde 0 al montar la vista (solo CSS). */
export function markViewEntering(root, duration = 1100) {
  if (!root || prefersReducedMotion()) return;
  root.classList.add('view-entering');
  clearTimeout(root._enteringTimer);
  root._enteringTimer = setTimeout(() => root.classList.remove('view-entering'), duration);
}

/** Entrada escalonada simple (vistas sin GSAP). */
export function staggerIn(container, selector = ':scope > *') {
  if (!container || prefersReducedMotion()) return;
  if (!gsap) {
    loadLibs().catch(() => {}); // si aún no llegaron, la vista entra sin animación
    return;
  }
  const items = container.querySelectorAll(selector);
  gsap.fromTo(
    items,
    { autoAlpha: 0, y: 14 },
    { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power3.out', stagger: 0.05, clearProps: 'transform,opacity,visibility' },
  );
}

/** Resalta un elemento (p. ej. una tarjeta recién creada o movida). */
export function flash(element, className = 'flash') {
  if (!element || prefersReducedMotion()) return;
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
  element.addEventListener('animationend', () => element.classList.remove(className), { once: true });
}

/* ==========================================================================
 * Panel: reveal con ScrollTrigger, título con SplitType y contadores
 * ========================================================================== */

let revealTriggers = [];

let revealToken = 0;

export function killReveals() {
  revealToken += 1;
  revealTriggers.forEach((t) => t.kill());
  revealTriggers = [];
}

/**
 * Revela las secciones del panel al entrar en pantalla, en lotes con stagger.
 * Las que ya están visibles al cargar entran enseguida, también escalonadas.
 */
export function revealDashboard(root, { skipInView = false } = {}) {
  killReveals();
  if (prefersReducedMotion() || !root.querySelector('[data-reveal]')) return;
  if (!gsap) {
    // Las secciones esperan ocultas a que llegue GSAP (máx. 2,5 s).
    const token = revealToken;
    root.classList.add('motion-pending');
    const release = () => root.classList.remove('motion-pending');
    const safety = setTimeout(release, 2500);
    loadLibs()
      .then(() => {
        if (token === revealToken) runReveal(root, { skipInView });
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(safety);
        release();
      });
    return;
  }
  runReveal(root, { skipInView });
}

function runReveal(root, { skipInView }) {
  const all = [...root.querySelectorAll('[data-reveal]')];
  if (!all.length) return;
  // Una sola lectura de posiciones (sin forzar layout varias veces).
  const fold = window.innerHeight * 0.97;
  const tops = all.map((el) => el.getBoundingClientRect().top);
  const inView = all.filter((_, i) => tops[i] <= fold);
  const below = all.filter((_, i) => tops[i] > fold);
  const enter = (els) =>
    gsap.to(els, {
      autoAlpha: 1,
      y: 0,
      duration: 0.75,
      ease: 'power3.out',
      stagger: 0.08,
      overwrite: true,
      clearProps: 'transform,opacity,visibility',
    });

  // Lo visible al cargar entra ya, escalonado, sin crear disparadores de
  // scroll. Al llegar con una View Transition, ya entra con la transición.
  if (!skipInView && inView.length) {
    gsap.set(inView, { autoAlpha: 0, y: 28 });
    enter(inView);
  }
  if (!below.length) return;
  // Lo que está bajo el pliegue se revela al hacer scroll (ScrollTrigger).
  gsap.set(below, { autoAlpha: 0, y: 28 });
  revealTriggers = ScrollTrigger.batch(below, {
    start: 'top 97%',
    once: true,
    interval: 0.08,
    batchMax: 6,
    onEnter: (batch) => enter(batch),
  });
  // (Sin ScrollTrigger.refresh() explícito: batch ya mide al crearse y
  //  ScrollTrigger se recalcula solo al cambiar el tamaño de la ventana.)
}

/** Título del hero: entra palabra por palabra (SplitType) y luego se restaura el texto. */
export function animateHeroTitle(root) {
  if (prefersReducedMotion()) return;
  // Si GSAP tarda (conexión lenta), se omite: una animación tardía sobre un
  // texto ya leído distrae más de lo que aporta.
  whenLibs(() => runHeroTitle(root), 700);
}

function runHeroTitle(root) {
  const title = root.querySelector('[data-split]');
  if (!title?.isConnected) return;
  const split = new SplitType(title, { types: 'words', tagName: 'span' });
  title.setAttribute('aria-label', title.textContent.trim());
  gsap.fromTo(
    split.words,
    // No parte de opacidad 0: el saludo es el elemento más grande de la
    // pantalla (LCP) y debe pintarse en el primer frame; las palabras suben
    // y ganan intensidad, pero el texto ya es legible desde el inicio.
    { yPercent: 55, opacity: 0.2, rotate: 3 },
    {
      yPercent: 0,
      opacity: 1,
      rotate: 0,
      duration: 0.8,
      ease: 'power4.out',
      stagger: 0.07,
      onComplete: () => {
        split.revert(); // DOM limpio (y legible por lectores de pantalla)
        title.removeAttribute('aria-label');
      },
    },
  );
  const rest = root.querySelectorAll('[data-hero-fade]');
  gsap.fromTo(rest, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.08, delay: 0.35, clearProps: 'all' });
}

/**
 * Contadores incrementales: cada [data-count] cuenta desde `previous[key]`
 * (o desde 0 al montar) hasta su valor. El texto final ya está en el HTML,
 * así que sin animación se ve el número correcto.
 * @param {HTMLElement} root
 * @param {Record<string, number>} [previous]
 */
export function animateCounters(root, previous = {}) {
  if (prefersReducedMotion()) return;
  whenLibs(() => runCounters(root, previous), 700);
}

function runCounters(root, previous) {
  const els = [...root.querySelectorAll('[data-count]')].filter((el) => el.isConnected);
  els.forEach((el) => {
    const target = Number(el.dataset.count);
    const key = el.dataset.countKey;
    const from = key && key in previous ? previous[key] : 0;
    if (!Number.isFinite(target) || from === target) return;
    const state = { value: from };
    el.textContent = String(from);
    gsap.to(state, {
      value: target,
      duration: Math.min(1.4, 0.5 + Math.abs(target - from) * 0.08),
      ease: 'power2.out',
      onUpdate: () => {
        el.textContent = String(Math.round(state.value));
      },
      onComplete: () => {
        el.textContent = String(target);
      },
    });
  });
}

/* ==========================================================================
 * Hero: cursor glow + botón magnético
 * ========================================================================== */

const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * Efectos de puntero del hero. Se delega en `root` (que no se re-pinta),
 * así sobreviven a los re-renders del panel. Devuelve una función de limpieza.
 */
export function bindHeroEffects(root) {
  if (!canHover()) return () => {};
  let frame = 0;
  let lastEvent = null;
  const magnets = new WeakMap();

  const magnetFor = (btn) => {
    if (!magnets.has(btn)) {
      magnets.set(btn, {
        x: gsap.quickTo(btn, 'x', { duration: 0.4, ease: 'power3.out' }),
        y: gsap.quickTo(btn, 'y', { duration: 0.4, ease: 'power3.out' }),
      });
    }
    return magnets.get(btn);
  };

  const update = () => {
    frame = 0;
    const ev = lastEvent;
    if (!ev || prefersReducedMotion() || !gsap) return;
    const hero = root.querySelector('.hero');
    if (!hero) return;
    const glow = hero.querySelector('.hero-cursor');
    const btn = hero.querySelector('[data-magnetic]');

    // 1) Lecturas primero (una sola pasada de layout)…
    const r = hero.getBoundingClientRect();
    const b = btn?.getBoundingClientRect();
    const gx = btn ? gsap.getProperty(btn, 'x') : 0;
    const gy = btn ? gsap.getProperty(btn, 'y') : 0;

    // 2) …luego escrituras. Cursor glow: solo transform sobre su propia capa.
    const inside = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
    if (glow) glow.style.transform = `translate3d(${ev.clientX - r.left - 230}px, ${ev.clientY - r.top - 230}px, 0)`;
    if (inside !== hero.classList.contains('is-glowing')) hero.classList.toggle('is-glowing', inside);

    // Botón magnético: atrae el botón hacia el cursor dentro de un radio.
    // (Se usa el centro en reposo, sin el desplazamiento actual, para que no "persiga" al cursor.)
    if (!btn) return;
    const cx = b.left - gx + b.width / 2;
    const cy = b.top - gy + b.height / 2;
    const dx = ev.clientX - cx;
    const dy = ev.clientY - cy;
    const radius = Math.max(b.width, b.height) * 0.9;
    if (Math.hypot(dx, dy) < radius) {
      if (!btn.classList.contains('is-magnet')) gsap.killTweensOf(btn); // corta el rebote elástico
      const m = magnetFor(btn);
      // Desplazamiento acotado: se nota el "imán" sin pisar el botón vecino.
      m.x(Math.max(-14, Math.min(14, dx * 0.25)));
      m.y(Math.max(-10, Math.min(10, dy * 0.3)));
      if (!btn.classList.contains('is-magnet')) btn.classList.add('is-magnet');
    } else if (btn.classList.contains('is-magnet')) {
      btn.classList.remove('is-magnet');
      magnets.delete(btn);
      gsap.to(btn, { x: 0, y: 0, duration: 0.8, ease: 'elastic.out(1, 0.4)', overwrite: true });
    }
  };

  const onMove = (ev) => {
    lastEvent = ev;
    if (!frame) frame = requestAnimationFrame(update);
  };
  const onLeave = () => {
    root.querySelector('.hero')?.classList.remove('is-glowing');
    const btn = root.querySelector('[data-magnetic].is-magnet');
    if (btn && gsap) {
      btn.classList.remove('is-magnet');
      gsap.to(btn, { x: 0, y: 0, duration: 0.8, ease: 'elastic.out(1, 0.4)', overwrite: true });
    }
  };

  root.addEventListener('pointermove', onMove, { passive: true });
  root.addEventListener('pointerleave', onLeave);
  return () => {
    cancelAnimationFrame(frame);
    root.removeEventListener('pointermove', onMove);
    root.removeEventListener('pointerleave', onLeave);
  };
}

/* ==========================================================================
 * Confeti
 * ========================================================================== */

let confettiFn = null;
let lastPointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, t: 0 };

// Recuerda dónde hizo clic el usuario para lanzar el confeti desde ahí.
window.addEventListener(
  'pointerup',
  (ev) => {
    lastPointer = { x: ev.clientX, y: ev.clientY, t: performance.now() };
  },
  { passive: true, capture: true },
);

async function getConfetti() {
  if (confettiFn) return confettiFn;
  const createConfetti = await loadConfetti();
  if (confettiFn) return confettiFn;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  confettiFn = createConfetti(canvas, { resize: true, useWorker: true, disableForReducedMotion: true });
  return confettiFn;
}

const CONFETTI_COLORS = ['#7c6cff', '#22d3ee', '#34d399', '#fbbf24', '#f472b6'];

/**
 * Lanza confeti. Sin coordenadas usa el último clic (si fue hace < 2 s)
 * o el elemento indicado, y si no, el centro de la pantalla.
 * @param {{ x?: number, y?: number, element?: Element }} [opts]
 */
export function celebrate({ x, y, element } = {}) {
  if (prefersReducedMotion()) return;
  let px = x;
  let py = y;
  if (px == null) {
    if (performance.now() - lastPointer.t < 2000) ({ x: px, y: py } = lastPointer);
    else if (element?.getBoundingClientRect) {
      const r = element.getBoundingClientRect();
      px = r.left + r.width / 2;
      py = r.top + r.height / 2;
    } else {
      px = window.innerWidth / 2;
      py = window.innerHeight / 2;
    }
  }
  const origin = { x: px / window.innerWidth, y: py / window.innerHeight };
  const base = { origin, colors: CONFETTI_COLORS, ticks: 180, scalar: 0.9, gravity: 1.1, zIndex: 900 };
  getConfetti().then((fire) => {
    if (prefersReducedMotion()) return; // la preferencia pudo cambiar mientras cargaba
    fire({ ...base, particleCount: 60, spread: 70, startVelocity: 38 });
    fire({ ...base, particleCount: 30, spread: 110, startVelocity: 24, decay: 0.92 });
  });
}

/* ==========================================================================
 * Arranque
 * ========================================================================== */

let started = false;

/**
 * @param {{ preference?: 'system'|'reduce' }} [opts]
 */
export function initMotion({ preference: initial = 'system' } = {}) {
  if (started) return;
  started = true;
  preference = initial === 'reduce' ? 'reduce' : 'system';
  reduceQuery.addEventListener('change', notifyMotionChange);
  finePointer.addEventListener('change', syncLenis); // p. ej. tablet a la que se conecta un ratón
  applyMotionClass();
  syncLenis();
  if (!prefersReducedMotion()) loadLibs().catch(() => {}); // en paralelo, sin bloquear
  // El fondo animado arranca cuando la página ya está pintada y en reposo:
  // durante la carga todo el trabajo va al contenido.
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 2500));
  const startBackground = () => document.documentElement.classList.add('bg-live');
  if (document.readyState === 'complete') setTimeout(() => idle(startBackground, { timeout: 3000 }), 1200);
  else window.addEventListener('load', () => setTimeout(() => idle(startBackground, { timeout: 3000 }), 1200), { once: true });
  // Precarga del confeti cuando el navegador esté libre: la primera
  // celebración no espera a la red.
  if (!prefersReducedMotion()) idle(() => loadConfetti().catch(() => {}), { timeout: 5000 });
}

/** Para pruebas o depuración desde la consola. */
export const motionLibsReady = () => loadLibs();
