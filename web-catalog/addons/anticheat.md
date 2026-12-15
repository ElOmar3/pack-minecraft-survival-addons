---
slug: anticheat
name: Anti-Cheat Addon
version: 1.1.1
category: Seguridad
status: estable
packs: [BP]
bpUuid: "b78e1215-fb8b-4a57-b248-cb580ee4f1ab"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/anticheat_addon"]
dependencies: ["fcx-limited-admin", "home-spawn", "java-combat", "pyro-combat"]
lastUpdated: 2026-12-15
---

# Anti-Cheat Addon

> Anticheat V2 v1.1.1: 6 módulos con VL (combate, movimiento, bloques, inventario, X-Ray y anti-flood), modos MONITOR/BALANCEADO/ESTRICTO, panel /s:anticheat, gracias cross-addon (combate/movimiento) y combat-log.

## Qué añade

- **Anticheat V2 modular y event-driven:** 15 módulos JavaScript en `scripts/` que separan configuración (`Config.js`), orquestación (`Core.js`), identidad (`Identity.js`), exenciones (`ExemptionManager.js`), sanciones (`ViolationManager.js`), rendimiento (`PerformanceMonitor.js`), panel (`AdminPanel.js`) y seis analizadores.
- **6 módulos toggleables:** combate, movimiento, bloques, inventario, Anti-XRay pasivo y anti-spam/anti-flood.
- **3 modos de sanción:** `MONITOR` (solo alertas y logs), `BALANCEADO` (moderado, kick a VL 15) y `ESTRICTO` (kick a VL 10).
- **Panel administrativo visual:** `/s:anticheat` (alias `/s:ac`) con estado en vivo, cambio de modo, toggles de módulos, últimas 15 alertas, sospechosos de X-Ray y limpieza de VL.
- **Sistema de VL con decaimiento:** las infracciones bajan 1 VL cada 30 segundos, con umbral máximo de 100, alertas a staff, historial reciente y kick con cooldown.
- **Persistencia SQLite V3:** configuración, últimas alertas y bans temporales/activos en claves propias del addon; no usa ítems, bloques ni Resource Pack.

## Mecánicas clave

### Orquestación, rendimiento y muestreo

- `Core.init()` registra una sonda TPS O(1) cada tick (`PerformanceMonitor.onTick()`), sin recorrer jugadores: ventana móvil de 100 muestras (5 segundos a 20 TPS), TPS estimado entre 1.0 y 20.0 y auto-pausa de 20 ticks cuando el delta entre ticks supera 90 ms. Cada pico de lag suma a `totalLagPauses` y detiene las comprobaciones dependientes de movimiento/CPS mientras dura la pausa.
- **Movimiento:** muestreo cada 5 ticks para todos los jugadores válidos no exentos; nunca se analiza tick a tick.
- **Inventario:** escaneo round-robin cada 20 ticks sobre un máximo de 2 jugadores por lote con cursor circular (`rrCursor`).
- **Bans:** comprobación al entrar (`playerSpawn`) y barrido de todos los jugadores cada 100 ticks; las entradas expiradas se filtran al leer.
- **Salida de jugador:** `playerLeave` comprueba el combat-tag, aplica un ban temporal de 10 minutos si el jugador estaba en combate y limpia todos los estados por jugador.
- **Identidad unificada:** las tablas en memoria se indexan por `x:<xuid>` cuando existe XUID o por `n:<nombre en minúsculas>` como respaldo; `playerLeave` usa el mapeo de sesión por `playerId` para conservar la clave correcta.

### Exenciones y ventanas de gracia cross-addon

