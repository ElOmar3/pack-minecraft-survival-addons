---
slug: survival-utility
name: FCX Survival+ Utilidades QoL
version: 1.0.0
category: Supervivencia
status: estable
packs: [BP, RP]
bpUuid: "4fe8728e-6fb3-40ab-a1f7-eae837af06f7"
rpUuid: "f31d8843-a973-4ab8-9390-ee5736f114d2"
minEngineVersion: "1.21.50"
sourcePaths: ["behavior_packs/survival_utility_addon", "resource_packs/survival_plus_rp"]
dependencies: ["currency", "home-spawn", "protection"]
lastUpdated: 2026-12-15
---

# FCX Survival+ Utilidades QoL

> Módulo Survival+ Paso 1 (v1.0.0) con tala inteligente, minería en veta, cosecha rápida, mochilas tácticas de 4 niveles y silbato de mascotas, respaldado por SQLite V3 y protegido contra abuso de bloques y spawn.

## Qué añade

- **5 ítems personalizados:** 4 mochilas tácticas (`fcx:mochila_cuero`, `fcx:mochila_hierro`, `fcx:mochila_diamante`, `fcx:mochila_netherita`, apilamiento máximo 1) y el `fcx:silbato_mascotas` (reutilizable, apilamiento máximo 1).
- **Tres preferencias QoL por jugador:** Tala Inteligente, Minería en Veta y Cosecha Rápida, activables o desactivables desde `/s:qol`.
- **Mochilas tácticas de 4 niveles:** 9, 18, 27 y 36 ranuras con almacenamiento persistente en SQLite V3, serialización de encantamientos, lore, nombre y durabilidad, y mejora pagada con dinero o tarjeta de débito.
- **Silbato de Mascotas:** guardar, invocar, llamar y revivir mascotas domesticadas compatibles, con historial de mascotas caídas y costo de resurrección.
- **Recursos del RP compartido `survival_plus_rp` v1.3.0:** iconos de los 5 ítems, partícula `fcx:sp_pet_sparkle` y los SFX `fcx.sp.qol_chain`, `fcx.sp.backpack_open`, `fcx.sp.pet_whistle` y `fcx.sp.pet_revive`. El RP es compartido con `survival-world` y `survival-rpg`.

## Mecánicas clave

### Preferencias QoL (`/s:qol`)

- Se guardan por jugador en SQLite V3 bajo la clave `qol_prefs_v1` con los valores `treeFeller`, `veinMiner` y `fastHarvest`; por defecto los tres están activos (`true`).
- El menú permite alternar cada utilidad y abrir directamente la mochila o el menú de mascotas.
- Todas las operaciones de bloques comprueban hidratación de SQLite, protecciones y Spawn antes de ejecutarse.

### Tala Inteligente y replanteo automático

- **Activación:** agacharse (`isSneaking`) y romper un tronco con un hacha (`*_axe`). Solo aplica a los troncos/tallos definidos en `LOG_TO_SAPLING`: roble, abeto, abedul, jungla, acacia, roble oscuro, manglar, cerezo, pale oak, crimson y warped.
- **Búsqueda en cadena:** BFS de 26 vecinos por celda con radio horizontal máximo de 8 bloques, desviación vertical máxima de 32 bloques y límite de **48 troncos** por operación (el bloque inicial ya roto más 47 planificados).
- **Procesamiento por lotes:** rompe en tandas de **8 bloques por tick**; agrega los drops en el punto de origen y aplica XP y desgaste de herramienta de forma agrupada.
- **Canopy natural:** exige detectar hojas/estructura natural (`NATURAL_CANOPY_BLOCKS`) en la muestra del árbol; si hay 2 o más bloques planificados y no se detecta canopy, la tala se omite. Si no hay bloques adicionales pero sí canopy, intenta replantar.
- **Replanteo:** consume 1 sapling del inventario y lo coloca en el bloque base si es aire y el suelo es válido (`VALID_REPLANT_SOILS` para árboles normales o `NETHER_REPLANT_SOILS` para crimson/warped); requiere permiso de colocación.
- **Durabilidad:** la tala se detiene si la herramienta queda a 1 punto de durabilidad; `Unbreaking` reduce el desgaste con probabilidad `1 / (nivel + 1)` por bloque. El modo creativo no consume durabilidad, no genera drops ni XP ni fatiga.
- **Fatiga:** añade `0.08` de fatiga por bloque roto (hasta el máximo efectivo del componente `minecraft:player.exhaustion`).
- **Protección:** cada bloque pasa por `evaluateBlockPermission` (Spawn a 36 bloques, zonas admin/comunidad/coliseo, claims ajenos) y por `__protection_check_v1__` si existe. Mientras el puente de protecciones no está hidratado, bloquea.
- **Gracia Anticheat V2:** renueva `fcx_ac_break_grace_until` por **3000 ms** al iniciar y en cada lote.

