---
slug: block-audit
name: Block Audit Addon
version: 1.0.0
category: Seguridad
status: estable
packs: [BP]
bpUuid: "6e34f0a1-5c84-4b16-9e51-0e9b2af7319c"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/block_audit_addon"]
dependencies: []
lastUpdated: 2026-12-15
---

# Block Audit Addon

> Block Audit v1.0.0: audita rupturas, colocaciones y explosiones (jugador, XUID y dimensión), retiene 1,500 eventos en SQLite V3, caché de 12 por bloque, comandos OP, Vara de Auditoría y exportación blockaudit:export.

## Qué añade

- **Auditoría acotada de bloques en un único script:** `scripts/main.js` (792 líneas, puente SQLite V3 incluido); no añade ítems, bloques, entidades, Resource Pack ni formularios.
- **Registro de tres tipos de evento:** ruptura de bloque por jugador (`playerBreakBlock`), colocación de bloque por jugador (`playerPlaceBlock`) y destrucción de bloque por explosión (`blockExplode`), con marca de tiempo, acción, jugador, XUID, dimensión, coordenadas enteras, tipo de bloque y, en explosiones, fuente y estado posterior `minecraft:air`.
- **Retención global y caché por bloque:** conserva los últimos 1500 eventos en memoria y en SQLite V3 (`block_audit_log_v1`), y mantiene una caché en memoria de los últimos 12 registros por coordenada de bloque, con hasta 5000 bloques distintos en la sesión.
- **Persistencia por lotes:** agrupa las escrituras SQLite cada 80 eventos o cada 200 ticks (10 segundos), además de volcar al exportar; por defecto no imprime cada evento en consola para evitar E/S por tick.
- **Herramientas de consulta para operadores:** tres grupos de comandos (coordenadas, historial por jugador y entrega de la Vara de Auditoría) y una vara física basada en un palo renombrado que consulta el historial con clic derecho o izquierdo.
- **Exportador para consola/VPS:** el scriptevent `blockaudit:export`, invocado desde un origen que no sea jugador, fuerza el volcado y escribe `[BLOCK_AUDIT_DUMP] <json>` con los eventos retenidos.

## Mecánicas clave

### Registro de eventos y formato de entrada

- **Suscripciones de auditoría:** `world.afterEvents.playerBreakBlock` llama a `record("break", event)`, `world.afterEvents.playerPlaceBlock` llama a `record("place", event)` y `world.afterEvents.blockExplode` llama a `recordExplosion(event)`.
- **Ruptura y colocación (`record`):**
  - Para `break` usa la permutación original `event.brokenBlockPermutation`; para `place` usa `event.block.permutation`; si falta jugador, permutación o ubicación, ignora el evento silenciosamente.
  - La entrada compacta tiene `{ t, a, p, xuid, d, x, y, z, b }`: `t = Date.now()`, `a = "break"` o `"place"`, `p` = nombre del jugador saneado a 32 caracteres, `xuid` = XUID saneado a 32, `d` = dimensión saneada a 48 (`block.dimension.id`, `event.dimension.id` o `player.dimension.id`), `x/y/z` = coordenadas enteras con `Math.floor`, `b` = ID del tipo de bloque saneado a 80.
  - `clean(value, size)` elimina caracteres de control, `§` y backticks, colapsa espacios y recorta al tamaño indicado.
- **Explosiones (`recordExplosion`):**
  - Requiere `event.block`, `event.block.location` y `event.explodedBlockPermutation`; si faltan, no registra nada.
  - La entrada tiene `{ t, a: "explode", p, xuid, source, d, x, y, z, b, after: "minecraft:air" }`; `b` es el tipo del bloque destruido (`event.explodedBlockPermutation.type.id`) y `d` toma `event.dimension.id` o `block.dimension.id`.
  - `sourceDetails(event.source)` guarda `source = typeId` de la fuente (o `"unknown"`), `player` = nombre de la fuente solo si `typeId === "minecraft:player"` (si no, `"unknown"`) y `xuid` solo si es jugador. El comentario del código aclara que una entidad TNT no expone de forma fiable a quien la activó, por lo que no se atribuye la explosión a un jugador por TNT.