- **Staff/operadores:** se consideran exentos los jugadores con `playerPermissionLevel === PlayerPermissionLevel.Operator`, `isOp === true`/`isOp() === true`, o los tags `op`, `OP`, `admin`, `Admin`, `staff`, `Staff`, `owner`, `Owner`, `fcx.admin`, `fcx.mod` y cualquier tag con prefijo `fcx_admin:badge_role:`.
- **Rol visual de FCX Limited Admin:** `ExemptionManager.isPlayerStaff()` lee la propiedad `fcx_admin:visual_role_v1` del jugador en SQLite bajo el addon `fcx_limited_admin`; si tiene un rol visual no vacío, queda exento como staff.
- **Modo de juego:** creativo y espectador quedan exentos mediante `getGameMode()`.
- **Tags de exención suave:** `anticheat_bypass`, `ac_bypass` y `staff_mode` eximen por completo. El tag `event_mode` solo afecta a la gracia de movimiento, que se aplica en el analizador de movimiento y en las comprobaciones de colocación de bloques (no es una exención global).
- **Propiedades y canal de gracia:** `fcx_ac_move_grace_until`, `fcx_ac_break_grace_until` y `fcx_ac_combat_grace_until` son propiedades dinámicas del jugador con marca de tiempo en milisegundos. `ExemptionManager` exporta `grantMoveGrace(player, durationMs = 3000)`, `grantBreakGrace(player, durationMs = 2000)` y `grantCombatGrace(player, durationMs = 450)`, además de los listeners servidor-exclusivos `anticheat:combat_grace` y `anticheat:move_grace` en `scriptEventReceive` (bloquean cualquier origen de jugador). `CombatAnalyzer.analyzeHit()` omite las comprobaciones de alcance, ángulo y CPS mientras `hasCombatGrace(attacker)` esté activo, conservando el registro de Combat Tag PvP.
- **Gracia por daño:** `entityHurt` añade una exención interna de knockback de 1500 ms al jugador herido. Movimiento también respeta las razones internas `teleport` y `move_grace`; los bloqueos de ruptura respetan `break_grace`.
- Un salto horizontal mayor de 35 bloques en un intervalo se interpreta como teletransporte implícito de otro addon y reinicia la línea base de movimiento sin infracción.
- Los jugadores exentos nunca reciben VL ni sanciones; en movimiento se limpia su estado y en inventario se omiten.

### Sistema de infracciones (VL)

- `ViolationManager.addViolation()` aplica decaimiento `1 VL / 30 s`, tope de 100 y redondeo a dos decimales. Umbrales de acción para modos no `MONITOR` y detecciones no pasivas:
  - VL menor que 4: acción `warn`.
  - VL mayor o igual que 4 y menor que el umbral de kick: acción `rollback`.
  - VL mayor o igual que el umbral de kick: acción `punish` y kick inmediato salvo `skipKick`.
- **Umbrales de kick:** `BALANCEADO` = 15, `ESTRICTO` = 10, `MONITOR` = infinito. `executeKick()` usa `dimension.runCommand("kick ...")` con cooldown de 5 segundos por jugador.
- **Alertas a staff:** mensaje y actionbar con nombre, detector, acción, VL y detalle, con cooldown de 4000 ms por jugador/detector; si el VL es 8 o más, reproduce `note.pling` (pitch 1.8, volumen 0.7).
- **Límites de memoria:** 50 alertas globales recientes, 20 detecciones recientes por jugador y también 20 asociadas al XUID; las últimas 30 alertas globales se persisten en SQLite 100 ticks después de haber cambios (dirty-check).
- En modo `MONITOR` las detecciones quedan en acción `log`; los detectores de movimiento y bloqueo aplican rubberband/cancelación/rollback solo en modo punitivo (`BALANCEADO` o `ESTRICTO`) cuando la acción no es `log`.

### Combate (módulo A)

