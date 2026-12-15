---
slug: mining-fever
name: Mining Fever Event Addon
version: 1.1.0
category: Mundo
status: estable
packs: [BP]
bpUuid: "b11e64f8-0b3c-4f8f-95f0-2f4f1f67b5e4"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/mining_fever_addon"]
dependencies: ["blood-moon", "currency"]
lastUpdated: 2026-12-15
---

# Mining Fever Event Addon

> Mining Fever v1.1.0: Fiebre de Minería cada 2 h al 20% (15 min, x2 en hierro y oro), pagos por 19 menas y 29 mobs con tope de $5,000/h y emisión de $50,000/día, anti-exploit de menas colocadas y x2 en Luna de Sangre.

## Qué añade

- **Fiebre de Minería y pagos por minería/caza:** `scripts/main.js` (1072 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias, recetas ni Resource Pack. El manifiesto declara `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`, aunque el código solo importa `@minecraft/server`.
- **Evento temporal de Fiebre de Minería:** se activa automáticamente con 20% de probabilidad en cada chequeo de 2 horas (primer chequeo a las 2 h 17 min) o manualmente por comando/scriptevent; dura 15 minutos y duplica únicamente la recompensa de hierro y oro (incluidas sus variantes de pizarra profunda). El resto de menas sigue pagando su valor base normal fuera y durante el evento.
- **Economía permanente por minería y caza:** paga dinero real en el scoreboard `money` por romper 19 tipos de menas (2 a 50 por bloque) y por que un jugador mate 29 tipos de mobs (5 a 3,000 por mob), con un límite compartido de `$5,000` por hora natural y un techo de emisión diaria de `$50,000` por jugador.
- **Sinergia con Luna de Sangre:** si `blood_moon_addon` tiene activa la clave SQLite mundial `is_blood_moon`, los 10 mobs hostiles fortalecidos por Luna de Sangre en el Overworld duplican su pago de caza.
- **Anti-exploit de menas colocadas:** registra en SQLite las menas colocadas por jugadores o movidas con pistones (`mining_placed_ore_v2_*`) para no pagar por ellas; si la persistencia o integridad del registro falla, pausa todos los pagos de minería con aviso en actionbar.
- **Anuncios globales:** mensajes de inicio, avisos de 10, 5 y 1 minuto restantes y mensaje de finalización mediante `world.sendMessage`; no hay formularios, menús, sonidos ni partículas.

## Mecánicas clave

### Programación, activación y anuncios

- **Constantes de tiempo:** `CHECK_INTERVAL_SECS = 2 * 60 * 60` (7200 segundos, 2 horas), `INITIAL_CHECK_DELAY_SECS = CHECK_INTERVAL_SECS + 17 * 60` (8220 segundos, 2 horas y 17 minutos) y `FIEBRE_DURATION_SECS = 15 * 60` (900 segundos, 15 minutos).
- **Chequeo automático (`scheduleAutoCheck`):** programa un `system.runTimeout` por `delaySeconds * 20` ticks, limpiando el timeout anterior con `system.clearRun` si existe `autoCheckRunId`. Al dispararse, limpia el identificador, reprograma el siguiente chequeo a 2 horas y solo si `!activeFiebre.active` realiza una tirada `Math.random() < 0.20` (20%) para llamar a `startFiebreEvent()`. No comprueba número de jugadores conectados, TPS, dimensión ni ubicación; el chequeo se ejecuta siempre.
- **Inicio (`startFiebreEvent`):** si `activeFiebre.active` ya es verdadero retorna sin hacer nada. En caso contrario marca `activeFiebre.active = true`, envía el anuncio global "¡EVENTO INICIADO! Fiebre de Minería activa por 15 minutos." con la indicación de que Hierro y Oro otorgan el DOBLE de dinero y programa cuatro timeouts: aviso a los 10 minutos restantes (300 s), aviso a los 5 minutos restantes (600 s), aviso de último minuto (840 s) y finalización a los 900 s. Todos los avisos comprueban que el evento siga activo antes de enviarse.
- **Fin (`endFiebre`):** marca `activeFiebre.active = false` y envía el mensaje global de que el evento terminó y los valores vuelven a la normalidad. No se emite sonido ni se entrega recompensa de cierre.
- **Estado en RAM:** `activeFiebre` y el identificador del temporizador no se guardan en SQLite ni en scoreboards; si el servidor se reinicia o recarga durante un evento activo, este se pierde y al arrancar se vuelve a programar el primer chequeo a las 2 h 17 min.
- **Inicio manual por comando:** `/s:iniciarfiebre` y `/s:fiebrestart` se registran con `ADMIN_PERMISSION` (`GameDirectors`, respaldo `Admin`/`Host`/`Owner`/`Any`), solo para jugadores; en `system.run` comprueban si el evento está activo (mensaje "Ya hay un evento en curso.") o llaman a `startFiebreEvent()` y reprograman el chequeo automático a 2 horas con `scheduleAutoCheck(CHECK_INTERVAL_SECS)`. El resultado del comando siempre es `Success` con "Fiebre iniciada." aunque el evento ya estuviera activo.
- **Inicio manual por `scriptevent`:** el listener atiende `cmd:fiebrestart`, exige que `sourceEntity` exista y sea `minecraft:player` (la consola no puede dispararlo), y dentro de `system.run` exige `sender.hasTag("op") || sender.hasTag("admin")`. Si no cumple avisa "Solo los operadores pueden iniciar este evento."; si está activo avisa; si no, inicia y reprograma el chequeo automático.

### Recompensas por minería y Fiebre de Minería

- **Disparo (`world.afterEvents.playerBreakBlock`):** obtiene el ID del bloque roto desde `brokenBlockPermutation?.type?.id`, `brokenBlockPermutation?.typeId` o `event.block?.typeId`. Solo actúa si el ID existe en `ORE_REWARDS`; no comprueba herramienta, encantamientos, Fortune, Silk Touch, dimensión ni altura.
- **Anti-exploit de menas colocadas:** antes de pagar consulta `isPlayerPlacedOre(player.dimension.id, event.block.location)`. Si la mena fue colocada por jugador o pistón, llama a `forgetPlacedOre`, muestra en actionbar "Las menas colocadas no generan dinero." y no paga. Si se registró previamente la mena como colocada en la misma posición y luego se rompió, el registro se elimina. Si `placedOreTrackingHealthy` es falso, muestra "Pagos de minería pausados por protección anti-exploit." y no paga ninguna mena.
- **Pago base y bonus:** `amount = ORE_REWARDS[blockTypeId]`. Durante la Fiebre, si el bloque es `minecraft:iron_ore`, `minecraft:deepslate_iron_ore`, `minecraft:gold_ore` o `minecraft:deepslate_gold_ore`, multiplica `amount` por 2 y añade el sufijo visual "(¡X2 FIEBRE!)" en actionbar. Fuera de la Fiebre esos cuatro bloques pagan su valor base. El pago se intenta con `payMiningReward(player, amount)`; si se paga una cantidad mayor que cero muestra `+ $cantidad (Minería)` y el bonus si aplica; si no se paga nada muestra "Límite de minería: $5,000 por hora." (aunque el motivo real sea el techo diario de emisión).

| Bloque de mena | Pago base | Pago durante Fiebre de Minería |
|---|---:|---:|
| `minecraft:coal_ore` y `minecraft:deepslate_coal_ore` | $2 | $2 |
| `minecraft:iron_ore` y `minecraft:deepslate_iron_ore` | $5 | $10 |
| `minecraft:copper_ore` y `minecraft:deepslate_copper_ore` | $3 | $3 |
| `minecraft:gold_ore` y `minecraft:deepslate_gold_ore` | $10 | $20 |
| `minecraft:redstone_ore` y `minecraft:deepslate_redstone_ore` | $3 | $3 |
| `minecraft:lapis_ore` y `minecraft:deepslate_lapis_ore` | $4 | $4 |
| `minecraft:diamond_ore` y `minecraft:deepslate_diamond_ore` | $20 | $20 |
| `minecraft:emerald_ore` y `minecraft:deepslate_emerald_ore` | $15 | $15 |
| `minecraft:nether_gold_ore` | $3 | $3 |
| `minecraft:quartz_ore` | $2 | $2 |
| `minecraft:ancient_debris` | $50 | $50 |

- **Registro de menas colocadas (`playerPlaceBlock` y `pistonActivate`):** `playerPlaceBlock` registra la posición si el bloque colocado está en `ORE_REWARDS`. `pistonActivate` recorre `event.piston.getAttachedBlocks()` (o `getAttachedBlocksLocations()` como respaldo) y registra igualmente cualquier bloque de mena desplazado por el pistón. Si el evento `playerPlaceBlock` no está disponible al arrancar, desactiva el seguimiento y pausa los pagos de minería.
- **Formato de buckets:** cada posición se agrupa por dimensión (código `o` Overworld, `n` Nether, `e` End), chunk (`floor(x/16)`, `floor(z/16)`) y sección vertical (`floor(y/8)`), con clave SQLite `mining_placed_ore_v2_<dim>_<chunkX>_<sectionY>_<chunkZ>` en el namespace `mining_fever_addon`, owner `world`. La posición local se codifica en base 36 como `localX.localY.localZ`. Cada bucket guarda `{ overflow, positions: [...] }` con máximo 2048 posiciones; al superarlo marca `overflow = true` y trata todo el bucket como minado/colocado (bloquea pagos en esa sección). La caché RAM es LRU con máximo 256 buckets.
- **Verificación y barrido:** `savePlacedOreBucket` escribe JSON y verifica la relectura; si falla marca `overflow = true` y desactiva el seguimiento con `[ECONOMY_CRITICAL] ore_tracking_disabled`. `sweepPlacedOreBuckets` corre cada 6000 ticks (5 minutos), revisa como máximo 8 buckets ociosos (sin acceso en 5 minutos) y hasta 64 posiciones por bucket; si el bloque ya no es una mena con recompensa elimina la posición, y si el bucket queda vacío lo borra de SQLite escribiendo `undefined`. Si el chunk no está cargado conserva el registro.

### Recompensas por caza y Luna de Sangre

- **Disparo (`world.afterEvents.entityDie`):** exige `event.deadEntity` y que `event.damageSource?.damagingEntity` exista y sea `minecraft:player`; no resuelve dueños de proyectiles ni entidades invocadas por jugador. Si el tipo de mob está en `MOB_REWARDS`, calcula `MOB_REWARDS[typeId]` multiplicado por 2 si `hasBloodMoonHuntingBonus(deadEntity)` es verdadero y llama a `payMiningReward(killer, amount)`. Si paga, muestra en actionbar `+ $cantidad (Derrotar <Nombre>)` y, si aplica, "(¡X2 LUNA DE SANGRE!)"; si no paga, muestra "Límite de minería y caza: $5,000 por hora.".
- **Bonus Luna de Sangre (`hasBloodMoonHuntingBonus`):** devuelve verdadero solo si el tipo de mob está en `BLOOD_MOON_REWARD_MOBS` (10 IDs), la entidad está en `minecraft:overworld` (si no se puede leer la dimensión asume Overworld) y `globalThis.__sqlite_get_prop_v2__("blood_moon_addon", "world", "is_blood_moon") === true`. Lee directamente la clave SQLite de `blood_moon_addon`, sin evento ni API; si ese addon no está instalado o la clave no es verdadera, no aplica el x2.

| Mob | Pago base | ¿Duplica en Luna de Sangre en Overworld? |
|---|---:|---|
| `minecraft:zombie` | $10 | Sí |
| `minecraft:skeleton` | $10 | Sí |
| `minecraft:creeper` | $10 | Sí |
| `minecraft:spider` | $10 | Sí |
| `minecraft:cave_spider` | $10 | No |
| `minecraft:husk` | $10 | Sí |
| `minecraft:stray` | $10 | Sí |
| `minecraft:drowned` | $10 | Sí |
| `minecraft:zombie_villager` | $10 | No |
| `minecraft:slime` | $5 | No |
| `minecraft:magma_cube` | $5 | No |
| `minecraft:phantom` | $25 | Sí |
| `minecraft:witch` | $25 | Sí |
| `minecraft:enderman` | $25 | Sí |
| `minecraft:piglin` | $15 | No |
| `minecraft:piglin_brute` | $40 | No |
| `minecraft:hoglin` | $20 | No |
| `minecraft:zoglin` | $20 | No |
| `minecraft:ghast` | $35 | No |
| `minecraft:blaze` | $25 | No |
| `minecraft:wither_skeleton` | $20 | No |
| `minecraft:guardian` | $30 | No |
| `minecraft:shulker` | $40 | No |
| `minecraft:ravager` | $150 | No |
| `minecraft:evoker` | $150 | No |
| `minecraft:elder_guardian` | $300 | No |
| `minecraft:warden` | $1500 | No |
| `minecraft:wither` | $2500 | No |
| `minecraft:ender_dragon` | $3000 | No |

### Límites económicos, emisión y persistencia

- **Límite horario compartido:** `MINING_HOURLY_LIMIT = 5000`; la ventana es la hora natural del reloj (`Math.floor(Date.now() / 3600000)`) y se guarda en los scoreboards `mining_income` (acumulado) y `mining_window` (número de hora). Si cambia la hora, reinicia `mining_income` a 0. `payMiningReward` calcula `remaining = max(0, 5000 - earned)` y paga `min(remaining, requestedAmount)`; si el jugador ya agotó el cupo devuelve 0. El mismo cupo cubre minería y caza. Si falla la lectura de los scoreboards, `loadIncomeLimit` devuelve `earned = MINING_HOURLY_LIMIT` (bloquea el pago).
- **Techo diario de emisión:** `ECONOMY_DAILY_EMISSION_LIMIT = 50000` por jugador y día (`Math.floor(Date.now() / 86400000)`), usando los scoreboards compartidos `emission_day` y `emission_earned`. `getEmissionBudget` lee `emission_day`; si es un día distinto devuelve `{ day, earned: 0 }`, salvo cuando `emission_day` no existe todavía (`storedDay === -1`), en cuyo caso intenta migrar la clave SQLite legacy por jugador `economy_emission_budget_v1`; si el JSON legacy no coincide con el día, no es entero válido o excede 50,000, devuelve `null` y bloquea el pago. `reserveEmission` valida y escribe la reserva antes de acreditar; si falla la escritura revierte a los valores previos. `rollbackEmission` restaura el estado anterior si el abono falla.
- **Abono en `money` (`addBalance`):** obtiene o crea el objetivo `money` con nombre `§e$ Dinero`; lee el saldo (probando jugador y luego `player.name`), valida enteros seguros, suma el monto, exige que el resultado quede entre 0 y `MAX_OPERATIONAL_BALANCE = 100000000`, escribe el score y verifica la relectura; si confirma, envía `currency:wealth_ping` con el nombre del jugador mediante `system.sendScriptEvent`. Si el abono falla, `payMiningReward` ejecuta rollback de emisión y restaura el cupo horario anterior.
- **Registros de transacción:** `commitEmission` emite por consola `[ECONOMY_TX] COMMIT player=... delta=... reason=... emission_today=... emission_limit=50000`; los rechazos emiten `[ECONOMY_TX] REJECT ... cause=emission_budget` o `cause=emission_persistence`; los fallos críticos de rollback emiten `[ECONOMY_CRITICAL] emission_rollback_failed ...`.
- **Persistencia SQLite:** buckets `mining_placed_ore_v2_*` en owner `world` y clave legacy `economy_emission_budget_v1` por jugador (solo lectura/migración); el estado del evento y los temporizadores viven en RAM; los límites horario y diario viven en scoreboards del mundo. No usa `dynamicProperties`.
- **Handshake SQLite V3:** idéntico al bloque compartido; addon local `mining_fever_addon`, rechazo de eventos originados por jugadores y modo degradado tras unos 10 segundos sin demonio. Al no tener puente, los buckets de menas colocadas no persisten y el seguimiento puede desactivarse al no poder verificar la escritura, pausando los pagos de minería.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques, menús ni Resource Pack. Todo su comportamiento es automático o por comandos de administración:

1. **Esperar la Fiebre automática:** cada 2 horas (con el primer chequeo a las 2 h 17 min de arrancar) hay un 20% de probabilidad de iniciar 15 minutos de Fiebre de Minería. Durante ella, minar hierro u oro (incluidas menas de pizarra profunda) paga el doble.
2. **Forzar la Fiebre:** un administrador ejecuta `/s:iniciarfiebre` o `/s:fiebrestart`; como alternativa, un jugador con tag `op` o `admin` puede disparar `scriptevent cmd:fiebrestart`. No existe comando para detenerla antes de los 15 minutos ni para consultar su estado.
3. **Minar menas naturales:** cualquier jugador recibe el pago base al romper cualquiera de las 19 menas de la tabla, siempre que no la haya colocado o movido con pistón y quede cupo en su límite de `$5,000` por hora y `$50,000` de emisión diaria. Las menas colocadas no pagan y muestran un aviso en actionbar; si el registro anti-exploit falla, todos los pagos de minería quedan pausados.
4. **Cazar mobs:** cualquier jugador que sea `damagingEntity` de la muerte de uno de los 29 mobs recibe el pago de la tabla, compartiendo el mismo límite horario de `$5,000` y el techo diario de emisión. Durante una Luna de Sangre activa de `blood_moon_addon`, los 10 mobs marcados con "Sí" duplican su pago si mueren en el Overworld.
5. **Observar límites:** cuando el pago es cero, el actionbar muestra el aviso de límite de minería o de minería y caza; cuando el pago es parcial, muestra la cantidad efectivamente abonada.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:iniciarfiebre` (alias `/s:fiebrestart`) | `ADMIN_PERMISSION` (`GameDirectors`, respaldo `Admin`/`Host`/`Owner`/`Any`); solo jugadores; sin comprobación adicional de OP dentro del callback | Inicia la Fiebre de Minería durante 15 minutos y reprograma el chequeo automático a 2 horas; si ya hay una activa muestra un mensaje en chat, aunque el comando responde "Fiebre iniciada." |
| `scriptevent cmd:fiebrestart` | Solo si `sourceEntity` es `minecraft:player`; exige tags `op` o `admin` (no consulta `playerPermissionLevel` ni `isOp`) | Alternativa de administración; la consola del servidor no puede dispararlo |
| Temporizador `scheduleAutoCheck` | Automático | Chequeo cada 2 horas con 20% de probabilidad si no hay evento activo; primer chequeo a las 2 h 17 min; no exige jugadores conectados |
| `world.afterEvents.playerBreakBlock` | Automático | Paga por 19 menas naturales y duplica hierro/oro durante la Fiebre; ignora menas colocadas o movidas por pistón |
| `world.afterEvents.entityDie` | Automático | Paga por 29 mobs muertos por un jugador; duplica 10 mobs en Overworld durante Luna de Sangre |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea `minecraft:player` | Handshake del puente SQLite V3 compartido |

- No existen comandos de parada, consulta de estado, configuración de precios, límites o probabilidad; todas las constantes están fijas en `scripts/main.js`. Tampoco hay comandos de jugador para abrir un menú.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.1.0` (UUID `b11e64f8-0b3c-4f8f-95f0-2f4f1f67b5e4`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** el manifiesto declara `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`; el script solo importa `@minecraft/server` y no usa formularios ni APIs de UI. Incluye `scripts/ErrorReporter.js`.
- **Dependencias del catálogo:** `blood-moon` y `currency`.
- **Interacciones verificadas:**
  - **`currency_addon`:** comparte los scoreboards `money`, `emission_day` y `emission_earned` y envía `currency:wealth_ping`; replica localmente la lógica de reserva de emisión y abono en lugar de llamar a una API de `currency_addon`. Crea el objetivo `money` si no existe. El techo diario es de `$50,000` por jugador y el saldo operativo máximo es `$100,000,000`.
  - **`blood_moon_addon`:** lee su clave SQLite mundial `is_blood_moon` y duplica el pago de caza de los 10 mobs de `BLOOD_MOON_REWARD_MOBS` en Overworld. No modifica el estado de Luna de Sangre ni duplica la minería; la sinergia solo aplica si `blood_moon_addon` está cargado y su clave es verdadera.
  - **`protection_addon`, `home_spawn_addon`, `clans_addon`, `newbie_addon` y `anticheat_addon`:** sin integración. Los pagos por minería y caza no comprueban claims, Spawn, zonas protegidas, clanes, inmunidad PvP ni estado de combate; las menas y mobs en zonas protegidas pagan igual.
  - **Menas colocadas por otros addons:** el seguimiento anti-exploit detecta colocaciones con `playerPlaceBlock` y movimientos con `pistonActivate`; no detecta menas generadas por comandos de clonación o estructuras si no pasan por esos eventos.
- **Persistencia:** buckets `mining_placed_ore_v2_*` y clave legacy `economy_emission_budget_v1` en SQLite V3; límites y saldo en scoreboards; estado del evento y temporizadores solo en RAM. No usa `dynamicProperties`.

## Notas de versión

- Versión actual del manifiesto: `1.1.0`, `min_engine_version` `1.26.0`; descripción del manifiesto: "Evento temporal de Fiebre de Minería y recompensas monetarias por minar". No existen archivos de changelog por addon.
- **Discrepancias y observaciones detectadas en código:**
  - **El evento no multiplica todas las menas ni exige cavernas:** `README.md` y las guías describen que "multiplica la recompensa por minar minerales en cavernas" o "todas las menas"; el código solo duplica `iron_ore`, `deepslate_iron_ore`, `gold_ore` y `deepslate_gold_ore` durante los 15 minutos de Fiebre. Además, los pagos base por las 19 menas y por los 29 mobs están activos siempre, no solo durante el evento, y no comprueban altura, bioma ni dimensión.
  - **Dependencia de UI declarada sin uso:** el manifiesto declara `@minecraft/server-ui` `2.3.0`, pero `scripts/main.js` no importa `@minecraft/server-ui` ni crea ningún formulario. No existen menús de jugador ni de administración.
  - **Caza y Luna de Sangre omitidas en la documentación:** las guías solo hablan de minería; el código paga por 29 tipos de mobs (hasta `$3,000` por Ender Dragon, `$2,500` por Wither o `$1,500` por Warden) desde el mismo cupo horario de `$5,000`, y duplica 10 tipos en Overworld cuando `blood_moon_addon` tiene activa `is_blood_moon`. El x2 de Luna de Sangre solo aplica a caza, no a minería.
  - **Permisos "OP" inconsistentes:** los comandos usan `ADMIN_PERMISSION` (`GameDirectors` con respaldo), sin volver a comprobar `isPlayerOp`; el `scriptevent cmd:fiebrestart` exige ser jugador y tener tag `op` o `admin`, sin aceptar `PlayerPermissionLevel.Operator`, `isOp` ni roles de `fcx_limited_admin`, y no funciona desde consola. Un jugador con tag `op`/`admin` puede iniciar el evento por scriptevent sin pasar por el permiso del comando.
  - **Límites no documentados:** el tope de `$5,000` por hora natural (compartido entre minería y caza) y el techo de emisión diaria de `$50,000` no aparecen en el manifiesto ni en las guías; los pagos pueden ser parciales si el monto solicitado excede el cupo restante. El aviso de actionbar cuando no se paga menciona solo el límite horario aunque el rechazo provenga del techo diario. Si falla la lectura de los scoreboards, el cupo se considera agotado y bloquea todos los pagos.
  - **Estado del evento solo en RAM:** un reinicio o recarga durante la Fiebre activa la cancela sin aviso de cierre y reinicia el calendario de chequeo a las 2 h 17 min; no hay comando de parada ni de consulta. El inicio manual reprograma el chequeo automático a 2 horas desde ese momento.
  - **Anti-exploit con pausa total:** si `playerPlaceBlock` no está disponible, si falla una escritura/verificación de bucket o si la lectura de un bucket detecta formato inválido, se marca `placedOreTrackingHealthy = false` y se pausan todos los pagos de minería (no solo los de la sección afectada). Los buckets con más de 2048 posiciones o en `overflow` bloquean todas las menas de esa sección por precaución.
  - **Sin protección de zonas ni control de granjas:** no consulta `protection_addon`, Spawn, claims ni clanes; pagar por menas y mobs dentro de zonas protegidas es posible. El anti-exploit solo cubre menas colocadas o movidas con pistones de forma directa; no hay límite por mob de granja ni comprobación de distancia/combate.
  - **Referencias de auditoría desactualizadas:** `docs/AUDITORIA_GENERAL.md` cita un error con `now` no definido en `L647` y líneas de caché LRU en `L233`; el script actual usa `disablePlacedOreTracking("loadPlacedOreBucket", e)` en esa zona y la caché LRU está en `MAX_PLACED_ORE_CACHE_BUCKETS = 256`, por lo que la referencia de línea ya no coincide con el código vigente.
  - **Mensaje de límite y creación de objetivo:** `addBalance` crea el objetivo `money` con nombre `§e$ Dinero` si no existe; el pago de caza y minería depende de que los scoreboards `emission_day`/`emission_earned` sean legibles o de la clave legacy válida. Cualquier valor no entero o fuera de rango en esos scoreboards bloquea la emisión hasta corrección manual.