### Minería en Veta

- **Activación:** agacharse y romper una mena con pico. El tier del pico se calcula con `PICKAXE_TIERS`: madera/oro = 1, piedra/cobre = 2, hierro = 3, diamante = 4, netherita = 5.
- **Menores soportadas:** 21 variantes de bloque repartidas en 11 familias (`coal`, `copper`, `iron`, `gold`, `redstone`, `lapis`, `diamond`, `emerald`, `nether_gold`, `quartz`, `ancient_debris`). Tier mínimo por mena: carbón/oro nether/cuarzo = 1; cobre/hierro = 2; oro/redstone/lapislázuli/diamante/esmeralda = 3; escombros antiguos = 4.
- **Búsqueda y lotes:** radio horizontal máximo de 6 bloques, desviación vertical máxima de 8 bloques, límite de **28 menas** por operación (bloque inicial + 27 planificados) y tandas de **6 bloques por tick**.
- **Botín:** con Silk Touch entrega el bloque original (`silkId`) con 1 unidad y 0 XP; sin Silk Touch usa `computeOreDropCount` con Fortuna y entrega el drop procesado (`dropId`) más XP según la mena (1 a 6 XP por bloque).
- **Durabilidad, fatiga, protecciones y gracia:** las mismas reglas que la Tala Inteligente (parada a 1 de durabilidad, `Unbreaking`, fatiga `0.08` por bloque, permiso por bloque y `fcx_ac_break_grace_until` de 3000 ms).

### Cosecha Rápida

- **Activación:** clic derecho sobre un cultivo maduro: trigo, zanahoria, patata y remolacha con estado `growth = 7`; verruga del Nether con estado `age = 3` (o `growth = 3` como respaldo).
- **Control anti-spam:** cooldown de **200 ms** por jugador y coordenada de bloque, con caché en memoria limitada a 128 entradas.
- **Resultado:** reinicia el cultivo a estado 0 (replantado inmediato) y genera los drops en el bloque. Para zanahoria, patata y verruga del Nether (semilla compartida) calcula producto base 2–5 (verruga 2–4) más bono de Fortuna menos 1 unidad replantada; la patata tiene 2% de probabilidad de soltar 1 patata envenenada. Para trigo y remolacha suelta 1 producto más semillas base 1–4 con bono de Fortuna menos 1 semilla replantada.
- Comprueba permisos de ruptura/colocación y usa la Fortuna del ítem en mano principal; reproduce `fcx.sp.qol_chain`.

### Mochilas Tácticas

| Nivel | Ítem | Ranuras | Costo de mejora |
|---|---|---|---|
| 1 | `fcx:mochila_cuero` (Mochila Táctica de Cuero) | 9 | `$2,500` para pasar a nivel 2 |
| 2 | `fcx:mochila_hierro` (Mochila Táctica de Hierro) | 18 | `$8,000` para pasar a nivel 3 |
| 3 | `fcx:mochila_diamante` (Mochila Táctica de Diamante) | 27 | `$22,000` para pasar a nivel 4 |
| 4 | `fcx:mochila_netherita` (Mochila Táctica de Netherita) | 36 | Nivel máximo |