- **Alcance 3D (`combat.reach`):** calcula la distancia desde los ojos del atacante hasta el AABB de la víctima (usa `getAABB()` si está disponible; si no, una caja aproximada de 0.9 × 1.9 × 0.9). Supera el máximo si es mayor que 4.8 bloques; peso 4 si supera 6.2, peso 2 en caso contrario.
- **Ángulo KillAura (`combat.killaura_angle`):** producto punto entre la dirección de vista y el vector hacia el centro de la víctima (Y + 0.9), solo si la distancia horizontal supera 1.6 bloques. Exige 3 golpes consecutivos con dot menor que 0.35 (la racha baja si el ángulo es válido); peso 4 si el dot es negativo, peso 3 si no.
- **Autoclicker (`combat.autoclicker`):** ventanas de 1 segundo con más de 19 CPS; exige dos ventanas consecutivas o la rama equivalente con más de 19 clics en la ventana actual y racha previa, con cooldown de 900 ms; peso 3. Se pausa mientras `PerformanceMonitor` está en pausa por lag.
- **Combat tag PvP:** todo golpe de jugador a jugador marca a ambos durante 10 segundos con el aviso de actionbar "EN COMBATE"; al salir estando marcado se registra un ban temporal de 10 minutos en `bans_db`, se anuncia en el chat global y el ban se aplica al volver a entrar o en el siguiente barrido de bans.
- Solo los ataques de jugadores son analizados; las víctimas pueden ser jugadores o entidades.

### Movimiento (módulo B)

- **Estados ignorados:** planeo con elytra (`isGliding` o elytra equipada en el pecho sin estar en suelo), agua/natación, escalada, montura, efectos `levitation` o `slow_falling`, cambio de dimensión y pausa por lag reinician la línea base.
- **Velocidad (`movement.speed`):** límite base 9.5 b/s; suma `(amplificador + 1) × 2.2` con efecto `speed` y `(amplificador + 1) × 0.6` con `jump_boost`; suma 2.5 b/s si `dy < -0.5`. Solo si supera el límite hace una comprobación perezosa del bloque bajo los pies: si su ID contiene `ice`, multiplica el límite por 2.4. Exige 3 muestras consecutivas por encima (la racha baja de una en una si no supera); peso 2.
- **Vuelo y salto aéreo (`movement.fly` / `movement.airjump`):** inicia un temporizador al estar en el aire; cuenta saltos aéreos cuando el `dy` previo es menor que -0.25 y el actual mayor que 0.25. El tiempo máximo en aire es 1600 ms más `(amplificador + 1) × 450 ms` con `jump_boost`. Marca si el tiempo supera el máximo y `dy >= -0.08`, o si acumula 2 o más saltos aéreos, siempre que no exista soporte sólido en `y - 0.8` ni `y - 1.5`. Exige racha de 2 muestras; peso 3; el detector es `movement.airjump` si hay saltos aéreos o `movement.fly` si es permanencia/ascenso.
- **Rubberband:** en modo punitivo y con acción distinta de `log`, teletransporta al último `safeGroundPos` válido (misma dimensión) y muestra un aviso por actionbar antes de reiniciar la línea base.

### Bloques (módulo C)

- **Ruptura de bloques (`blocks.indestructible`):** romper `minecraft:bedrock` o `minecraft:barrier` añade peso 5 y cancela el evento en modo punitivo. Después se comprueba la gracia `fcx_ac_break_grace_until` y se ignoran 45 fragmentos de bloques de ruptura instantánea (vegetación, flores, antorchas, cultivos, hojas, TNT, redstone, etc.).
- **Nuker / FastBreak (`blocks.nuker`):** ventana móvil de 1 segundo; límite base 12 bloques/s en `BALANCEADO`/`MONITOR` y 10 en `ESTRICTO`, más `2 × nivel de Efficiency` y `4 × nivel de Haste` (el nivel de Haste usa amplificador + 1 con mínimo 1). Si la ventana supera el límite, añade peso 3 y cancela la ruptura en modos punitivos (el límite base estricto se aplica cuando el modo es exactamente `ESTRICTO`).
- **Alcance de colocación (`blocks.scaffold_reach`):** mide la distancia 3D desde la ubicación del jugador al centro del bloque colocado; más de 7.5 bloques añade peso 3 y, en modo punitivo, revierte el bloque a `minecraft:air`. Se omite si el jugador tiene gracia de movimiento.
- **Scaffold imposible (`blocks.scaffold`):** bloque colocado bajo los pies (`block.y <= floor(player.y) - 0.5`), a 2.2 bloques horizontales o menos, mirando hacia arriba (`view.y > 0.15`) y con velocidad horizontal cacheada mayor que 5.8 b/s. Exige 2 colocaciones en 1.5 segundos; peso 3 y reversión a aire en modo punitivo.

