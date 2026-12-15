---
slug: quests
name: Side Quests Addon
version: 1.0.1
category: RPG
status: estable
packs: [BP]
bpUuid: "b22e64f8-0b3c-4f8f-95f0-2f4f1f67b5f0"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/quests_addon"]
dependencies: ["currency", "server-boosters"]
lastUpdated: 2026-12-15
---

# Side Quests Addon

> Side Quests v1.0.0: 151 misiones secundarias acumulativas en 6 categorías con pagos únicos de hasta $30,000, control diario de emisión de $50,000 y meta comunitaria de 30 misiones que activa un potenciador de 30 min.

## Qué añade

- **Sistema de misiones secundarias permanentes:** `scripts/main.js` (1469 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias ni Resource Pack. Toda la interacción es por comandos custom, formularios `@minecraft/server-ui` y listeners de eventos del mundo.
- **151 misiones acumulativas en 6 categorías:** 59 de Minería, 53 de Combate, 19 de Agricultura, 9 de Construcción, 8 de Consumo y 3 en Otros. Se agrupan en 69 familias de objetivos con recompensas únicas que suman `$295,940` en total; la recompensa individual máxima es `$30,000` (derrotar al Dragón del End).
- **Progreso automático y paralelo:** todas las misiones están activas desde el primer momento; no se aceptan individualmente, no hay misiones diarias, semanales ni cadenas, y no existe reinicio, cooldown de misión ni límite de misiones activas por jugador. Cada acción avanza todas las misiones compatibles que aún no hayan alcanzado su objetivo.
- **Pago inmediato con cola de pendientes:** al completar una misión se intenta acreditar el dinero en el scoreboard `money`; si falla el techo diario de emisión (`$50,000`), el límite de saldo o la escritura, la recompensa queda pendiente y se puede reintentar desde el detalle de la misión sin pagar dos veces.
- **Anti-farm de bloques colocados:** las roturas de minerales y materiales de la lista de objetivos se comprueban contra un registro persistente de bloques colocados por jugadores, con depuración de coordenadas por buckets y modo fail-closed si falla la persistencia.
- **Meta comunitaria:** cada misión completada incrementa un contador global; al llegar a 30 se reinicia, escribe las claves del potenciador de trabajos de `server_boosters_addon` por 30 minutos y emite `scriptevent boosters:activate_jobs` para activarlo en caliente, con anuncio global, título y sonido para los jugadores conectados.

## Mecánicas clave

### Catálogo completo de misiones (151)

Los IDs de objetivo son IDs de Minecraft Bedrock; en la tabla se omite el prefijo `minecraft:` para abreviar. Cada fila indica las metas acumuladas y su pago único en dólares: por ejemplo `10/$120` significa 10 unidades para `$120`. Las misiones de una misma familia avanzan en paralelo desde el primer evento.

### Minería (59 misiones)

| Familia de misión | Objetivo verificado | Metas acumuladas y recompensa |
|---|---|---|
| `mine_coal_1..4` | `coal_ore`, `deepslate_coal_ore` | 16/$80; 64/$250; 256/$800; 1024/$3000 |
| `mine_iron_1..4` | `iron_ore`, `deepslate_iron_ore` | 10/$120; 32/$350; 128/$1200; 512/$6000 |
| `mine_gold_1..4` | `gold_ore`, `deepslate_gold_ore` | 8/$180; 20/$450; 64/$1500; 256/$7500 |
| `mine_nether_gold_1..3` | `nether_gold_ore` | 32/$200; 128/$700; 512/$2500 |
| `mine_redstone_1..4` | `redstone_ore`, `deepslate_redstone_ore` | 10/$100; 32/$320; 128/$1100; 512/$5000 |
| `mine_lapis_1..4` | `lapis_ore`, `deepslate_lapis_ore` | 8/$100; 25/$300; 100/$1100; 400/$4500 |
| `mine_copper_1..4` | `copper_ore`, `deepslate_copper_ore` | 16/$80; 64/$250; 256/$800; 1024/$3000 |
| `mine_diamond_1..4` | `diamond_ore`, `deepslate_diamond_ore` | 3/$400; 12/$1500; 48/$6000; 96/$12000 |
| `mine_emerald_1..4` | `emerald_ore`, `deepslate_emerald_ore` | 2/$300; 6/$900; 24/$4000; 48/$8000 |
| `mine_quartz_1..4` | `quartz_ore` | 15/$150; 60/$550; 240/$2000; 960/$7000 |
| `mine_debris_1..4` | `ancient_debris` | 1/$700; 4/$2500; 16/$10000; 32/$18000 |
| `mine_obsidian_1..2` | `obsidian` | 10/$200; 50/$900 |
| `mine_stone_1..3` | `stone`, `cobblestone`, `deepslate` | 100/$100; 500/$400; 2000/$1500 |
| `mine_basalt_1..2` | `basalt`, `polished_basalt` | 30/$100; 150/$450 |
| `mine_netherrack_1..2` | `netherrack` | 100/$80; 1000/$600 |
| `mine_amethyst_1..2` | `amethyst_cluster` | 8/$250; 32/$1100 |
| `mine_sand_1..2` | `sand`, `red_sand` | 128/$180; 512/$900 |
| `mine_gravel_1` | `gravel` | 128/$200 |
| `mine_clay_1` | `clay` | 64/$260 |
| `mine_ice_1` | `ice`, `packed_ice`, `blue_ice` | 64/$500 |

### Combate (53 misiones)

Todas usan el tipo `kill` y registran una unidad por cadáver cuyo `damageSource.damagingEntity` sea directamente un jugador; los proyectiles, explosiones o mascotas no cuentan salvo que el daño directo sea del jugador.

| Familia de misión | Objetivo verificado | Metas acumuladas y recompensa |
|---|---|---|
| `kill_zombie_1..4` | `zombie`, `husk` | 10/$120; 30/$350; 120/$1300; 400/$5000 |
| `kill_skeleton_1..4` | `skeleton`, `stray` | 10/$120; 30/$350; 120/$1300; 400/$5000 |
| `kill_creeper_1..4` | `creeper` | 5/$200; 15/$550; 60/$2200; 200/$7000 |
| `kill_spider_1..4` | `spider`, `cave_spider` | 8/$100; 30/$350; 100/$1100; 350/$4000 |
| `kill_enderman_1..4` | `enderman` | 3/$220; 10/$700; 40/$2600; 120/$7500 |
| `kill_blaze_1..4` | `blaze` | 5/$250; 15/$750; 50/$2400; 150/$7500 |
| `kill_witherskel_1..3` | `wither_skeleton` | 3/$400; 10/$1200; 40/$4500 |
| `kill_witch_1..2` | `witch` | 2/$150; 8/$600 |
| `kill_ghast_1..2` | `ghast` | 2/$300; 8/$1200 |
| `kill_piglin_1..2` | `piglin`, `hoglin`, `zoglin` | 10/$150; 40/$600 |
| `kill_piglinbrute_1..2` | `piglin_brute` | 2/$600; 6/$2000 |
| `kill_guardian_1..2` | `guardian` | 5/$300; 20/$1100 |
| `kill_raiders_1..2` | `pillager`, `vindicator`, `evoker`; la II añade `ravager` | 5/$200; 25/$1000 |
| `kill_slime_1..2` | `slime`, `magma_cube` | 15/$100; 50/$350 |
| `kill_warden_1` | `warden` | 1/$15000 |
| `kill_wither_1` | `wither` | 1/$25000 |
| `kill_dragon_1` | `ender_dragon` | 1/$30000 |
| `kill_phantom_1..2` | `phantom` | 5/$300; 20/$1400 |
| `kill_drowned_1..2` | `drowned` | 20/$700; 80/$2800 |
| `kill_pig_1` | `pig` | 30/$250 |
| `kill_cow_1` | `cow` | 30/$320 |
| `kill_sheep_1` | `sheep` | 30/$300 |
| `kill_goat_1` | `goat` | 12/$480 |
| `kill_iron_golem_1` | `iron_golem` | 3/$1500 |

### Agricultura (19 misiones)

| Familia de misión | Objetivo verificado | Metas acumuladas y recompensa |
|---|---|---|
| `harvest_wheat_1..3` | `wheat` | 30/$120; 100/$400; 400/$1800 |
| `harvest_carrot_1..3` | `carrots` | 30/$120; 100/$400; 400/$1800 |
| `harvest_potato_1..3` | `potatoes` | 30/$120; 100/$400; 400/$1800 |
| `harvest_cane_1..3` | `reeds` | 20/$150; 80/$600; 320/$2400 |
| `harvest_wart_1..3` | `nether_wart` | 15/$180; 60/$700; 240/$2800 |
| `harvest_melon_1..2` | `melon_block`, `pumpkin` | 30/$200; 120/$900 |
| `harvest_cactus_1` | `cactus` | 64/$260 |
| `harvest_bamboo_1` | `bamboo` | 128/$260 |

### Construcción (9 misiones)

| Familia de misión | Objetivo verificado | Metas acumuladas y recompensa |
|---|---|---|
| `place_obsidian_1..2` | `obsidian` | 10/$150; 50/$800 |
| `place_beacon_1` | `beacon` | 1/$5000 |
| `place_shulker_1` | Las 17 variantes de `shulker_box` (sin color y los 16 colores) | 1/$1000 |
| `place_log_1` | `oak_log`, `spruce_log`, `birch_log`, `jungle_log`, `acacia_log`, `dark_oak_log`, `mangrove_log`, `cherry_log`, `stripped_oak_log`, `stripped_spruce_log` | 64/$150 |
| `place_glass_1` | `glass`, `tinted_glass` | 128/$450 |
| `place_stonebrick_1` | `stonebrick`, `cracked_stone_bricks`, `mossy_stone_bricks`, `chiseled_stone_bricks` | 128/$420 |
| `place_deepslate_1` | `cobbled_deepslate`, `polished_deepslate`, `deepslate_tiles`, `deepslate_bricks` | 128/$520 |
| `place_lantern_1` | `lantern`, `soul_lantern` | 32/$350 |

### Consumo (8 misiones)

| Familia de misión | Objetivo verificado | Metas acumuladas y recompensa |
|---|---|---|
| `use_enderpearl_1` | `ender_pearl` | 10/$400 |
| `eat_goldenapple_1..2` | `golden_apple`, `enchanted_golden_apple` | 5/$300; 20/$1200 |
| `eat_cake_1` | `cake` | 5/$200 |
| `consume_honey_1` | `honey_bottle` | 16/$350 |
| `consume_milk_1` | `milk_bucket` | 8/$240 |
| `consume_kelp_1` | `dried_kelp` | 32/$180 |
| `consume_beef_1` | `cooked_beef` | 32/$260 |

### Otros (3 misiones)

| Familia de misión | Objetivo verificado | Metas acumuladas y recompensa |
|---|---|---|
| `break_log_1..2` | `oak_log`, `spruce_log`, `birch_log`, `jungle_log`, `acacia_log`, `dark_oak_log`, `mangrove_log`, `cherry_log` | 128/$220; 512/$1200 |
| `break_leaves_1` | `oak_leaves`, `spruce_leaves`, `birch_leaves`, `jungle_leaves`, `acacia_leaves`, `dark_oak_leaves`, `mangrove_leaves`, `cherry_leaves`, `azalea_leaves`, `flowering_azalea_leaves` | 128/$180 |

### Seguimiento automático y anti-farm

- **Tipos de objetivo:** `break` (rotura de bloque, 81 misiones), `kill` (muerte de entidad, 53), `place` (colocación de bloque, 9) y `consume` (uso completado de objeto, 8). No existen tipos de misión de captura, crafteo, pesca, viaje ni tiempo jugado.
- **Eventos utilizados:** `playerBreakBlock` para `break`, `playerPlaceBlock` para `place`, `itemCompleteUse` para `consume` y `entityDie` para `kill`. Todos son eventos `afterEvents`; el addon no cancela acciones del juego.
- **Progreso por jugador:** `quests_progress` guarda un mapa JSON `{ idMision: cantidad }` con el valor limitado a `required`; `quests_rewards_paid_v1` guarda un arreglo JSON con los IDs ya pagados. Ambos se leen y escriben en SQLite `quests_addon` por jugador, con verificación de relectura en el guardado del progreso. `questProgressCache` acelera lecturas por `player.id` y se limpia en `playerLeave`.
- **Anti-farm de roturas:** al colocar un bloque cuyo tipo esté en `NON_PLAYER_PLACED_BREAK_TARGETS`, se registra su posición en un bucket persistente por dimensión, chunk X, sección Y de 8 bloques y chunk Z. La lista incluye menas de carbón, hierro, oro, oro del Nether, redstone, lapislázuli, cobre, diamante, esmeralda, cuarzo y escombros ancestrales, además de obsidiana, racimos de amatista, piedra/adoquín/pizarra, basalto/basalto pulido, netherrack, arena/arena roja, grava, arcilla, hielo/hielo compacto/hielo azul y los 8 troncos naturales. Cada bucket admite hasta 2048 posiciones; si se llena o falla la lectura/escritura se marca `overflow` y las roturas de ese bucket dejan de dar progreso. La caché en memoria tiene límite de 256 buckets.
- **Pistones y fallo global:** `pistonActivate` marca como colocadas las posiciones de bloques objetivo movidas por pistón. Si falla la carga/guardado de un bucket o la suscripción de `playerPlaceBlock`, se registra `[ECONOMY_CRITICAL] quest_block_tracking_disabled` y todas las roturas de tipos objetivo se ignoran para evitar farmeo.
- **Cobertura parcial del anti-farm:** la lista de bloques rastreados no incluye hojas, trigo, zanahorias, patatas, verruga del Nether, sandía, calabaza, cactus ni bambú; colocar y romper esos bloques sí puede avanzar las misiones de `harvest_` o `break_leaves_`. Las misiones `place_` solo tienen un anti-repetición en memoria de 120 segundos por jugador, dimensión y coordenada exacta, con un máximo de 2048 claves; no validan protección ni si el bloque es natural.
- **Combate:** solo cuenta si `damageSource.damagingEntity` existe y es un jugador; no se resuelve el propietario de proyectiles ni mascotas. El `entityDie` de una misma muerte puede avanzar varias familias si el tipo de entidad coincide con varios objetivos.
- **Consumo:** `itemCompleteUse` entrega `event.source` e `itemStack.typeId`; no existe un listener específico para tarta, por lo que la misión `eat_cake_1` depende de que ese evento se dispare al consumir porciones de tarta.

### Recompensas, pago y techo de emisión

- **Reclamo único:** `claimQuestReward` comprueba que el ID no esté en `quests_rewards_paid_v1`, añade el ID y persiste el arreglo antes de pagar. Si `addMoney` falla, elimina el ID y vuelve a guardar, dejando la recompensa pendiente para reintentar desde el detalle. Si el servidor cae entre la marca de pagado y el crédito, la recompensa se pierde y requeriría recuperación administrativa; el código lo documenta como decisión para no duplicar pagos.
- **Acreditación (`addMoney`):** crea el objetivo `money` si no existe, resuelve la identidad de scoreboard del jugador, rechaza si el saldo siguiente supera `$100,000,000`, reserva emisión diaria, escribe el nuevo saldo, verifica por relectura y emite `currency:wealth_ping`. Si la escritura lanza error o la relectura no coincide, revierte la reserva de emisión.
- **Techo diario de emisión:** `ECONOMY_DAILY_EMISSION_LIMIT = 50000` por jugador y día UTC, almacenado en los scoreboards `emission_day` y `emission_earned`. Si `emission_day` no existe todavía, intenta migrar `economy_emission_budget_v1` desde SQLite del jugador en `quests_addon` validando día y rango `0..50000`. El contador es compartido con otros addons que usan los mismos scoreboards.
- **Pendientes:** si el techo diario o un fallo temporal impide pagar al completar, el mensaje indica que la recompensa quedó pendiente; el botón "Cobrar recompensa pendiente" del detalle vuelve a ejecutar `claimQuestReward` con revalidación de progreso y estado de pago.
- **Logs:** `[ECONOMY_TX] COMMIT` y `[ECONOMY_TX] REJECT` con motivo/delta; errores de UI o runtime mediante `ErrorReporter`.

### Meta comunitaria

- **Contador global:** `community_quest_count` (mundo, SQLite `quests_addon`) se incrementa en 1 por cada misión recién completada, antes de reclamar el pago. Al alcanzar `COMMUNITY_QUEST_TARGET = 30`, se guarda en 0 y se activa el potenciador de trabajos durante 30 minutos: `booster_jobs_active = 1`, `booster_jobs_endTime = Date.now() + 1800000` y `booster_jobs_buyer = "Comunidad"`, escribiendo directamente en el namespace SQLite `server_boosters_addon` y emitiendo `scriptevent boosters:activate_jobs` con JSON `{ endTime, buyer: "Comunidad", durationMs: 1800000 }` para que `server_boosters_addon` actualice `globalBoosters.jobs` en la sesión en curso sin recargar.
- **Anuncio:** al activarse se envía un mensaje global en el chat, se muestran título y subtítulo a todos los jugadores conectados y se reproduce `random.levelup`.
- **Alcance:** el contador no se muestra en el menú de misiones y no existe comando administrativo para consultarlo o reiniciarlo. No hay bloqueo de concurrencia explícito para el incremento; las llamadas se ejecutan en el mismo hilo de script.

### Interfaz y persistencia

- **Menú principal (`/s:misiones`):** muestra progreso general (`completadas / 151`), resumen por categoría, botón de guía y un botón por categoría con misiones. `openQuestsCategoryMenu` lista todas las misiones de la categoría en un único `ActionFormData` (sin paginación) y cada una abre `openQuestDetail`.
- **Detalle:** muestra descripción, estado (`COMPLETADA` o `EN PROGRESO`), barra visual de 10 caracteres, porcentaje, cantidades actuales/requeridas, recompensa y estado del pago (`Entregada`, `Pendiente de cobro` o `Aún no disponible`). Si hay pago pendiente añade el botón de cobro.
- **SQLite V3:** claves de mundo `community_quest_count` y `quests_placed_block_v1_<dim>_<chunkX>_<seccionY>_<chunkZ>`; claves de jugador `quests_progress`, `quests_rewards_paid_v1` y la legacy `economy_emission_budget_v1` (solo lectura/migración). No usa `dynamicProperties`.
- **Formularios:** `safeOpenForm` reintenta `UserBusy` hasta 5 veces con 10 ticks de espera; no todas las pantallas usan `system.run` al abrir el menú (el comando sí lo hace con 5 ticks de retraso).

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Su uso es exclusivamente por comandos y menús:

1. **Abrir misiones:** ejecutar `/s:misiones`, `/s:mision` o `/s:quests`; se muestra el progreso general y el listado de categorías con misiones.
2. **Consultar una misión:** elegir una categoría y luego una misión; el detalle muestra el objetivo exacto, progreso actual y recompensa. El jugador no necesita aceptar ni activar nada.
3. **Progresar:** realizar la acción en el mundo (picar, colocar, consumir o matar según la misión). El progreso se guarda automáticamente y avanza todas las misiones compatibles.
4. **Cobrar:** al alcanzar el objetivo, el dinero se intenta acreditar al instante. Si queda pendiente por el techo diario o un fallo, abrir el detalle y pulsar "Cobrar recompensa pendiente".
5. **Meta comunitaria:** cada misión completada por cualquier jugador suma al contador global; al llegar a 30 se anuncia la activación del potenciador de trabajos de 30 minutos.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:misiones`, `/s:mision`, `/s:quests` | `CommandPermissionLevel.Any`; solo jugadores (`sourceEntity`) | Abren el menú de misiones tras 5 ticks |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Rehidratación y handshake del puente SQLite V3 |
| Eventos `playerBreakBlock`, `playerPlaceBlock`, `pistonActivate`, `itemCompleteUse`, `entityDie` | Automáticos del mundo | Registran progreso de misiones y anti-farm |
| `playerLeave` | Automático | Elimina la caché de progreso del jugador que sale |

- No hay comandos administrativos, comandos de chat alternativos, scriptevents de apertura ni eventos salientes de apertura de menú. Los `scriptevent` emitidos por el addon son `currency:wealth_ping` al confirmar un pago y `boosters:activate_jobs` al completar la meta comunitaria de 30 misiones.
- Los comandos se registran en `system.beforeEvents.startup` mediante `customCommandRegistry`.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.1` (UUID `b22e64f8-0b3c-4f8f-95f0-2f4f1f67b5f0`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`. `ErrorReporter.js` deduplica errores en consola.
- **Dependencias del catálogo:** `currency` y `server-boosters`.
- **Interacciones verificadas:**
  - `currency_addon`: lectura/escritura directa de `money`, creación del objetivo si falta, uso compartido de `emission_day` y `emission_earned` para el techo diario de `$50,000` y emisión de `currency:wealth_ping`.
  - `server_boosters_addon`: escritura directa de `booster_jobs_active`, `booster_jobs_endTime` y `booster_jobs_buyer` en el namespace SQLite `server_boosters_addon`, más emisión de `scriptevent boosters:activate_jobs` con `{ endTime, buyer, durationMs }`. `server_boosters_addon` actualiza en caliente `globalBoosters.jobs` con ese evento y con la relectura periódica de `booster_jobs_*`; su potenciador real de trabajos es "Fiebre de Trabajo" con pagos fijos (`+$5` por mena, `+$1` por piedra/pizarra, `+$10` por baja, tope `$10,000` por jugador y activación) y `jobs_addon` no lee esas claves.
- **Persistencia:** SQLite V3 con handshake `sqlite:*`; las escrituras de buckets y progreso se verifican por relectura cuando la API lo permite. El estado de la caché de buckets vive en RAM y se pierde al recargar, pero los buckets se conservan en SQLite.
- **Mundo y protecciones:** no consulta `protection_addon`, clanes, zonas, anticheat ni modo de juego; las roturas colocadas por jugadores se detectan mediante los buckets propios. El modo de juego Creativo también puede generar eventos y progreso si el mundo los emite.

## Notas de versión

- Versión actual del manifiesto: `1.0.1`, min_engine `1.26.0`; descripción del manifiesto: "Sistema de Misiones Secundarias con recompensas monetarias". No existen archivos de changelog por addon.
- **Hotfix v1.20.1 (2026-12-15):** la meta comunitaria emite `boosters:activate_jobs` tras escribir `booster_jobs_*`, permitiendo que `server_boosters_addon` active Fiebre de Trabajo en caliente sin reiniciar.
- **Discrepancias y observaciones detectadas en código:**
  - **No hay misiones diarias ni semanales:** las guías del repositorio describen "retos diarios" y tareas de talar/pescar; el código contiene 151 misiones acumulativas permanentes con pago único, sin reinicio diario/semanal, sin cadenas y sin misiones de pesca. Las dos misiones de tala (`break_log_1..2`) y la de hojas están en la categoría Otros.
  - **Meta comunitaria sobredimensionada en docs:** las guías indican que la meta de 30 misiones activa un "Booster Global de Trabajos +50%"; el código escribe las claves de `server_boosters_addon` y emite `boosters:activate_jobs`, que activa Fiebre de Trabajo con pagos fijos y tope de `$10,000`, no un multiplicador del 50% ni una integración consumida por `jobs_addon`.
  - **Menú sin contador comunitario:** el menú muestra solo progreso personal por categorías; `community_quest_count` no se lee ni se muestra en ninguna pantalla.
  - **Anti-farm incompleto:** los cultivos, hojas, cactus, bambú, sandía y calabaza no están en `NON_PLAYER_PLACED_BREAK_TARGETS`; las misiones `place_` solo usan un cooldown de 120 segundos por coordenada exacta y no verifican protección ni propiedad del bloque.
  - **Cobertura de combate y consumo:** `kill` solo cuenta muertes cuyo `damagingEntity` directo sea un jugador; proyectiles, explosiones, mascotas y daño ambiental no progresan. `eat_cake_1` depende de `itemCompleteUse` aunque la tarta es un bloque; si ese evento no se dispara al comer porciones, la misión no progresa.
  - **Pago y caída:** la marca de recompensa pagada se guarda antes del crédito; una caída entre ambos pasos pierde la recompensa sin dejarla pendiente. El total de recompensas (`$295,940`) supera ampliamente el techo diario de `$50,000`, por lo que las misiones completadas en un mismo día quedan pendientes hasta días posteriores.
  - **UI sin paginación:** las categorías Minería (59 misiones) y Combate (53) generan un botón por misión en un solo `ActionFormData`, lo que puede acercarse a los límites prácticos de formularios de Bedrock y dificultar la navegación.
  - **Dependencia de eventos:** el addon no comprueba `protection_addon`; si otro addon cancela o no emite los eventos posteriores, las misiones correspondientes no progresan. La disponibilidad de `itemCompleteUse` y `pistonActivate` se detecta al arrancar y, si faltan, se registran advertencias y se pierde esa vía de progreso.