- **Texto de acciones (`actionText`):** usado por las consultas para mostrar "rompió" más el tipo de bloque, "colocó" más el tipo de bloque, "explotó" más el bloque y "a aire" con la fuente entre paréntesis, o el nombre de la acción saneado a 24 caracteres.

### Retención, índices y persistencia SQLite V3

- **Límite global (`LIMIT = 1500`):** `cachedAuditEntries` es un arreglo en memoria que conserva los últimos 1500 eventos; cada nuevo registro hace `push`, actualiza la referencia con `slice(-LIMIT)` y, cuando corresponde, persiste el arreglo acotado.
- **Índice por bloque (`pendingBlockRecords`):** la clave es `block_audit:v2:<dimension>:<x>:<y>:<z>` (la dimensión se sanea reemplazando caracteres no alfanuméricos de `[a-z0-9_:-]` por `_`); cada clave guarda como máximo `PER_BLOCK_LIMIT = 12` entradas. Cuando el mapa supera `SESSION_BLOCK_LIMIT = 5000` claves, elimina la clave insertada primero (evicción FIFO sobre el `Map`). El índice por bloque es solo memoria de sesión y no se persiste por separado.
- **Consulta de historial (`historyAt`):** primero lee el índice directo `pendingBlockRecords.get(clave)`; si está vacío, recorre `read()` (el arreglo global) y filtra por mismas `x/y/z` y `!entry.d || entry.d === dimensionId` para compatibilidad con registros antiguos sin dimensión.
- **Carga inicial (`loadPersistedAudit`):** se programa con `system.run(loadPersistedAudit)` al iniciar. Lee `block_audit_log_v1` del mundo en el addon `block_audit_addon` mediante `globalThis.__sqlite_get_prop_v2__` y `globalThis.__sqlite_read_json_v3__(raw, [])`; si es arreglo, toma los últimos 1500, limpia el mapa de bloques y reconstruye la caché por bloque con `rememberBlockHistory`. Ante error deja `cachedAuditEntries = []` y registra `[BLOCK_AUDIT] load_failed <mensaje saneado a 120>`. Marca `auditStateLoaded = true` al terminar.
- **Escritura por lotes (`write` / `flush`):**
  - Cada registro incrementa `pendingWrites`; si alcanza `PERSIST_BATCH_SIZE = 80`, llama a `flush()`.
  - `system.runInterval(flush, PERSIST_INTERVAL_TICKS)` con `PERSIST_INTERVAL_TICKS = 200` (10 segundos) vuelca los cambios pendientes.
  - `flush()` no hace nada si `pendingWrites` es 0 y el mapa de bloques está vacío; si hay pendientes llama a `write(cachedAuditEntries)`.
  - `write` acota a los últimos 1500, guarda `JSON.stringify(bounded)` en `block_audit_addon/world/block_audit_log_v1` con `__sqlite_set_prop_v2__` (sin `immediate`), actualiza `cachedAuditEntries`, reinicia `pendingWrites = 0` y devuelve verdadero; si `auditStateLoaded` es falso no escribe; los errores registran `[BLOCK_AUDIT] save_failed <mensaje>` o `[BLOCK_AUDIT] flush_failed <mensaje>`.
- **Logs opcionales:** `CONSOLE_EVENT_LOGGING = false` (log `[BLOCK_AUDIT_LOG]` por evento) y `DEBUG_AUDIT_LOGS = false` (log `[BLOCK_AUDIT_EXTERNAL_V1]` por evento) están desactivados por defecto; editarlos requiere cambiar el código. Al iniciar se registra una línea `[BLOCK_AUDIT] ready retention=1500 batch=80 intervalTicks=200 explosions=enabled` si los listeners se suscriben correctamente.

### Comandos, permisos y Vara de Auditoría