### Inventario (módulo D)

- Escanea el contenedor `minecraft:inventory` del jugador (inventario principal) en lotes de hasta 2 jugadores cada 20 ticks.
- **Ítems prohibidos (`inventory.forbidden_item`):** 13 IDs (`command_block`, `chain_command_block`, `repeating_command_block`, `command_block_minecart`, `barrier`, `structure_block`, `structure_void`, `bedrock`, `allow`, `deny`, `border_block`, `jigsaw`, `light_block`), además de `minecraft:spawn_egg` y cualquier `minecraft:*_spawn_egg` sin lore. Los ítems con prefijo `fcx:` se omiten explícitamente para no chocar con el ecosistema propio. Peso 4; en modo punitivo se elimina el ítem del slot.
- **Stacks inválidos (`inventory.invalid_stack`):** cantidad menor o igual a 0 o mayor que `maxAmount` (respaldo 64); peso 4. En modo punitivo se borra el slot si es 0 o se ajusta la cantidad al máximo.
- **Encantamientos ilegales (`inventory.illegal_enchant`):** tabla `MAX_ENCHANTS` con 42 encantamientos vanilla; es ilegal si supera el máximo de la tabla, si el nivel es mayor que 10 o menor que 1. Peso 4; en modo punitivo elimina el encantamiento y, si el nivel original era positivo, lo vuelve a aplicar con el nivel tope (máximo de la tabla o 5 si el encantamiento no figura en ella).
- Las tres opciones (`cleanForbidden`, `sanitizeInvalidStacks`, `correctEnchants`) están activas por defecto.

### Anti-XRay pasivo (módulo E)

- Ventana móvil de 5 minutos formada por 10 cubetas de 30 segundos; solo evalúa al romper una mena valiosa: `diamond_ore`, `deepslate_diamond_ore` o `ancient_debris`.
- Cuenta como piedra base 9 tipos: `stone`, `deepslate`, `netherrack`, `tuff`, `andesite`, `diorite`, `granite`, `blackstone` y `basalt`.
- Umbrales para marcar sospechoso: al menos 14 menas valiosas, al menos 20 muestras totales y proporción de menas mayor que 0.18 (18%).
- Registra `xray.passive_ratio` con peso 0 y `passiveOnly: true`, `skipKick: true`; no suma VL ni expulsa, aunque sí crea alerta global y notifica al staff con cooldown de 120 segundos por minero.
- El panel muestra hasta 15 sospechosos ordenados por porcentaje; cada sospechoso caduca al consultar si pasaron más de 10 minutos desde su última actualización (el doble de la ventana).

### Anti-Flood (módulo F)

- **Interacciones:** limita a 20 por segundo por jugador (`playerInteractWithBlock` y `playerInteractWithEntity`); al superar el límite registra `flood.interact` (peso 1) una sola vez por cubeta, pero el listener no cancela la interacción.
- **Scriptevents de jugador:** limita a 8 cada 2 segundos cuando `event.sourceEntity` es un jugador; al superar el límite registra `flood.scriptevent` (peso 2). Tampoco cancela el evento.
- **Spam de texto:** `AntiFloodGuard.checkTextSpam()` implementa ventana de 3000 ms, máximo 6 mensajes y 3 repeticiones, pero no hay ningún listener de chat suscrito en `main.js`, por lo que esa comprobación no se ejecuta en el estado actual del código.

### Panel administrativo y persistencia