- **Persistencia:** SQLite V3 por jugador en la clave `bp_inv_v1`; se guarda con opción `immediate: true` y marca `intentional` cuando queda vacía.
- **Nivel efectivo:** `max(nivel guardado, nivel de la mochila en mano, nivel de la mochila más alta del inventario)`; si el jugador lleva una mochila de nivel superior, el estado guardado se actualiza al nivel detectado.
- **Ítems bloqueados:** Shulker Boxes (cualquier variante), Bundles, cualquier `fcx:mochila_*`, libros escritos y libros para escribir; también se rechazan ítems temporales de arena con lore `§8[Arena Pirotecnia]`.
- **Serialización:** conserva `typeId`, cantidad, `nameTag`, `lore`, encantamientos y daño de durabilidad; los objetos apilables se agrupan respetando `maxAmount` del ítem.
- **Depósito y retiro atómicos:** el depósito descuenta del inventario/mano secundaria y guarda después; el retiro guarda primero y revierte si `addItem` deja sobrantes. Usa el lock en memoria `activeBackpackOps` por jugador.
- **Mejora:** cobra con `chargePlayerEconomy` (primero efectivo del scoreboard `money`; si no alcanza y la tarjeta de débito de `currency_addon` está activa, descuenta `bank_savings_v1`) y reemplaza la mochila de nivel inferior en mano, inventario o mano secundaria. Reproduce `random.levelup`, partícula `fcx:sp_pet_sparkle` y sonido `fcx.sp.backpack_open` al abrir.
- **Apertura:** usar el ítem en mano o ejecutar `/s:mochila` con al menos una mochila en inventario/mano secundaria.

### Silbato de Mascotas

- **Especies admitidas:** lobo, gato, loro, caballo, burro, mula, llama y camello (`SUPPORTED_PET_TYPES`, 8 tipos).
- **Límites:** máximo **5 mascotas guardadas** y **5 mascotas caídas** por jugador; estado en SQLite V3 bajo `pets_db_v1`.
- **Guardar:** usar el silbato agachado guarda la mascota propia observada hasta 10 bloques o la más cercana en 12 bloques; desde el menú busca mascotas propias en 12 bloques. Rechaza monturas con ítems en sus alforjas/cofre. Guarda nombre (máximo 48 caracteres), variante/marca/color disponibles, HP actual y HP máximo; luego elimina la entidad del mundo.
- **Invocar:** crea la entidad en una posición libre cercana (1.6 bloques al frente o laterales) conservando nombre, color y HP guardado, sin curación completa.
- **Llamar:** teletransporta al punto seguro junto al jugador todas las mascotas propias activas en un radio de **64 bloques**.
- **Revivir:** las mascotas propias compatibles que mueren se registran automáticamente en `fallen` (hasta 5; se conservan las más recientes). Revivir cuesta **$1,500** (efectivo o débito bancario), invoca con vida completa y reembolsa el pago si no se puede crear la entidad.
- **Efectos:** partícula `fcx:sp_pet_sparkle` y SFX `fcx.sp.pet_whistle` / `fcx.sp.pet_revive`.

## Crafteos/Uso

Todas las recetas son `minecraft:recipe_shaped`, `format_version: 1.20.10`, estación `crafting_table`. En el patrón, `·` representa una celda vacía.

| Resultado | Patrón (· = celda vacía) | Ingredientes |
|---|---|---|
| Mochila Táctica de Cuero (`fcx:mochila_cuero`) x1 | `LSL / LCL / LLL` | C=minecraft:chest, L=minecraft:leather, S=minecraft:string |
| Mochila Táctica de Hierro (`fcx:mochila_hierro`) x1 | `III / IMI / ICI` | C=minecraft:chest, I=minecraft:iron_ingot, M=fcx:mochila_cuero |
| Mochila Táctica de Diamante (`fcx:mochila_diamante`) x1 | `DDD / DMD / DDD` | D=minecraft:diamond, M=fcx:mochila_hierro |
| Mochila Táctica de Netherita (`fcx:mochila_netherita`) x1 | `·G· / NMN / ·N·` | G=minecraft:gold_ingot, M=fcx:mochila_diamante, N=minecraft:netherite_ingot |
| Silbato de Mascotas (`fcx:silbato_mascotas`) x1 | `·S· / GDG / ·B·` | B=minecraft:bone, D=minecraft:diamond, G=minecraft:gold_ingot, S=minecraft:string |

