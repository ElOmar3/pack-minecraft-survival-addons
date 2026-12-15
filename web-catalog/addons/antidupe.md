---
slug: antidupe
name: Anti-Dupe Addon
version: 1.2.1
category: Seguridad
status: estable
packs: [BP]
bpUuid: "14f2e519-9069-45e3-9844-3d607e4c274b"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/antidupe_addon"]
dependencies: []
lastUpdated: 2026-12-15
---

# Anti-Dupe Addon

> Anti-Dupe v1.2.1: bloquea el uso de bundles, los desbloquea en inventarios y los retira de contenedores y entidades sueltas; neutraliza de forma fail-closed pistones con contenedores o inspección incierta.

## Qué añade

- **Módulo de contención Anti-Dupe en un único script funcional:** `scripts/main.js` (999 líneas, puente SQLite V3 incluido) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias, Resource Pack ni formularios.
- **Deshabilitación temporal del uso de bundles:** bloquea `itemUse` y la interacción con bloques mientras el jugador sostiene un bundle, normaliza el `lockMode` de los bundles a `none` para que puedan moverse o eliminarse y avisa al jugador con cooldown.
- **Saneamiento de almacenamiento:** desbloquea los bundles existentes en el inventario del jugador y en el inventario de ender, y elimina bundles de cofres y otros contenedores de bloque, contenedores de entidades y entidades de ítem sueltas; intenta devolver una copia desbloqueada al jugador cuando hay destinatario.
- **Contención fail-closed de pistones:** si un pistón activa con contenedores implicados, con un bundle dentro de un contenedor o con inspección de bloques adjuntos incierta, emite evidencia por consola y neutraliza el pistón convirtiéndolo en aire.
- **Evidencia por consola:** marcadores `[ANTIDUPE_BUNDLE_UNLOCK]`, `[ANTIDUPE_BUNDLE_BLOCK]`, `[ANTIDUPE_CRITICAL]`, `[ANTIDUPE_BLOCK]` y `[ANTIDUPE_EVIDENCE_V1]` para auditoría externa; no hay estado de negocio en SQLite ni historial persistente.

## Mecánicas clave

### Detección y desbloqueo de bundles

- **Tipos reconocidos (`BUNDLE_TYPES` y regex):** 17 IDs explícitos (`minecraft:bundle` y las 16 variantes de color) más cualquier ID que cumpla `^minecraft:[a-z0-9_]+_bundle$`.
- **Desbloqueo (`makeBundleRemovable`):** clona el ítem y asigna `lockMode = ItemLockMode.none` para que el bundle pueda moverse o eliminarse; si `clone()` no existe usa el mismo objeto.
- **Normalización de inventario (`normalizePlayerBundles`):** recorre los slots indicados o todo el contenedor `minecraft:inventory`; si encuentra un bundle cuyo `lockMode` no es `none`, guarda la copia clonada y suma al contador; registra `[ANTIDUPE_BUNDLE_UNLOCK] player=<nombre> count=<n> reason=<razón>` y avisa al jugador.
- **Almacenamiento completo (`normalizePlayerBundleStorage`):** normaliza inventario principal y contenedor `minecraft:ender_inventory`; se ejecuta al cambiar un ítem del inventario, al aparecer el jugador, al cargar la entidad de jugador, al aparecer como entidad y en un barrido inicial de todos los jugadores al arrancar el addon.
- **Aviso al jugador:** `notifyBundleDisabled()` envía el mensaje `[Anti-Dupe] El uso de bundles esta deshabilitado temporalmente. Puedes moverlos, soltarlos o eliminarlos con normalidad.` con cooldown de 100 ticks por jugador; el mapa de avisos recientes se limita a 256 claves eliminando la más antigua.

### Bloqueo de uso, recogida y entidades sueltas