- **Panel (`openAnticheatAdminPanel`):** muestra TPS estimado de los últimos 5 segundos, pausa por lag y ticks restantes, jugadores monitoreados/total, modo activo, módulos activos de 6 y total de alertas. Ofrece cambiar modo, alternar los 6 módulos con `ModalFormData`, ver las últimas 15 alertas, ver sospechosos de X-Ray, limpiar VL/estado de hasta 20 candidatos y refrescar.
- Los formularios usan `safeOpenForm`: valida `Boolean(player?.isValid)` antes y después de `.show()`, reintenta hasta 5 veces con 10 ticks de espera si el motivo es `UserBusy` y ejecuta `onCancel`/`onSelect` en el siguiente tick.
- **SQLite V3:** `ac_v2_config` (mundo, `{ mode, modules, updatedAt }`, guardado con `immediate: true`), `ac_v2_logs` (mundo, últimas 30 alertas globales) y `bans_db` (mundo, lista de bans con `name`, `nameLower`, `xuid`, `reason`, `by`, `createdAt`, `expiresAt`, `date`).
- Al arrancar solicita sincronización SQLite protocolo 3 con `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync` y `sqlite:sync_complete`; rechaza cualquier evento originado por `minecraft:player`. Si no responde el demonio, a los ~10 segundos (200 ticks) entra en modo degradado usando RAM y marca escrituras como `unhydrated`.
- `bans_db` se lee y escribe en el namespace SQLite propio del addon (`anticheat_addon`); no es la misma clave que el `bans_db` de `protection_addon`. No hay comando de desbaneo en este addon.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Su uso es administrativo y de configuración:

1. Desplegar el Behavior Pack en el mundo (BDS 1.26.x con Script API 2.11.0). El addon arranca solo y empieza a monitorear tras `Core.init()`.
2. Un miembro del staff con permiso de comando abre `/s:anticheat` o `/s:ac`; desde el panel elige `MONITOR`, `BALANCEADO` o `ESTRICTO` y activa o desactiva los seis módulos. Los cambios se guardan de inmediato en `ac_v2_config`.
3. Para revisar un jugador concreto, ejecutar `/s:acdebug <jugador>`; muestra VL actual, modo, dimensión, posición, modo de juego y las últimas 8 detecciones recientes del objetivo.
4. Para eximir manualmente a un jugador o evento, asignar los tags correspondientes (`anticheat_bypass`, `ac_bypass`, `staff_mode` o `event_mode`) o un rol visual válido de FCX Limited Admin. Los addons de teletransporte o ruptura masiva pueden escribir `fcx_ac_move_grace_until` / `fcx_ac_break_grace_until` en milisegundos.
5. Las infracciones y alertas quedan en memoria y las últimas 30 alertas globales en SQLite; los bans activos de `bans_db` se aplican al entrar y en el barrido periódico. El addon no incluye flujo de apelación ni desbaneo.

## Comandos y permisos

| Comando | Permisos | Descripción |
|---|---|---|
| `/s:anticheat` | `CommandPermissionLevel.GameDirectors` (respaldo `Admin`/`Any`) y comprobación interna `isPlayerStaff`; solo jugadores | Abre el panel administrativo del Anticheat V2 |
| `/s:ac` | Igual que `/s:anticheat` | Alias del panel administrativo |
| `/s:acdebug <jugador>` | Mismo permiso de registro y comprobación interna `isPlayerStaff`; solo jugadores | Muestra VL, estado y últimas 8 detecciones del jugador indicado |

- El permiso de registro se resuelve como `CommandPermissionLevel.GameDirectors ?? CommandPermissionLevel.Admin ?? CommandPermissionLevel.Any`, y además el callback vuelve a comprobar `ExemptionManager.isPlayerStaff(sender)` antes de abrir el panel o enviar el reporte.
- `isPlayerStaff` acepta operador (`PlayerPermissionLevel.Operator`), `isOp`, los tags de staff listados y el rol visual en SQLite de `fcx_limited_admin`; creativo/espectador exime de detección pero no sustituye la comprobación de staff del comando.
- Las ventanas de gracia son contratos de propiedad de jugador consumidos por otros addons; este addon no registra comandos de administración de bans, tags ni configuración fuera del panel.