- **Registro de comandos:** se realiza en `system.beforeEvents.startup` con `event.customCommandRegistry.registerCommand`; los tres grupos se registran con `CommandPermissionLevel.Any` y comprueban en el callback que `origin.sourceEntity` exista (solo jugadores) y que `isOp(player)` sea verdadero; si no, devuelven `{ status: CustomCommandStatus.Failure, message: "Solo operadores." }`.
- **Definición de operador (`isOp`):** `player.playerPermissionLevel === PlayerPermissionLevel.Operator`, o tener alguno de los tags `op`, `admin`, `owner`. No hay gamertags hardcodeados.
- **Auditoría de coordenadas:** nombres `/s:auditarbloques`, `/s:auditarbloque` y `/s:blockaudit`, con tres parámetros obligatorios enteros `x`, `y`, `z`. Consulta `historyAt(player.dimension.id, x, y, z)` y muestra las últimas 8 entradas en orden inverso (`slice(-8).reverse()`) con hora local `es-MX`, nombre del jugador y texto de acción; si no hay registros responde "Sin registros para estas coordenadas.". Devuelve `Success` con mensaje "Consulta enviada." y envía la respuesta en `system.run`.
- **Historial por jugador:** nombres `/s:historialbloque`, `/s:historialbloques` y `/s:blockhistory`, con parámetro obligatorio de texto `jugador`. Filtra el arreglo global `read()` por `e.p.toLowerCase() === clean(nameParam, 32).toLowerCase()`, toma las últimas 12 entradas y las muestra en orden inverso con hora, texto de acción y coordenadas `x,y,z`; no muestra dimensión ni XUID. Si no hay coincidencias responde "Sin registros para ese jugador.".
- **Entrega de la Vara de Auditoría:** `/s:varaauditoria` crea un `ItemStack("minecraft:stick", 1)`, le asigna `nameTag = "§b§lVara de Auditoría"` y lore con instrucciones de uso; intenta añadir `Unbreaking` nivel 1 si `EnchantmentTypes.get("unbreaking")` existe y el ítem tiene componente `minecraft:enchantable`; lo agrega al contenedor `minecraft:inventory` del jugador y responde "¡Has recibido la Vara de Auditoría!" o un error si no pudo acceder al inventario. El comando responde `Success` con "Vara generada." sin comprobar sobrantes de `addItem`.
- **Reconocimiento de la vara (`isAuditWand`):** exige `item.typeId === "minecraft:stick"` y que el `nameTag` normalizado (sin códigos de formato `§`, descompuesto NFD, sin diacríticos y en minúsculas) contenga la subcadena `"vara de auditoria"`. Cualquier palo con ese nombre y tipo funciona, aunque no haya sido entregado por el comando, pero el jugador debe ser operador para que el evento lo procese.
- **Clic derecho con la vara (`beforeEvents.playerInteractWithBlock`):**
  - Solo procesa si el jugador es OP y lleva la vara en la mano principal (`EquipmentSlot.Mainhand`).
  - Cancela siempre el evento (`event.cancel = true`) para evitar abrir cofres, hornos u otras interfaces.
  - Si el jugador está agachado (`isSneaking()`), calcula la posición adyacente según `blockFace` (`up`, `down`, `north`, `south`, `east`, `west`) con `adjacentLocation`; si no, usa la posición del bloque apuntado. Consulta `historyAt(dimensionId, x, y, z)` y muestra las últimas 8 entradas en orden inverso con encabezado "Historial del aire adyacente en ..." o "Historial del bloque en ...".
- **Clic izquierdo con la vara (`afterEvents.entityHitBlock`):** solo procesa si el jugador es OP y lleva la vara en la mano principal; consulta `historyAt(event.hitBlock.dimension.id, location.x, location.y, location.z)` y responde en el hilo del evento con las últimas 8 entradas inversas o "Sin registros para este bloque.".
- **Exportación (`blockaudit:export`):** `system.afterEvents.scriptEventReceive` ignora el evento si `event.sourceEntity?.typeId === "minecraft:player"`; si `event.id === "blockaudit:export"`, ejecuta `flush()` y luego `console.warn("[BLOCK_AUDIT_DUMP] " + JSON.stringify(read()))`. No hay filtros por jugador, coordenadas, dimensión o rango de fechas; el volcado incluye hasta 1500 entradas retenidas.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack; la Vara de Auditoría es un palo vanilla modificado en tiempo de ejecución.

