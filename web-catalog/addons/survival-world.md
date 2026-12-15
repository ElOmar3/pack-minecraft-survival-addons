---
slug: survival-world
name: FCX Survival+ Mundo (Tiendas 3D, Waystones y Cocina Gourmet)
version: 1.1.0
category: Mundo
status: estable
packs: [BP, RP]
bpUuid: "cdaec7d3-d4ef-48ba-823f-6413a747df8b"
rpUuid: "f31d8843-a973-4ab8-9390-ee5736f114d2"
minEngineVersion: "1.21.50"
sourcePaths: ["behavior_packs/survival_world_addon", "resource_packs/survival_plus_rp"]
dependencies: ["clans", "currency", "home-spawn", "protection", "survival-rpg"]
lastUpdated: 2026-12-15
---

# FCX Survival+ Mundo (Tiendas 3D, Waystones y Cocina Gourmet)

> Módulo Survival+ v1.1.0 que añade tiendas físicas 3D con pagos offline 24/7, obeliscos Waystone con control de acceso y peaje, y una estación de Cocina Gourmet 3D con 12 platillos y bebidas con buffs.

## Qué añade

- **3 estructuras 3D colocables:** `fcx:tienda_jugador` (Puesto de Tienda 3D), `fcx:obelisco_waystone` (Obelisco Waystone 3D) y `fcx:estacion_cocina` (Estación de Cocina 3D).
- **12 platillos y bebidas consumibles:** café espresso, estofado minero, ceviche del buzo, jugo tropical energético, tacos al pastor, pozole volcánico, carne asada norteña, elixir del demoledor, caldo de pollo casero, pan dulce de canela, chocolate caliente y banquete real survival.
- **Entidad 3D compartida `fcx:survival_prop`** (definida en `behavior_packs/survival_world_addon/entities/fcx_survival_prop.json`): variantes `0` tienda clásica de madera, `1` tienda premium dorada, `2` waystone de piedra rúnica cian, `3` waystone de obsidiana dorada, `4` Mesa Arcana (usada por `survival-rpg`) y `5` estación de cocina. La lógica de este addon ignora la variante `4`.
- **Recursos del RP compartido `survival_plus_rp` v1.3.0:** modelo/entidad `fcx:survival_prop` con animación, los 23 iconos de ítems de Survival+, 6 partículas (`fcx:sp_shop_coin`, `fcx:sp_waystone_warp`, `fcx:sp_kitchen_steam`, entre otras) y 12 SFX OGG Vorbis; los recursos son compartidos con `survival-utility` y `survival-rpg`.

## Mecánicas clave

### Colocación común de estructuras 3D

- Usar el ítem de estructura mirando a un bloque sólido a una distancia máxima de 5.5 bloques; la estructura se coloca sobre la cara superior del bloque apuntado, con yaw cardinal ajustado (`snapCardinalYaw`).
- Requiere que la zona tenga dos bloques de aire libres encima y que no exista otra estructura cercana (`isPlacementSpaceClear`).
- **Tiendas:** solo se permiten dentro de un claim propio o autorizado (`evaluateShopPlacementPermission`); se bloquean Spawn (radio 36), zonas admin/SafeZone, zonas comunitarias, coliseos, claims ajenos y mundo abierto sin claim.
- **Waystones y estaciones de cocina:** se permiten en claim propio/autorizado o en mundo abierto; se bloquean Spawn (radio 36), zonas admin/SafeZone, comunidad, coliseos y claims ajenos. Los operadores (`isPlayerOpSafe`) omiten estas restricciones de colocación.
- Las interacciones con entidades (`playerInteractWithEntity`) tienen debounce de 450 ms por jugador y un caché acotado a 128 entradas.

### Tiendas Físicas 3D de jugadores

