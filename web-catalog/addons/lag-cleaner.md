---
slug: lag-cleaner
name: Lag Cleaner Addon
version: 1.0.0
category: Utilidades
status: estable
packs: [BP]
bpUuid: "f86f7881-8b9a-4c9f-8dfa-3f9cfb9f9e31"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/lag_cleaner_addon"]
dependencies: []
lastUpdated: 2026-12-15
---

# Lag Cleaner Addon

> Lag Cleaner v1.0.0: limpia ítems cada 20 min (avisos a 60 s y 10 s), limita a 40 hostiles y 100 ítems por celda de 32×32 cada 60 s, protege shulkers, ítems valiosos y loot de muerte, con /s:limpiar manual.

## Qué añade

- **Limpieza automática y limitador de granjas:** `scripts/main.js` (735 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias ni Resource Pack. Usa `@minecraft/server` `2.11.0` (sin `@minecraft/server-ui`).
- **Limpieza periódica de objetos en el suelo:** elimina entidades `minecraft:item` en `overworld`, `nether` y `the_end` cada 20 minutos, con avisos globales a los 60 y 10 segundos previos. La primera limpieza ocurre a los 27 minutos de arrancar el script.
- **Limitador de entidades por celda:** cada 60 segundos recorre las tres dimensiones vanilla y elimina el exceso de mobs hostiles (máximo 40 por celda de 32×32 bloques) y de objetos en el suelo (máximo 100 por celda de 32×32), sin tocar pasivos, orbes de XP, aldeanos, comerciantes, mascotas domadas, entidades con nombre ni props de addons.
- **Protecciones contra pérdida de objetos:** conserva cajas de shulker, objetos valiosos de una lista explícita de 135 IDs, cualquier objeto con prefijo `minecraft:diamond_` o `minecraft:netherite_`, objetos renombrados, objetos con encantamientos y objetos cercanos a una muerte reciente de jugador (radio 8 bloques durante 10 minutos).
- **Comando manual `/s:limpiar`:** ejecuta solo la limpieza de objetos en el suelo (no el limitador de mobs) y anuncia el total eliminado; también responde al `scriptevent cmd` con mensaje `limpiar`.
- **Sin persistencia de negocio:** el addon incluye el handshake SQLite V3 compartido pero no guarda claves; las muertes recientes se guardan en un arreglo en RAM.

## Mecánicas clave

### Limpieza periódica de objetos en el suelo

- **Temporización:** `CLEAN_INTERVAL_SECS = 20 * 60` (1200 segundos) y `INITIAL_CLEAN_DELAY_SECS = CLEAN_INTERVAL_SECS + 7 * 60` (1620 segundos, 27 minutos). `scheduleCleanup(delaySeconds)` programa un aviso a `delaySeconds - 60` si el retardo es mayor que 60, otro a `delaySeconds - 10` si es mayor que 10, y la limpieza en `max(20 ticks, floor(delaySeconds * 20))`; al terminar vuelve a llamar a `scheduleCleanup(1200)`. No hay comprobación de TPS, número de entidades ni umbral de objetos: la limpieza se ejecuta siempre en cada intervalo.
- **Mensajes:** antes de cada limpieza anuncia "Limpieza de suelo en 60 segundos." y "Limpieza de suelo en 10 segundos."; al finalizar envía "Limpieza completada. Se eliminaron" seguido de la cantidad y "objetos del suelo.".
- **Alcance (`cleanGroundItems`):** recorre únicamente `world.getDimension(dimId).getEntities({ type: "minecraft:item" })` en `minecraft:overworld`, `minecraft:nether` y `minecraft:the_end`. No limpia flechas, proyectiles, orbes de XP, barcos, vagonetas, armaduras, cuadros ni mobs; esos tipos solo pueden ser afectados por el limitador de hostiles cuando corresponda. No existen dimensiones personalizadas en el alcance.
- **Protección 1, cajas de shulker:** `isShulkerBoxItemEntity` lee el componente `minecraft:item` y devuelve verdadero si el `typeId` del stack es `minecraft:shulker_box` o coincide con `^minecraft:[a-z_]+_shulker_box$`. Nunca se eliminan en la limpieza ni se cuentan para el límite de objetos del suelo.
- **Protección 2, objetos valiosos (`isValuableGroundItem`):** devuelve verdadero y protege el objeto si:
  - No se puede inspeccionar el `itemStack` (fail-closed).
  - El `typeId` está en `VALUABLE_ITEM_IDS` (135 entradas): 14 objetos vanilla (`diamond`, `netherite_ingot`, `netherite_scrap`, `ancient_debris`, `elytra`, `totem_of_undying`, `nether_star`, `beacon`, `enchanted_golden_apple`, `dragon_egg`, `trident`, `mace`, `heavy_core`, `enchanted_book`), los 50 explosivos y armas de `pyro_combat_addon`, 13 objetos de Survival+ (`mochila_cuero`, `mochila_hierro`, `mochila_diamante`, `mochila_netherita`, `silbato_mascotas`, `tienda_jugador`, `obelisco_waystone`, `mesa_arcana`, `pergamino_arcano`, `esencia_arcana`, `estacion_cocina`, `elixir_demoledor`, `banquete_real`) y 58 IDs `fcx:*` navideños incluidos condicionalmente cuando `CHRISTMAS_EVENT_ENABLED` es verdadero (gorro de Santa, regalo, bastones, galletas, bloques decorativos, pirotecnia navideña y de feria, baterías, comidas de Posada, etc.).
  - El `typeId` comienza por `minecraft:diamond_` o `minecraft:netherite_` (cualquier herramienta, arma o armadura de diamante o netherite, aunque no esté encantada).
  - El stack tiene `nameTag` no vacío.
  - El stack tiene componente `minecraft:enchantable` y `getEnchantments()` no devuelve un arreglo o devuelve al menos un encantamiento. Si devuelve un arreglo vacío, el objeto no queda protegido por esta regla (aunque puede estarlo por ID, prefijo, nombre o muerte reciente).
  - Cualquier excepción durante la inspección protege el objeto.
- **Objetos con lore sin nombre:** la función no revisa `lore`, `lockMode`, `keepOnDeath`, `canDestroy` ni `canPlaceOn`; un objeto con lore personalizado pero sin `nameTag`, sin encantamientos y sin ID/prefijo protegido puede ser eliminado.
- **Protección 3, loot de muerte reciente:** `world.afterEvents.entityDie` registra cada muerte de jugador en `recentPlayerDeaths` (arreglo en RAM, máximo 256 entradas, se descartan las más antiguas) con `{ x, y, z, dimId, expiresAt: Date.now() + 600000 }` (10 minutos). `isRecentDeathLoot(entity)` devuelve verdadero si el objeto está en la misma dimensión y a distancia euclídea al cuadrado menor o igual a `DEATH_LOOT_RADIUS^2 = 64` (radio 8) de una muerte no vencida. La limpieza poda las entradas vencidas al comenzar.
- **Eliminación:** por cada objeto no protegido llama a `item.remove()` y suma el contador; los errores se reportan con `ErrorReporter`. El addon no comprueba `protection_addon`, Spawn, claims, distancia a jugadores ni si el objeto está dentro de un área construida.

### Limitador de entidades por celda (`limitFarmEntities`)

- **Ejecución:** `system.runInterval(limitFarmEntities, ENTITY_LIMIT_INTERVAL_SECS * 20)` con `ENTITY_LIMIT_INTERVAL_SECS = 60` (cada 60 segundos, 1200 ticks). No hay aviso en chat ni activación por TPS; si elimina algo, escribe una línea en consola con el formato `[Lag Cleaner] Límite de granjas: <total> eliminadas (hostiles=<n>, items=<n>).`.
- **Consulta:** por cada dimensión (`overworld`, `nether`, `the_end`) ejecuta `getDimension(dimId).getEntities({ excludeTypes: ["minecraft:player", "minecraft:xp_orb", "minecraft:villager", "minecraft:wandering_trader"] })`. Es una consulta global de toda la dimensión, sin filtro de ubicación ni radio.
- **Celdas y límites:** `entityCellKey` usa `floor(x / 32) : floor(z / 32)`; los límites son `MAX_HOSTILE_MOBS_PER_CELL = 40` y `MAX_GROUND_ITEMS_PER_CELL = 100`. Los contadores se separan por dimensión, categoría y celda. Las categorías `xp`, `passive` y `protected` no están en el objeto `limits`, por lo que nunca se eliminan por este limitador.
- **Clasificación (`entityLimitCategory`):**
  - `minecraft:xp_orb` se clasifica como `xp` (además excluido de la consulta).
  - `minecraft:item` se clasifica como `protected` si es caja de shulker; en caso contrario, `item`.
  - `isProtectedEntity(entity)`, `minecraft:villager` o `minecraft:wandering_trader` se clasifican como `protected`.
  - `HOSTILE_MOBS` (35 IDs) se clasifica como `hostile`.
  - `PASSIVE_MOBS` (27 IDs) se clasifica como `passive`.
  - Cualquier otro tipo (incluidos mobs hostiles no listados, jefes, entidades de addons, barcos, vagonetas, armaduras, NPCs sin nameTag, etc.) se clasifica como `protected`.
- **Lista de hostiles (`HOSTILE_MOBS`, 35):** `blaze`, `bogged`, `breeze`, `cave_spider`, `creaking`, `creeper`, `drowned`, `elder_guardian`, `endermite`, `enderman`, `evoker`, `ghast`, `guardian`, `hoglin`, `husk`, `magma_cube`, `phantom`, `piglin`, `piglin_brute`, `pillager`, `ravager`, `shulker`, `silverfish`, `skeleton`, `slime`, `spider`, `stray`, `vex`, `vindicator`, `warden`, `witch`, `wither_skeleton`, `zoglin`, `zombie`, `zombie_villager`.
- **Lista de pasivos (`PASSIVE_MOBS`, 27):** `allay`, `armadillo`, `axolotl`, `bee`, `camel`, `cat`, `chicken`, `cow`, `donkey`, `fox`, `frog`, `goat`, `horse`, `llama`, `mooshroom`, `mule`, `ocelot`, `panda`, `parrot`, `pig`, `polar_bear`, `rabbit`, `sheep`, `sniffer`, `snow_golem`, `turtle`, `wolf`. Ninguno se elimina: no están en `limits`.
- **`isProtectedEntity`:** protege `fcx:pyro_combat_prop` y `fcx:survival_prop`; con `CHRISTMAS_EVENT_ENABLED` protege `fcx:santa_npc`, `fcx:pirotecnia_stall`, `fcx:christmas_gift`, `fcx:frost_golem_boss`, `fcx:krampus_boss`, `fcx:snow_colossus_boss`, `fcx:firework_prop`, `fcx:firework_cake`, `fcx:firework_feria_prop` y `fcx:pinata_estrella`; protege cualquier entidad con `nameTag` no vacío, cualquier entidad con `minecraft:tameable.isTamed === true` y cualquier entidad con `minecraft:leashable.isLeashed === true`; cualquier error de inspección devuelve `true`.
- **Eliminación de excedentes:** cuando el contador de una celda supera el límite, se intenta `entity.remove()`. Para `hostile`, se elimina el hostil número 41 y siguientes de la celda; los hostiles con nameTag, domados o con leash caen en `protected` antes y no se cuentan ni eliminan. Para `item`, el contador incluye **todos** los objetos no shulker, incluso los valiosos, renombrados o de muerte reciente: al superar 100, se revisa `isValuableGroundItem` y `isRecentDeathLoot` y, si alguno es verdadero, se omite su eliminación pero sigue ocupando cupo; los objetos normales posteriores sí pueden eliminarse. Por ello una celda con 100 objetos valiosos puede provocar la eliminación de objetos comunes, y una celda con 100 objetos comunes no elimina ninguno. Los shulker boxes no cuentan para el límite.
- **Sin exclusiones por cercanía:** el limitador no distingue distancia a jugadores ni zonas protegidas; un jugador puede perder hostiles o ítems comunes en su propia base si se supera el límite de la celda.

### Comando manual y `scriptevent`

- **`/s:limpiar`:** se registra en `system.beforeEvents.startup` con `ADMIN_PERMISSION` (`GameDirectors`, respaldo `Admin`, `Host`, `Owner`, `Any`). Exige `origin.sourceEntity` (solo jugadores) y dentro de `system.run` comprueba `isOp`: `sender.isOp()`/`sender.isOp === true` o los tags `op` o `admin`. Si no cumple, responde "Solo los operadores pueden usar este comando.". Si cumple, ejecuta `cleanGroundItems()` y envía al mundo "Limpieza forzada. Se eliminaron" seguido de la cantidad y "objetos del suelo.".
- **Alcance del comando manual:** solo llama a `cleanGroundItems`; no ejecuta `limitFarmEntities`, no muestra avisos previos y no guarda estado. No tiene alias `/s:clearlag`.
- **`scriptevent cmd`:** si el mensaje en minúsculas es exactamente `limpiar` y `sourceEntity` es `minecraft:player`, comprueba el mismo `isOp` (isOp o tags `op`/`admin`) y ejecuta la misma limpieza manual. Un `sourceEntity` que no sea jugador se ignora.
- **Handshake SQLite:** el listener de `scripteventReceive` compartido atiende `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync` y `sqlite:sync_complete` solo si no provienen de un jugador; el addon no guarda claves propias.
- **Sin otros comandos:** no hay comandos de configuración de intervalos, límites, listas de protección, avisos o TPS; todos los valores son constantes de código.

### Persistencia y estado

- **RAM:** `recentPlayerDeaths` (máximo 256 entradas con expiración de 10 minutos) se pierde al recargar o reiniciar; los temporizadores de limpieza y el intervalo del limitador se reprograman al arrancar (`scheduleCleanup(1620)` y `runInterval(..., 1200)`).
- **SQLite:** el addon incluye el puente V3 y solicita sincronización para `lag_cleaner_addon`, pero no lee ni escribe claves de negocio ni usa `dynamicProperties`.
- **Listas estáticas:** `VALUABLE_ITEM_IDS`, `HOSTILE_MOBS`, `PASSIVE_MOBS` y los IDs de props protegidos son constantes en el script; `CHRISTMAS_EVENT_ENABLED = true` controla la inclusión de 58 IDs navideños y de las entidades navideñas en las listas de protección.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. No requiere configuración ni interacción de jugador:

1. **Limpieza automática:** al arrancar se programa la primera limpieza a los 27 minutos; después se repite cada 20 minutos con avisos a los 60 y 10 segundos y un mensaje final con la cantidad eliminada.
2. **Limitador automático:** cada 60 segundos se ejecuta el límite de 40 hostiles y 100 objetos por celda de 32×32 en Overworld, Nether y End; no avisa en el chat y solo registra en consola si elimina entidades.
3. **Limpieza manual:** un administrador ejecuta `/s:limpiar` o dispara `scriptevent cmd limpiar` desde su jugador; se limpian solo los objetos del suelo y se anuncia el total.
4. **Protección de objetos:** para evitar que un objeto se elimine, el jugador puede renombrarlo, encantarlo, usar un tipo de la lista de valiosos o dejarlo cerca de una muerte reciente (10 minutos, radio 8); las cajas de shulker nunca se limpian.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:limpiar` | `ADMIN_PERMISSION` (`GameDirectors`, respaldo `Admin`/`Host`/`Owner`/`Any`); solo jugadores; además exige `isOp` por función/propiedad o tags `op`/`admin` | Ejecuta una limpieza manual de objetos en el suelo y anuncia el total |
| `scriptevent cmd` con mensaje `limpiar` | Solo si `sourceEntity` es `minecraft:player`; exige `isOp` por función/propiedad o tags `op`/`admin` | Alternativa manual a `/s:limpiar`; no ejecuta el limitador de mobs |
| Temporizador `scheduleCleanup` | Automático | Limpia objetos cada 20 minutos con avisos a 60 s y 10 s; primera ejecución a los 27 minutos |
| `system.runInterval(limitFarmEntities, 1200)` | Automático | Limita hostiles a 40 y objetos no shulker a 100 por celda de 32×32 cada 60 segundos |
| `world.afterEvents.entityDie` de jugador | Automático | Registra muertes recientes para proteger objetos en radio 8 durante 10 minutos |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Handshake del puente SQLite V3 compartido |

- No hay alias `/s:clearlag`, comandos de configuración, comandos de consulta de límites ni scriptevents de salida. El addon no envía mensajes a jugadores concretos; los avisos y resultados se envían al mundo.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.0` (UUID `f86f7881-8b9a-4c9f-8dfa-3f9cfb9f9e31`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0`; el manifiesto solo declara ese módulo. Incluye `scripts/ErrorReporter.js`. No declara ni importa `@minecraft/server-ui`.
- **Dependencias del catálogo:** ninguna.
- **Interacciones verificadas:**
  - **`home_spawn_addon`:** el radio de 8 bloques y la protección de 10 minutos para loot de muerte reciente coinciden con la vida útil de las tumbas de `home_spawn_addon` (`DEATH_LOOT_PROTECTION_SECS = 10 * 60`). Si `home_spawn_addon` mantiene `keepinventory true` y guarda objetos en cofres de tumba, esos objetos no son entidades `minecraft:item` y no pasan por esta limpieza; los objetos que sí caigan al suelo cerca de la muerte quedan protegidos por 10 minutos.
  - **`pyro_combat_addon` y Survival+:** los 50 explosivos de `pyro_combat_addon`, los 13 ítems de Survival+ y los props `fcx:pyro_combat_prop`/`fcx:survival_prop` están en las listas de protección; las entidades navideñas `fcx:*` se protegen mientras `CHRISTMAS_EVENT_ENABLED` sea verdadero.
  - **`protection_addon`:** no hay integración; el addon no consulta `protecciones_db` ni `isLocationProtectedFromPlayer`. Puede eliminar objetos u hostiles dentro de claims, Spawn o zonas administrativas si superan los límites o si la limpieza programada los alcanza, salvo que estén protegidos por las reglas de objetos.
  - **`currency_addon`, `quests_addon`, `ranks_addon`, `fcx_limited_admin`:** sin claves, scoreboards ni eventos compartidos. El permiso administrativo es local (`ADMIN_PERMISSION` más `isOp` con tags `op`/`admin`) y no consulta roles de FCX ni tokens.
- **Persistencia:** handshake SQLite V3 sin claves de negocio; `recentPlayerDeaths` y los temporizadores viven solo en memoria. No usa `dynamicProperties` ni scoreboards.

## Notas de versión

- Versión actual del manifiesto: `1.0.0`, min_engine `1.26.0`; descripción del manifiesto: "Limpiador de lag automatizado para objetos tirados en el suelo". No existen archivos de changelog por addon.
- **Discrepancias y observaciones detectadas en código:**
  - **El manifiesto y las guías omiten el limitador de mobs:** la descripción del manifiesto y el README hablan solo de objetos tirados en el suelo; el código también elimina hostiles por encima de 40 por celda de 32×32 cada 60 segundos. Las guías describen eliminación de "flechas y monstruos acumulados en zonas despobladas" y "mantener 20 TPS", pero el código no limpia flechas ni proyectiles, no filtra zonas despobladas ni jugadores cercanos, y no mide TPS ni umbral de entidades: el limitador se ejecuta siempre cada 60 segundos en las tres dimensiones.
  - **Alias inexistente:** las guías de jugadores listan `/s:clearlag` como alias de `/s:limpiar`; el código solo registra `/s:limpiar` (y el `scriptevent cmd limpiar`).
  - **El comando manual no limpia mobs:** `/s:limpiar` solo ejecuta `cleanGroundItems`; el limitador de hostiles solo corre en su intervalo de 60 segundos. La ayuda de `core_commands_addon` y `home_spawn_addon` afirma que `/s:limpiar` limpia "ítems del suelo y entidades", lo cual no coincide con la limpieza manual real.
  - **Protección incompleta por lore/metadatos:** `isValuableGroundItem` protege por `nameTag`, encantamientos, prefijos `diamond_`/`netherite_`, ID de la lista o error de inspección, pero no revisa `lore`, `lockMode`, `keepOnDeath`, `canDestroy` ni `canPlaceOn`. Un objeto con lore personalizado sin nombre ni encantamiento ni ID protegido puede eliminarse en la limpieza o en el limitador.
  - **Los objetos valiosos consumen cupo del límite:** el contador de categoría `item` incluye los objetos valiosos, renombrados y de muerte reciente antes de omitir su eliminación. Una celda con 100 objetos valiosos puede hacer que los objetos comunes posteriores se eliminen; los shulker boxes sí quedan fuera del contador.
  - **Dependencia de la bandera navideña:** los 58 IDs `fcx:*` navideños solo están en `VALUABLE_ITEM_IDS` si `CHRISTMAS_EVENT_ENABLED` es verdadero (valor actual `true`); al desactivar el flag, esos objetos dejan de protegerse por ID salvo que tengan nombre, encantamiento o prefijo diamante/netherite. Las entidades navideñas de `isProtectedEntity` también dependen del flag.
  - **Loot de muerte solo en memoria:** `recentPlayerDeaths` guarda como máximo 256 muertes y se pierde al recargar; una limpieza programada inmediatamente después de un reinicio puede eliminar objetos que habían quedado protegidos cerca de una muerte reciente antes del reinicio.
  - **Eliminación sin protección de zona:** no consulta `protection_addon`, Spawn, claims ni clanes; puede eliminar objetos comunes y hostiles dentro de terrenos protegidos o junto a jugadores si se supera el límite de la celda o si son objetos no valiosos en la limpieza programada.
  - **Comando manual con doble control de permisos:** el comando se registra con `ADMIN_PERMISSION` y además exige `isOp` por función/propiedad o tags `op`/`admin`; el `scriptevent cmd limpiar` no pasa por el permiso de comando y solo exige ese `isOp` con tags, por lo que un jugador con tag `op`/`admin` puede ejecutarlo sin ser operador de BDS.
  - **SQLite sin uso:** el puente V3 se incluye y solicita sincronización aunque el addon no guarda estado de negocio; toda la protección de muertes recientes y los temporizadores son volátiles.
