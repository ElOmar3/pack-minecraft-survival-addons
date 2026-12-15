---
slug: protection
name: Zone Protection Addon
version: 1.1.1
category: Seguridad
status: estable
packs: [BP]
bpUuid: "e21a4504-27f2-4be4-970a-a441725b303d"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/protection_addon"]
dependencies: ["clans", "currency"]
lastUpdated: 2026-12-15
---

# Zone Protection Addon

> Zone Protection v1.1.1: claims privados ($2,000+$4/bloque), safezones admin, zonas comunitarias con granjas pagadas y TNT, coliseos PvP con duelos $3,000/$4,800 y snapshots, banderas, GUI y SQLite V3.

## Qué añade

- **Protección territorial completa en un Behavior Pack:** un script principal `scripts/main.js` (5341 líneas, puente SQLite V3 incluido) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades ni Resource Pack propios.
- **Cuatro tipos de zona:** claims privados de jugadores, safezones administrativas, zonas comunitarias con granjas de acceso pagado, cofres de suministro y subáreas TNT, y coliseos PvP con duelos formales, snapshot estructural y premio económico.
- **Gestión por comandos y formularios:** selección de esquinas, trust/untrust, banderas de PvP/explosiones/puertas, GUI de terrenos, GUI comunitaria, tutorial, marcadores de límites con bloque de redstone y vista previa de bordes con partículas.
- **Protección de bloques, contenedores, entidades, PvP, explosiones, pistones, líquidos, fuego, rayos, Withers, mobs y efectos dañinos**, con excepciones controladas para coliseos, automatización TNT y zonas comunitarias.
- **Persistencia SQLite V3 con guard anti-wipe:** las zonas se guardan en `protecciones_db` con `immediate: true` y no se permite sobrescribir con una lista vacía mientras el puente no esté hidratado; también persiste marcadores, coliseo activo, economía de coliseos, sesiones de granjas pagadas y bans por abandono.
- **Integración económica y de clanes:** cobra claims con el scoreboard `money`, usa `bank_vault`/`currency_addon` para granjas pagadas, emite `currency:wealth_ping` y `currency:vault_tx`, sincroniza coliseos con `clans:sync_coliseums` y dispara `clans:bounty_death`.

## Mecánicas clave

### Tipos de zona, geometría y solapamientos

- **Estructura de una zona:** `{ id, name, owner, isAdmin, isCommunity, zoneType, dimension, min, max, createdAt, pricePaid, pricingVersion, trusted[], flags, automationAreas, supplyChests, paidFarmAreas, spawn1, spawn2, disabled, disabledReason, disabledByZoneId, disabledAt }`; los registros históricos solapados pueden quedar deshabilitados sin borrarse.
- **Claim privado (`zoneType: "claim"`):** lo crea un jugador con `/s:pos1`, `/s:pos2` y `/s:proteger <nombre>`; ocupa todo el rango vertical del mundo (`-64..320`), se define por X/Z seleccionados, no se permite en `minecraft:the_end` para jugadores privados y tiene precio y límite de tamaño.
- **Safezone administrativa (`zoneType: "safezone"`):** la crea un operador con `/s:adminpos1`, `/s:adminpos2` y `/s:adminproteger <nombre>`; `owner` es `Administración`, `isAdmin: true`, sin costo y de altura completa (`-64..320`).
- **Zona comunitaria (`zoneType: "community"`):** se crea con selección administrativa y `/s:admincomunidad` (nombre automático `Comunitaria_<4 dígitos>`), o alternando el estado comunitario desde la GUI administrativa; `owner` es `Administración`, sin costo, altura completa y permite interacciones a visitantes. Las zonas creadas por `/s:admincomunidad` tienen `isAdmin: true` e `isCommunity: true`; un claim privado convertido a comunitario con el toggle de la GUI conserva `isAdmin: false`.
- **Coliseo (`zoneType: "coliseum"`):** lo crea un operador con `/s:admincoliseo <nombre>`; usa X/Z de la selección y un rango vertical de `centerY - 50` a `centerY + 50` acotado a `-64..320`; `isAdmin: true`, `owner: "Administración"`, sin costo; al crearlo (o al fijar spawns con `/s:adminc1`/`/s:adminc2`) se marca como coliseo activo en SQLite.
- **Detección de interior (`isInside`):** claims, safezones y zonas comunitarias cubren toda la altura (se evalúan solo X/Z en el mismo dimensión); los coliseos son volumétricos y sí comprueban Y. `disabled === true` desactiva la zona a todos los efectos. Las dimensiones se comparan normalizando el prefijo `minecraft:`.
- **Solapamientos:** toda creación comprueba `checkOverlap` contra zonas activas y rechaza la selección si se cruza con una zona existente (horizontal para zonas de altura completa; 3D cuando participa un coliseo). Tras la hidratación SQLite se ejecuta una reconciliación idempotente (`reconcileOverlappingZones`): conserva primero las zonas `isAdmin` y luego las de `createdAt`/`id` menor y deshabilita las posteriores con `disabled: true`, `disabledReason: "overlap"`, `disabledByZoneId` y `disabledAt`, sin borrar registros ni reembolsar.
- **Complementos de acceso:** `trusted[]` guarda nombres canónicos (el nombre real del jugador online si coincide, o el texto introducido sin formato); las comparaciones se hacen normalizadas sin formato, con espacios colapsados y en minúsculas. Dueño, confiados y operadores tienen acceso (`hasZoneAccess`). La lista de extras para claims privados se calcula tomando el máximo entre propiedades SQLite de jugador (`extra_zones`, `extra_zones_v1`, `extra_protections`, `extra_claims`, `purchased_extra_zones`), scoreboard `extra_zones_shared`, registro SQLite `extra_zones_registry_v1` y tags con patrones de terrenos/claims/zones/protecciones extra; se acota a `0..100` extras.

### Economía, cobro y creación de claims