- **Límite y creación:** máximo **6 tiendas por jugador** (los OP no tienen ese límite). El formulario pide estilo (Mostrador Clásico de Madera o Mostrador Premium Dorado), precio por lote (entero de `$1` a `$10,000,000`) y cantidad por venta (entero de `1` a `64`). Consume 1 `fcx:tienda_jugador`; si falla la creación de la entidad, devuelve el ítem.
- **Stock y producto:** cada tienda vende un único producto definido por su firma (`typeId`, `nameTag`, `lore`, daño de durabilidad y encantamientos). Se abastece desde inventario o mano secundaria, con cantidad elegida por slider; el stock máximo es **1728 unidades**. Se bloquean Shulker Boxes, Bundles, cualquier `fcx:mochila_*`, libros escritos/escribibles y ítems con lore `§8[Arena Pirotecnia]`.
- **Compra atómica:** el comprador no puede comprar en su propia tienda; se usan locks por tienda (`activeShopLocks`). El flujo blocks el lote por lote: verifica stock, saldo, espacio y entrega; cobra primero con `chargePlayerEconomy` (efectivo `money`; si no alcanza y `bank_debit_card_enabled_v1` está activo, débito a `bank_savings_v1`), entrega los ítems y solo entonces descuenta stock y suma `totalSoldUnits`/`totalEarned`. Cualquier fallo después del cobro dispara reembolso.
- **Compra de varios lotes:** la UI permite elegir de 1 a `min(32, floor(stock / bundleSize))` lotes por compra.
- **Pago al dueño:** si el dueño está conectado se le acredita al instante (`creditOnlinePlayer`); si está desconectado, la venta se encola en SQLite V3 (`offline_payouts_db`) con tope de historial de 20 entradas por dueño y tope de saldo al entero máximo del scoreboard. El dinero pendiente se liquida al entrar al servidor (comprobación a los 20 ticks del `playerSpawn`), al hidratar el puente (10 ticks después) y mediante el botón "Cobrar ganancias offline" de `/s:mitienda`.
- **Gestión del dueño:** abastecer, cambiar precio/lote, cambiar aspecto Clásico/Premium, retirar stock sobrante (hasta `maxAmount * 9` unidades por operación con slider) y recoger la tienda (devuelve stock restante + 1 `fcx:tienda_jugador`, exigiendo espacio suficiente).
- **Reparación:** `/s:mitienda` permite reparar o reinvocar la entidad 3D de una tienda propia si el jugador está en la misma dimensión y a 48 bloques o menos.
- **Efectos:** partícula `fcx:sp_shop_coin`, sonido `fcx.sp.shop_register` y etiqueta flotante de 3 líneas con dueño, producto/precio/lote y stock/AGOTADO.

### Red de Obeliscos / Waystones 3D

- **Límite y creación:** máximo **4 obeliscos por jugador** (los OP no tienen ese límite). Nombre saneado de 3 a 24 caracteres; estilos Piedra Rúnica Cian (`variant 2`) u Obsidiana Dorada (`variant 3`).
- **Acceso:** `Privado` (solo dueño/OP), `Solo Clan` (dueño/OP o mismo clan resuelto desde `clans_db`/tag `clan:`) o `Público` (todos). El peaje solo aplica a waystones públicos, va de `$0` a `$500` y únicamente lo pagan jugadores que no son dueños.
- **Viaje:** cooldown de **10,000 ms** por jugador (`waystoneTravelCooldowns`); bloqueado si el jugador está en combate PvP (se registra una ventana de 10,000 ms tras daño entre jugadores). El pago del peaje es atómico y se reembolsa si el destino está obstruido/peligroso o falla el teletransporte.
- **Destino seguro:** `findSafeTeleportPosition` prueba 10 desplazamientos alrededor del obelisco; exige piso sólido no peligroso y dos bloques de aire libres. Se consideran peligrosos lava, fuego, cactus y magma. Si el chunk destino aún no está cargado, teletransporta junto al obelisco y 5 ticks después recalcula la posición segura.
- **Pago al dueño del waystone:** el peaje se paga al dueño en línea o se encola en `offline_payouts_db` (compartido con las tiendas).
- **Gracia Anticheat V2:** concede `fcx_ac_move_grace_until` por **3500 ms** antes de teletransportar.
- **Gestión:** renombrar, cambiar acceso/peaje, alternar estilo visual, recoger (devuelve 1 `fcx:obelisco_waystone` si hay espacio) y reparar/reinvocar el prop a 48 bloques o menos. Cada uso incrementa `usesCount`.
- **Efectos:** partículas `fcx:sp_waystone_warp` y SFX `fcx.sp.waystone_activate` / `fcx.sp.waystone_warp`.