Pasos de uso:
1. Ejecutar `/s:qol` para configurar las tres utilidades; para talar, agacharse y romper el tronco con hacha; para vetas, agacharse y romper la mena con pico; para cosechar, hacer clic derecho en un cultivo maduro.
2. Craftear una mochila, abrirla con clic derecho o `/s:mochila`, depositar ítems desde inventario/mano secundaria y mejorarla desde el botón de mejora con saldo disponible.
3. Obtener el silbato, usarlo para abrir el menú de mascotas o agacharse y usarlo mirando a una mascota para guardarla; desde el menú se invoca, se llama a las cercanas o se revive una mascota caída pagando `$1,500`.

## Comandos y permisos

| Comando / Trigger | Descripción | Permiso requerido |
|---|---|---|
| `/s:qol` | Abre el menú de preferencias QoL (tala, veta, cosecha) y accesos a mochila/mascotas | `CommandPermissionLevel.Any`, solo jugadores |
| `/s:mochila` | Abre la mochila táctica de mayor nivel que lleve el jugador | `CommandPermissionLevel.Any`, solo jugadores |
| `/s:mascotas` | Abre el menú del Silbato de Mascotas (guardar, invocar, llamar, revivir) | `CommandPermissionLevel.Any`, solo jugadores |
| Uso de ítem `fcx:mochila_*` | Abre el menú de la mochila correspondiente | Cualquier jugador con la mochila |
| Uso de ítem `fcx:silbato_mascotas` | Abre el menú de mascotas; agachado guarda la mascota observada o cercana | Cualquier jugador |
| Agacharse + romper tronco con hacha | Dispara la Tala Inteligente si la preferencia está activa | Cualquier jugador con permiso de bloque |
| Agacharse + romper mena con pico | Dispara la Minería en Veta si la preferencia está activa | Cualquier jugador con permiso de bloque |
| Clic derecho en cultivo maduro | Dispara la Cosecha Rápida si la preferencia está activa | Cualquier jugador con permiso de bloque |

No se registran comandos exclusivos de administrador en este BP; los omitidos por protecciones reciben aviso por `actionBar`/mensaje.

## Compatibilidad/Dependencias

- **Versiones:** Behavior Pack `1.0.0`; Resource Pack compartido `survival_plus_rp` `1.3.0` (UUID `f31d8843-a973-4ab8-9390-ee5736f114d2`); `min_engine_version` `1.21.50`.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`.
- **Dependencias funcionales observadas en código:**
  - `protection_addon`: lectura de `protecciones_db` y llamada opcional a `globalThis.__protection_check_v1__`; si el puente no está hidratado, las operaciones de bloque se bloquean.
  - `home_spawn_addon`: coordenadas `spawn_x`, `spawn_y`, `spawn_z`, `spawn_dimension` para el radio seguro de Spawn de 36 bloques.
  - `currency_addon`: scoreboard `money`, ahorros `bank_savings` / `bank_savings_v1`, bandera `bank_debit_card_enabled_v1` y eventos `currency:sync_tx` / `currency:wealth_ping`.
  - Anticheat V2: contrato de gracia `fcx_ac_break_grace_until` (3000 ms) en property del jugador.
- **Persistencia SQLite V3:** claves `qol_prefs_v1` (por jugador), `bp_inv_v1` (por jugador) y `pets_db_v1` (por jugador).
- **Recursos compartidos:** depende de `survival_plus_rp` para iconos, partícula y SFX; el RP también lo usan `survival-world` y `survival-rpg`.

## Notas de versión

- Versión actual del BP: `1.0.0`, identificada en el manifiesto como "Survival+ Paso 1".
- El RP compartido `survival_plus_rp` está en `1.3.0` e incluye los recursos de los tres módulos Survival+.
- No existen archivos de changelog por addon en el repositorio; las mecánicas descritas corresponden al código y manifiestos vigentes de esta versión.
- La descripción del manifiesto confirma: Tala Inteligente con replanteo, Minería en Veta, Cosecha Rápida, Mochilas Tácticas de 4 niveles en SQLite V3 y Silbato de Mascotas.