- **Precio de claim privado:** `$2,000 + $4 × ancho × largo` en bloques horizontales; máximo `100 × 100`; sin costo para zonas admin/comunitarias/coliseo. Ejemplos de la guía del código: `10x10` = `$2,400`, `20x20` = `$3,600`, `50x50` = `$12,000`, `100x100` = `$42,000`.
- **Límite de claims:** por defecto 1 claim privado por jugador más los extras detectados, con tope de 100 extras (máximo 101 claims). El conteo solo mira zonas privadas activas o existentes del dueño (`isPrivateClaimZone`: no admin, no comunidad, no coliseo, no deshabilitada) cuyo `owner` coincida con el nombre del jugador en minúsculas.
- **Saldo (`getBalance` / `addBalance`):** usa el objetivo `money` del scoreboard; `addBalance` valida enteros seguros, impide saldos negativos, limita altas a `MAX_OPERATIONAL_BALANCE = 100,000,000` salvo `allowOverOperationalLimit: true` en reembolsos, verifica el valor escrito con relectura y emite `currency:wealth_ping` con el nombre del jugador cuando la escritura tuvo éxito.
- **Atomicidad del claim:** se valida saldo y disponibilidad de datos antes de cobrar; se descuenta el precio antes de guardar la zona y, si `saveZones(db)` falla, se reembolsa el importe con `allowOverOperationalLimit: true` y se registra `[ECONOMY_CRITICAL]` si el reembolso tampoco se confirma. También se rechaza la creación si la base de zonas no está disponible.
- **Persistencia de zonas (`saveZones`):** serializa el arreglo a JSON string y lo guarda en `protection_addon/world/protecciones_db` con `{ immediate: true, intentional }`; verifica la escritura por relectura. `loadZones()` mantiene caché por identidad estricta del valor crudo, acepta arreglo ya hidratado o string JSON y bloquea escrituras mientras `zonesDataAvailable` sea falso y el puente no esté hidratado.
- **Reconciliación al hidratar:** `reloadZonesAfterHydration()` limpia cachés de zonas y marcadores; `runReconcileOverlappingWhenReady()` reintenta hasta 60 veces cada 10 ticks si el puente aún no está hidratado y luego aplica la cuarentena de solapamientos.

### Permisos y operadores

- **`isPlayerOp(player)`:** devuelve verdadero si `player.playerPermissionLevel === PlayerPermissionLevel.Operator`, si `player.isOp === true` o `player.isOp()` devuelve verdadero, o si el jugador tiene los tags `op` o `admin`. No hay gamertags hardcodeados.
- Los comandos administrativos se registran con `ADMIN_PERMISSION = CommandPermissionLevel.GameDirectors ?? CommandPermissionLevel.Admin ?? CommandPermissionLevel.Host ?? CommandPermissionLevel.Owner ?? CommandPermissionLevel.Any` y además validan `isPlayerOp` en el callback.
- **`checkPermission(player, pos, dimId, actionType)`:** si es OP devuelve `true`; si no hay zonas devuelve `true`; si alguna zona es coliseo, solo devuelve `true` al jugador con una partida de duelo activa y `false` al resto; luego recorre las zonas: en comunidad y `actionType === "interact"` continúa (permite interacción a visitantes); si la zona es `isAdmin` devuelve `false`; si el jugador tiene acceso (dueño, confiado u OP) continúa; en cualquier otro caso devuelve `false`.
- **Hooks globales:** expone `globalThis.__protection_check_v1__ = checkPermission` para que otros addons revaliden permiso en callbacks diferidos, y `globalThis.isLocationProtectedFromPlayer(player, loc, dimId)`, que devuelve `true` para coliseos o claims privados sin acceso (y `false` para OP).

### Protección de bloques, contenedores y entidades

- **Bloques de interacción protegidos (`isProtectedBlockInteraction`):** coincidencia por fragmento de `typeId` en contenedores (`chest`, `shulker`, `hopper`, `dispenser`, `dropper`, `furnace`, `barrel`, `anvil`, `blast_furnace`, `smoker`, `campfire`, `soul_campfire`), mecanismos (`door`, `gate`, `button`, `lever`, `trapdoor`, `fence_gate`), funcionales (19 fragmentos como `lectern`, `smithing_table`, `cartography_table`, `grindstone`, `loom`, `stonecutter`, `crafter`, `enchanting_table`, `beacon`, `brewing_stand`, `crafting_table`, `ender_chest`, `jukebox`, `noteblock`, `note_block`, `respawn_anchor`, `bed`, `chiseled_bookshelf`, `bookshelf`) y cualquier bloque cuyo ID contenga `sign`, `frame` o `painting`.
- **Entidades protegidas (`PROTECTED_ENTITY_TYPES` + subcadenas):** 25 tipos explícitos, entre ellos `armor_stand`, `chest_boat`, `chest_minecart`, `hopper_minecart`, `boat`, `minecart`, `item_frame`, `glow_item_frame`, `villager`, `wandering_trader`, `horse`, `donkey`, `mule`, `llama`, `trader_llama`, `camel`, `wolf`, `cat`, `parrot`, `allay`, `bee`, `sniffer`, `goat`, `fox` y `axolotl`; también coinciden por subcadena `minecart`, `boat`, `item_frame`, `armor_stand` o `painting`.
- **Avisos:** `maybeWarnProtection` limita los mensajes al jugador a uno cada 1500 ms (`PROTECTION_WARNING_COOLDOWN_MS`), con cola por `player.id`.

**Ruptura de bloques (`beforeEvents.playerBreakBlock`)**

- Antes de `checkPermission` se cancelan con aviso: romper el botón de granja pagada, el cofre de suministro comunitario, dispensadores/soltadores de automatización, un embudo adyacente a un cofre de suministro, contenedores durante un duelo de coliseo activo y hojas de árboles en zonas exclusivamente comunitarias.
- **Excepciones comunitarias:** `canBreakCommunityHarvestWood` permite romper bloques de cosecha (`_log`, `_wood`, `_stem`, `_hyphae`, `mangrove_roots`, `muddy_mangrove_roots`, `_nylium`, `mushroom_stem`, `_mushroom_block`, excepto `_leaves`) en zonas comunitarias exclusivas (todas las zonas del punto son comunitarias); si el bloque está dentro de un área de granja pagada, exige una sesión activa con `areaId` coincidente y `expiresAt` futuro. Las hojas siguen bloqueadas.
- `canPlaceShulkerInCommunityZone` también se evalúa en la ruptura: si el bloque roto es una shulker box y todas las zonas del punto son comunitarias, permite romperlo antes de `checkPermission`.
- En el resto de casos, si `checkPermission(player, loc, dimension, "break")` es falso se cancela el evento y se avisa "Este terreno está protegido.".