### Cocina Gourmet 3D

- **Límite y creación:** máximo **4 estaciones de cocina por jugador** (los OP no tienen ese límite). Consume 1 `fcx:estacion_cocina` al colocar la entidad `fcx:survival_prop` con variante `5`. El dueño u OP puede recogerla si tiene espacio y recupera 1 `fcx:estacion_cocina`; también puede reparar/reinvocar el prop a 48 bloques o menos.
- **Uso:** apuntar/interactuar con la estación abre el menú; el comando `/s:cocina` busca la estación más cercana en 6 bloques de distancia y, si no hay, abre el recetario en modo consulta. Las recetas se cocinan en porciones de **1, 4 u 8**; se validan ingredientes y espacio de salida antes de descontar de forma atómica (`consumeIngredientsAtomic`) y se respeta `maxStack` del platillo.
- **Estadísticas:** por jugador en SQLite `kitchen_cook_stats_v1` (`cookedDishes`, `cookXp` con `cookXp = dish.cookXp * porciones`); por estación se persiste `dishesCooked`. Hitos de ActionBar al alcanzar 5, 10, 25, 50, 100 y 250 platillos preparados.
- **Consumo y buffs:** al completar el uso de un platillo (`itemCompleteUse`) se aplican los efectos con un cooldown anti-spam de **2,000 ms** por jugador (caché acotada a 256 entradas). Los buffs son efectos vanilla (`haste`, `speed`, `jump_boost`, `night_vision`, `water_breathing`, `regeneration`, `fire_resistance`, `resistance`, `strength`, `saturation`, `absorption`). El caldo de pollo cura `+6 HP` y limpia `poison`, `nausea`, `weakness`, `hunger` y `wither`.
- **Sonidos/partículas:** `fcx:sp_kitchen_steam`, `fcx.sp.kitchen_cook` al cocinar y `fcx.sp.gourmet_eat` al consumir.

**Catálogo de los 12 platillos**

| Categoría | Platillo | Ingredientes por 1 porción | Efectos al consumir (duración real) | XP cocina |
|---|---|---|---|---:|
| Trabajo y Mina | Café Espresso (`fcx:cafe_espresso`) | 2× `minecraft:cocoa_beans`, 1× `minecraft:sugar`, 1× `minecraft:glass_bottle` | Prisa I (3m) + Velocidad I (1m 30s) | 10 |
| Trabajo y Mina | Estofado Minero (`fcx:estofado_minero`) | 1× `minecraft:bowl`, 1× `minecraft:cooked_beef`, 1× `minecraft:brown_mushroom`, 1× `minecraft:carrot`, 1× `minecraft:baked_potato` | Visión Nocturna (5m) + Prisa I (2m) | 15 |
| Trabajo y Mina | Ceviche del Buzo (`fcx:ceviche_buzo`) | 1× `minecraft:bowl`, 1× `minecraft:cooked_salmon`, 1× `minecraft:cooked_cod`, 1× `minecraft:kelp`, 1× `minecraft:carrot` | Respiración Acuática (4m) + Visión Nocturna (3m) | 15 |
| Trabajo y Mina | Jugo Tropical Energético (`fcx:jugo_energetico`) | 2× `minecraft:melon_slice`, 1× `minecraft:apple`, 1× `minecraft:sugar`, 1× `minecraft:glass_bottle` | Velocidad I (2m) + Salto I (2m) | 12 |
| Combate y Pirotecnia | Tacos al Pastor (`fcx:tacos_pastor`) | 2× `minecraft:wheat`, 2× `minecraft:cooked_porkchop`, 1× `minecraft:melon_slice` | Regeneración I (12s) + Velocidad I (1m) | 14 |
| Combate y Pirotecnia | Pozole Volcánico (`fcx:pozole_volcanico`) | 1× `minecraft:bowl`, 1× `minecraft:cooked_porkchop`, 2× `minecraft:wheat`, 1× `minecraft:magma_cream` | Ignífugo (4m) + Resistencia I (45s) | 18 |
| Combate y Pirotecnia | Carne Asada Norteña (`fcx:carne_asada`) | 2× `minecraft:cooked_beef`, 1× `minecraft:baked_potato`, 1× `minecraft:blaze_powder` | Fuerza I (2m) + Saturación (3s) | 18 |
| Combate y Pirotecnia | Elixir del Demoledor (`fcx:elixir_demoledor`) | 1× `minecraft:glass_bottle`, 1× `minecraft:blaze_powder`, 1× `minecraft:magma_cream`, 1× `minecraft:gold_ingot`, 1× `minecraft:redstone` | Resistencia I (1m) + Absorción I (2m) + Ignífugo (1m 30s) | 24 |
| Curación y Exploración | Caldo de Pollo Casero (`fcx:caldo_pollo`) | 1× `minecraft:bowl`, 1× `minecraft:cooked_chicken`, 2× `minecraft:carrot`, 1× `minecraft:potato` | +6 HP, limpia `poison`/`nausea`/`weakness`/`hunger`/`wither`, Regeneración I (8s) | 14 |
| Curación y Exploración | Pan Dulce de Canela (`fcx:pan_dulce`) | 2× `minecraft:wheat`, 2× `minecraft:sugar`, 1× `minecraft:egg` | Saturación (2s) + Regeneración I (10s) | 10 |
| Curación y Exploración | Chocolate Caliente (`fcx:chocolate_caliente`) | 2× `minecraft:cocoa_beans`, 1× `minecraft:sugar`, 1× `minecraft:milk_bucket`, 1× `minecraft:glass_bottle` | Absorción I (1m 30s) + Regeneración I (12s) | 14 |
| Curación y Exploración | Banquete Real Survival (`fcx:banquete_real`) | 2× `minecraft:cooked_beef`, 1× `minecraft:cooked_chicken`, 1× `minecraft:golden_apple`, 1× `minecraft:golden_carrot` | Absorción II (3m) + Regeneración II (15s) + Resistencia I (1m 30s) + Ignífugo (2m) | 30 |