## Compatibilidad/Dependencias

- **Versiones:** Behavior Pack `1.1.1` (UUID `b78e1215-fb8b-4a57-b248-cb580ee4f1ab`), `min_engine_version` `1.26.0`, sin Resource Pack emparejado.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`. Formularios abiertos mediante `safeOpenForm` con manejo de `FormCancelationReason.UserBusy`, `canceled` y validez del jugador.
- **Dependencias del catálogo:** `fcx-limited-admin`, `home-spawn`, `java-combat` y `pyro-combat`.
- **Contratos reales observados en código:**
  - `fcx_limited_admin`: lectura de `fcx_admin:visual_role_v1` en SQLite para reconocer staff con rol visual; el tag `fcx_admin:badge_role:<ROL>` también exime como staff.
  - Ventanas de gracia `fcx_ac_move_grace_until`, `fcx_ac_break_grace_until` y `fcx_ac_combat_grace_until` consumidas por movimiento, ruptura de bloques y combate. En el repositorio las escriben `home_spawn_addon`, `pyro_combat_addon`, `survival_world_addon` y `java_combat_addon` (movimiento/empuje), `survival_utility_addon` (ruptura) y `java_combat_addon` (combate y barrido AOE, vía propiedad y `scriptevent anticheat:combat_grace`).
  - `bans_db`: persistencia de bans propia en `anticheat_addon/world/bans_db`; no comparte namespace con `protection_addon/world/bans_db`.
  - Persistencia SQLite V3 mediante el puente global `__sqlite_get_prop_v2__`, `__sqlite_set_prop_v2__` y protocolo `sqlite:*`; el módulo `ErrorReporter.js` solo deduplica errores en consola (ventana de 60 s, máximo 200 fingerprints), sin colector externo.
- **Rendimiento:** sin `dimension.getEntities()` en bucles; solo `world.getAllPlayers()` en muestreos escalonados (movimiento cada 5 ticks, inventario cada 20 ticks con lote de 2, bans cada 100 ticks con pausa por lag de 20 ticks) y comprobaciones perezosas de bloques solo cuando una medición supera el umbral.

## Notas de versión

- Versión actual del manifiesto: `1.1.1`, min_engine `1.26.0`; descripción del manifiesto: "Anticheat V2 modular, event-driven y ultra-ligero con ventanas de gracia y panel admin.". En `1.1.1` se incorporó `fcx_ac_combat_grace_until` y el canal `anticheat:combat_grace` / `anticheat:move_grace` para compatibilidad con el barrido AOE de `java_combat_addon`.
- No existen archivos de changelog por addon en el repositorio; todas las cifras y flujos descritos corresponden al código y manifiesto vigentes.
- **Discrepancias y observaciones detectadas en código:**
  - El módulo `chat` se etiqueta como "Anti-Spam / Anti-Flood", pero `checkTextSpam()` no está conectado a ningún evento de chat; solo están activos el límite de interacciones y el de scriptevents de jugador, y sus valores de retorno no cancelan las acciones.
  - El Anti-XRay pasivo usa peso 0 y `passiveOnly`; no incrementa el VL ni puede expulsar, aunque sí registra alertas y aparece en el panel.
  - Aunque el comentario de `ViolationManager` habla de detecciones persistidas, las detecciones por jugador/XUID viven en memoria; solo las últimas 30 alertas globales se guardan en SQLite y `bans_db` guarda bans.
  - El modo `MONITOR` no aplica kick ni sanciones, pero sí sigue calculando VL y alimentando alertas/historial.
  - `bans_db` es local al namespace `anticheat_addon`; el `bans_db` de `protection_addon` (usado por coliseos/combate) es una clave separada.