**Colocación de bloques (`beforeEvents.playerPlaceBlock`, con respaldo `afterEvents.playerPlaceBlock`)**

- Durante un duelo de coliseo activo: si el bloque colocado es contenedor (`isColiseumContainerBlock`) se cancela; para los demás bloques el participante puede colocar sin pasar por `checkPermission`. Los no participantes quedan bloqueados por la rama normal.
- En zonas comunitarias/admin se bloquean bloques de agua/lava (`water`, `flowing_water`, `lava`, `flowing_lava`) y bloques de fuego (`fire`, `soul_fire`) en safezones/comunitarias; los embudos adyacentes a un cofre de suministro se cancelan.
- Se permiten plantar árboles (`_sapling`, `mangrove_propagule`, `azalea`, `flowering_azalea`) y colocar shulker boxes en zonas exclusivamente comunitarias antes de `checkPermission`.
- Si el ítem colocado es el marcador de límites (bloque de redstone renombrado `limites`), se programa la activación del marcador tras colocarse. Si `checkPermission(..., "place")` falla se cancela y se avisa. El respaldo afterEvents revierte a aire los bloques restringidos, contenedores de coliseo, embudos de suministro y colocaciones no autorizadas.

**Interacciones con bloques y entidades (`beforeEvents.playerInteractWithBlock`, `playerInteractWithEntity`, `playerHitEntity`/`entityHitEntity`)**

- Los carteles en zonas admin/comunitarias no pueden modificarse por no-OP; los botones públicos de zona administrativa (`isPublicAdminButton`: botón en un punto con al menos una zona admin y donde todas las zonas del punto sean admin/comunitarias) sí se permiten.
- Los cofres de suministro, dispensadores/soltadores de automatización y embudos adyacentes a suministros están bloqueados para jugadores; durante un duelo de coliseo activo se bloquean contenedores y también el uso de ítems que sean contenedores desde el bloque.
- **Puertas con bandera:** si el bloque es puerta/trampilla/puerta de valla y alguna zona del punto tiene `flags.visitor_doors === true`, se permite abrir a visitantes; si no, se aplica `checkPermission(..., "interact")`.
- Las interacciones con entidades protegidas exigen `checkPermission(..., "interact")`; dañarlas o manipularlas exige `checkPermission(..., "attack")`. Usar encendedor sobre una entidad se bloquea si el punto está en zona de fuego protegida o si falta permiso.
- Los mensajes de bloqueo son distintos según el caso (cartel, suministro, coliseo, interacción protegida, entidad protegida).

**Cubetas, encendedores, perlas de ender y fuego**

- **Agua y lava:** las cubetas de agua/lava y los bloques `water`/`flowing_water`/`lava`/`flowing_lava` se prohíben en cualquier zona que devuelva `isRestrictedLiquidZoneAt` (zonas con `isAdmin: true`, `isCommunity: true` o `zoneType: "community"`, lo que incluye safezones, comunitarias y coliseos). En la suscripción de interacción con bloque (`playerInteractWithBlock`), la comprobación de agua/lava se hace antes de permitir el bypass de duelo activo.
- **Otras cubetas y cubetas de peces/polvo de nieve:** la lista `isLiquidBucket` incluye `water_bucket`, `lava_bucket`, `powder_snow_bucket`, `cod_bucket`, `salmon_bucket`, `tropical_fish_bucket`, `pufferfish_bucket`, `axolotl_bucket` y `tadpole_bucket`; al interactuar con un bloque, fuera del agua/lava restringida, el uso requiere `checkPermission(..., "use")` en origen y destino (o devuelve `true` dentro de un duelo activo). La suscripción `itemUse` también valida perlas de ender y cubetas en la ubicación del jugador, con retorno temprano si hay un duelo activo.
- **Encendedores (`flint_and_steel`, `fire_charge`):** bloqueados en safezones/comunitarias (`isFireProtectedZoneAt`, que excluye coliseos) y sujetos a `checkPermission(..., "use")` en origen/destino; en duelo activo se permite. Un respaldo `afterEvents.playerInteractWithBlock` apaga el fuego colocado si la zona o el permiso lo bloquean.
- **Barrido de fuego:** cada 10 ticks (`FIRE_GUARD_INTERVAL_TICKS`), para jugadores en zonas safezone/comunitaria, apaga `fire`/`soul_fire` en un volumen acotado por zona y radio de 12 bloques en X/Z y 10 en Y alrededor de cada jugador; usa `fillBlocks` si el volumen es de hasta 32768 bloques y respaldo por iteración si es de hasta 1024.
- **Perlas de ender:** `beforeEvents.itemUse` exige `checkPermission(..., "use")` en la ubicación del jugador (salvo duelo activo) y guarda el origen del lanzamiento; al impactar (`projectileHitBlock`/`projectileHitEntity`) si el punto de impacto no tiene permiso elimina la perla; si el jugador termina en una zona sin permiso y el origen es de la misma dimensión y tiene 600 ticks o menos, lo devuelve al origen y avisa.
- **Bolas de fuego (`small_fireball`/`fireball`):** al impactar en zona no coliseo se elimina el proyectil y se apaga fuego en un cubo de radio 2; al aparecer como entidad en zona no coliseo se eliminan de inmediato.

### Daño, PvP, entidades y efectos