## Crafteos/Uso

Todas las recetas de mesa son `minecraft:recipe_shaped`, `format_version: 1.20.10`, estación `crafting_table`. En el patrón, `·` representa una celda vacía. Los 12 platillos se cocinan desde la estación de cocina salvo café, jugo y pan dulce, que además tienen receta de mesa (los ingredientes de cocina se multiplican por 1, 4 u 8 porciones).

| Resultado | Patrón (· = celda vacía) | Ingredientes |
|---|---|---|
| Puesto de Tienda 3D (`fcx:tienda_jugador`) x1 | `RWR / GCG / PPP` | C=minecraft:chest, G=minecraft:gold_ingot, P=minecraft:oak_planks, R=minecraft:red_wool, W=minecraft:white_wool |
| Obelisco Waystone 3D (`fcx:obelisco_waystone`) x1 | `·E· / SDS / OSO` | D=minecraft:diamond, E=minecraft:ender_pearl, O=minecraft:obsidian, S=minecraft:stone_bricks |
| Estación de Cocina 3D (`fcx:estacion_cocina`) x1 | `·S· / BFB / PCP` | B=minecraft:brick_block, C=minecraft:campfire, F=minecraft:furnace, P=minecraft:oak_planks, S=minecraft:smoker |
| Café Espresso (`fcx:cafe_espresso`) x2 | `·C· / CSC / ·G·` | C=minecraft:cocoa_beans, G=minecraft:glass_bottle, S=minecraft:sugar |
| Jugo Tropical Energético (`fcx:jugo_energetico`) x2 | `·M· / SAS / ·G·` | A=minecraft:apple, G=minecraft:glass_bottle, M=minecraft:melon_slice, S=minecraft:sugar |
| Pan Dulce de Canela (`fcx:pan_dulce`) x3 | `·S· / WEW / ·S·` | E=minecraft:egg, S=minecraft:sugar, W=minecraft:wheat |