1. Desplegar el Behavior Pack en el mundo; al iniciar suscribe los eventos, programa la carga del historial SQLite y registra los comandos. Si no hay puente SQLite activo, el handshake entra en modo degradado tras ~200 ticks y el historial persistente se maneja en RAM.
2. Como operador, romper o colocar bloques y provocar explosiones genera entradas en el historial global y en la caché por bloque. No es necesario activar nada más; el registro por evento en consola está desactivado por defecto.
3. Consultar un bloque por coordenadas con `/s:auditarbloques <x> <y> <z>` (mismo formato para `/s:auditarbloque` y `/s:blockaudit`) en la dimensión actual del operador; muestra los últimos 8 cambios.
4. Consultar los últimos 12 cambios de un jugador con `/s:historialbloque <jugador>` (alias `/s:historialbloques` y `/s:blockhistory`), usando el nombre exacto sin distinguir mayúsculas.
5. Obtener una vara con `/s:varaauditoria`; con clic derecho sobre un bloque se consulta el bloque (el evento se cancela para no abrir inventarios), con agacharse y clic derecho se consulta la cara adyacente y con clic izquierdo se consulta el bloque golpeado. Solo funciona en manos de un operador.
6. Para exportar el historial a un colector de consola/VPS, ejecutar `scriptevent blockaudit:export` desde consola o cualquier origen que no sea un jugador; se fuerza el `flush()` y se emite `[BLOCK_AUDIT_DUMP]` con el JSON de los eventos retenidos.
7. No hay comando para borrar, filtrar o rotar manualmente el historial: la retención automática descarta lo anterior a los últimos 1500 eventos globales. La caché de 12 por bloque también se pierde al recargar, aunque se reconstruye desde los 1500 eventos persistidos al iniciar.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:auditarbloques <x> <y> <z>` | `CommandPermissionLevel.Any` + comprobación `isOp` en el callback; solo jugadores | Consulta el historial del bloque en la dimensión actual y muestra los últimos 8 registros |
| `/s:auditarbloque <x> <y> <z>` | Igual que `/s:auditarbloques` | Alias del comando de auditoría por coordenadas |
| `/s:blockaudit <x> <y> <z>` | Igual que `/s:auditarbloques` | Alias del comando de auditoría por coordenadas |
| `/s:historialbloque <jugador>` | `Any` + `isOp`; solo jugadores | Muestra los últimos 12 cambios globales del jugador indicado |
| `/s:historialbloques <jugador>` | Igual que `/s:historialbloque` | Alias del historial por jugador |
| `/s:blockhistory <jugador>` | Igual que `/s:historialbloque` | Alias del historial por jugador |
| `/s:varaauditoria` | `Any` + `isOp`; solo jugadores | Entrega una Vara de Auditoría (`minecraft:stick` renombrado con Unbreaking I) |
| Clic derecho / clic izquierdo con Vara de Auditoría | `isOp` + vara en mano principal | Consulta el bloque o la cara adyacente (agachado) con hasta 8 registros; el clic derecho cancela la interacción |
| `scriptevent blockaudit:export` | Sin permiso de jugador; rechaza `sourceEntity` de tipo `minecraft:player` | Fuerza el flush y emite `[BLOCK_AUDIT_DUMP]` con el arreglo global de hasta 1500 entradas |

- `isOp` acepta `PlayerPermissionLevel.Operator` o los tags `op`, `admin` u `owner`; los comandos están registrados con `CommandPermissionLevel.Any`, por lo que la restricción efectiva es la comprobación interna y el requisito de `sourceEntity` jugador.
- No hay comandos para modificar la retención, activar logs de consola por evento ni limpiar el historial; las constantes están en el código (`LIMIT`, `PERSIST_BATCH_SIZE`, `PERSIST_INTERVAL_TICKS`, `PER_BLOCK_LIMIT`, `SESSION_BLOCK_LIMIT`, `CONSOLE_EVENT_LOGGING`, `DEBUG_AUDIT_LOGS`).
- El listener `scriptEventReceive` del puente SQLite (`sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete`) también rechaza eventos de jugadores y es independiente de `blockaudit:export`.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.0` (UUID `6e34f0a1-5c84-4b16-9e51-0e9b2af7319c`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script API:** `@minecraft/server` `2.11.0`; no usa `@minecraft/server-ui`. Importa `world`, `system`, `CommandPermissionLevel`, `CustomCommandParamType`, `CustomCommandStatus`, `PlayerPermissionLevel`, `ItemStack`, `EnchantmentTypes` y `EquipmentSlot`.
- **Dependencias del catálogo:** ninguna (`[]`). No referencia otros addons.
- **Eventos utilizados:** `system.beforeEvents.startup` para registrar comandos; `world.afterEvents.playerBreakBlock`, `playerPlaceBlock` y `blockExplode` para registrar; `world.beforeEvents.playerInteractWithBlock` para la vara con clic derecho; `world.afterEvents.entityHitBlock` para la vara con clic izquierdo; `system.afterEvents.scriptEventReceive` para SQLite y exportación; `system.runInterval(flush, 200)` para el volcado periódico.
- **Persistencia SQLite V3:** el puente usa el addon `block_audit_addon`, clave de mundo `block_audit_log_v1` (JSON string de hasta 1500 entradas); no se usan propiedades dinámicas de mundo/jugador ni claves por jugador. El protocolo `sqlite:*` se atiende en el bloque estándar del puente con rechazo de eventos de jugador; la carga se programa con `system.run(loadPersistedAudit)` y no espera explícitamente `__sqlite_on_hydrated_v3__`, mientras que `write()` se bloquea hasta que `auditStateLoaded` es verdadero.
- **Formato de exportación:** `[BLOCK_AUDIT_DUMP] ` seguido de `JSON.stringify(read())`; cada entrada usa las claves compactas `t` (timestamp ms), `a` (`break`/`place`/`explode`), `p` (jugador), `xuid`, `d` (dimensión), `x`, `y`, `z`, `b` (bloque); en explosiones añade `source` y `after: "minecraft:air"`.
- **Recursos vanilla:** `minecraft:stick` como base de la Vara de Auditoría y encantamiento `unbreaking` nivel 1 si está disponible; no requiere toggles experimentales ni paquetes de recursos.

## Notas de versión

- Versión actual del manifiesto: `1.0.0`, min_engine `1.26.0`; descripción del manifiesto: "Auditoría acotada de bloques".
- No existen archivos de changelog por addon; las mecánicas y constantes descritas corresponden al código y manifiesto vigentes.
- **Discrepancias y observaciones detectadas en código:**
  - En explosiones, `p` solo contiene el nombre del jugador si `event.source` es directamente `minecraft:player`; para TNT, creepers u otras fuentes `p` y `xuid` quedan como `"unknown"` y solo se guarda `source` con el `typeId`. El comentario del código justifica que una entidad TNT no permite atribuir de forma fiable al activador.
  - La caché de 12 registros por bloque vive en memoria (`pendingBlockRecords`) y está limitada a 5000 bloques por sesión; al recargar se reconstruye solo desde los últimos 1500 eventos globales persistidos. Por tanto, un bloque con más de 12 cambios en sesión o cuyos eventos ya fueron desplazados del límite global no muestra historial completo.
  - `loadPersistedAudit` se ejecuta con `system.run` al arrancar sin esperar el callback de hidratación de SQLite (`__sqlite_on_hydrated_v3__`); si el snapshot del demonio llega después, la caché cargada puede quedar vacía hasta el siguiente reinicio o reescritura, y `write()` puede sobrescribir el historial persistido con la caché en memoria. El puente sí registra los listeners `sqlite:*`, pero este addon no los usa para recargar el historial al hidratar.
  - El comando `/s:historialbloque` solo busca coincidencia exacta de nombre normalizado en el arreglo global de 1500 eventos y no consulta XUID ni dimensión; si el jugador cambió de nombre o sus eventos salieron de la retención global, no aparecerán.
  - `scriptevent blockaudit:export` acepta cualquier origen que no sea una entidad `minecraft:player` (por ejemplo consola o servidor) y no exige ser operador; el volcado completo de hasta 1500 entradas se escribe en consola con el marcador `[BLOCK_AUDIT_DUMP]`.
  - `CONSOLE_EVENT_LOGGING` y `DEBUG_AUDIT_LOGS` están fijados en `false`; no hay opción de configuración ni comando para activarlos sin editar el script. El bloque de exportación no filtra ni pagina el volcado.
  - La detección de la Vara de Auditoría depende solo del `typeId` `minecraft:stick` y del `nameTag` normalizado con la subcadena "vara de auditoria"; no comprueba lore, encantamiento ni una instancia emitida por el comando.