- **Duelo de coliseo:** `beforeEvents.entityDamage || beforeEvents.entityHurt` cancela el daño si atacante/víctima tienen warmup de duelo activo; en contexto de coliseo solo permite daño entre la pareja autorizada (`isAuthorizedColiseumDuelPair`) dentro de la zona y con la partida activa y no terminando. El resto de PvP dentro del coliseo queda bloqueado con aviso.
- **Bandera PvP de claims privados:** si víctima y atacante son jugadores, no hay zona admin de por medio, no es coliseo ni hay partida activa, y alguna zona privada alrededor de víctima o atacante tiene `flags.pvp === false`, cancela el daño y avisa "El PvP está desactivado en este terreno.". El valor por defecto de `pvp` es `true`.
- **Safezones administrativas:** `inAdminZone` se calcula con zonas `isAdmin` que no sean coliseo, no sean comunidad y no tengan `zoneType: "community"`; si víctima o atacante está en safezone, cancela todo daño a jugadores o entidades `minecraft:*` (incluye daño indirecto, caída, fuego, etc.) y avisa del PvP solo si ambos son jugadores.
- **Protección de muerte:** fuera de safezone, si un jugador va a recibir daño letal (`damage >= health.currentValue`) y tiene partida de coliseo activa o los tags `bounty_target`/`bounty_hunter`, se cancela el daño letal, se restaura la salud a `defaultValue` (o 20), se aplica `resistance` 255 durante 100 ticks, se finaliza el duelo si aplica y, en caso de bounty, se ejecuta `scriptevent clans:bounty_death <nombre>` desde el Overworld para que el addon de clanes gestione la muerte. `bounty_coliseum_session` se lee de SQLite para diagnósticos.
- **Mobs y entidades al aparecer (`afterEvents.entitySpawn`):** los rayos (`lightning_bolt`) se eliminan de inmediato en cualquier zona activa no coliseo (log `[PROTECTED_LIGHTNING_GUARD]`), igual que bolas de fuego; los Withers se eliminan en cualquier zona protegida (y se barren cada 20 ticks en Overworld, Nether y End, log `[WITHER_GUARD]`); la lista `BLOCKED_MOBS` (hostiles, pasivos/aliados, `minecraft:item` y `minecraft:xp_orb`) solo se elimina en safezones administrativas (`isAdmin` y ni coliseo ni comunidad/zoneType community). Los ítems y orbes en zonas comunitarias no se eliminan por esta regla.
- **Efectos dañinos (`afterEvents.effectAdd`):** para jugadores dentro de una zona `isAdmin` que no sea coliseo (safezones y comunitarias creadas con `isAdmin: true`), elimina `poison`, `instant_damage`, `slowness`, `weakness`, `wither`, `nausea`, `blindness`, `hunger`, `fatal_poison`, `darkness` y `bad_omen`.

### Explosiones y pistones

- **Explosiones (`beforeEvents.explosion`):** obtiene los bloques impactados; si no hay zonas registradas no filtra nada. Si la fuente es TNT (`minecraft:tnt` o `minecraft:tnt_minecart`) dentro de una subárea de automatización comunitaria, solo deja bloques de esa misma subárea que sean de cosecha (`isAutomationHarvestBlock`) y no sean hojas; vacía los bloques impactados y programa un tick después la entrega de los bloques de rendimiento garantizado (`_log`, `_wood`, `_stem`, `_hyphae`, raíces de manglar, `mushroom_stem`) como ítems de 1 unidad. Si la explosión no trae `sourceType`, infiere la subárea cuando los bloques impactados que caen en subáreas de automatización pertenecen a una única subárea; si tocan dos subáreas distintas, no aplica la excepción.
- **Explosiones normales:** conserva únicamente los bloques que no estén en una zona con `isAdmin === true` o con `flags.explosions !== true`; en la práctica las safezones, comunitarias y coliseos siempre bloquean explosiones, y un claim privado solo las permite si su dueño activa la bandera `explosions`. Si `getImpactedBlocks()` lanza error, cancela la explosión cuando la fuente está en zona protegida.
- **Pistones (`beforeEvents.pistonActivate`):** `isCrossZoneUnauthorized(loc)` examina las zonas del punto; ignora las zonas con el mismo ID que la zona del pistón, bloquea cualquier zona destino `isAdmin` o coliseo (las comunitarias creadas tienen `isAdmin: true`), y si la zona destino no es comunitaria exige que su dueño esté entre los dueños de zonas privadas del pistón; si la zona destino no tiene dueño o no coincide, bloquea. Se comprueba la cabeza del pistón al expandir, la ubicación de cada bloque adjunto (`getAttachedBlocksLocations` o `getAttachedBlocks`) y su destino desplazado según `facing_direction` (`PISTON_FACING_OFFSETS`) y `isExpanding`. Si cualquier comprobación falla, cancela el evento.

### Marcadores de límites, partículas y banderas

- **Bloque marcador:** un bloque de redstone (`minecraft:redstone_block`) renombrado `limites` (normalizado sin códigos de formato ni acentos) colocado dentro de una zona accesible activa registra un marcador en `protection_addon/world/boundary_markers_v1` (máximo 64, `immediate: true`, `intentional` si queda vacío). Si el bloque o la zona desaparecen, el marcador se elimina automáticamente.
- **Renderizado de marcadores:** cada 20 ticks, para jugadores a 192 bloques o menos del marcador, dibuja el perímetro con `minecraft:colored_flame_particle` usando hasta 128 puntos de borde; si el jugador y la zona no cambian, refresca cada 2 segundos. El bloque debe romperse para retirar el marcador (también se elimina al romper el bloque).
- **Vista previa `/s:zona bordes`:** alterna una vista de partículas del perímetro de la zona propia o administrada durante 60 segundos (`ZONE_BORDER_PREVIEW_DURATION_MS`), con la misma función de puntos y refresco.
- **Banderas (`normalizeZoneFlags`):** `{ pvp: true por defecto, explosions: false por defecto, visitor_doors: false por defecto }`. `/s:zona banderas` abre un `ModalFormData` con los tres toggles, vuelve a autorizar al dueño/OP dentro del callback, rechaza zonas deshabilitadas y guarda con `saveZones`; muestra el estado ON/OFF de cada bandera.

### Coliseos PvP, apuestas, snapshot y puente de clanes

