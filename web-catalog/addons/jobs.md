---
slug: jobs
name: Jobs Addon
version: 1.0.0
category: RPG
status: estable
packs: [BP]
bpUuid: "9f26bb1c-b540-4701-bdb8-d0f0e8f18d81"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/jobs_addon"]
dependencies: ["currency"]
lastUpdated: 2026-12-15
---

# Jobs Addon

> Jobs v1.0.0: 7 oficios con 46 encargos, 1 empleo activo, pasivas de minero (25% mineral extra), leñador y granjero, entregas con cooldown de 60 s, tope diario de $25,000, emisión de $50,000, cambios y NPC de estación.

## Qué añade

- **Sistema de oficios con encargos y estaciones:** `scripts/main.js` (1482 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias ni Resource Pack. Usa comandos custom, formularios `@minecraft/server-ui`, eventos del mundo y SQLite V3.
- **7 oficios y 46 encargos:** Minero (7 encargos), Leñador (7), Granjero (7), Cazador (7), Pescador (6), Constructor (6) y Alquimista (6). Cada jugador tiene como máximo **un empleo activo** y un encargo vigente.
- **Progresión por entregas:** no existe moneda de XP ni nivel de personaje; el "Nivel encargo" se calcula por oficio con `1 + floor(entregasDelOficio / 5)` y aumenta el multiplicador de pago hasta `+35%`. Una racha de entregas consecutivas añade hasta `+25%` adicional, con multiplicador máximo de `1.60x` antes de aplicar los topes.
- **Límites económicos:** cooldown de entrega de 60 segundos, tope diario de ganancias de `$25,000` por día UTC, techo diario compartido de emisión de `$50,000` en `emission_day`/`emission_earned`, tope por encargo de `$2,500` y topes específicos por compra para algunos objetos. El cambio o abandono de empleo tiene un cooldown de 30 minutos; cambiar el encargo cuesta `$500` y tiene un cooldown de 15 minutos.
- **Habilidades pasivas reales:** Minero tiene 25% de probabilidad de soltar un mineral extra al picar menas naturales; Leñador tala hasta 16 troncos superiores con hacha; Granjero replanta automáticamente el cultivo cosechado. Los otros cuatro oficios no tienen habilidad pasiva.
- **Estación de trabajo con NPC:** un administrador invoca un NPC vanilla `minecraft:npc` ("Oficina de Trabajo") y coloca un barril de entrega; interactuar con el NPC abre el menú usando el barril como contenedor de entrega. También se puede entregar desde el inventario con `/s:trabajos`.
- **Persistencia SQLite V3:** empleo activo, encargo actual, estadísticas diarias/por oficio y estaciones registradas; no usa `dynamicProperties`.

## Mecánicas clave

### Catálogo de oficios y encargos (7 oficios, 46 encargos)

La tabla muestra el pago base de la plantilla, el tope específico de código (`PURCHASED_TASK_REWARD_CAPS`, o el tope global de `$2,500` si el par objeto/cantidad no figura en el mapa) y el pago máximo teórico con multiplicador de nivel y racha al tope (`1.60x`), aplicación de `Math.round`, tope global de `$2,500` y tope específico. El pago real de cada encargo se calcula al asignarlo y se vuelve a limitar al cobrarlo.

| Oficio | Encargo | Pago base | Tope específico de código | Pago máximo teórico con bonos |
|---|---|---:|---:|---:|
| Minero | 64x Carbón (`minecraft:coal`) | $760 | $512 | $512 |
| Minero | 32x Lingote de Hierro (`minecraft:iron_ingot`) | $980 | $512 | $512 |
| Minero | 64x Redstone (`minecraft:redstone`) | $720 | $409 | $409 |
| Minero | 48x Lapislázuli (`minecraft:lapis_lazuli`) | $920 | $576 | $576 |
| Minero | 12x Diamante (`minecraft:diamond`) | $2,600 | $960 | $960 |
| Minero | 10x Esmeralda (`minecraft:emerald`) | $2,500 | $640 | $640 |
| Minero | 4x Netherite Scrap (`minecraft:netherite_scrap`) | $1,500 | $1,440 | $1,440 |
| Leñador | 64x Tronco de Roble (`minecraft:oak_log`) | $420 | $409 | $409 |
| Leñador | 64x Tronco de Abeto (`minecraft:spruce_log`) | $420 | $409 | $409 |
| Leñador | 64x Tronco de Abedul (`minecraft:birch_log`) | $420 | $409 | $409 |
| Leñador | 64x Tronco de Roble Oscuro (`minecraft:dark_oak_log`) | $480 | $460 | $460 |
| Leñador | 64x Tablas de Roble (`minecraft:oak_planks`) | $260 | $153 | $153 |
| Leñador | 64x Tronco de Manglar (`minecraft:mangrove_log`) | $560 | $512 | $512 |
| Leñador | 64x Tronco de Cerezo (`minecraft:cherry_log`) | $560 | $512 | $512 |
| Granjero | 64x Trigo (`minecraft:wheat`) | $420 | $153 | $153 |
| Granjero | 64x Zanahoria (`minecraft:carrot`) | $360 | $102 | $102 |
| Granjero | 64x Patata (`minecraft:potato`) | $360 | $102 | $102 |
| Granjero | 64x Caña de Azúcar (`minecraft:sugar_cane`) | $520 | $256 | $256 |
| Granjero | 32x Calabaza (`minecraft:pumpkin`) | $340 | $256 | $256 |
| Granjero | 32x Bloque de Sandía (`minecraft:melon_block`) | $360 | $256 | $256 |
| Granjero | 64x Verruga del Nether (`minecraft:nether_wart`) | $520 | $1,024 | $832 |
| Cazador | 32x Hueso (`minecraft:bone`) | $420 | $204 | $204 |
| Cazador | 32x Hilo (`minecraft:string`) | $420 | $153 | $153 |
| Cazador | 24x Pólvora (`minecraft:gunpowder`) | $520 | $288 | $288 |
| Cazador | 12x Perla de Ender (`minecraft:ender_pearl`) | $900 | $288 | $288 |
| Cazador | 12x Vara de Blaze (`minecraft:blaze_rod`) | $1,100 | $480 | $480 |
| Cazador | 6x Lágrima de Ghast (`minecraft:ghast_tear`) | $650 | $960 | $960 |
| Cazador | 24x Ojo de Araña (`minecraft:spider_eye`) | $380 | $2,500 (global) | $608 |
| Pescador | 32x Bacalao (`minecraft:cod`) | $260 | $2,500 (global) | $416 |
| Pescador | 32x Salmón (`minecraft:salmon`) | $300 | $2,500 (global) | $480 |
| Pescador | 24x Pez Tropical (`minecraft:tropical_fish`) | $340 | $2,500 (global) | $544 |
| Pescador | 16x Pez Globo (`minecraft:pufferfish`) | $320 | $2,500 (global) | $512 |
| Pescador | 8x Caparazón de Nautilus (`minecraft:nautilus_shell`) | $700 | $1,500 | $1,120 |
| Pescador | 32x Fragmento de Prismarina (`minecraft:prismarine_shard`) | $420 | $2,500 (global) | $672 |
| Constructor | 64x Piedra (`minecraft:stone`) | $160 | $102 | $102 |
| Constructor | 64x Adoquín (`minecraft:cobblestone`) | $140 | $51 | $51 |
| Constructor | 64x Vidrio (`minecraft:glass`) | $260 | $256 | $256 |
| Constructor | 64x Ladrillos de Piedra (`minecraft:stonebrick`) | $240 | $256 | $256 |
| Constructor | 32x Bloque de Cuarzo (`minecraft:quartz_block`) | $420 | $768 | $672 |
| Constructor | 32x Obsidiana (`minecraft:obsidian`) | $620 | $1,280 | $992 |
| Alquimista | 48x Verruga del Nether (`minecraft:nether_wart`) | $420 | $768 | $672 |
| Alquimista | 16x Crema de Magma (`minecraft:magma_cream`) | $280 | $256 | $256 |
| Alquimista | 24x Polvo de Glowstone (`minecraft:glowstone_dust`) | $260 | $2,500 (global) | $416 |
| Alquimista | 16x Ojo de Araña Fermentado (`minecraft:fermented_spider_eye`) | $340 | $2,500 (global) | $544 |
| Alquimista | 8x Lágrima de Ghast (`minecraft:ghast_tear`) | $850 | $1,280 | $1,280 |
| Alquimista | 24x Polvo de Blaze (`minecraft:blaze_powder`) | $520 | $2,500 (global) | $832 |

### Empleo activo, nivel, racha y reasignación

- **Un solo empleo activo:** `active_job` guarda el ID del oficio (`miner`, `lumberjack`, `farmer`, `hunter`, `fisherman`, `builder` o `alchemist`) o vacío si el jugador no tiene trabajo. `active_job_task` guarda el encargo vigente como JSON y `job_stats` guarda las estadísticas del jugador.
- **Elegir o cambiar empleo:** `setActiveJob(player, jobId)` escribe el oficio activo, actualiza `lastJobChangeAt = Date.now()` y reinicia `streak = 0`. Si se elige un oficio distinto (o se elige uno después de haber dejado el anterior) y `lastJobChangeAt > 0`, exige que hayan pasado `JOB_CHANGE_COOLDOWN_MS = 30 minutos`; si no, informa los minutos restantes. La primera elección desde una cuenta sin historial no tiene cooldown. Elegir el mismo oficio activo solo muestra un aviso y no reinicia nada.
- **Dejar empleo:** el botón "Dejar trabajo" llama a `setActiveJob(player, "")`; esto también fija `lastJobChangeAt` y reinicia la racha, por lo que abandonar el trabajo activa el mismo cooldown de 30 minutos para elegir otro. Borra `active_job_task`.
- **Asignación de encargo (`assignRandomTask`):** elige uniformemente entre las plantillas del oficio, excluyendo el par `itemId + amount` del encargo anterior cuando el oficio tiene más de una plantilla. Calcula nivel y racha con las estadísticas actuales, guarda `jobId`, `itemId`, `amount`, `label`, `baseReward`, `reward`, `level`, `streakBonusPct`, `createdAt` y `active: true` implícito en el JSON.
- **Nivel por oficio:** `deliveriesByJob[job.id]` cuenta las entregas completadas de ese oficio; `level = 1 + Math.floor(deliveriesForJob / 5)`. El bono de nivel es `min(0.35, (level - 1) * 0.03)`, es decir, `+3%` por nivel por encima de 1 con tope de `+35%` (se alcanza en el nivel 13, tras 60 entregas del oficio). No es un nivel de personaje ni otorga XP: solo ajusta el pago del siguiente encargo.
- **Racha de entregas:** `stats.streak` se incrementa en 1 con cada entrega completada y el bono es `min(0.25, streak * 0.02)` (`+2%` por entrega, tope `+25%` desde 13 entregas). La racha se reinicia a 0 al cambiar de empleo, dejar el empleo o cambiar el encargo; no se reinicia por cambiar de día ni por inactividad.
- **Multiplicador y topes:** `rewardMultiplier = 1 + min(0.35, (level - 1) * 0.03) + min(0.25, streak * 0.02)`. El pago propuesto es `Math.max(base, Math.round(base * rewardMultiplier))` y después se aplica `getEffectiveTaskReward`: `min(propuesto, JOB_MAX_TASK_REWARD, topeEspecífico ?? JOB_MAX_TASK_REWARD)`, con `JOB_MAX_TASK_REWARD = 2,500`.
- **Cambiar encargo (`rerollTask`):** botón "Cambiar encargo (-$500)". Exige trabajo activo, cooldown de `JOB_REROLL_COOLDOWN_MS = 15 minutos` desde `lastRerollAt`, saldo suficiente y descuenta `$500` con `addBalance(player, -500)`. Luego fija `lastRerollAt`, reinicia `streak = 0`, guarda estadísticas y asigna otro encargo. Si falla el guardado o la asignación, reembolsa `$500` y restaura estadísticas y encargo anteriores (si la restauración falla, registra error). El cobro del reroll es un débito, no una emisión.

### Entrega de pedidos, límites y economía

- **Inicio y bloqueo:** `submitTaskFromStation(player, station)` se invoca desde el botón "Entregar pedido". Usa `activeJobTransactions` (clave `player.id || player.name`) para impedir dos entregas simultáneas del mismo jugador; si el lock está ocupado, avisa y retorna.
- **Validaciones previas:** exige oficio activo y encargo existente con `task.jobId === activeJob.id`; normaliza el día UTC con `normalizeDailyJobStats` (si cambió `earningsDay`, reinicia `earningsToday = 0`); exige que hayan pasado `JOB_DELIVERY_COOLDOWN_MS = 60 segundos` desde `lastDeliveryAt`; calcula el pago efectivo y rechaza si `reward <= 0` o si `earningsToday + reward > JOB_DAILY_EARNINGS_LIMIT = 25,000`.
- **Contenedor de entrega:** si se abrió el menú desde una estación con NPC, usa el contenedor `minecraft:inventory` del bloque barril registrado en `station.delivery`; si no hay estación (menú `/s:trabajos` o NPC sin estación registrada), usa el inventario del jugador (`minecraft:inventory`). No hay comprobación de distancia, dimensión del jugador, protección, propiedad del barril ni del NPC al enviar la entrega; `JOB_STATION_USE_RADIUS = 6` está declarado pero no se usa.
- **Búsqueda del objeto:** recorre las ranuras del contenedor y toma la primera que contenga el `typeId` solicitado, sea `isPlainDeliveryItem` y tenga `amount >= task.amount`. `isPlainDeliveryItem` rechaza objetos con `nameTag`, lore no vacío o cualquier encantamiento; no revisa durabilidad, `lockMode`, `keepOnDeath`, `canDestroy` ni `canPlaceOn`. No combina cantidades de varias ranuras y no acepta objetos renombrados o encantados aunque sean del material correcto.
- **Secuencia atómica:** retira `task.amount` de la ranura elegida; guarda `previousStats` y copia el encargo anterior; incrementa `totalDeliveries`, `streak`, `earningsToday`, `deliveriesByJob[activeJob.id]`, actualiza `lastDeliveryAt` y guarda `job_stats`; asigna el siguiente encargo y lo guarda. Después llama a `reserveEmission(player, reward, "job_reward")`; si falla, restaura la cantidad original en la ranura, las estadísticas previas y el encargo previo, y avisa del límite compartido de ingresos. Si `addBalance(player, reward)` falla, revierte la emisión y restaura igualmente ranura, estadísticas y encargo. Si todo tiene éxito, registra el commit y avisa del pago y del nuevo encargo. El lock se libera en `finally`.
- **Techo diario de trabajos:** `earningsToday` se reinicia cuando cambia `Math.floor(Date.now() / 86400000)` (día UTC). Es independiente del saldo del jugador y del techo de emisión global; se comprueba antes de retirar objetos.
- **Emisión y saldo:** `reserveEmission` usa `economy_emission_budget_v1` legacy de `jobs_addon` del jugador si `emission_day` aún no existe, y luego los scoreboards `emission_day` y `emission_earned` con límite `ECONOMY_DAILY_EMISSION_LIMIT = 50,000`. `addBalance` crea el objetivo `money` si falta, valida entero seguro y saldo final entre 0 y `MAX_OPERATIONAL_BALANCE = 100,000,000`, escribe el score, confirma por relectura y emite `currency:wealth_ping`; no reserva emisión por sí mismo (la reserva la hace `submitTaskFromStation`). No existe tope horario específico, solo el cooldown de 60 segundos por entrega y los topes diarios.
- **Logs:** `[ECONOMY_TX] COMMIT` / `REJECT` para emisión y saldo; `ErrorReporter` deduplica errores de runtime.

### Habilidades pasivas en el mundo

Las pasivas se registran en una suscripción temprana a `world.beforeEvents.playerBreakBlock`; si `event.cancel` ya es verdadero (por ejemplo por `protection_addon`), no se ejecuta ninguna pasiva. Solo se aplican si el jugador tiene un oficio activo. Los oficios Cazador, Pescador, Constructor y Alquimista no tienen habilidad pasiva.

- **Minero (`miner`):** si el bloque roto pertenece a `ORE_BLOCK_IDS` (carbón, hierro, cobre, oro, redstone, lapislázuli, diamante, esmeralda, cuarzo y oro del Nether, con sus variantes `deepslate_` cuando existen) y no fue colocado por un jugador, hay un 25% de probabilidad (`Math.random() < 0.25`) de soltar 1 objeto extra en el centro del bloque: `coal` para carbón, `raw_iron` para hierro, `raw_copper` para cobre, `raw_gold` para oro o `nether_gold_ore`, `diamond`, `emerald`, `lapis_lazuli`, `redstone` o `quartz` según corresponda. `ancient_debris` no está en `ORE_BLOCK_IDS` y no activa la pasiva. El extra se genera con `dimension.spawnItem(new ItemStack(..., 1))`, sin multiplicar por Fortuna ni Toque de Seda, y muestra actionbar y sonido `random.orb`.
- **Anti-farm del Minero:** `playerPlaceBlock` registra en un `Set` en RAM (`placedMinerOres`, máximo 4096 posiciones, FIFO por inserción) las menas de `ORE_BLOCK_IDS` colocadas por jugadores; al romper una posición registrada, `consumePlacedMinerOre` la elimina y la pasiva no se activa. El registro no se persiste y se pierde en recarga o reinicio, por lo que una mena colocada antes de recargar puede volver a dar mineral extra.
- **Leñador (`lumberjack`):** exige que el bloque roto esté en `LOG_BLOCK_IDS` (troncos de roble, abeto, abedul, jungla, acacia, roble oscuro, manglar y cerezo, más `crimson_stem` y `warped_stem`) y que el objeto en la mano principal (`Mainhand`) contenga `"axe"` en su `typeId`. Tras romper el bloque base, un `system.run` recorre `dy = 1..16` hacia arriba: mientras el bloque sea un tronco de `LOG_BLOCK_IDS` y, si existe `globalThis.__protection_check_v1__`, la comprobación de permiso `"break"` para esa posición sea favorable, reemplaza cada tronco por aire y suelta 1 `ItemStack` del mismo tipo en la posición base. Se detiene en el primer bloque que no sea tronco o en la primera posición protegida. Tala como máximo 16 troncos superiores además del bloque base (17 en total), sin consumir durabilidad del hacha, sin respetar Fortuna/Toque de Seda y sin anti-farm de troncos colocados.
- **Granjero (`farmer`):** si el bloque roto es `wheat`, `carrots`, `potatoes` o `beetroot` (`CROP_TYPE_MAP`), programa 2 ticks después una comprobación: si el jugador sigue válido, `globalThis.__protection_check_v1__` permite `"place"` cuando está disponible, el bloque inferior es `minecraft:farmland` y el bloque de cultivo está en aire, coloca de nuevo el mismo cultivo. No exige ni consume semillas, no comprueba la edad del cultivo y puede replantar cultivos colocados por jugadores; muestra actionbar y `item.crop.plant`.
- **Protección en llamadas diferidas:** `protection_addon` expone `globalThis.__protection_check_v1__ = checkPermission`; Jobs lo usa para cada tronco superior y para el replante del Granjero. La rotura base depende de que `protection_addon` cancele antes el `beforeEvent` (Jobs comprueba `event.cancel` al entrar). Las entregas en barriles, la creación de estaciones y el uso del NPC no consultan protección.

### Estaciones de trabajo y NPC

- **Creación (`spawnJobStation`):** a partir de la posición del jugador redondeada al bloque (`base`), invoca un `minecraft:npc` en `base.x + 1, base.y, base.z + 1` con nameTag `§6§lOficina de Trabajo` y tags `npc_interactivo` y `job_master_npc`; después obtiene el bloque en `base.x + 2, base.y, base.z + 1` y lo convierte en `minecraft:barrel` con `setType`. Registra la estación `{ dimension, npc, delivery, createdAt }` en el JSON mundial `job_stations`.
- **Duplicados y efectos secundarios:** rechaza si ya existe una estación en la misma dimensión con las mismas coordenadas de NPC; no comprueba si el bloque de entrega ya existía, por lo que puede sobrescribir cualquier bloque en esa posición; no comprueba protección, Spawn, propiedad ni distancia a otros jugadores. No hay comando para eliminar o mover estaciones.
- **Uso:** `world.afterEvents.playerInteractWithEntity` filtra `target.typeId === "minecraft:npc"` y `target.hasTag("job_master_npc")`; `getNearestStationForNpc` busca una estación en la misma dimensión con las coordenadas del NPC redondeadas y abre `openJobsMenu(player, station)`. Si no encuentra estación, abre el menú con `station = null` (entrega desde inventario). Cualquier jugador que interactúe con el NPC puede usar el menú y el barril asociado; no hay comprobación de dueño ni de rango.
- **Persistencia de estaciones:** `loadStations`/`saveStations` leen y escriben `job_stations` en SQLite mundo sin verificación de relectura; la NPC y el barril son entidades y bloques vanilla del mundo, no se recrean automáticamente si desaparecen.

### Interfaz y persistencia

- **Menú (`openJobsMenu`):** título "Oficina de Trabajos"; muestra trabajo actual, total de entregas, racha, si se entrega desde barril o inventario, descripción del encargo (nivel, cantidad x objeto, bonus de racha y pago efectivo) y botones "Elegir / Cambiar trabajo", "Ver tarea actual", "Entregar pedido", "Cambiar encargo (-$500)", "Dejar trabajo" y "Cerrar".
- **Selección (`openJobSelectionMenu`):** lista los 7 oficios con estado activo/disponible, descripción y botón "Volver". Si el jugador pulsa el oficio activo, avisa; si cambia, aplica el cooldown de 30 minutos y asigna un encargo nuevo.
- **Formularios:** `safeOpenForm` reintenta `UserBusy` hasta 5 veces con 10 ticks de espera; captura silenciosamente `Player quit before responding` y `FormRejectError` y registra otros errores en consola.
- **Persistencia SQLite V3 (`jobs_addon`):** jugador `active_job`, `active_job_task`, `job_stats` y lectura legacy `economy_emission_budget_v1`; mundo `job_stations`. Se usan además los scoreboards `money`, `emission_day` y `emission_earned`. No se usa `setDynamicProperty`/`getDynamicProperty`.
- **Estado en memoria:** `JOBS`, `PURCHASED_TASK_REWARD_CAPS`, `activeJobTransactions`, `placedMinerOres` (máximo 4096) y el bloqueo de entregas; el estado de pasivas y locks se pierde al recargar.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Los objetos de los encargos son objetos vanilla existentes; la estación usa un NPC y un barril vanilla creados por comando.

1. **Abrir la oficina:** ejecutar `/s:trabajos` (no existe alias `/s:jobs`). El menú se abre sin estación asociada, por lo que la entrega se hace desde el inventario del jugador.
2. **Elegir oficio:** pulsar "Elegir / Cambiar trabajo", seleccionar uno de los 7 oficios y recibir un encargo aleatorio. La primera elección no tiene coste ni cooldown; cambiar de oficio o volver a elegir tras dejar el anterior requiere esperar 30 minutos.
3. **Reunir y entregar:** conseguir en una sola ranura la cantidad exacta o mayor de un objeto limpio (sin nombre, lore ni encantamientos) del encargo. En el menú, pulsar "Entregar pedido": si se abrió desde una estación, se revisa el barril; si no, el inventario. Se aplican cooldown de 60 segundos, tope diario de `$25,000` y techo de emisión de `$50,000`; se descuenta el objeto y se paga el monto calculado, y se asigna un nuevo encargo.
4. **Cambiar encargo:** pulsar "Cambiar encargo (-$500)" paga `$500`, reinicia la racha y asigna otro encargo tras 15 minutos de cooldown. "Dejar trabajo" abandona el oficio y activa el cooldown de cambio.
5. **Crear estación (administrador):** ejecutar `/s:trabajosnpc` o `/s:maquinatrabajo` mirando al frente desde una posición despejada; se crea el NPC en desplazamiento `(+1, 0, +1)` y el barril en `(+2, 0, +1)` respecto al bloque del jugador. Al interactuar con el NPC se abre el menú usando ese barril.
6. **Pasivas:** mientras el oficio activo sea Minero, Leñador o Granjero, las habilidades se aplican automáticamente al romper menas naturales, talar troncos con hacha o cosechar cultivos siempre que la protección lo permita.
7. **Scriptevent manual:** desde servidor o consola de script se puede enviar `cmd` con mensaje `trabajos` desde un jugador para abrir el menú, o `trabajosnpc`/`maquinatrabajo` para invocar una estación si el emisor cumple `isPlayerOp`.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:trabajos` | `CommandPermissionLevel.Any`; solo jugadores (`sourceEntity`) | Abre el menú de trabajos sin estación (entrega desde inventario) |
| `/s:trabajosnpc`, `/s:maquinatrabajo` | `CommandPermissionLevel.GameDirectors` (respaldo `Admin`, `Host`, `Owner` o `Any`); solo jugadores | Crean un NPC "Oficina de Trabajo" y un barril de entrega en las coordenadas relativas al jugador |
| `scriptevent cmd` con mensaje `trabajos` | Solo si `sourceEntity` es jugador | Abre el menú de trabajos para el jugador emisor |
| `scriptevent cmd` con mensaje `trabajosnpc` o `maquinatrabajo` | Solo si `sourceEntity` es jugador y `isPlayerOp` devuelve verdadero | Invoca una estación de trabajo; `isPlayerOp` acepta `PlayerPermissionLevel.Operator`, tags `op`/`OP`/`admin`/`Admin`/`staff`/`Staff`/`mod`/`Mod`/`owner`/`Owner`, cadenas de permiso con operator/admin/host/owner/director o `isOp()` |
| `playerInteractWithEntity` sobre `minecraft:npc` con tag `job_master_npc` | Cualquier jugador | Abre el menú de trabajos usando la estación asociada al NPC o sin estación si no hay registro |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Rehidratación y handshake del puente SQLite V3 |

- No existe alias `/s:jobs` ni comandos `/s:empleos`, `/s:estaciontrabajo` o de eliminación de estaciones. No hay scriptevents propios de juego adicionales; el único evento saliente verificado es `currency:wealth_ping` tras confirmar un cambio de saldo.
- Los comandos custom se registran en `system.beforeEvents.startup` con `customCommandRegistry`. La ruta `scriptevent cmd` usa una comprobación de operador distinta (basada en tags y cadenas) de la usada por los comandos custom.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.0` (UUID `9f26bb1c-b540-4701-bdb8-d0f0e8f18d81`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`. `ErrorReporter.js` deduplica errores en consola.
- **Dependencias del catálogo:** `currency`.
- **Interacciones verificadas:**
  - `currency_addon`: lectura/escritura del scoreboard `money`, uso compartido de `emission_day` y `emission_earned` con techo diario de `$50,000`, y emisión de `currency:wealth_ping`. No usa ahorros, tarjeta de débito, bóveda ni API de banco.
  - `protection_addon`: usa `globalThis.__protection_check_v1__` para validar cada tronco superior de la tala y el replante del Granjero; la rotura base depende de que `protection_addon` cancele el `beforeEvents.playerBreakBlock` antes y de la comprobación `event.cancel`. No comprueba protección para abrir el menú del NPC, usar el barril o crear estaciones.
  - `server_boosters_addon`: no hay integración en `jobs_addon`; este addon nunca lee `booster_jobs_active`, `booster_jobs_endTime` ni `booster_jobs_buyer`. El potenciador de trabajos de `server_boosters_addon` es Fiebre de Trabajo (pagos fijos al romper mena/piedra o matar mobs, con tope de `$10,000` por jugador y activación) y no modifica los pagos de encargos de Jobs.
  - `rewards_addon`, `ranks_addon`, `clans_addon`: no hay llamadas directas entre estos addons y Jobs; no se comparten claves de negocio propias salvo los scoreboards económicos comunes.
- **Persistencia:** SQLite V3 con handshake `sqlite:*`, rechazo de eventos de jugador y escritura de `active_job`, `active_job_task`, `job_stats` y `job_stations`. Las escrituras de estadísticas, encargo y estaciones no verifican relectura; el rollback de entrega/reroll se apoya en copias en memoria.
- **Mundo y vanilla:** usa `minecraft:npc`, `minecraft:barrel`, `ItemStack`, contenedores `minecraft:inventory`, `dimension.spawnItem` y `setType`; no crea entidades personalizadas ni bloques propios.

## Notas de versión

- Versión actual del manifiesto: `1.0.0`, min_engine `1.26.0`; descripción del manifiesto: "Sistema de trabajos con NPC y pagos automáticos". No existen archivos de changelog por addon.
- **Discrepancias y observaciones detectadas en código:**
  - **Alias y cuota diaria inexistentes:** las guías del repositorio anuncian `/s:jobs` como alias y una cuota diaria de "3 entregas para un bono de `$1,000`"; el código solo registra `/s:trabajos` (sin `/s:jobs`) y no tiene contador de 3 entregas ni bono de `$1,000`. En su lugar aplica cooldown de 60 segundos, tope diario de `$25,000` y techo de emisión de `$50,000`.
  - **Auto-replantado sin semillas:** las guías indican que el Granjero replanta "si lleva semillas en el inventario"; el código no comprueba ni consume semillas, no verifica la madurez del cultivo y replanta el mismo cultivo si el bloque inferior es farmland y el bloque está en aire, sujeto solo a la comprobación de protección `"place"`.
  - **Tala de 16 troncos y alcance real:** el bucle sube hasta 16 troncos **por encima** del bloque base (hasta 17 troncos incluyendo el base), requiere un objeto cuya ID contenga `"axe"`, incluye `crimson_stem`/`warped_stem`, no consume durabilidad, no respeta Fortuna/Toque de Seda y no tiene anti-farm para troncos colocados por jugadores.
  - **Doble mineral no limitado a menas valiosas:** la pasiva del Minero (25%) se aplica a todas las menas de `ORE_BLOCK_IDS`, incluidas carbón, cobre, redstone, lapislázuli, esmeralda, cuarzo y oro del Nether; no incluye `ancient_debris` y para `nether_gold_ore` entrega `raw_gold`. El registro de menas colocadas está en RAM (máximo 4096) y se pierde al recargar, por lo que menas colocadas antes de un reinicio pueden dar extra.
  - **Potenciador de trabajos no conectado:** las guías y el README describen que la meta comunitaria de misiones activa un Booster Global de Trabajos `+50%`; ni `jobs_addon` ni `server_boosters_addon` implementan ese multiplicador para empleos. `server_boosters_addon` tiene Fiebre de Trabajo con pagos fijos (`+$5` por mena, `+$1` por piedra/pizarra, `+$10` por baja, tope `$10,000`) y Jobs no lee sus claves. Además `quests_addon` escribe las claves de `booster_jobs_*` directamente en SQLite mientras `server_boosters_addon` inicializa `globalBoosters` una sola vez al arrancar.
  - **Topes de pago muy inferiores a la tabla base:** `PURCHASED_TASK_REWARD_CAPS` limita varios encargos por debajo del pago base (por ejemplo diamante base `$2,600` con tope `$960`, esmeralda `$2,500` con tope `$640`, trigo `$420` con tope `$153`); las guías no mencionan estos topes ni que el nivel/racha no sirven para superarlos.
  - **Nivel de encargo sin XP:** el "Nivel encargo" no es una progresión de personaje persistida ni otorga XP; se deriva de `deliveriesByJob[job.id]` cada vez que se asigna una tarea y solo alimenta el multiplicador de pago.
  - **Estaciones sin distancia, dueño ni eliminación:** `JOB_STATION_USE_RADIUS = 6` no se usa en ninguna comprobación; el menú abierto desde el NPC sigue usando el barril aunque el jugador se aleje, y `/s:trabajos` permite entregar desde el inventario sin estación. `spawnJobStation` sobrescribe con `minecraft:barrel` el bloque en la posición de entrega sin verificar qué había, no comprueba protecciones ni Spawn y no existe comando para retirar una estación.
  - **Permisos inconsistentes en `scriptevent cmd`:** la ruta `cmd` con `trabajosnpc`/`maquinatrabajo` usa `isPlayerOp`, que acepta tags como `op`, `admin`, `staff`, `mod` u `owner` además de `PlayerPermissionLevel.Operator`; los comandos custom usan `ADMIN_PERMISSION`. Un jugador con esos tags podría crear estaciones sin ser operador real.
  - **Sin verificación de escritura en SQLite:** `saveJobStats`, `saveTask` y `saveStations` no releen los datos guardados; si el puente no persiste una escritura sin lanzar error, el estado en RAM puede divergir del disco. El rollback de entrega y reroll solo restaura las copias en memoria.
  - **Contenedores y artículos especiales:** la entrega exige una sola ranura con cantidad suficiente y objeto sin nameTag, lore ni encantamientos; no revisa otros metadatos (durabilidad, bloqueos o componentes de aventura). No hay protección de zona para el barril ni para el NPC, por lo que cualquier jugador que interactúe con ellos puede entregar.
