---
slug: newbie
name: New Player Experience Addon
version: 1.0.2
category: Supervivencia
status: estable
packs: [BP]
bpUuid: "2f34567e-a89b-11ec-b909-0242ac120002"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/newbie_addon"]
dependencies: []
lastUpdated: 2026-12-15
---

# New Player Experience Addon

> New Player Experience v1.0.2: 30 min de inmunidad PvP al primer ingreso, tutorial de bienvenida en 5 pasos, /s:pvp para consultar o renunciar y /s:rtp con cooldown de 10 min y búsqueda segura, con SQLite V3.

## Qué añade

- **Onboarding de primer ingreso e inmunidad PvP:** `scripts/main.js` (783 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias ni Resource Pack. Usa `@minecraft/server` `2.11.0` (sin `@minecraft/server-ui`) y SQLite V3.
- **Bienvenida única:** al primer `initialSpawn` de un jugador sin registro previo envía un mensaje de bienvenida y un tutorial secuencial de 5 pasos por actionbar y chat, con sonidos. No entrega kit, dinero, ítems ni formularios.
- **Inmunidad PvP de 30 minutos:** bloquea el daño entre el jugador novato y cualquier atacante jugador (directo o mediante proyectil con dueño jugador) en ambos sentidos, hasta que expire o el novato renuncie con `/s:pvp activar`.
- **Comando `/s:pvp`:** consulta el tiempo restante de inmunidad o renuncia a ella; también reconoce `on` y `desactivar_inmunidad` como sinónimos de renuncia.
- **RTP seguro (`/s:rtp`):** teletransporte aleatorio con cooldown de 10 minutos, búsqueda de una columna segura entre Y = -63 y Y = 200, protección temporal durante la carga del destino y reversión a la ubicación de origen si no encuentra suelo seguro o el chunk no carga en 15 segundos.
- **Persistencia SQLite V3:** `npe_welcome_seen`, `pvp_immune_until` y `last_rtp` por jugador en el namespace `newbie_addon`; no usa `dynamicProperties`.

## Mecánicas clave

### Bienvenida y tutorial de primer ingreso

- **Detección de jugador nuevo:** `hasAlreadySeenWelcome` devuelve verdadero si existe `npe_welcome_seen === true`, si existe cualquiera de las claves `first_join_date` (legacy), `pvp_immune_until` o `last_rtp` con valor distinto de `undefined`, o si el jugador tiene el tag `npe_welcome_seen`. Por ello, cualquier jugador con datos de una versión anterior (aunque sean valores viejos o en 0) se considera ya conocido y no recibe la bienvenida ni la inmunidad nueva.
- **Disparo:** solo en `world.afterEvents.playerSpawn` cuando `event.initialSpawn` es verdadero. Si el puente SQLite no está listo, registra al jugador en `pendingNewbieWelcomeChecks` y consulta cada 10 ticks hasta 240 ticks (12 segundos); al agotar el tiempo o estar listo, ejecuta `processInitialSpawnWelcome`.
- **Registro y concesión:** si ya vio la bienvenida, solo agrega el tag `npe_welcome_seen` si falta y no envía nada. Si es nuevo, escribe `npe_welcome_seen = true`, agrega el tag, calcula `pvp_immune_until = Date.now() + 30 * 60 * 1000` (30 minutos) y agrega el tag `newbie_pvp_immune`.
- **Mensaje de bienvenida:** se programa a los 40 ticks (2 segundos) e incluye el saludo a Pacífico Comunitario, el aviso de 30 minutos de inmunidad PvP, la recomendación de `/s:rtp` y de `/s:menu`, y reproduce `random.levelup`. La mención de `/s:menu`, `/s:rtp`, `/s:pos1`, `/s:pos2`, `/s:proteger`, `/s:guardarcasa` y `/s:guias` son textos informativos; este addon no abre menús ni valida que esos comandos existan.
- **Tutorial secuencial de 5 pasos:** cada paso se programa con `system.runTimeout` y, si el jugador sigue válido, muestra el mensaje en actionbar y en chat y reproduce `random.orb` con tono 1.2:

| Paso | Retardo desde el spawn | Contenido |
|---|---:|---|
| 1/5 | 140 ticks (7 s) | Usar `/s:rtp` para explorar una zona salvaje segura |
| 2/5 | 260 ticks (13 s) | Marcar esquinas con `/s:pos1` y `/s:pos2` |
| 3/5 | 380 ticks (19 s) | Proteger la base con `/s:proteger <nombre>` |
| 4/5 | 500 ticks (25 s) | Guardar la casa con `/s:guardarcasa` |
| 5/5 | 620 ticks (31 s) | Abrir el hub con `/s:menu` o las guías con `/s:guias` |

- **Sin interacción ni kit:** no hay formularios, botones de confirmación, comprobación de pasos completados, recompensa por completar el tutorial ni kit inicial. El tutorial se envía siempre una vez al jugador nuevo, con independencia de lo que haga.

### Inmunidad PvP de 30 minutos (`/s:pvp`)

- **Duración y almacenamiento:** `PVP_IMMUNITY_DURATION_MS = 30 * 60 * 1000`. El vencimiento se guarda por jugador en `pvp_immune_until` (timestamp en milisegundos). `getPlayerPvpImmunity` devuelve 0 si el jugador es inválido o si el timestamp no es futuro.
- **Comando:** `/s:pvp` registra `CommandPermissionLevel.Any` y un parámetro String opcional `accion`. Se ejecuta en `system.run` con `handlePvpToggle`:
  - Si `accion` es `on`, `activar` o `desactivar_inmunidad` y hay inmunidad activa, escribe `pvp_immune_until = 0`, elimina el tag `newbie_pvp_immune` y avisa que el jugador renunció a la inmunidad. Si no había inmunidad, responde que ya tiene el PvP habilitado.
  - Con cualquier otra acción o sin argumento, si hay inmunidad muestra los minutos restantes con `Math.ceil((immuneUntil - Date.now()) / 60000)` e indica usar `/s:pvp activar`; si no hay inmunidad, informa que el PvP está activo.
- **Bloqueo de daño:** el listener se suscribe a `world.beforeEvents.entityDamage` si existe; si no, a `world.beforeEvents.entityHurt`. Solo actúa cuando la víctima es un jugador y el atacante resuelto es un jugador:
  - Obtiene la víctima con `event.hurtEntity || event.entity`; si no es `minecraft:player`, retorna.
  - Toma `damageSource.damagingEntity` como atacante inicial. Si existe y no es jugador, intenta obtener el propietario del proyectil mediante `damageSource.damagingProjectile.getComponent("minecraft:projectile").owner`; si el propietario es jugador, lo usa como atacante. Si el atacante final no es jugador, no cancela.
  - Si `victim.pvp_immune_until > now`, asigna `event.cancel = true` y avisa al atacante de que la víctima tiene protección de novato.
  - Si la víctima no era inmune pero `attacker.pvp_immune_until > now`, asigna `event.cancel = true` y avisa al atacante de que no puede atacar mientras tenga inmunidad y que use `/s:pvp activar` para renunciar.
- **Alcance de la protección:** es una cancelación global de daño jugador contra jugador durante el tiempo configurado; no comprueba zona protegida, coliseo, arena PvP, clan, consentimiento ni modo de juego. No protege contra mobs, caídas, fuego, lava, ahogamiento ni otros daños no causados por jugadores. Un jugador inmune tampoco puede dañar a otros jugadores con ataques directos o proyectiles propios.
- **Limpieza del tag:** un `runInterval` cada 200 ticks (10 segundos) recorre a los jugadores con el tag `newbie_pvp_immune`; si `Date.now() >= pvp_immune_until`, elimina el tag y envía un mensaje de que la protección de 30 minutos finalizó. El tag es solo un marcador visual/operativo: el bloqueo de daño consulta el timestamp en SQLite, no el tag. Al renunciar se elimina el tag de inmediato; si expira sin que el barrido lo detecte, el daño ya está permitido porque el timestamp venció.
- **Estado que termina la inmunidad:** vencimiento de los 30 minutos, ejecución de `/s:pvp activar`/`on`/`desactivar_inmunidad`, o inexistencia de inmunidad por ser jugador legacy. No se termina por tiempo jugado, nivel, daño recibido, cambio de dimensión ni otra condición.

### RTP seguro (`/s:rtp` y `scriptevent cmd:rtp`)

- **Registro y cooldown:** `/s:rtp` es `CommandPermissionLevel.Any`, solo para jugadores; el callback llama a `handleRtp` en `system.run` y siempre devuelve `Success` con "Buscando zona segura." aunque el cooldown rechace la solicitud. `handleRtp` lee `last_rtp` del jugador; si `Date.now() - last_rtp < 10 * 60 * 1000`, muestra los minutos restantes y devuelve `false`. El scriptevent legacy `cmd:rtp` con `sourceEntity` jugador también llama a `handleRtp` sin otra comprobación.
- **Reserva y rollback del cooldown:** si el cooldown está disponible, `handleRtp` devuelve `true` y dentro de `system.run` guarda `last_rtp = Date.now()` antes de iniciar la búsqueda. Si el destino falla (`returnToOrigin` con `rollbackCooldown = true`), restaura el valor `previousLastRtp`. Si el jugador deja de ser válido durante la búsqueda, el intervalo se limpia y retorna sin restaurar el cooldown; si el jugador es inválido al entrar a `returnToOrigin`, tampoco se restaura.
- **Origen y protección temporal:** guarda la ubicación y dimensión de origen; define `returnToOrigin` para teletransportar al jugador de vuelta, limpiar efectos y avisar. Aplica `applyRtpProtectionEffects`: `resistance` 100 ticks con amplificador 255, `slow_falling` 100 ticks con amplificador 1 y `fire_resistance` 100 ticks con amplificador 1, todas sin partículas. Renueva los efectos cada 10 intentos del intervalo de 6 ticks (cada 60 ticks o 3 segundos).
- **Desplazamiento inicial:** ejecuta como jugador el comando `spreadplayers 0 0 1000 5000 @s 200` (el comentario del código indica que el último valor evita que el comando deje al jugador en Y = 300 mientras carga el terreno).
- **Sondeo del destino:** `checkInterval` se ejecuta cada 6 ticks y máximo 50 intentos (`RTP_CHUNK_LOAD_ATTEMPTS = 50`, 15 segundos). En cada intento llama a `dimension.getBlock` en la posición actual para forzar la carga del chunk; si el chunk no está cargado se lanza una excepción y se reintenta hasta el límite. Si se alcanzan 50 intentos fallidos, limpia el intervalo, registra `[RTP] destino no cargó` y vuelve al origen con rollback de cooldown.
- **Búsqueda de columna segura (`findSafeRtpPosition`):** redondea X/Z y recorre `y` desde `RTP_MAX_SAFE_FLOOR_Y = 200` hasta `RTP_MIN_Y = -63` en orden descendente. Para cada columna exige que el bloque de suelo no sea nulo, no esté en `RTP_HAZARDOUS_BLOCKS` (`lava`, `flowing_lava`, `magma`, `fire`, `soul_fire`, `cactus`, `campfire`, `soul_campfire`, `powder_snow`, `sweet_berry_bush`, `pointed_dripstone`), no sea líquido, no sea aire y que `isSolid !== false`; además, los bloques de pies (`y + 1`) y cabeza (`y + 2`) deben cumplir `isRtpEmptySpace` (`block.isAir === true` o tipo en `minecraft:air`, `cave_air`, `void_air`, `tallgrass`, `short_grass`, `fern`, `large_fern`, `deadbush`, `vine`, `snow_layer`). Devuelve `{ x: blockX + 0.5, y: y + 1, z: blockZ + 0.5 }` para el primer suelo válido encontrado.
- **Resultado:** si no hay columna segura, limpia el intervalo, registra `[RTP] destino rechazado ... reason=no_safe_ground` y llama a `returnToOrigin` (mensaje, rollback de cooldown, teleport de vuelta y limpieza de efectos). Si encuentra destino, limpia el intervalo, teletransporta al jugador a la posición segura en la misma dimensión, marca `finished = true`, elimina los tres efectos temporales y muestra el mensaje de éxito. No hay comprobación de bioma, protección, clanes, distancia a jugadores, claims ni estado de combate; el RTP no tiene warmup y puede usarse en cualquier dimensión.
- **Efectos al salir:** `clearRtpProtectionEffects` elimina por ID `resistance`, `slow_falling` y `fire_resistance`, por lo que también retira efectos de esos tipos que el jugador tuviera activos por otras fuentes mientras se hacía el RTP. Si el jugador se desconecta a mitad de la búsqueda, los efectos temporales expiran solos por duración.

### Persistencia y estado

- **Claves SQLite `newbie_addon` por jugador:** `npe_welcome_seen` (booleano), `pvp_immune_until` (timestamp) y `last_rtp` (timestamp). Se lee además la clave legacy `first_join_date` solo para decidir si el jugador ya vio la bienvenida.
- **Tags:** `npe_welcome_seen` (marcador de bienvenida vista) y `newbie_pvp_immune` (marcador de inmunidad activa mientras el barrido lo retira).
- **Puente:** handshake SQLite V3 estándar con rechazo de eventos originados por jugadores; el estado de bienvenida en curso (`pendingNewbieWelcomeChecks`) y los temporizadores de RTP viven en memoria. No usa `dynamicProperties`, scoreboards, ni claves de otros addons.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Todo el uso es por comandos y eventos automáticos:

1. **Primer ingreso:** al entrar por primera vez, el jugador recibe automáticamente 30 minutos de inmunidad PvP, el mensaje de bienvenida y el tutorial de 5 pasos en actionbar/chat (sin necesidad de aceptar nada).
2. **Consultar o renunciar a la inmunidad:** `/s:pvp` muestra los minutos restantes; `/s:pvp activar` (o `on`/`desactivar_inmunidad`) renuncia a la protección y habilita el PvP contra y desde ese jugador.
3. **Explorar con RTP:** `/s:rtp` inicia la búsqueda de una zona segura; si el cooldown de 10 minutos sigue activo, informa el tiempo restante. Si no hay suelo seguro o el chunk no carga en 15 segundos, el jugador vuelve a su ubicación anterior y recupera el cooldown.
4. **Tutorial:** los pasos 1 a 5 aparecen automáticamente entre los 7 y 31 segundos posteriores al spawn; no hay botón de repetir ni de marcar como completado.
5. **Integración por scriptevent:** el `scriptevent cmd:rtp` ejecutado por un jugador llama al mismo `handleRtp`, con el mismo cooldown y búsqueda.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:pvp [accion]` | `CommandPermissionLevel.Any`; solo jugadores; parámetro String opcional | Consulta la inmunidad de novato o renuncia a ella con `activar`, `on` o `desactivar_inmunidad` |
| `/s:rtp` | `CommandPermissionLevel.Any`; solo jugadores | Inicia el teletransporte aleatorio seguro con cooldown de 10 minutos |
| `scriptevent cmd:rtp` | Solo si `sourceEntity` es `minecraft:player` | Canal legacy que llama a `handleRtp` para el jugador emisor |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Handshake y rehidratación del puente SQLite V3 |
| `world.afterEvents.playerSpawn` con `initialSpawn` | Automático | Ejecuta la bienvenida, tutorial e inmunidad de primer ingreso |
| `world.beforeEvents.entityDamage` o `entityHurt` | Automático | Cancela daño jugador-jugador si víctima o atacante tienen inmunidad activa |

- No hay alias `/s:wild` ni comandos administrativos, de repetición de tutorial, de concesión manual de inmunidad o de configuración de duración/cooldown. No hay `scriptevent` de salida ni eventos `currency:*`.
- Los comandos se registran directamente en `system.beforeEvents.startup` con `customCommandRegistry` (el registro de `/s:pvp` y `/s:rtp` está en el mismo bloque de startup).

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.2` (UUID `2f34567e-a89b-11ec-b909-0242ac120002`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0`; el manifiesto no declara `@minecraft/server-ui`. Incluye `scripts/ErrorReporter.js` para deduplicar errores en consola.
- **Dependencias del catálogo:** ninguna.
- **Interacciones verificadas:**
  - `pyro_combat_addon`: su función de protección de novatos reconoce el tag `newbie_pvp_immune` y la clave SQLite `newbie_addon`/`pvp_immune_until` para impedir daño pirotécnico a jugadores novatos; `newbie_addon` no llama a `pyro_combat_addon` ni modifica sus datos.
  - `protection_addon` y `clans_addon`: no hay integración directa. La inmunidad de novato cancela daño PvP en `beforeEvents.entityDamage`/`entityHurt` sin consultar zonas, coliseos, arena, flags de PvP ni clanes; puede bloquear combates en coliseo/arena si el jugador sigue dentro de sus 30 minutos.
  - `currency_addon`, `quests_addon`, `ranks_addon`: sin claves ni eventos compartidos; `newbie_addon` no concede dinero, XP, ítems ni recompensas.
- **Persistencia:** SQLite V3 con namespace propio `newbie_addon`; no usa SQLite de otros addons salvo el contrato de lectura pasiva de `pyro_combat_addon`. El historial de `last_rtp` y la inmunidad se escriben con la función compartida del puente sin verificación de relectura; la bienvenida se marca antes de programar los mensajes.
- **Mundo:** usa `spreadplayers` mediante `runCommand`, `teleport` nativo, `addEffect`/`removeEffect` y `spawnItem` no; no usa `dynamicProperties` ni entidades personalizadas.

## Notas de versión

- Versión actual del manifiesto: `1.0.2`, min_engine `1.26.0`; descripción del manifiesto: "Bienvenida para nuevos jugadores y Teletransporte Aleatorio (RTP)". No existen archivos de changelog por addon.
- **Discrepancias y observaciones detectadas en código:**
  - **Tutorial no interactivo:** las guías/README describen una "guía interactiva única" o un "tutorial guiado"; el código solo envía 5 mensajes programados por timeout en actionbar y chat, sin formularios, botones, condiciones de paso ni recompensa. Tampoco hay kit, dinero o ítems de bienvenida.
  - **Jugadores legacy excluidos:** `hasAlreadySeenWelcome` considera visto al jugador si existe cualquier clave `first_join_date`, `pvp_immune_until` o `last_rtp`, aunque sea un valor antiguo o en 0; un jugador migrado de versiones previas no recibe bienvenida ni la inmunidad de 30 minutos.
  - **`/s:pvp on` y `activar` renuncian, no activan protección:** el código interpreta `on`, `activar` y `desactivar_inmunidad` como renuncia a la inmunidad. Las guías que listan `/s:pvp on` como alias de consulta/activación pueden inducir a error; no existe comando para recuperar la inmunidad una vez renunciada o vencida.
  - **Alcance global del bloqueo PvP:** la inmunidad cancela todo daño entre jugadores, incluso en coliseos, arena PvP o zonas donde el PvP esté permitido, y un jugador inmune tampoco puede atacar. No comprueba protección, clanes ni modo de juego; solo protege frente a jugadores (directos o proyectiles con dueño), no frente a mobs o entorno.
  - **Dependencia de `entityDamage`/`entityHurt`:** el listener elige `beforeEvents.entityDamage` si existe y, solo si falta, usa `entityHurt`; si otra build no expone ninguno, la inmunidad no se aplica aunque el timestamp siga activo.
  - **RTP y efectos:** el comando `spreadplayers 0 0 1000 5000 @s 200` se ejecuta con la sintaxis literal del código; no hay comprobación de bioma, protección, claims, jugadores cercanos, estado de combate ni dimensión (el RTP usa la dimensión actual y busca columnas entre Y = -63 y 200). No hay warmup ni protección posterior al teletransporte: los efectos de resistencia/caída lenta/ignífugo se retiran inmediatamente al completar el viaje. `clearRtpProtectionEffects` elimina esos tres efectos aunque provengan de otras fuentes.
  - **Rollback de cooldown incompleto:** si el jugador se desconecta durante la búsqueda o deja de ser válido antes de `returnToOrigin`, el intervalo se limpia sin restaurar `last_rtp`; el cooldown de 10 minutos queda consumido. `returnToOrigin` no hace nada si el jugador ya es inválido.
  - **Canal legacy `cmd:rtp`:** cualquier jugador puede invocar el scriptevent `cmd:rtp` con el mismo cooldown; no requiere permisos adicionales ni comprueba que el emisor sea operador.
  - **Sin verificación de persistencia:** las escrituras de `npe_welcome_seen`, `pvp_immune_until` y `last_rtp` usan el puente compartido sin relectura; la marca de bienvenida se guarda antes de enviar los mensajes y no se revierte si el jugador se desconecta antes de los timeouts.
  - **`y = 200` como techo de búsqueda:** el escaneo no encuentra columnas seguras por encima de Y = 200 ni por debajo de Y = -63; el bloque de suelo debe ser sólido y no líquido, pero puede ser cualquier bloque sólido (no se excluyen hojas, cactus ni bloques no naturales si cumplen las condiciones).