- **Solicitud de duelo:** `/s:coliseopvp <jugador> [coliseo]` o `/s:duelo <jugador> [coliseo]` busca jugador online por nombre exacto o coincidencia parcial única, rechaza auto-retarse, comprueba cooldown de pareja/jugador, existencia de coliseo, partidas activas y guarda la solicitud 60 segundos (`COLISEUM_REQUEST_TIMEOUT_MS`). El retador paga `$3,000` y el premio es `$4,800` por jugador (`COLISEUM_ENTRY_FEE` y `COLISEUM_PVP_REWARD`).
- **Aceptación:** `/s:dueloaceptar` (y alias) valida solicitud vigente, retador online, ausencia de partidas activas, coliseo con `spawn1` y `spawn2`, zona no ocupada ni en cuarentena, cooldown y saldo de `$3,000` de ambos. Cobra la entrada a ambos con `addBalance`, guarda el snapshot del coliseo con `structure save` (`coliseum_<zoneId>_<timestamp>_<rand>`), teletransporta a posiciones seguras junto a los spawns con respaldo `execute ... tp` a los 2 ticks y aplica el tag temporal `event_mode` durante 60 ticks. Si el cobro, la creación del match o el bloque de teletransporte fallan, restaura el snapshot si existe, reembolsa las entradas cobradas y avisa.
- **Warmup de 10 segundos:** `coliseumCombatWarmups` bloquea todo daño y muestra cuenta regresiva por mensaje durante 10 segundos; al terminar se habilita el combate.
- **Durante el duelo:** solo los dos combatientes pueden dañarse dentro de la zona; el daño letal de un jugador con partida activa se intercepta para finalizar el duelo sin muerte ni drops (restaura salud y aplica resistencia temporal). Se impide romper/colocar/interactuar con contenedores y abrir contenedores durante la partida; el resto de daño a jugadores en contexto de coliseo fuera de la pareja autorizada se cancela.
- **Finalización y recompensa:** `finalizeColiseumMatch` marca `ending`, limpia warmup y mapeos de jugadores, registra el cooldown de la pareja en `coliseum_economy_v1` (24 horas para la pareja y 10 minutos por jugador; poda parejas de más de 7 días y jugadores de más de 24 horas), restaura el snapshot con `structure load` y `structure delete`, y si la restauración falla pone la zona en cuarentena (`quarantinedColiseumZones`, log `[ANTIDUPE_CRITICAL] coliseum_restore_failed`). Si la entrada fue pagada, hay cooldown persistido y el ganador está online, acredita `$4,800`; devuelve a ambos a sus ubicaciones originales con teletransporte seguro.
- **Salida o abandono:** si un jugador con partida activa sale del servidor (`playerLeave`), se registra un ban temporal de 10 minutos en `protection_addon/world/bans_db` con origen `Coliseo`, se emite `[BAN_SYNC]` por consola, se anuncia en el chat global y se finaliza el duelo con victoria por abandono para el otro jugador; el premio se paga solo si la entrada fue pagada y el ganador está online. `entityDie` también finaliza el duelo como respaldo.
- **Expulsión de coliseo y limpieza:** cada 20 ticks, los jugadores dentro de un coliseo que no tengan partida activa, no sean OP, no tengan tag `event_mode` y no tengan tags `bounty_target`/`bounty_hunter` son expulsados al borde más cercano a 2 bloques con teletransporte seguro y aviso. `/s:admincoliseolimpiar <nombre>` rellena con aire el volumen del coliseo a 400 bloques por tick, respetando `minecraft:bedrock` y chunks cargados, y rechaza limpiezas solapadas en curso.
- **Puente de clanes:** cada 200 ticks (10 segundos) envía `scriptevent clans:sync_coliseums` desde Overworld con JSON `{ "activeId": "<id>", "zones": [ ...coliseos... ] }` usando `runCommand`; el coliseo activo se persiste en `protection_addon/world/active_coliseum_id`. Al morir por daño letal un jugador con tags de bounty se ejecuta `scriptevent clans:bounty_death <nombre>`; `bounty_coliseum_session` se lee de SQLite para mostrar datos de sesión en `/s:coliseodebug`. El addon no escribe esas sesiones de bounty.

### Zonas comunitarias: granjas pagadas, suministros y automatización TNT