Pasos de uso:
1. Craftear el ítem de estructura y usarlo mirando a un bloque sólido a menos de 5 bloques. Las tiendas exigen un claim propio/autorizado; los waystones y estaciones pueden colocarse en claim propio o mundo abierto fuera de zonas bloqueadas.
2. En una tienda propia, interactuar para abastecer producto, fijar precio/lote, cambiar aspecto, retirar stock o recoger la tienda. Como comprador, interactuar para comprar 1 lote o varios.
3. En un waystone, interactuar para viajar a un destino accesible o administrar nombre, acceso, peaje, estilo y recogida. `/s:waystones` abre el directorio y la lista de obeliscos propios.
4. Cocinar en la estación colocada eligiendo categoría, platillo y porciones 1/4/8; `/s:cocina` abre el recetario o la estación cercana (hasta 6 bloques). Consumir los platillos aplica los buffs con cooldown de 2 s.

## Comandos y permisos

| Comando / Trigger | Descripción | Permiso requerido |
|---|---|---|
| `/s:mitienda` | Abre "Mis Tiendas Físicas 3D": cobra ganancias offline pendientes, muestra detalle y permite reparar/reinvocar el prop a 48 bloques | `CommandPermissionLevel.Any`, solo jugadores |
| `/s:waystones` | Abre el directorio de la red de Waystones y la gestión de obeliscos propios | `CommandPermissionLevel.Any`, solo jugadores |
| `/s:cocina` | Abre el recetario o la estación de cocina más cercana en 6 bloques | `CommandPermissionLevel.Any`, solo jugadores |
| Uso de ítems de estructura | Coloca tienda, waystone o estación de cocina tras validar permisos | Cualquier jugador con espacio y permiso de zona |
| Interacción con `fcx:survival_prop` | Abre la tienda, waystone o cocina asociada (ignora la variante 4 de `survival-rpg`) | Cualquier jugador |
| Gestión de tienda/waystone propia | Abastecer, editar precio/acceso, retirar stock, recoger o reparar | Dueño del registro u OP (`PlayerPermissionLevel.Operator` / `isOp`) |

No hay comandos adicionales de administrador registrados; los OP pueden omitir límites de cantidad y restricciones de colocación, y recoger estaciones de cocina.

## Compatibilidad/Dependencias

- **Versiones:** Behavior Pack `1.1.0`; Resource Pack compartido `survival_plus_rp` `1.3.0` (UUID `f31d8843-a973-4ab8-9390-ee5736f114d2`); `min_engine_version` `1.21.50`.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`.
- **Integraciones observadas en código:**
  - `protection_addon`: `protecciones_db` para permisos de colocación (fail-closed si el puente no está hidratado) y validación de zonas.
  - `home_spawn_addon`: coordenadas de Spawn (`spawn_x`, `spawn_y`, `spawn_z`, `spawn_dimension`) para el radio bloqueado de 36 bloques.
  - `currency_addon`: scoreboard `money`, débito con `bank_debit_card_enabled_v1`, ahorros `bank_savings_v1`, eventos `currency:sync_tx` / `currency:wealth_ping` para pagos y liquidaciones.
  - `clans_addon`: `clans_db` y propiedad `clan_key`/tag `clan:` para acceso "Solo Clan" a waystones.
  - `survival_rpg_addon`: comparte la entidad `fcx:survival_prop` y la variante 4 (Mesa Arcana); este addon ignora la variante 4 en sus interacciones.
  - Anticheat V2: ventana `fcx_ac_move_grace_until` de 3500 ms tras teletransporte por waystone.
- **Persistencia SQLite V3:** claves `player_shops_db`, `waystones_db`, `offline_payouts_db`, `kitchen_stations_db`, `kitchen_cook_stats_v1`; el catálogo de platos y reglas viven en `CookingGourmetLogic.js`.
- **Recursos compartidos:** `survival_plus_rp` provee la entidad, animación, iconos, partículas y SFX usados por los tres módulos Survival+.

## Notas de versión

- Versión actual del BP: `1.1.0` ("Survival+ v1.1.0: Tiendas Físicas 3D offline 24/7, Red de Obeliscos / Waystones 3D y Estación de Cocina Gourmet 3D con 12 platillos y buffs útiles en SQLite V3").
- El RP compartido `survival_plus_rp` está en `1.3.0` e incorpora los recursos 3D, iconos, partículas y SFX de los tres módulos Survival+.
- No hay changelog histórico por addon en el repositorio; el detalle corresponde al código vigente de la versión actual.
- `fcx:survival_prop` es una definición única en este BP; `survival-rpg` reutiliza la variante `4` sin duplicar la entidad.
