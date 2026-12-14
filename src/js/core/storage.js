/**
 * core/storage.js
 * --------------------------------------------------------------------------
 * Propósito: Envoltorio seguro de localStorage con versionado y migraciones.
 *
 * Responsabilidades:
 *  - Prefijar todas las claves con "nexus-tasks:"
 *  - Serializar/deserializar JSON con try/catch (nunca lanza)
 *  - Fallback a memoria si localStorage no está disponible
 *    (modo privado, iframes con sandbox, cuota llena)
 *  - Guardar datos dentro de un "sobre" con versión y migrarlos al leer
 *
 * API básica:
 *  - storage.get(key, fallback)
 *  - storage.set(key, value)         → true si quedó guardado de forma persistente
 *  - storage.remove(key)
 *  - storage.clear()                 → borra solo las claves de esta app
 *  - storage.isPersistent            → boolean
 *
 * API versionada:
 *  - storage.saveVersioned(key, data, version)
 *  - storage.loadVersioned(key, { version, migrations, fallback })
 *      → { data, status, fromVersion }
 *        status: 'empty' | 'ok' | 'migrated' | 'future' | 'error'
 *
 * Formato guardado:
 *  { "version": 1, "savedAt": "2026-12-12T15:00:00.000Z", "data": { … } }
 *
 * Migraciones: objeto { versiónDestino: (data) => nuevaData }.
 * Para pasar de v1 a v3 se ejecutan en orden migrations[2] y migrations[3].
 * Si una migración falla, se guarda una copia del original en "<key>.backup"
 * y se devuelve el fallback, para no perder datos.
 */

const PREFIX = 'nexus-tasks:';
const memory = new Map();

function detectLocalStorage() {
  try {
    const probe = `${PREFIX}__probe__`;
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

const persistent = detectLocalStorage();

function readRaw(key) {
  try {
    return persistent ? localStorage.getItem(PREFIX + key) : (memory.get(key) ?? null);
  } catch {
    return memory.get(key) ?? null;
  }
}

function writeRaw(key, raw) {
  try {
    if (!persistent) throw new Error('localStorage no disponible');
    localStorage.setItem(PREFIX + key, raw);
    return true;
  } catch (err) {
    if (persistent) console.warn(`[storage] No se pudo guardar "${key}" (¿cuota llena?). Se mantiene en memoria.`, err);
    memory.set(key, raw);
    return false;
  }
}

const isEnvelope = (v) =>
  v !== null && typeof v === 'object' && Number.isInteger(v.version) && 'data' in v;

export const storage = {
  get isPersistent() {
    return persistent;
  },

  /* ---------- API básica ---------- */

  get(key, fallback = null) {
    const raw = readRaw(key);
    if (raw == null) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },

  set(key, value) {
    let raw;
    try {
      raw = JSON.stringify(value);
    } catch (err) {
      console.error(`[storage] "${key}" no se puede serializar a JSON`, err);
      return false;
    }
    return writeRaw(key, raw);
  },

  remove(key) {
    try {
      if (persistent) localStorage.removeItem(PREFIX + key);
    } catch {
      /* ignorar */
    }
    memory.delete(key);
  },

  clear() {
    try {
      if (persistent) {
        Object.keys(localStorage)
          .filter((k) => k.startsWith(PREFIX))
          .forEach((k) => localStorage.removeItem(k));
      }
    } catch {
      /* ignorar */
    }
    memory.clear();
  },

  /* ---------- API versionada ---------- */

  saveVersioned(key, data, version) {
    return this.set(key, { version, savedAt: new Date().toISOString(), data });
  },

  loadVersioned(key, { version, migrations = {}, fallback = null } = {}) {
    const raw = readRaw(key);
    if (raw == null) return { data: fallback, status: 'empty', fromVersion: null };

    let stored;
    try {
      stored = JSON.parse(raw);
    } catch (err) {
      // JSON dañado: se guarda el texto original para poder recuperarlo a mano.
      console.error(`[storage] "${key}" contiene JSON inválido. Copia guardada en "${key}.backup".`, err);
      writeRaw(`${key}.backup`, raw);
      return { data: fallback, status: 'error', fromVersion: null };
    }
    if (stored == null) return { data: fallback, status: 'empty', fromVersion: null };

    // Datos sin sobre (formato antiguo) se tratan como versión 0.
    const fromVersion = isEnvelope(stored) ? stored.version : 0;
    let data = isEnvelope(stored) ? stored.data : stored;

    if (fromVersion === version) return { data, status: 'ok', fromVersion };

    if (fromVersion > version) {
      // Datos de una versión más nueva de la app: no tocarlos.
      console.warn(`[storage] "${key}" tiene versión ${fromVersion} y la app espera ${version}. Se usan valores por defecto sin sobrescribir.`);
      this.set(`${key}.backup`, stored);
      return { data: fallback, status: 'future', fromVersion };
    }

    try {
      for (let v = fromVersion + 1; v <= version; v++) {
        const migrate = migrations[v];
        if (typeof migrate === 'function') data = migrate(data);
      }
      this.saveVersioned(key, data, version);
      console.info(`[storage] "${key}" migrado de v${fromVersion} a v${version}.`);
      return { data, status: 'migrated', fromVersion };
    } catch (err) {
      console.error(`[storage] Falló la migración de "${key}". Copia guardada en "${key}.backup".`, err);
      this.set(`${key}.backup`, stored);
      return { data: fallback, status: 'error', fromVersion };
    }
  },
};