- **Acceso a la gestión:** `/s:admincomunidad` sin selección abre la GUI de administración comunitaria; con esquinas administrativas seleccionadas y fuera de una comunidad existente crea una zona comunitaria gratuita (nombre `Comunitaria_<4 dígitos>`), y si las esquinas caen dentro de una comunidad existente abre la GUI para gestionar sus subáreas. Desde la GUI se alterna el estado comunitario de la zona actual o se lista el estado de todas las zonas.
- **Cofres de suministro:** desde la GUI (con una comunidad actual) un OP mira un cofre simple o trampa a 8 bloques o menos y registra tipo `tnt` (`minecraft:tnt`) o `hueso` (`minecraft:bone_meal`), o retira el registro. Se rellenan cada 100 ticks (5 segundos): todos los slots se fijan a 64 unidades del ítem del suministro, salvo los que ya tengan 64 de ese mismo ítem; no se permite abrir, romper ni colocar embudos adyacentes, ni romper/interactuar con dispensadores/soltadores de la automatización; un embudo existente puede extraer del cofre técnico. Los cofres deben estar exclusivamente dentro de una zona comunitaria (sin solaparse con otra protección).
- **Granjas de pago:** desde la GUI un OP puede crear un área pagada dentro de una comunidad con las esquinas administrativas; el nombre admite hasta 32 caracteres, el precio entero debe estar entre `$1` y `$1,000,000`, sin nombre duplicado ni solapamiento 3D con otra área pagada; la sala (`lobby`) se fija en la posición del OP y la entrada (`entry`) en el centro de la selección (`min.y + 1`). También puede vincular un botón mirando a un botón a 8 bloques o menos, fijar el punto de entrada estando dentro del área, fijar la salida/retorno en la posición actual y eliminar un área con confirmación (al eliminarla, los jugadores con sesión activa de esa área son devueltos al lobby y su sesión se cancela).
- **Pago y acceso de granja:** al pulsar un botón vinculado (`afterEvents.buttonPush`), si el jugador no tiene ya una sesión activa (`community_paid_farm_session_v1` por jugador en SQLite), tiene saldo suficiente y el área está configurada con entrada/salida/precio válido, se descuenta el precio, se acredita en `bank_vault`/`currency_addon` con `currency:vault_tx`, se crea una sesión de 20 minutos (`PAID_FARM_DURATION_MS = 20 * 60 * 1000`) y se teletransporta a la entrada. Si el teletransporte falla, se reembolsa el precio y se borra la sesión.
- **Ingreso al banco:** `depositPaidFarmRevenue` usa el objetivo `bank_vault`, clave `bank_vault_funds`, con tope `100,000,000`; lee el valor del scoreboard o, como respaldo, de SQLite `currency_addon/world/bank_vault_funds`, escribe ambos (`immediate: true` en SQLite) y envía `currency:vault_tx` con `{ delta, logType: "Granja de Pago", actor: "Sistema", details: "Ingreso de granja de pago (+$<monto>)" }`.
- **Vigilancia de granjas:** cada 20 ticks, los jugadores no OP con sesión expirada o de área eliminada son teletransportados al lobby y pierden la sesión; salir del área cancela la sesión sin reembolso; entrar sin sesión a un área con lobby provoca teletransporte al lobby con aviso "Debes pagar en la sala para acceder a esta granja.". Los OP están exentos de esta vigilancia, pero `handlePaidFarmButton` no tiene bypass de OP y cobra a quien pulse el botón si no tiene sesión activa.
- **Subáreas TNT (`automationAreas`):** `/s:admincomauto <nombre>` crea una subárea dentro de una única zona comunitaria con esquinas `adminpos1`/`adminpos2` en la misma dimensión; el nombre debe tener 1 a 32 caracteres, no repetirse y no solaparse horizontalmente con otra subárea; se almacena con `min.y = -64` y `max.y = 320`, pero `isInsideAutomationArea` evalúa solo X/Z. Desde la GUI de la comunidad se pueden listar y eliminar subáreas (`handleDeleteAutomationArea`); no hay comando registrado para eliminarlas.
- **Automatización TNT:** una explosión de TNT dentro de una subárea solo afecta bloques de esa misma subárea que estén en la lista de cosecha (`isAutomationHarvestBlock`) y no sean hojas; los troncos y bloques de rendimiento garantizado se convierten en ítems uno a uno un tick después. Los bloques de hojas de árboles comunitarios no pueden romperse ni ser destruidos por TNT; los árboles comunitarios pueden plantarse en zonas exclusivamente comunitarias.
- **Limitación de contenedores/TNT:** la automatización no puede extraer ni romper cofres, embudos, dispensadores, tolvas ni bloques de estructura; la protección de explosiones normales sigue bloqueando cualquier daño fuera de la subárea y dentro de ella solo permite el filtro de cosecha.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack; todo se gestiona con comandos y formularios.

### Claim privado paso a paso

1. Ir a una esquina del terreno y ejecutar `/s:pos1`; ir a la esquina opuesta y ejecutar `/s:pos2`. Al completar ambas, el chat muestra dimensiones y costo exacto (`$2,000 + $4 × ancho × largo`).
2. Ejecutar `/s:proteger <nombre>`. Se valida que las esquinas estén en la misma dimensión, que no sea el End, que el tamaño no supere `100 × 100`, que haya saldo, que no se supere el límite de claims y que no exista solapamiento. El costo se cobra antes de guardar y se reembolsa si falla el guardado.
3. Gestionar el terreno con `/s:zonas` (GUI), `/s:zona confiar <jugador>` o `/s:zona desconfiar <jugador>`, `/s:zona banderas` para activar/desactivar PvP, explosiones y puertas para visitantes, y `/s:zona bordes` para ver los límites 60 segundos. Para eliminar un claim propio, pararse dentro y usar `/s:desproteger`; un OP puede eliminar zonas con `/s:admineliminar <nombre>` (busca por nombre sin distinguir mayúsculas en toda la base, incluidos registros deshabilitados).
4. Para marcar límites de forma persistente, renombrar un bloque de redstone a `limites` y colocarlo dentro de una zona accesible; permanece visible mientras el bloque exista (máximo 64 marcadores). Se retira rompiendo el bloque.

### Zonas administrativas, comunitarias y coliseos

1. Un operador define esquinas administrativas con `/s:adminpos1` y `/s:adminpos2`.
2. Para una safezone usar `/s:adminproteger <nombre>`; para un coliseo usar `/s:admincoliseo <nombre>` y luego colocarse dentro del coliseo para fijar `/s:adminc1` y `/s:adminc2` (ambos marcan el coliseo como activo). Para una zona comunitaria usar `/s:admincomunidad` con las esquinas seleccionadas (crea la zona con nombre automático) o abrir la GUI comunitaria.
3. La GUI comunitaria permite alternar comunidad/privada, listar zonas, crear/eliminar áreas de granja pagada, vincular botón, fijar entrada y salida, registrar/retirar cofres de suministro TNT o polvo de hueso y gestionar subáreas TNT. La creación de subáreas TNT usa `/s:admincomauto <nombre>` y las esquinas administrativas.
4. Un operador puede limpiar un coliseo con `/s:admincoliseolimpiar <nombre>` y revisar su estado con `/s:coliseodebug`.

### Duelo de coliseo

1. Un jugador reta a otro con `/s:coliseopvp <jugador> [coliseo]` (alias `/s:duelo`). La solicitud dura 60 segundos; el retador no paga hasta la aceptación.
2. El retado acepta con `/s:dueloaceptar`, `/s:coliseoaccept`, `/s:aceptarduelo` o `/s:coliseoaceptar`, o rechaza con `/s:coliseodeny`, `/s:duelorechazar`, `/s:rechazarduelo` o `/s:coliseorechazar`.
3. Al aceptar se cobran `$3,000` a cada uno, se guarda un snapshot del coliseo con `structure save`, se teletransporta a ambos a los spawns configurados y se inicia una cuenta regresiva de 10 segundos sin daño. El ganador recibe `$4,800` si el duelo se completó con entradas pagadas y el ganador sigue online; el coliseo se restaura desde snapshot y ambos vuelven a su ubicación original. Salir durante el duelo equivale a abandono: ban temporal de 10 minutos, derrota y premio para el rival si corresponde.

### Granja comunitaria de pago