- **Uso (`world.beforeEvents.itemUse`):** si `event.itemStack.typeId` es bundle, cancela el evento, programa en el siguiente tick `normalizePlayerBundles(event.source, "item_use")` y notifica al jugador. Cualquier excepción también cancela el evento.
- **Interacción con bloques (`world.beforeEvents.playerInteractWithBlock`):** si el ítem en mano es bundle, cancela la interacción, programa `normalizePlayerBundles(event.player, "block_interaction")` y notifica. Cualquier excepción también cancela.
- **Recogida (`world.beforeEvents.entityItemPickup`):** si la entidad de ítem es un bundle, cancela la recogida y elimina la entidad suelta en el siguiente tick (`sanitizeLooseBundleEntity(event.item, "pickup_prevented")`); una excepción también cancela.
- **Entidades sueltas (`sanitizeLooseBundleEntity`):** para entidades `minecraft:item` cuyo `itemStack` sea bundle, elimina la entidad con `entity.remove()` y registra `[ANTIDUPE_BUNDLE_BLOCK] action=discarded type=<typeId> owner=loose_item reason=<razón>`.
- **Aparición y carga:** `world.afterEvents.entitySpawn` y `world.afterEvents.entityLoad` revisan entidades `minecraft:item` para eliminar bundles sueltos; las entidades de jugador normalizan su almacenamiento; las demás entidades con componente `minecraft:inventory` se sanean como contenedor de entidad (`sanitizeEntityContainer`).

### Contenedores de bloque y de entidad

- **`sanitizeBlockContainer(block, recipient, reason)`:** obtiene el contenedor `minecraft:inventory` del bloque; por cada slot con bundle clona el ítem, limpia el slot con `setItem(slot, undefined)` y verifica que el slot haya quedado vacío. Si el slot sigue ocupado registra un error `[ANTIDUPE_CRITICAL]` y devuelve `{ failed: true, hasInventory: true, removed }`. Si la limpieza fue correcta intenta entregar la copia al destinatario y suma al contador. Devuelve `{ failed, hasInventory, removed }`.
- **`sanitizeEntityContainer(entity, recipient, reason)`:** ignora entidades `minecraft:player`; para el resto con componente `minecraft:inventory` aplica la misma extracción, verificación y entrega de bundles, con logs `[ANTIDUPE_CRITICAL]` si el slot no se vacía.
- **Entrega (`deliverRemovableBundle`):** si hay destinatario con inventario, intenta `inventory.addItem(copiaDesbloqueada)` y notifica al jugador; si no hay destinatario o la entrega no se considera completada, registra `[ANTIDUPE_BUNDLE_BLOCK] action=discarded ... reason=<razón>` y devuelve `false`.
- **Disparadores de saneamiento:**
  - `playerPlaceBlock` (afterEvents): sanea el contenedor del bloque colocado con el jugador como destinatario.
  - `blockContainerOpened` y `blockContainerClosed` (afterEvents): sanea el bloque; usa `openSource.entity`/`closeSource.entity` o `event.player` como destinatario si es jugador, o `undefined` si no lo es.
  - `entityContainerOpened` y `entityContainerClosed` (afterEvents): sanea el contenedor de la entidad con el jugador que abrió/cerró si aplica.
  - `playerInventoryItemChange`: si el ítem nuevo o el anterior es bundle, normaliza el almacenamiento del jugador.
  - `playerSpawn`: normaliza el almacenamiento del jugador en el siguiente tick.
  - `entityLoad`: sanea ítems sueltos, normaliza jugadores y sanea contenedores de entidades no jugadoras con inventario.
  - Arranque: `system.run` recorre `world.getAllPlayers()` y normaliza el almacenamiento de cada jugador.

### Neutralización fail-closed de pistones

