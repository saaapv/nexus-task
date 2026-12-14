# Modelo de datos

Todo el estado vive en un único objeto gestionado por `src/js/core/store.js`. Se guarda en `localStorage` dentro de un sobre versionado.

- **JSON Schema** (draft 2020-12): [`docs/schema/state.schema.json`](schema/state.schema.json). Valida el contenido completo de la clave `nexus-tasks:state` e incluye las reglas de negocio que se pueden expresar de forma declarativa (ver [Validar con el schema](#validar-con-el-schema)).
- **Fuente de verdad en código:**
  - `createInitialState()` y `normalize()` en `store.js`;
  - `TASK_STATUSES`, `TASK_PRIORITIES`, `TASK_CATEGORIES` y `TASK_LIMITS` en `src/js/utils/validators.js`.

## Convenciones

| Tipo | Formato | Ejemplo | Uso |
| --- | --- | --- | --- |
| Día | `YYYY-MM-DD` en **hora local** | `2026-12-13` | `dueDate`, claves de `history` |
| Fecha y hora local | `YYYY-MM-DDTHH:mm` (sin zona) | `2026-12-13T16:30` | `reminderAt` (valor de `<input type="datetime-local">`) |
| Momento | ISO 8601 en UTC | `2026-12-13T21:30:00.000Z` | `createdAt`, `updatedAt`, `startedAt`, `completedAt`, `reminderFiredAt`, `savedAt` |
| Id | UUID v4 | `3f1c2a9e-…` | Todas las entidades |

Las funciones de fecha están en `src/js/utils/dates.js` (`todayKey()`, `toDateKey()`, `isValidDateKey()`…). Se usan días locales (no UTC) para que "hoy" sea el día del usuario.

## Estructura

```
{                                     ← lo que guarda localStorage["nexus-tasks:state"]
  version: 3,                         ← STATE_VERSION
  savedAt: "2026-12-13T21:30:00.000Z",
  data: {                             ← lo que devuelve store.getState()
    tasks:         Task[],            ordenadas por `order`
    habits:        Habit[],
    notifications: Notification[],    últimas 20, más nuevas primero
    settings:      Settings,
    meta:          Meta
  }
}
```

### Task

| Campo | Tipo | Reglas |
| --- | --- | --- |
| `id` | `string` | UUID |
| `title` | `string` | Obligatorio, sin espacios al inicio ni al final, 1–120 caracteres |
| `description` | `string` | 0–2000 caracteres (antes `notes`, ver migración 2) |
| `category` | `"trabajo" \| "personal" \| "estudio" \| "salud" \| "hogar" \| "finanzas" \| null` | `null` = sin categoría |
| `status` | `"todo" \| "in_progress" \| "done"` | Coherente con `progress` (ver reglas) |
| `progress` | `integer` 0–100 | Coherente con `status` |
| `priority` | `"low" \| "medium" \| "high"` | Por defecto `"medium"` |
| `dueDate` | día \| `null` | Día válido (rechaza `2026-02-30`) |
| `reminderAt` | fecha y hora local \| `null` | En el formulario, uno nuevo o cambiado debe ser futuro |
| `reminderFired` | `boolean` | `true` cuando ya se avisó. Cambiar `reminderAt` lo vuelve a `false` |
| `reminderFiredAt` | momento \| `null` | Obligatorio si `reminderFired` es `true` |
| `tags` | `string[]` | Minúsculas, sin `#`, sin duplicados; máx. 8 de 1–24 caracteres |
| `subtasks` | `Subtask[]` | Máx. 30 |
| `order` | `number` | Posición (menor = arriba). Solo la cambia `reorderTasks` |
| `createdAt`, `updatedAt` | momento | |
| `startedAt` | momento \| `null` | La primera vez que pasa a `in_progress` (o a `done` sin pasar por ahí) |
| `completedAt` | momento \| `null` | Al pasar a `done` |

**Subtask:** `{ id: string, title: string (1–120), done: boolean }`

### Habit

| Campo | Tipo | Reglas |
| --- | --- | --- |
| `id` | `string` | UUID |
| `name` | `string` | Obligatorio, 1–60 caracteres |
| `color` | `string` | Hex `#rrggbb` (por defecto `#7c6cff`; la interfaz ofrece `HABIT_COLORS`) |
| `targetPerWeek` | `integer` 1–7 | Por defecto 7 |
| `history` | `{ [día]: true }` | Días cumplidos. Nunca días futuros |
| `createdAt`, `updatedAt` | momento | |

### Notification (historial de avisos)

| Campo | Tipo | Notas |
| --- | --- | --- |
| `id` | `string` | UUID |
| `type` | `"reminder"` | Único tipo por ahora |
| `taskId` | `string` | Tarea que originó el aviso (puede haberse borrado después) |
| `title`, `body` | `string` | Texto mostrado |
| `createdAt` | momento | |
| `read` | `boolean` | |

### Settings

| Campo | Tipo | Por defecto | Qué controla |
| --- | --- | --- | --- |
| `theme` | `"system" \| "dark" \| "light"` | `"system"` | Tema; "system" sigue `prefers-color-scheme` en vivo |
| `notifications` | `boolean` | `false` | Notificaciones nativas del sistema (requieren permiso) |
| `sound` | `boolean` | `true` | Sonido al dispararse un recordatorio |
| `motion` | `"system" \| "reduce"` | `"system"` | "reduce" desactiva las animaciones no esenciales aunque el sistema no lo pida |
| `sidebarCollapsed` | `boolean` | `false` | Menú lateral contraído a iconos (escritorio) |
| `shortcuts` | `boolean` | `true` | Atajos de una tecla `N`, `T`, `/`, `?`, `1`–`4` |
| `weekStartsOn` | `0 \| 1` | `1` | Día de inicio de semana (0 domingo, 1 lunes): KPIs, lista y heatmap |

### Meta

| Campo | Tipo | Notas |
| --- | --- | --- |
| `createdAt` | momento | Primer arranque |
| `seededAt` | momento \| `null` | Cuándo se crearon los datos de ejemplo. No se vuelven a crear aunque borres todas las tareas (sí tras `store.reset()`) |
| `notificationsPrompted` | `boolean` | Ya se pidió permiso de notificaciones (primer clic en la campana) |

## Reglas de negocio

### Tareas: estado ⇄ progreso

Hay dos modos según si la tarea tiene subtareas. En los dos, `done ⇔ 100 %`.

#### Modo A: sin subtareas (progreso manual con el slider)

| Estado | Progreso | `startedAt` | `completedAt` |
| --- | --- | --- | --- |
| `todo` | `0` | `null` | `null` |
| `in_progress` | `1`–`99` | fijado | `null` |
| `done` | `100` | fijado | fijado |

| Acción | Efecto |
| --- | --- |
| `setTaskStatus(id, 'todo')` | `progress = 0`; se limpian `startedAt` y `completedAt` |
| `setTaskStatus(id, 'in_progress')` | Conserva el progreso si está entre 1 y 99. Si era 0 pasa a **10** (`PROGRESS_ON_START`); si era 100 (reabrir) pasa a **90** (`PROGRESS_ON_REOPEN`). Fija `startedAt` si no existía, limpia `completedAt` |
| `setTaskStatus(id, 'done')` | `progress = 100`, `completedAt = ahora`, `startedAt` si no existía |
| `setTaskProgress(id, n)` | Redondea y limita a 0–100. El estado se deriva: `0 → todo`, `100 → done`, resto `→ in_progress`, con los mismos efectos en las fechas |

#### Modo B: con subtareas (progreso automático)

El progreso es **siempre** `round(hechas / total × 100)` y no se puede fijar a mano: `setTaskProgress` devuelve `{ ok: false, errors: { progress } }` y en la interfaz el slider queda deshabilitado.

| Estado | Progreso | Subtareas |
| --- | --- | --- |
| `todo` | `0` | ninguna marcada |
| `in_progress` | `0`–`99` | se permite 0 % ("empezada, sin subtareas hechas") |
| `done` | `100` | todas marcadas |

| Acción | Efecto |
| --- | --- |
| `setTaskStatus → todo` | Desmarca todas las subtareas |
| `setTaskStatus → in_progress` | Progreso = % hecho. Si **todas** están hechas, se rechaza (`errors.status`): hay que desmarcar una para reabrir |
| `setTaskStatus → done` | Marca todas las subtareas |
| `toggleSubtask` / guardar subtareas cambiadas | Recalcula: `100 % → done`, `0 % → todo`, resto `→ in_progress` |
| Quitar todas las subtareas | Vuelve al modo A conservando el estado (con un progreso coherente) |

#### Crear, editar, ordenar y borrar

| Método | Regla |
| --- | --- |
| `addTask(datos)` | Valida. La tarea nueva va **arriba**. Si trae `status` o `progress` iniciales, pasa por las mismas reglas. Limpia las etiquetas (minúsculas, sin `#`, sin duplicados) |
| `updateTask(id, cambios)` | Valida la tarea **resultante**. Prioridad: subtareas cambiadas → progreso derivado; si no, `progress` → `setTaskProgress`; si no, `status` → `setTaskStatus`. Nunca cambia `id`, `createdAt` ni `order`. Si cambia `reminderAt`, vuelve a `reminderFired = false` |
| `reorderTasks(ids)` | Reasigna `order` según la lista. Las tareas que falten van al final, conservando su orden |
| `deleteTask(id)` | Devuelve `{ task, index }` (o `null`) para poder deshacer |
| `restoreTask(task, index)` | Vuelve a insertar la tarea en su posición ("Deshacer") |

### Hábitos: rachas

| Método | Regla |
| --- | --- |
| `toggleHabitDay(id, día)` | Marca o desmarca un día. **No** se permiten días futuros |
| `toggleHabitToday(id)` | Atajo para hoy. Devuelve `{ ok, done, streak }` |
| `computeStreak(hábito)` | Días **consecutivos** cumplidos que terminan hoy. Si hoy aún no está marcado, cuenta hasta ayer: la racha no "se rompe" a mitad del día. Un día sin marcar en medio la corta |
| `computeLongestStreak(hábito)` | La racha más larga de toda la historia (récord) |

Ejemplo (hoy = día 0; marcados los días 1, 2, 3, 6, 7, 8 y 9 anteriores): racha actual **3**, récord **4**. Al marcar hoy, la racha pasa a **4**. Si además se marcan los días 4 y 5, todo se une: racha **10**.

### Recordatorios

Viven en cada tarea (`reminderAt`, `reminderFired`, `reminderFiredAt`); no hay una colección aparte.

| Regla | Detalle |
| --- | --- |
| Vencido | `reminderAt <= ahora`, `reminderFired = false` y la tarea **no** está hecha |
| Tareas hechas | No avisan. Si se reabren con el recordatorio ya pasado, avisan como "atrasado" |
| Aviso único | Al dispararse se marca `reminderFired`; no se repite aunque recargues |
| Reprogramar | Cambiar `reminderAt` lo deja pendiente otra vez. Editar otros campos no |
| Atrasado | Más de 5 min tarde (`LATE_AFTER`), p. ej. con la app cerrada: el texto empieza por "Atrasado · era …" |
| Muchos atrasados | Más de 3 (`MAX_NATIVE_BURST`): todos van al historial, pero se muestra un solo aviso con el resumen |

Métodos: `getDueReminders(now)`, `getNextReminder(now)` y `fireReminder(taskId, { title, body })`. Este último marca la tarea **y** añade la entrada al historial en un solo cambio. El historial guarda las 20 más recientes (`MAX_NOTIFICATIONS`); ver también `markNotificationRead(id)`, `markAllNotificationsRead()` y `clearNotifications()`.

## Resultado de los métodos

Los métodos que validan **no lanzan errores**: devuelven un objeto.

```js
store.addTask({ title: '' });
// → { ok: false, errors: { title: 'El título es obligatorio.' } }

store.addTask({ title: 'Comprar pan' });
// → { ok: true, errors: {}, task: { id: '…', status: 'todo', progress: 0, … } }

store.setTaskProgress(id, 55);
// → { ok: true, errors: {}, task: { …, status: 'in_progress', progress: 55 } }

store.toggleHabitToday(habitId);
// → { ok: true, errors: {}, done: true, streak: 4 }
```

`addHabit` y `updateHabit` devuelven `{ ok, errors, habit }`. Un id inexistente da `{ ok: false, errors: { id: 'Tarea no encontrada.' } }` (o `'Hábito no encontrado.'`).

## Eventos del store

`store.subscribe(fn)` llama a `fn(state, change)` después de cada cambio y devuelve una función para desuscribirse.

| `change.type` | Datos extra |
| --- | --- |
| `task:added` | `id` |
| `task:updated` | `id`, `changes` (campos modificados) |
| `task:status` | `id`, `from`, `to` |
| `task:progress` | `id`, `from`, `to` |
| `task:subtask` | `id`, `subtaskId` |
| `task:deleted` | `id`, `task` |
| `task:restored` | `id` |
| `tasks:reordered` | `ids` |
| `habit:added` · `habit:updated` | `id` |
| `habit:deleted` | `id`, `habit` |
| `habit:toggled` | `id`, `date`, `done` |
| `reminder:fired` | `id` (tarea), `notificationId` |
| `notifications:read` | `ids` |
| `notifications:cleared` | — |
| `settings:updated` | `changes` |
| `meta:updated` | `changes` |
| `meta:seeded` | — |
| `state:reset` | — |

## Persistencia

- **Clave:** `nexus-tasks:state` (prefijo `nexus-tasks:` de `storage.js` + `STORAGE_KEY`).
- **Cuándo se guarda:** 200 ms después del último cambio (`PERSIST_DELAY`), y de inmediato al ocultar o cerrar la pestaña (`pagehide`, `visibilitychange`). `store.flush()` fuerza el guardado.
- **Sin `localStorage`** (modo privado estricto, cuota llena): se usa un respaldo en memoria y la app sigue funcionando, sin guardar.

### Versionado y migraciones

`storage.loadVersioned('state', { version: STATE_VERSION, migrations: MIGRATIONS })`:

| Caso | Resultado (`status`) |
| --- | --- |
| No hay datos | Estado inicial (`empty`) |
| Misma versión | Se carga tal cual (`ok`) |
| Versión anterior | Se ejecutan `MIGRATIONS[v]` para cada versión `v` desde la guardada + 1 hasta la actual, y se guarda (`migrated`) |
| Versión posterior (datos de una app más nueva) | Estado inicial y copia en `nexus-tasks:state.backup` (`future`) |
| JSON dañado o migración fallida | Estado inicial y copia en `nexus-tasks:state.backup` (`error`) |

Después, `normalize()` rellena con valores por defecto cualquier campo que falte, así que añadir un **campo opcional nuevo** con valor por defecto en `createInitialState()` no necesita migración.

| Versión | Cambios |
| --- | --- |
| 0 | Datos sin sobre (antes de la fase 3) |
| 1 | Sobre `{ version, savedAt, data }` |
| 2 | Tareas: `notes` → `description`; nuevos `category`, `reminderAt`, `subtasks` |
| 3 | Tareas: `reminderFired`, `reminderFiredAt`; nuevo `notifications`; `settings.sound`; se elimina `reminders` |

Además, `store.init()` absorbe la clave antigua `nexus-tasks:theme` (fase 2) dentro de `settings.theme`.

### Cambiar el modelo

1. **¿Solo añades un ajuste o un campo con valor por defecto?** Añádelo en `createInitialState()` (o en `normalizeTask` / `normalizeHabit`) y listo: no hace falta versión nueva.
2. **¿Renombras, mueves, borras o cambias el significado de un campo?**
   1. Sube `STATE_VERSION` en `store.js` (p. ej. a `4`).
   2. Añade `MIGRATIONS[4] = (data) => ({ …data, /* transforma v3 → v4 */ })`. Recibe los datos de la versión anterior y devuelve los nuevos; no debe lanzar errores con datos parciales.
   3. Actualiza `STATE_VERSION` en `scripts/seed.js`.
3. En los dos casos:
   - actualiza `docs/schema/state.schema.json` (`version`, campos y `required`) y este documento;
   - comprueba que el estado guardado por la app sigue validando (ver abajo).

## Validar con el schema

El schema exige todos los campos (`required`) y no admite campos extra (`additionalProperties: false`), así que detecta tanto datos rotos como cambios en el modelo que no se documentaron. Además de tipos y límites, comprueba estas **reglas de negocio**:

- `done` ⇒ `progress = 100` y `completedAt` fijado; con subtareas, todas marcadas.
- `todo` ⇒ `progress = 0`, sin `startedAt` ni `completedAt`; con subtareas, ninguna marcada.
- `in_progress` ⇒ `progress ≤ 99`, con `startedAt` y sin `completedAt`; sin subtareas, además `progress ≥ 1`.
- `reminderFired = true` ⇒ `reminderFiredAt` fijado.
- Etiquetas en minúsculas y sin `#`; claves de `history` con forma de día; máximo 20 avisos.

Lo que **no** puede comprobar un schema, y sí hace el store, es:
- que un día exista de verdad (`2026-02-30`);
- que el progreso con subtareas sea exactamente el % hecho;
- que no haya días futuros en `history`.

Para validar desde la consola del navegador, copia el estado:

```js
copy(localStorage.getItem('nexus-tasks:state'));   // DevTools: copia al portapapeles
```

y valídalo con cualquier validador de JSON Schema 2020-12, por ejemplo [Ajv](https://ajv.js.org):

```bash
npm install --no-save ajv ajv-formats
node -e "
const Ajv = require('ajv/dist/2020').default, addFormats = require('ajv-formats');
const ajv = addFormats(new Ajv({ allErrors: true }));
const ok = ajv.validate(require('./docs/schema/state.schema.json'), require('./estado.json'));
console.log(ok ? 'válido' : ajv.errors);"
```

`npm run seed -- --out demo.json` genera un estado de ejemplo que cumple el schema.

<details>
<summary><strong>JSON Schema completo</strong> (<code>docs/schema/state.schema.json</code>)</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://nexus-tasks.local/schema/state.schema.json",
  "title": "Nexus Tasks · estado guardado",
  "description": "Lo que la app guarda en localStorage bajo la clave \"nexus-tasks:state\": un sobre versionado con el estado completo. Versión de datos 3. Ver docs/DATA_MODEL.md.",
  "type": "object",
  "required": ["version", "savedAt", "data"],
  "additionalProperties": false,
  "properties": {
    "version": { "const": 3, "description": "STATE_VERSION de src/js/core/store.js. Si cambia, hay que añadir una migración." },
    "savedAt": { "$ref": "#/$defs/isoDateTime" },
    "data": { "$ref": "#/$defs/state" }
  },
  "$defs": {
    "id": { "type": "string", "minLength": 1, "description": "UUID v4 (crypto.randomUUID o equivalente)." },
    "isoDateTime": { "type": "string", "format": "date-time", "description": "Momento en ISO 8601 UTC, p. ej. 2026-12-12T15:26:00.000Z." },
    "dayKey": {
      "type": "string",
      "pattern": "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$",
      "description": "Día en hora local, YYYY-MM-DD. La app además rechaza días imposibles como 2026-02-30."
    },
    "localDateTime": {
      "type": "string",
      "pattern": "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])T([01]\\d|2[0-3]):[0-5]\\d$",
      "description": "Fecha y hora local sin zona, YYYY-MM-DDTHH:mm (valor de <input type=datetime-local>)."
    },

    "state": {
      "type": "object",
      "required": ["tasks", "habits", "notifications", "settings", "meta"],
      "additionalProperties": false,
      "properties": {
        "tasks": { "type": "array", "items": { "$ref": "#/$defs/task" } },
        "habits": { "type": "array", "items": { "$ref": "#/$defs/habit" } },
        "notifications": { "type": "array", "maxItems": 20, "items": { "$ref": "#/$defs/notification" }, "description": "Historial de avisos, más recientes primero (MAX_NOTIFICATIONS = 20)." },
        "settings": { "$ref": "#/$defs/settings" },
        "meta": { "$ref": "#/$defs/meta" }
      }
    },

    "task": {
      "type": "object",
      "required": [
        "id", "title", "description", "category", "status", "progress", "priority", "dueDate",
        "reminderAt", "reminderFired", "reminderFiredAt", "tags", "subtasks", "order",
        "createdAt", "updatedAt", "startedAt", "completedAt"
      ],
      "additionalProperties": false,
      "properties": {
        "id": { "$ref": "#/$defs/id" },
        "title": { "type": "string", "minLength": 1, "maxLength": 120, "pattern": "\\S", "description": "Obligatorio; se guarda sin espacios al inicio ni al final." },
        "description": { "type": "string", "maxLength": 2000 },
        "category": { "enum": ["trabajo", "personal", "estudio", "salud", "hogar", "finanzas", null], "description": "TASK_CATEGORIES (validators.js); null = sin categoría." },
        "status": { "enum": ["todo", "in_progress", "done"] },
        "progress": { "type": "integer", "minimum": 0, "maximum": 100 },
        "priority": { "enum": ["low", "medium", "high"] },
        "dueDate": { "oneOf": [{ "$ref": "#/$defs/dayKey" }, { "type": "null" }] },
        "reminderAt": { "oneOf": [{ "$ref": "#/$defs/localDateTime" }, { "type": "null" }] },
        "reminderFired": { "type": "boolean", "description": "true cuando ya se avisó. Cambiar reminderAt lo vuelve a false." },
        "reminderFiredAt": { "oneOf": [{ "$ref": "#/$defs/isoDateTime" }, { "type": "null" }] },
        "tags": {
          "type": "array",
          "maxItems": 8,
          "uniqueItems": true,
          "items": { "type": "string", "minLength": 1, "maxLength": 24, "pattern": "^(?!#)[^A-ZÁÉÍÓÚÜÑ]+$", "description": "Minúsculas, sin # inicial." }
        },
        "subtasks": { "type": "array", "maxItems": 30, "items": { "$ref": "#/$defs/subtask" } },
        "order": { "type": "number", "description": "Posición (menor = arriba). Solo la cambia reorderTasks." },
        "createdAt": { "$ref": "#/$defs/isoDateTime" },
        "updatedAt": { "$ref": "#/$defs/isoDateTime" },
        "startedAt": { "oneOf": [{ "$ref": "#/$defs/isoDateTime" }, { "type": "null" }] },
        "completedAt": { "oneOf": [{ "$ref": "#/$defs/isoDateTime" }, { "type": "null" }] }
      },
      "allOf": [
        {
          "$comment": "Regla: done ⇔ 100 %. Una tarea hecha tiene progreso 100 y fecha de completado.",
          "if": { "properties": { "status": { "const": "done" } }, "required": ["status"] },
          "then": { "properties": { "progress": { "const": 100 }, "completedAt": { "$ref": "#/$defs/isoDateTime" } } }
        },
        {
          "$comment": "Regla: por hacer ⇒ 0 % y sin fechas de inicio ni de completado.",
          "if": { "properties": { "status": { "const": "todo" } }, "required": ["status"] },
          "then": { "properties": { "progress": { "const": 0 }, "startedAt": { "type": "null" }, "completedAt": { "type": "null" } } }
        },
        {
          "$comment": "Regla: en curso ⇒ menos de 100 %, con fecha de inicio y sin fecha de completado.",
          "if": { "properties": { "status": { "const": "in_progress" } }, "required": ["status"] },
          "then": { "properties": { "progress": { "type": "integer", "maximum": 99 }, "startedAt": { "$ref": "#/$defs/isoDateTime" }, "completedAt": { "type": "null" } } }
        },
        {
          "$comment": "Modo A (sin subtareas): en curso ⇔ 1–99 %. Con subtareas se permite 0 % («empezada»).",
          "if": { "properties": { "status": { "const": "in_progress" }, "subtasks": { "type": "array", "maxItems": 0 } }, "required": ["status", "subtasks"] },
          "then": { "properties": { "progress": { "type": "integer", "minimum": 1 } } }
        },
        {
          "$comment": "Modo B (con subtareas): hecha ⇒ todas las subtareas marcadas.",
          "if": { "properties": { "status": { "const": "done" }, "subtasks": { "type": "array", "minItems": 1 } }, "required": ["status", "subtasks"] },
          "then": { "properties": { "subtasks": { "type": "array", "items": { "type": "object", "properties": { "done": { "const": true } } } } } }
        },
        {
          "$comment": "Modo B: por hacer ⇒ ninguna subtarea marcada.",
          "if": { "properties": { "status": { "const": "todo" }, "subtasks": { "type": "array", "minItems": 1 } }, "required": ["status", "subtasks"] },
          "then": { "properties": { "subtasks": { "type": "array", "items": { "type": "object", "properties": { "done": { "const": false } } } } } }
        },
        {
          "$comment": "Un recordatorio avisado guarda cuándo se avisó.",
          "if": { "properties": { "reminderFired": { "const": true } }, "required": ["reminderFired"] },
          "then": { "properties": { "reminderFiredAt": { "$ref": "#/$defs/isoDateTime" } } }
        }
      ]
    },

    "subtask": {
      "type": "object",
      "required": ["id", "title", "done"],
      "additionalProperties": false,
      "properties": {
        "id": { "$ref": "#/$defs/id" },
        "title": { "type": "string", "minLength": 1, "maxLength": 120, "pattern": "\\S" },
        "done": { "type": "boolean" }
      }
    },

    "habit": {
      "type": "object",
      "required": ["id", "name", "color", "targetPerWeek", "history", "createdAt", "updatedAt"],
      "additionalProperties": false,
      "properties": {
        "id": { "$ref": "#/$defs/id" },
        "name": { "type": "string", "minLength": 1, "maxLength": 60, "pattern": "\\S" },
        "color": { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" },
        "targetPerWeek": { "type": "integer", "minimum": 1, "maximum": 7, "description": "Días por semana que se quieren cumplir." },
        "history": {
          "type": "object",
          "description": "Días cumplidos: { \"YYYY-MM-DD\": true }. Nunca días futuros.",
          "propertyNames": { "$ref": "#/$defs/dayKey" },
          "additionalProperties": { "const": true }
        },
        "createdAt": { "$ref": "#/$defs/isoDateTime" },
        "updatedAt": { "$ref": "#/$defs/isoDateTime" }
      }
    },

    "notification": {
      "type": "object",
      "required": ["id", "type", "taskId", "title", "body", "createdAt", "read"],
      "additionalProperties": false,
      "properties": {
        "id": { "$ref": "#/$defs/id" },
        "type": { "const": "reminder" },
        "taskId": { "$ref": "#/$defs/id", "description": "La tarea puede haberse borrado después." },
        "title": { "type": "string", "minLength": 1 },
        "body": { "type": "string" },
        "createdAt": { "$ref": "#/$defs/isoDateTime" },
        "read": { "type": "boolean" }
      }
    },

    "settings": {
      "type": "object",
      "required": ["theme", "notifications", "sound", "motion", "sidebarCollapsed", "shortcuts", "weekStartsOn"],
      "additionalProperties": false,
      "properties": {
        "theme": { "enum": ["system", "dark", "light"], "default": "system" },
        "notifications": { "type": "boolean", "default": false, "description": "Notificaciones nativas del sistema (requieren permiso del navegador)." },
        "sound": { "type": "boolean", "default": true },
        "motion": { "enum": ["system", "reduce"], "default": "system" },
        "sidebarCollapsed": { "type": "boolean", "default": false },
        "shortcuts": { "type": "boolean", "default": true, "description": "Atajos de una tecla N, T, /, ?, 1–4." },
        "weekStartsOn": { "enum": [0, 1], "default": 1, "description": "0 = domingo, 1 = lunes." }
      }
    },

    "meta": {
      "type": "object",
      "required": ["createdAt", "seededAt", "notificationsPrompted"],
      "additionalProperties": false,
      "properties": {
        "createdAt": { "$ref": "#/$defs/isoDateTime" },
        "seededAt": { "oneOf": [{ "$ref": "#/$defs/isoDateTime" }, { "type": "null" }] },
        "notificationsPrompted": { "type": "boolean" }
      }
    }
  }
}
```

</details>