1. Un OP con las esquinas administrativas dentro de una comunidad abre `/s:admincomunidad` y elige crear área de granja pagada; define nombre y precio entre `$1` y `$1,000,000`.
2. Desde la misma GUI vincula un botón mirando a él, fija el punto de entrada estando dentro del área y fija la salida/retorno en su posición actual.
3. Un jugador pulsa el botón vinculado; se le cobra el precio, se abona al banco (`bank_vault_funds`) y se le teletransporta a la granja durante 20 minutos. Al salir del área pierde el acceso sin reembolso; al vencer el tiempo vuelve al lobby automáticamente. La tala de troncos dentro de un área de pago exige sesión activa con el mismo `areaId`.

## Comandos y permisos

Los comandos se registran en el namespace `s`. Los administrativos usan `ADMIN_PERMISSION` y validan además `isPlayerOp` (operador, `isOp` o tags `op`/`admin`); los demás usan `CommandPermissionLevel.Any` con validaciones internas de dueño, rango o estado.

| Comando | Permisos | Descripción |
|---|---|---|
| `/s:pos1` y `/s:pos2` | `Any`, solo jugadores | Guardan las esquinas 1 y 2 de la selección personal en la dimensión actual y muestran cotización si ambas existen |
| `/s:proteger <nombre>` | `Any`, solo jugadores; exige saldo, límite y selección válida | Crea un claim privado de altura completa (`-64..320`) hasta `100x100` |
| `/s:desproteger` | `Any`; dueño del claim bajo sus pies u OP | Elimina la primera zona activa bajo el jugador si no es administrativa |
| `/s:zonas` | `Any`, solo jugadores; OP ve todas las zonas activas, jugador normal solo las propias | Abre la GUI de terrenos, guía y detalle de zonas |
| `/s:zona <subcomando> <jugador>` | `Any`; dueño/OP para trust, banderas y bordes; `jugador` es parámetro obligatorio en el registro aunque el subcomando no lo use | Subcomandos: `confiar`/`trust`/`agregar`/`invitar`/`amigo`, `desconfiar`/`untrust`/`revocar`/`quitar`/`expulsar`, `bordes`/`borders`/`limites`/`particulas`, `banderas`/`flags`/`config`, `ayuda`/`help` |
| `/s:adminpos1` y `/s:adminpos2` | `ADMIN_PERMISSION` + `isPlayerOp`, solo jugadores | Guardan esquinas para selecciones administrativas |
| `/s:adminproteger <nombre>` | `ADMIN_PERMISSION` + `isPlayerOp`, solo jugadores | Crea una safezone administrativa gratuita de altura completa; en el registro `nombre` es opcional, pero el handler exige nombre |
| `/s:admincoliseo <nombre>` | `ADMIN_PERMISSION` + `isPlayerOp`, solo jugadores | Crea un coliseo PvP con la selección administrativa y lo marca como activo |
| `/s:adminc1` y `/s:adminc2` | `ADMIN_PERMISSION` + `isPlayerOp`, solo jugadores dentro de un coliseo | Guardan los spawns 1 y 2 del coliseo y lo marcan como coliseo activo |
| `/s:admineliminar <nombre>` | `ADMIN_PERMISSION` + `isPlayerOp`, solo jugadores | Elimina la primera zona cuyo nombre coincida sin distinguir mayúsculas (incluye zonas deshabilitadas); en el registro `nombre` es opcional pero el handler lo exige |
| `/s:admincoliseolimpiar <nombre>` | `ADMIN_PERMISSION` + `isPlayerOp`, solo jugadores | Limpia el volumen del coliseo a aire a 400 bloques/tick respetando bedrock; el nombre es opcional en el registro pero obligatorio en el handler |
| `/s:coliseodebug` | `ADMIN_PERMISSION` + `isPlayerOp`, solo jugadores | Muestra coliseos registrados, activo, spawns, sesión de bounty y coliseo bajo el jugador |
| `/s:admincomunidad` | `ADMIN_PERMISSION` + `isPlayerOp`, solo jugadores | Sin selección abre la GUI comunitaria; con esquinas administrativas crea una zona comunitaria si están fuera de una comunidad existente o abre la GUI si están dentro; no acepta parámetro `nombre` en el registro |
| `/s:admincomauto <nombre>` | `ADMIN_PERMISSION` + `isPlayerOp`, solo jugadores | Crea una subárea de automatización TNT dentro de una zona comunitaria (nombre obligatorio de 1 a 32 caracteres) |
| `/s:coliseopvp <jugador> [coliseo]` y `/s:duelo <jugador> [coliseo]` | `Any`, solo jugadores | Solicita un duelo formal en un coliseo con entrada de `$3,000` por jugador y premio de `$4,800` |
| `/s:coliseoaccept`, `/s:dueloaceptar`, `/s:aceptarduelo` y `/s:coliseoaceptar` | `Any`, solo jugadores | Acepta una solicitud de duelo vigente; cobra entradas, guarda snapshot y teletransporta a los spawns |
| `/s:coliseodeny`, `/s:duelorechazar`, `/s:rechazarduelo` y `/s:coliseorechazar` | `Any`, solo jugadores | Rechaza la solicitud de duelo pendiente |

- No están registrados los comandos `/s:adminautomatizacion` ni `/s:adminautomatizacioneliminar` que aparecen en algunos textos de ayuda internos; la creación de subáreas usa `/s:admincomauto <nombre>` y la eliminación se hace desde la GUI comunitaria.
- `/s:zona` se registra con dos parámetros obligatorios (`subcomando`, `jugador`), por lo que los subcomandos que no requieren jugador (`bordes`, `banderas`, `ayuda`) necesitan que el cliente envíe un segundo argumento para superar el parser del comando; el handler ignora el parámetro en esos casos.
- Las operaciones de trust y banderas desde GUI reautorizan al dueño/OP y el estado `disabled` antes de guardar. El comando `/s:admineliminar` no restringe por tipo de zona: puede borrar cualquier registro cuyo nombre coincida, aunque el mensaje hable de zonas administrativas.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.1.1` (UUID `e21a4504-27f2-4be4-970a-a441725b303d`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`; formularios `ActionFormData`/`ModalFormData` abiertos mediante `safeOpenForm` con reintentos de `UserBusy` (hasta 5, cada 10 ticks) y manejo de `canceled`.
- **Dependencias del catálogo:** `clans` y `currency`.
- **Integración con `currency_addon`:**
  - Scoreboard `money` para saldos y cobros de claims, entradas, premios y granjas; `addBalance` hace relectura de verificación y emite `currency:wealth_ping` por `system.sendScriptEvent`.
  - Scoreboard `bank_vault` con clave `bank_vault_funds` y respaldo/escritura en SQLite `currency_addon/world/bank_vault_funds` (`immediate: true`); emite `currency:vault_tx` por `system.sendScriptEvent` con `{ delta, logType: "Granja de Pago", actor: "Sistema", details }`.
  - Tope operativo `MAX_OPERATIONAL_BALANCE = 100,000,000`.