- **Suscripción:** `world.afterEvents.pistonActivate` llama a `handlePistonActivation(event)`. Si el evento no existe en la build, registra `[ANTIDUPE_CRITICAL] pistonActivate no esta disponible; la barrera posterior de contencion no esta operativa.` y no hay contención de pistones.
- **Bloques adjuntos (`collectAttachedBlocks`):** intenta `piston.getAttachedBlocksLocations()` y luego `piston.getAttachedBlocks()`. Si obtiene un arreglo no vacío, lo usa (`source` = método). Si ninguna API devuelve una lista utilizable, consulta los seis bloques adyacentes (`ADJACENT_OFFSETS`: ±X, ±Y, ±Z) y marca `uncertain = true` si hubo error de API (`attachmentApiFailed`), si no hubo bloques o si los seis vecinos quedaron sin resolver (`blocks.length === 0` o `unresolved === 6`).
- **Clasificación (`classifyBlock`):**
  - Bloque ausente: `blocked = true`, razón `missing_block`.
  - Excepción al inspeccionar: `blocked = true`, razón `inspection_error`.
  - `minecraft:shulker_box` o cualquier ID terminado en `_shulker_box`, o bloque con componente `minecraft:inventory`: `hasInventory = true` (razón `clean_inventory` si no está bloqueado).
  - Bloque ordinario: `hasInventory = false`.
- **Condición de bloqueo del pistón:** el pistón se neutraliza si la inspección es incierta (`uncertain_inspection`), si algún bloque adjunto está bloqueado (`missing_block` o `inspection_error`), o si al sanear un contenedor adjunto `sanitation.failed` o `!sanitation.hasInventory` (`container_inspection_error`) o `sanitation.removed > 0` (`bundle_container`). En la llamada de pistón el destinatario es `undefined`, por lo que los bundles extraídos de contenedores adyacentes se descartan y registran.
- **Evidencia (`emitIncident`):** con cooldown de 100 ticks por ubicación de pistón y mapa limitado a 512 ubicaciones, registra:
  - `[ANTIDUPE_BLOCK] piston=<x>,<y>,<z> dimension=<dim> phase=<expanding|retracting> reason=<razón>`.
  - `[ANTIDUPE_EVIDENCE_V1]` seguido de JSON con `dimension`, `location`, `phase` (`retracting` si `event.isExpanding === false`, si no `expanding`), `reason`, `source` (`getAttachedBlocksLocations`, `getAttachedBlocks` o `adjacent_fallback`), `attachedTypes` únicos (máximo 16), `nearbyPlayers` (jugadores en radio 8, máximo 8), y `tick`.
- **Neutralización (`neutralizePiston`):**
  - `pendingMitigations` (clave `dimensionId:x,y,z`) evita ejecuciones paralelas sobre el mismo pistón.
  - Relee el bloque; si ya no es pistón termina correctamente. Intenta `setType("minecraft:air")`; si falla, ejecuta `setblock x y z air` en la dimensión. Verifica con `dimension.getBlock()` que el bloque resultante no sea pistón.
  - Si falla, reintenta con `system.runTimeout(..., 1)` hasta `MAX_NEUTRALIZE_ATTEMPTS = 2` reintentos (3 intentos contando el inicial). Si se agotan, registra `[ANTIDUPE_CRITICAL] No se pudo neutralizar piston ...` y el error `neutralizePistonExhausted`.
- **Fallo del handler:** si `handlePistonActivation` captura una excepción y tiene snapshot, emite incidente con razón `handler_error` y `source: "fail_closed"` y neutraliza el pistón; si no pudo resolver el pistón, registra `[ANTIDUPE_CRITICAL] No se pudo resolver el piston del evento`.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni comandos. Funciona de forma automática:

1. Desplegar el Behavior Pack en el mundo; el addon registra sus listeners al iniciar y ejecuta un barrido inicial de jugadores conectados.
2. Cuando un jugador intenta usar, interactuar o recoger un bundle, la acción se cancela y el inventario/almacenamiento se normaliza en el siguiente tick. Los bundles existentes en inventario o ender chest se conservan desbloqueados; los que están en cofres o contenedores de entidades se extraen y se intentan entregar al jugador que abrió/colocó el contenedor, y se descartan si no hay destinatario o la entrega no se completa.
3. Si un pistón se activa junto a contenedores, bundles o bloques que no puede inspeccionar con certeza, el pistón se convierte en aire y se emite evidencia en consola. No requiere intervención administrativa.
4. Para diagnóstico, revisar la consola del servidor con los marcadores `[ANTIDUPE_*]`; no hay comando de consulta, historial SQLite ni panel visual.
5. Los avisos `[SQLITE_REQUEST_SYNC]` del puente V3 pueden aparecer en el arranque aunque el addon no persista reglas ni historial propio.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| Ninguno | No aplica | El addon no registra comandos custom, no usa formularios ni exige permisos de operador |
| `itemUse` / `playerInteractWithBlock` | Cualquier jugador | Cancela el uso o interacción si el ítem en mano es bundle y normaliza el inventario |
| `entityItemPickup` / `entitySpawn` / `entityLoad` | Sistema | Impide recoger bundles sueltos y elimina entidades de ítem bundle |
| `pistonActivate` | Sistema | Neutraliza el pistón ante contenedores, bundles o inspección incierta |

- No hay comandos registrados mediante `customCommandRegistry`, ni scriptevents de negocio. El único listener `scriptEventReceive` pertenece al puente SQLite V3 (`sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete`) y rechaza eventos originados por `minecraft:player`.
- Los jugadores no pueden desactivar ni configurar el addon; los límites (`MAX_NEUTRALIZE_ATTEMPTS`, `INCIDENT_COOLDOWN_TICKS`, `BUNDLE_TYPES`) son constantes de código.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.2.1` (UUID `14f2e519-9069-45e3-9844-3d607e4c274b`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script API:** `@minecraft/server` `2.11.0`; no depende de `@minecraft/server-ui`.
- **Dependencias del catálogo:** ninguna (`[]`). No referencia otros addons.
- **Eventos utilizados:** `world.afterEvents.pistonActivate`, `playerPlaceBlock`, `playerInventoryItemChange`, `playerSpawn`, `blockContainerOpened`, `blockContainerClosed`, `entityContainerOpened`, `entityContainerClosed`, `entitySpawn`, `entityLoad`; `world.beforeEvents.itemUse`, `playerInteractWithBlock`, `entityItemPickup`. Las suscripciones se hacen con comprobaciones de existencia salvo `afterEvents.pistonActivate`, que registra un aviso crítico si falta.
- **Persistencia:** el script incluye el bloque estándar del puente SQLite V3 y solicita la sincronización `antidupe_addon` al arrancar, pero no llama a `__sqlite_set_prop_v2__` ni `__sqlite_get_prop_v2__` para reglas, incidentes o historial. Todo el estado operativo (`pendingMitigations`, `recentIncidents`, `recentBundleNotices`) es en memoria y se pierde al recargar.
- **Logs:** `ErrorReporter.js` registra errores en consola con deduplicación local (ventana de 60 s, máximo 200 fingerprints); no hay colector externo ni salida HTTP.

## Notas de versión

- Versión actual del manifiesto: `1.2.1`, min_engine `1.26.0`; descripción del manifiesto: "Deshabilita bundles vulnerables y contiene su uso con pistones e inventarios.".
- No existen archivos de changelog por addon; el comportamiento descrito corresponde al código vigente.
- **Discrepancias y observaciones detectadas en código:**
  - El mensaje al jugador dice que puede "moverlos, soltarlos o eliminarlos con normalidad", pero el addon elimina las entidades `minecraft:item` de bundle en `entitySpawn`/`entityLoad` y cancela su recogida eliminándolas; soltar un bundle provoca su descarte en lugar de quedar tirado en el mundo.
  - El addon conserva los bundles desbloqueados en el inventario del jugador (no los borra), mientras que los bundles encontrados en contenedores de bloque/entidad se extraen y se descartan si no hay un jugador destinatario.
  - El puente SQLite V3 se inicializa pero no se usa para persistir incidentes; toda la evidencia vive solo en la consola del servidor.
  - Los bundles soltados por jugadores pueden quedar eliminados antes de que otro jugador los vea; esto contradice el texto del aviso, aunque coincide con la política de contención del script.