- **Integración con `clans_addon`:**
  - Cada 200 ticks ejecuta `scriptevent clans:sync_coliseums <json>` desde Overworld con `{ activeId, zones }`.
  - En muerte letal de jugador con tag `bounty_target` o `bounty_hunter` ejecuta `scriptevent clans:bounty_death <nombre>` desde Overworld.
  - Lee `bounty_coliseum_session` de SQLite para `/s:coliseodebug`; los tags `bounty_target`/`bounty_hunter` y el tag interno `event_mode` se consultan con `hasTag`.
- **Persistencia SQLite V3 (`protection_addon`):**
  - Mundo: `protecciones_db` (JSON string, `immediate: true`, guard anti-wipe), `boundary_markers_v1` (JSON string, `immediate: true`), `active_coliseum_id`, `coliseum_economy_v1` (JSON string), `bounty_coliseum_session` (lectura), `extra_zones_registry_v1` (lectura), `bans_db` (JSON string, escrito con motivo de abandono de coliseo), y escritura cruzada en `currency_addon/world/bank_vault_funds`.
  - Jugador: `community_paid_farm_session_v1` (JSON string/undefined), propiedades de extras `extra_zones`, `extra_zones_v1`, `extra_protections`, `extra_claims`, `purchased_extra_zones` (lectura); el tag temporal `event_mode` es un tag de entidad, no una propiedad SQLite.
  - También lee el scoreboard `extra_zones_shared` y el objetivo `bank_vault`.
- **Puente SQLite V3:** protocolo 3 con `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync` y `sqlite:sync_complete`, rechazando eventos con `sourceEntity.typeId === "minecraft:player"`; modo degradado tras ~200 ticks (10 s) si no hay demonio. `runReconcileOverlappingWhenReady` espera hidratación antes de tocar zonas.
- **Exposición a otros addons:** `globalThis.__protection_check_v1__` y `globalThis.isLocationProtectedFromPlayer`; `checkPermission` es la única lógica de permiso de construcción/interacción y se usa también para validar callbacks diferidos de otros packs.
- **Comandos vanilla usados:** `structure save`, `structure load` y `structure delete` para snapshots de coliseo; `execute as @s in <dim> run tp ...` como respaldo de teletransporte; `scriptevent` para clanes; `kick` no se usa en este addon.

## Notas de versión

- Versión actual del manifiesto: `1.1.1`, min_engine `1.26.0`; descripción: "Protección de parcelas, bases y safezones administrativas".
- No existen archivos de changelog por addon; las mecánicas y cifras descritas corresponden al código y manifiesto vigentes.
- **Discrepancias y observaciones detectadas en código:**
  - Los textos internos mencionan `/s:adminautomatizacion <nombre>` y `/s:adminautomatizacioneliminar <nombre>`, pero no están registrados; las funciones reales son `/s:admincomauto <nombre>` y la eliminación desde la GUI comunitaria.
  - `/s:zona` registra `subcomando` y `jugador` como parámetros obligatorios, aunque la ayuda muestra `/s:zona bordes`, `/s:zona banderas` y `/s:zona ayuda` con un solo argumento.
  - `/s:admincomunidad` no registra parámetro `nombre`; el flujo con nombre opcional de `handleAdminCommunityCommand` no es alcanzable desde el comando y el nombre de la comunidad se autogenera como `Comunitaria_<4 dígitos>`.
  - Varios comandos (`proteger`, `adminproteger`, `admincoliseo`, `admineliminar`, `admincoliseolimpiar`) declaran su parámetro como opcional en el registro, pero sus handlers exigen nombre y responden con error de uso si falta.
  - Los mensajes del coliseo indican que dentro se permite "usar cubetas"; sin embargo, las comprobaciones de líquidos restringidos usan `isRestrictedLiquidZoneAt` sin excluir coliseos (y el coliseo se crea con `isAdmin: true`), por lo que las cubetas de agua y lava quedan bloqueadas también dentro del coliseo; las demás cubetas sí pueden usarse durante un duelo activo si `checkPermission` lo permite.
  - Las zonas comunitarias creadas por `/s:admincomunidad` tienen `isAdmin: true` e `isCommunity: true`, mientras que un claim privado convertido a comunitario con el toggle conserva `isAdmin: false`; esto produce diferencias en reglas que consultan `isAdmin` (por ejemplo eliminación de efectos dañinos o remoción de mobs al aparecer) y en `checkPermission` para construcción.
  - `/s:admineliminar` elimina cualquier zona por nombre (no solo administrativas), y `/s:admincomunidad`/la GUI comunitaria no tienen validación de tamaño máximo para zonas administrativas/comunitarias (el límite `100x100` solo aplica a claims privados).
  - El renderizado de fuego usa `isSafezoneOrCommunityZone` (excluye coliseos) mientras la restricción de líquidos usa `isCommunityOrAdminZone` (incluye coliseos por `isAdmin: true`); esta diferencia explica el comportamiento cruzado de fuego frente a agua/lava.
  - La sesión de granja pagada se guarda por jugador en SQLite, pero las sesiones activas y los temporizadores de coliseo (`activeColiseumMatches`, `coliseumCombatWarmups`, `playerSelections`) viven en memoria y se pierden ante `/reload` o reinicio; los snapshots de coliseo guardados con `structure save` pueden quedar huérfanos si el proceso se interrumpe.
  - El bloque de diagnóstico `[DP_AUDIT_PROTECTION_V1]` del arranque recorre un arreglo vacío literal (`[]`), por lo que reporta siempre `total_chars=0`; no afecta la protección.
