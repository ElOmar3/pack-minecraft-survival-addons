# AGENTS.md — Guía Técnica para Agentes de IA

Este documento define la arquitectura, contratos críticos, reglas obligatorias de código y flujos de verificación del repositorio `pack-minecraft-survival-addons`. Todo agente o colaborador automatizado debe respetar estas reglas antes de editar archivos o generar commits.

---

## 1. Resumen del Proyecto y Stack

- **Plataforma objetivo:** Minecraft Bedrock Dedicated Server (**BDS 1.26.x**, probado en `1.26.60.0`+).
- **Script API:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0` (ES Modules, **cero toggles experimentales**).
- **Composición de la suite:**
  - **31 Behavior Packs** en `behavior_packs/` registrados en `world_config/world_behavior_packs.json` y `manifest_addons.json`.
  - **3 Resource Packs** en `resource_packs/` (`christmas_event_rp`, `pyro_combat_rp` y `survival_plus_rp`) registrados en `world_config/world_resource_packs.json` y `manifest_addons.json`.
- **Persistencia (Puente SQLite V3 — cero `dynamicProperties`):**
  - El almacenamiento persistente corre fuera de LevelDB mediante SQLite en modo WAL (`bridge/sqlite-daemon.js`, `bridge/database.js`).
  - Los addons emiten guardados por `console.log("[SQLITE_SAVE_V1] ...")` y reciben rehidratación segura del demonio vía `scriptevent` (`sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete`), rechazando cualquier evento originado por un jugador (`event.sourceEntity?.typeId === "minecraft:player"`).
  - El bloque compartido de persistencia se sincroniza con `tools/sync-shared.js`. No introducir `world.setDynamicProperty` ni `player.setDynamicProperty` para estado persistente de negocio.
- **Despliegue y empaquetado:**
  - `install.sh`: despliega `behavior_packs/`, `resource_packs/`, `world_behavior_packs.json` y `world_resource_packs.json` hacia el servidor BDS preservando secretos locales.
  - `tools/build-mcpacks.js`: genera `.mcpack` de Behavior Packs y Resource Packs omitiendo archivos sensibles.

---

## 2. Archivos y Zonas Sensibles (NO tocar sin solicitud explícita)

### Secretos y aprovisionamiento local
- **`behavior_packs/fcx_limited_admin/scripts/config/OwnerProvisioning.js`**:
  - **NUNCA** leer, imprimir, modificar ni agregar a Git.
  - Está excluido intencionalmente en `.gitignore`, `tools/build-mcpacks.js` y `install.sh`. Solo `OwnerProvisioning.example.js` forma parte del repositorio público.

### Claves y contratos inter-addon (NO renombrar ni cambiar semántica)
- **Economía y emisión diaria:** `money`, `bank_vault`, `emission_day`, `emission_earned`.
- **Economía estacional aislada:** `candy_canes` (nunca mezclar ni convertir directamente a `money`).
- **Estado global y progresión compartida:** `is_blood_moon`, `playtime_state_v1`, `extra_zones_shared`, `extra_homes_shared`.
- **Eventos de sincronización:** `clans:sync_coliseums`, `navidad:open_menu`, `crates:give_navidad_key`.

### Módulo Independiente de Combate Pirotécnico (`pyro_combat_addon` `v1.5.0` + `pyro_combat_rp` `v1.4.0`)
- **Addon independiente del ecosistema (BP #28 + RP #2):** **50 explosivos y armas pirotécnicas destructivas** con física por tick (12 base: `fcx:cara_diablo`, `fcx:garra_tigre`, `fcx:bomba_napalm`, `fcx:mina_cebollon`, `fcx:bazuca_cohete`, `fcx:trabuco_chispas`, `fcx:vela_belica`, `fcx:buscapies_cazador`, `fcx:barril_polvora`, `fcx:manojo_dinamita`, `fcx:mortero_artilleria`, `fcx:bateria_caos_50`; + 10 Fase 2: `fcx:bomba_cegadora`, `fcx:granada_criogenica`, `fcx:bomba_impulso`, `fcx:torpedo_agua`, `fcx:carga_c4_polvora`, `fcx:detonador_remoto`, `fcx:taladro_tunel`, `fcx:torito_infernal`, `fcx:lluvia_cohetes`, `fcx:bateria_apocalipsis_150`; + 10 Fase 3 Arsenal Prohibido: `fcx:bomba_singularidad`, `fcx:cohete_tormenta`, `fcx:bomba_sismica`, `fcx:tornado_fuego`, `fcx:rayo_orbital`, `fcx:bomba_antigravedad`, `fcx:geiser_magma`, `fcx:esfera_plasma`, `fcx:enjambre_cohetes`, `fcx:bateria_supernova_300`; + 9 Fase 4A Furia Cinética: `fcx:rueda_catalina`, `fcx:dragon_fuego`, `fcx:prisma_laser`, `fcx:cohete_helice`, `fcx:bomba_toxica`, `fcx:lluvia_meteoros`, `fcx:mina_catapulta`, `fcx:bomba_domino`, `fcx:bomba_crono`; + 9 Fase 4B Autónomos, Caos Festivo y Hito 50: `fcx:dron_kamikaze`, `fcx:bomba_portal`, `fcx:torreta_pirotecnica`, `fcx:pinata_explosiva`, `fcx:cadena_tesla`, `fcx:disco_sierra`, `fcx:ventisca_glacial`, `fcx:fiesta_confeti`, `fcx:bateria_armagedon_500`), entidad compartida 3D `fcx:pyro_combat_prop` (`variant 0..43`, 27 animaciones, atlas `128x256`), 20 partículas (`1.10.0`) y 32 SFX custom OGG Vorbis (`sounds/fcx/pc/*.ogg`, `22050 Hz` mono).
- **Rebalanceo Letal «Modo Terror» (`PyroLethalityLogic.js`):** 4 Tiers de penetración anti-armadura (`30%`, `45%`, `60%` + `weakness`/`wither` `2s`, `75%`) aplicados con desfase de `1 tick` anti-i-frames, desgaste controlado de armadura (`2..8` pts respetando `unbreaking`), **Candado Tótem de Inmortalidad** (limita `override` a `>= 1 HP` y remata en el siguiente tick con `entityExplosion` para no matar a través del Tótem), acoplamiento real con *Blindaje Anti-Pólvora* (`fcx_rpg_blast_resist` hasta `45%`) y multiplicador admin en `/s:caos` (`Clásico 1.0x` / `Letal 1.5x` / `Brutal 2.0x` en `fcx_pc_lethality_mode`).
- **Arena PvP Auto-Regenerable (`/s:arena`, `PyroArenaLogic.js`):** volumen acotado (`<= 64,000` bloques), snapshot RLE compacto por paleta (`400` bloques/tick), restauración diferencial por lotes (`160` bloques/tick sin lag), kits temporales con lore `§8[Arena Pirotecnia]` (`>= 6` ranuras libres, bloqueados en mochilas/tiendas 3D y limpiados al morir/salir/reconectar), excepción controlada solo en estado `ACTIVE` y dentro del borde interior (margen `1` bloque), premios unificados (`$1,500` victoria + `$300` baja vía `currency:wealth_ping`) y Top 10 persistidos en SQLite V3 (`pyro_arena_config_v1`, `pyro_arena_snapshot_v1`, `pyro_arena_stats_v1`).
- **Seguridad y respeto estricto de protecciones y clanes:** fuera de Arena `ACTIVE`, toda detonación pasa por `safeDestructiveExplosion(dim, pos, opts)` y todo efecto exótico pasa por `canApplyExoticEffect(dim, pos, actor, target, opts)` (con rayos centralizados exclusivamente en `spawnProtectedLightningBolt()` y defensa aliada vía `areSameClan(playerA, playerB)` para Torreta y Dron), consultando `protecciones_db` (`protection_addon` fail-closed), el punto Spawn (`home_spawn_addon`), inmunidad PvP de novatos (`newbie_addon`), clanes (`clans_addon`), mascotas domesticadas (`minecraft:tameable`), `GameMode` y los toggles admin en `/s:caos` (`fcx_pc_block_break`, `fcx_pc_player_damage`). En zonas protegidas o Spawn solo dispara efectos/explosión cosmética (`breaksBlocks: false`, `causesFire: false`, `0` daño) y avisa por `actionBar`.
- **Límites globales:** `MAX_ACTIVE_COMBAT_PROJECTILES = 12`, `MAX_ACTIVE_MINES = 16`, `MAX_ACTIVE_CATAPULTS = 12`, `MAX_ACTIVE_BARRELS = 20`, `MAX_ACTIVE_C4_PER_PLAYER = 6`, `MAX_ACTIVE_C4_GLOBAL = 24`, `MAX_ACTIVE_INFERNAL_TORITOS = 1`, `MAX_ACTIVE_AIRSTRIKES = 1`, `MAX_ACTIVE_SINGULARITIES = 1`, `MAX_ACTIVE_STORMS = 1`, `MAX_ACTIVE_TORNADOES = 1`, `MAX_ACTIVE_ORBITALS = 1`, `MAX_ACTIVE_WHEELS = 2`, `MAX_ACTIVE_DRAGONS = 1`, `MAX_ACTIVE_PRISMS = 1`, `MAX_ACTIVE_TOXIC_CLOUDS = 2`, `MAX_ACTIVE_METEOR_SHOWERS = 1`, `MAX_ACTIVE_CHRONO_DOMES = 1`, `MAX_ACTIVE_DRONES = 2`, `MAX_ACTIVE_PORTALS = 1`, `MAX_ACTIVE_TURRETS = 2`, `MAX_ACTIVE_PINATAS = 2`, `MAX_ACTIVE_BLIZZARDS = 1`, `MAX_ACTIVE_SAWBLADES = 3`, `MAX_ACTIVE_CHAOS_CAKES = 1` (compartido entre `bateria_caos_50`, `bateria_apocalipsis_150`, `bateria_supernova_300` y `bateria_armagedon_500`).
- **Generadores y validador:** `tools/generate-pyro-combat-assets.py`, `tools/generate-pyro-combat-sfx.py`, `tools/validate-pyro-combat-pack.mjs`.

### Módulo Survival+ (`survival_utility_addon` + `survival_world_addon` + `survival_rpg_addon` + `survival_plus_rp`, `v1.3.0`)
- **Paso 1 — `survival_utility_addon` (`v1.0.0`, BP #29) + `survival_plus_rp` (RP #3):**
  - **Tala Inteligente con replanteo automático (`MAX_TREE_LOGS = 48`, lotes `8`/tick)**, **Minería en Cadena / Vetas (`MAX_VEIN_ORES = 28`, lotes `6`/tick, Silk Touch + Fortune)** y **Cosecha Rápida** configurable por jugador (`/s:qol`), validando `protecciones_db` y Spawn en cada bloque y activando `fcx_ac_break_grace_until` en Anticheat V2.
  - **Mochilas Tácticas Mejorables (`/s:mochila` y `fcx:mochila_*`, 4 niveles: 9 → 18 → 27 → 36 ranuras)** con serialización segura (encantamientos, lore y durabilidad), bloqueo de ítems anidados (`shulker_box`, `bundle`, `fcx:mochila_*`, libros escritos), persistencia SQLite V3 (`bp_inv_v1`) con guard anti-wipe en `bridge/database.js` y mejoras atómicas vía `money`/`currency_addon`.
  - **Silbato de Mascotas (`/s:mascotas` y `fcx:silbato_mascotas`):** guardar (`MAX_STORED_PETS = 5`), invocar, llamar activas (64b) y revivir mascotas caídas (`MAX_FALLEN_PETS = 5`, `$1,500`) en SQLite V3 (`pets_db_v1`), partícula emisiva `fcx:sp_pet_sparkle` y 4 SFX OGG Vorbis (`sounds/fcx/sp/*.ogg`, `22050 Hz` mono).
- **Paso 2 y Cocina Gourmet 3D — `survival_world_addon` (`v1.1.0`, BP #30) + `survival_plus_rp` (`v1.3.0`):**
  - **Tiendas Físicas 3D de Jugadores (`fcx:tienda_jugador`, `/s:mitienda`):** mostradores 3D en entidad compartida `fcx:survival_prop` (`v0` Clásico Madera / `v1` Premium Dorado), texto flotante de 3 líneas, límite `MAX_SHOPS_PER_PLAYER = 6`, restricción estricta a claims propios/autorizados (`protecciones_db`), bloqueo anti-dupe de ítems anidados, compras atómicas con lock por tienda y pagos 24/7 (directos si está conectado u offline vía `offline_payouts_db` liquidados al entrar).
  - **Red de Obeliscos / Waystones 3D (`fcx:obelisco_waystone`, `/s:waystones`):** obeliscos `v2` Piedra Rúnica Cian / `v3` Obsidiana Dorada con cristal flotante animado (`waystone_crystal_float`), acceso `Privado` / `Solo Clan` (vía `areSameClan`) / `Público` con peaje (`$0–$500`), destino seguro anti-sofocación, cooldown 10s + bloqueo PvP y ventana `fcx_ac_move_grace_until` (`3500ms`) en Anticheat V2.
  - **Cocina Gourmet 3D (`fcx:estacion_cocina`, `/s:cocina`, `CookingGourmetLogic.js`):** variante `v5` de `fcx:survival_prop` con tapa vibrante (`kitchen_pot_simmer`), límite `MAX_KITCHENS_PER_PLAYER = 4` en `kitchen_stations_db` (SQLite V3 Anti-Wipe), recetario vivo de **12 platillos/bebidas consumibles** (`can_always_eat: true`, `1.21.50`) cocinables en `1`/`4`/`8` porciones, cooldown `2.0s`, curación y limpieza de negativos (`fcx:caldo_pollo`) y buffs vanilla 100% compatibles con Anticheat V2 (`speed`/`jump_boost`/`haste` máx. `amp 0`) + compatibilidad con Mochilas y Tiendas 3D.
- **Paso 3 — `survival_rpg_addon` (`v1.0.0`, BP #31) + `survival_plus_rp` (`v1.2.0`):**
  - **Mesa Arcana & Desencantador 3D (`fcx:mesa_arcana`, `/s:arcana`):** `variant 4` de entidad única `fcx:survival_prop` (sin duplicar definición en BPs, ignorada por `survival_world_addon` cuando `variant === 4`), libro rúnico flotante animado (`arcane_book_float`), límite `MAX_ARCANE_TABLES_PER_PLAYER = 3` en `arcane_tables_db` (SQLite V3 `{ immediate: true }`). Permite encantar (tope `3` encantamientos custom, subida I→II→III, descuento `-35%` opcional con `fcx:esencia_arcana`), aplicar `fcx:pergamino_arcano` y extraer encantamientos vanilla (`minecraft:enchanted_book` + `1` esencia bonus) o custom (`fcx:pergamino_arcano`) de forma atómica (`$350`).
  - **10 Encantamientos Custom en `lore` verificable (`§d✦ Nombre I/II/III`):** *Imán I*, *Auto-Fundición I* (sin doble-drop con Minería en Veta y respetando Fortune/Silk Touch), *Sabiduría I–III*, *Blindaje Anti-Pólvora I–III*, *Vampirismo I–II*, *Cazador de Hordas I–III*, *Paso Veloz I* (Speed I nativo Anticheat V2), *Pluma Real I–II*, *Reconstrucción I–II* y *Toque Vital I–II*.
  - **Árbol de 6 Habilidades Pasivas RPG (`/s:habilidades`, `/s:rpg`, niveles `1..25`):** *Minería*, *Tala y Granja*, *Combate*, *Defensa*, *Agilidad* e *Ingeniería y Pólvora* persistidas en SQLite V3 (`rpg_skills_db`) con anillo anti-exploit `PlacedBlockRingBuffer(500)`, flush batched cada `18s` (inmediato al subir nivel o salir), Top 10 RPG y acoplamiento real en `pyro_combat_addon` vía `fcx_rpg_blast_resist` (tope `0.45` daño / `0.40` knockback) y `fcx_rpg_gunpowder_save_chance` (hasta `25%`).
  - **Assets y protección SQLite V3 acumulados:** atlas `128x128` `survival_plus_atlas.png` (`28` tiles en uso para `v0..v5`), `23` ítems/íconos `16x16`, `6` partículas `1.10.0`, `12` SFX OGG Vorbis (`75.32 KB` totales en `sounds/fcx/sp/`), protección en `lag_cleaner_addon`, `shop_addon` y guard anti-wipe en `bridge/database.js` (`bp_inv_`, `pets_db_`, `player_shops_db`, `waystones_db`, `offline_payouts_db`, `kitchen_stations_db`, `rpg_skills_db`, `arcane_tables_db`).
- **Generadores, validadores y tests:** `tools/generate-survival-plus-assets.py`, `tools/generate-survival-plus-sfx.py`, `tools/validate-survival-plus-pack.mjs`, `tools/test-survival-utility.js`, `tools/test-survival-world.js`, `tools/test-cooking-gourmet.js`, `tools/test-survival-rpg.js`.

### Módulos de seguridad core
- `behavior_packs/anticheat_addon/` (**Anticheat V2 `v1.1.0`**): arquitectura *event-driven* + muestreo escalonado (`5 ticks` movimiento, `20 ticks` round-robin inventario de 1–2 jugadores, sonda TPS O(1) con auto-pausa `20t` si `dt > 90ms`), 6 módulos toggleables en SQLite V3 (`/s:anticheat`, `/s:acdebug`), modos `MONITOR`/`BALANCEADO`/`ESTRICTO`, decaimiento `-1 VL / 30s` y API cross-addon de ventanas de gracia (`player.setDynamicProperty("fcx_ac_move_grace_until", ts)` y `"fcx_ac_break_grace_until"`). Verificado con `tools/test-anticheat-v2.js` y `tools/test-anticheat-phase2.js`.
- `behavior_packs/antidupe_addon/`
- `behavior_packs/fcx_limited_admin/`
- `behavior_packs/protection_addon/`

Cualquier cambio en estos módulos requiere validación explícita con sus scripts de prueba en `tools/test-*.js` y revisión de permisos/anti-bypass.

---

## 3. Reglas Obligatorias de Código (Bedrock 2.11.0 + TPS / Seguridad)

### Compatibilidad estricta con `@minecraft/server` 2.11.0
1. **APIs prohibidas:**
   - **NO** usar `world.beforeEvents.chatSend` (usar `customCommandRegistry` en `system.beforeEvents.startup`).
   - **NO** usar `world.beforeEvents.playerLeave` si se requiere cleanup seguro (manejar estado en `afterEvents.playerLeave` o limpieza diferida).
   - **NO** llamar `.isValid()` como método; en `2.11.0` es una propiedad booleana (`Boolean(entity?.isValid)` / `Boolean(player?.isValid)`).
2. **APIs nativas en lugar de comandos:**
   - Usar `player.addEffect(...)` en lugar de `runCommand("effect ...")`.
   - Usar `player.setGameMode(...)` en lugar de `runCommand("gamemode ...")`.
3. **Formularios UI (`@minecraft/server-ui` 2.3.0):**
   - Toda apertura de `ActionFormData`, `ModalFormData` o `MessageFormData` debe pasar por un wrapper seguro (`safeOpenForm`) que:
     - Valide `Boolean(player?.isValid)` antes y después de `.show(player)`.
     - Reintente de forma acotada ante `FormCancelationReason.UserBusy`.
     - Maneje explícitamente `response.canceled` (invocando `onCancel` o liberando locks) para evitar bloqueos al cerrar con `ESC`.

### Rendimiento (TPS en servidores 24/7)
- **Prohibido** ejecutar `dimension.getEntities()` sin filtros dentro de loops periódicos. Usar filtros (`type`, `location`, `maxDistance`), índices en memoria (`Map` por ID) o `world.getEntity(id)`.
- Escalonar spawns masivos o barridos pesados en lotes distribuidos por tick (`system.runInterval` / `system.runTimeout`).
- Aplicar límites tipo **LRU** (eviction acotada) en cachés de bloques, coordenadas o entidades para evitar fugas de memoria.
- Aplicar **dirty-check** antes de escribir en scoreboards o actualizar `nameTag` para evitar tráfico redundante de red.

### Seguridad y Economía
- Toda recompensa o ingreso en `money` debe pasar por `reserveEmission()` para respetar el techo diario anti-inflación (`emission_day` / `emission_earned`).
- Toda compra, transferencia o retiro debe **revalidar el saldo en vivo** inmediatamente antes de descontar y entregar (operación atómica con locks por jugador cuando aplique).
- **Nunca** hardcodear gamertags como administradores ni aceptar `GameMode.creative` como sustituto de permisos OP/admin. Validar siempre mediante `PlayerPermissionLevel.Operator` o tags/roles autorizados.
- En listeners de `scriptEventReceive` privilegiados (SQLite, llaves de crates, recompensas), rechazar siempre invocaciones de jugadores (`if (event.sourceEntity?.typeId === "minecraft:player") return;`) y emitir desde servidor con `system.sendScriptEvent(...)`.

---

## 4. Arquitectura del Evento Navideño (Modular y Reversible)

El evento de Navidad fue diseñado para ser 100% autocontenido, ligero para clientes móviles y desactivable al finalizar la temporada sin afectar la economía ni el progreso del survival.

### Resource Pack (`resource_packs/christmas_event_rp/`, v1.11.0)
- **Peso total:** `< 2.0 MB` (~1.70 MB optimizado) y **cero toggles experimentales**.
- **Accesorios 3D reales sobre 62 mobs vanilla (Overlay por 2.º Render Controller):**
  - `render_controllers/fcx_mob_christmas_3d.render_controllers.json` (`controller.render.fcx_xmas_3d`, `controller.render.fcx_xmas_3d_adult` y `controller.render.fcx_xmas_3d_climate`) usando `part_visibility` interno (`!query.is_invisible` / `!query.is_invisible && !query.is_baby`) y soporte nativo para variantes climáticas 1.26 (`Array.fcx_geos[v.index]` en `chicken` y `cow` para `temperate`/`warm`/`cold`), con material aislado (`Material.fcx_xmas_3d = "entity_alphatest"`), atlas pixel-art `textures/entity/fcx/mob_christmas_accessories.png` (`128x128`) y `models/entity/fcx_mobs_christmas_3d.geo.json` (geometrías acopladas a la cadena exacta de huesos vanilla con holgura real para capas `hat` infladas y Enderman sin clipping).
  - Incluye 35 mobs con **Gorro de Santa 3D**, 5 con **Moño de Regalo 3D** (`creeper` con cintas laterales, `ghast`, `slime`, `magma_cube`, `shulker`), 21 con **Cuernos de Reno + Nariz Roja 3D** (incluyendo `rabbit`, `wolf`, `cow` en 3 variantes climáticas, `pig`, `sheep`, `fox`, `cat`, `horse_v3`, `donkey_v3`, `mule_v3`, `llama`, `camel`, `goat`, etc.) y 1 diseño festivo de acebo/moño para `witch`.
- **Política anti-skins rotas en `textures/entity/`:** prohibido pintar UVs heurísticos; todos los animales y mobs emisivos/secundarios conservan su textura vanilla 100% intacta y solo lucen su accesorio 3D. Se conservan los 4 cofres festivos (`chest/*`) y 10 bufandas/cintas corporales verificadas matemáticamente contra el cubo `"body"` de su `.geo.json`.
- **15 Bloques Decorativos 3D Colocables (`format_version: "1.21.50"`, rotables en 4 direcciones):**
  - `fcx:christmas_tree` (Árbol de Navidad 3D iluminado, `light_emission: 10`), `fcx:christmas_lights` (Luces Navideñas 3D, `light_emission: 13`, sin colisión), `fcx:christmas_wreath` (Corona Navideña 3D, `light_emission: 4`), `fcx:christmas_stocking` (Bota Navideña 3D), `fcx:gift_decor_block` (Regalo Decorativo 3D, `light_emission: 2`), `fcx:nutcracker_decor` (Cascanueces 3D), `fcx:snowman_decor` (Muñeco de Nieve Mini 3D, `light_emission: 2`), `fcx:candy_cane_lamp` (Poste de Bastón Luminoso, `light_emission: 14`), `fcx:candle_centerpiece` (Centro de Mesa con Velas, `light_emission: 10`), `fcx:christmas_fireplace` (Chimenea Navideña 3D, `light_emission: 14`), `fcx:christmas_sleigh` (Trineo de Santa 3D, `light_emission: 2`), `fcx:santa_mailbox` (Buzón de Santa 3D interactivo, `light_emission: 3`), `fcx:posada_table` (Mesa de Posada 3D, `light_emission: 5`), `fcx:snow_globe` (Esfera de Nieve 3D, `light_emission: 8`) y `fcx:star_of_bethlehem` (Estrella de Belén 3D, `light_emission: 15`, sin colisión).
  - Geometrías en `models/blocks/*.geo.json` estrictamente dentro de `X/Z [-15..15]`, `Y [0..23]`, `collision_box`/`selection_box` dentro de `[-8..8, 0..16, -8..8]`, `minecraft:geometry: { identifier }`, `minecraft:display_name` (string plano), registradas en `textures/terrain_texture.json` y `blocks.json`.
- **Atmósfera Navideña del Mundo:** faroles festivos (`lantern.png`, `soul_lantern.png` preservando los 3 frames verticales `16x48`), pastel navideño con acebo (`cake_*.png`), galleta vanilla con chispas (`items/cookie.png`), hojas de abeto escarchadas (`leaves_spruce*.tga/.png` compatibles con biome tint), copos de nieve definidos (`environment/weather.png`) y halo invernal en luna llena (`environment/moon_phases.png`).
- **Modelos 3D y entidades cliente propias:**
  - `fcx:santa_hat`: geometría 3D + attachable equipable en cabeza (`models/entity/fcx_santa_hat.geo.json`, `attachables/fcx_santa_hat.attachable.json`).
  - `fcx:christmas_gift`: caja de regalo 3D con 3 variantes de textura (`red`, `green`, `ice`), animación flotante/rotatoria y render controller por `query.variant`.
  - `fcx:santa_npc`: NPC Santa Claus 3D con barba, gorro y saco en espalda, más animaciones idle/look.
  - `fcx:pirotecnia_stall`: Entidad 3D compuesta del **Puesto de Pirotecnia Mexicana «El Puesto de Don Cohete» (Fase 9C v1.10.0)** (~2.6×2.5×1.7 bloques, atlas único `128x128` `pirotecnia_stall.png` con recortes `entity_alphatest`), integrando mostrador con faldón festivo, estantes traseros con cajas de pólvora, toldo inclinado a rayas, papel picado, linternas cálidas, letrero "COHETES", mercancía 3D real (Batería, Volcán, Brujitas, Cohetes y Rehilete) y al NPC artesanal Don Cohete con animaciones `idle_ambient`, `head_look` y `wave_greet` (`animation_controllers/fcx_pirotecnia_stall.animation_controllers.json`).
  - `fcx:frost_golem_boss`, `fcx:krampus_boss` y `fcx:snow_colossus_boss`: 3 Jefes 3D Navideños 2.0 (`128x128` pixel-art por pieza, 7 huesos jerárquicos, animaciones `idle`/`walk`/`attack`/`look_at_target` mejoradas + 6 partículas custom de combate `.particle.json` `1.10.0`): "Rey de la Escarcha" (750 HP, ~2.8 bloques), "Krampus Navideño" (680 HP, ~2.4 bloques) y "Coloso de Nieve" (850 HP, ~2.9 bloques).
  - `fcx:firework_prop`: Entidad 3D ligera multipropósito para Pirotecnia Mexicana 2.0 y Cohetes Navideños (6 variantes por `query.variant` y 3 modos físicos `mode_thrown`/`mode_rocket`/`mode_castle`: Cebollita arrojadiza, Paloma/Cohetón arrojadizo, Cohete Navideño, Castillo Pirotécnico Chico ~2.4b, Castillo Mediano ~3.6b y Castillo Grande ~5.0b con texturas `128x128` y ruedas contra-rotatorias animadas + corona 3D) + 10 partículas custom (`.particle.json` `1.10.0`) usando `textures/particle/fcx_spark.png`.
  - `fcx:firework_cake`: Entidad 3D dedicada para **5 Baterías Pirotécnicas 3D por Niveles** (`query.variant` `0..4`, atlas compartido `128x256` `firework_cakes.png`, animaciones `idle_fuse` y `firing` por `query.mark_variant == 1`): `fcx:bateria_chica` (100 Tiros, 3x3), `fcx:bateria_mediana` (200 Tiros, 5x5 + asas), `fcx:bateria_grande` (300 Tiros, cajón madera + abanico), `fcx:bateria_suprema` (500 Tiros, 3 módulos + fan racks + corona + consola) y la exclusiva **`fcx:bateria_imperial_1000` (1,000 Tiros**, 4 módulos + tarima oro + placa `1000` + 3 filas de abanico) + **9 partículas emisivas `particles_add` con `MolangVariableMap`** (`fcx:fw_comet_trail`, `fcx:fw_point_star`, `fcx:fw_willow_drop`, `fcx:fw_strobe_flash`, `fcx:fw_crackle_pop`, `fcx:fw_ground_mine`, `fcx:fw_burst_flash`, `fcx:fw_glitter_tail`, `fcx:fw_color_shift`).
  - `fcx:firework_feria_prop`: Entidad 3D dedicada para la **Gran Feria Pirotécnica Mexicana (Fase 9B v1.9.0)** en 11 variantes (`query.variant` `0..10`, atlas compartido `128x128` `firework_feria.png`, animaciones `wheel_spin`/`bee_spin`/`torito_charge`/`fuse_shake`): Volcán Dorado, Rehilete/Rueda de Santa Catarina, Metralleta 24 Tiros, Mortero Calibre Grueso, Torito de Feria 3D + 6 arrojadizos 3D (Huevo de Codorniz, Bomba de Humo, Buscapiés, R-15, Abejita, Estroboscópica) + **3 partículas dinámicas con `MolangVariableMap`** (`fcx:fw_color_smoke`, `fcx:fw_fountain_spark`, `fcx:fw_shock_ring`) + **banco de 20 SFX custom OGG Vorbis** (16 de Baterías/Shows + 4 de Feria en `sounds/fcx/fw/*.ogg`, `sounds/sound_definitions.json`).
  - `fcx:pinata_estrella`: Piñata Mexicana de 7 Picos colgante 3D con animación `idle` de balanceo y `hit` de sacudida (`query.variant`).
- **42 ítems pixel-art (`16x16` RGBA):** los 27 de Fases 1–9A más los 15 nuevos de la Gran Feria Pirotécnica 9B (`fcx:brujita`, `fcx:huevo_codorniz`, `fcx:bomba_humo`, `fcx:buscapies`, `fcx:paloma_r15`, `fcx:abejita`, `fcx:flash_strobe`, `fcx:vela_romana`, `fcx:chiflador`, `fcx:mortero_mano`, `fcx:volcan_dorado`, `fcx:rehilete`, `fcx:metralleta`, `fcx:tubo_mortero`, `fcx:torito_feria` y `fcx:luz_bengala` mejorada) (`textures/items/` + `textures/item_texture.json`), todos con `minecraft:display_name`, más la partícula `fcx:confetti_burst.particle.json`.
- **Traducciones (RP y BP, UTF-8 sin BOM):** `texts/languages.json`, `texts/es_MX.lang`, `texts/es_ES.lang` y `texts/en_US.lang` con claves duales (`item.fcx:xxx` y `item.fcx:xxx.name`, `tile.fcx:xxx.name`, `entity.fcx:xxx.name`).

### Generadores reproducibles
- `tools/generate-christmas-mob-textures.py`: genera los 4 cofres festivos y las 10 texturas corporales verificadas por cubo `"body"` desde `bedrock-samples` (descarga temporal en `.tmp/`, nunca commitear `.tmp/`), eliminando cualquier heurística 2D para garantizar cero skins rotas.
- `tools/generate-christmas-mobs-3d.py`: genera el overlay 3D para los 62 mobs vanilla (`fcx_mob_christmas_3d.render_controllers.json`, atlas `128x128` `mob_christmas_accessories.png`, `fcx_mobs_christmas_3d.geo.json`, los 62 `entity/*.entity.json` parcheados y preview isométrico local en `docs/`).
- `tools/generate-christmas-hero-assets.py`: genera por código (Python + `Pillow`) los 4 ítems `16x16`, geometrías `.geo.json`, texturas 3D, attachables, animaciones, render controllers y traducciones del RP.
- `tools/generate-christmas-decor-blocks.py`: genera los 5 bloques decorativos 3D colocables (BP `blocks/*.json`, RP `models/blocks/*.geo.json`, texturas `64x64`, `terrain_texture.json` y `blocks.json`).
- `tools/generate-christmas-world-textures.py`: genera las texturas de atmósfera invernal del mundo (faroles, pastel, galleta, hojas de abeto escarchadas biome-tint safe, nieve y luna invernal) desde `bedrock-samples`.
- `tools/generate-christmas-boss.py`: genera el Mini-Jefe 3D `fcx:frost_golem_boss` (BP `entities/fcx_frost_golem_boss.json`, RP geometría `128x128`, textura pixel-art, animaciones, render controller y entidad cliente).
- `tools/generate-christmas-extra-bosses.py`: genera los 2 Mini-Jefes 3D adicionales `fcx:krampus_boss` y `fcx:snow_colossus_boss` (BP `1.21.0`, RP `128x128` pixel-art per-face UV, animaciones, render controllers, traducciones duales y preview QA).
- `tools/generate-christmas-boss-vfx.py`: genera las 6 partículas de combate de Jefes 2.0 (`fcx:boss_telegraph_ice`, `fcx:boss_telegraph_fire`, `fcx:boss_shockwave_frost`, `fcx:boss_coal_burst`, `fcx:boss_blizzard_vortex`, `fcx:boss_phase_aura`), actualiza las animaciones expresivas y rebalancea los 3 BP de jefes.
- `tools/generate-christmas-fireworks.py`: genera los 7 ítems de Pirotecnia Mexicana 2.0 + Cohetes Navideños (incluidos Castillos Chico, Mediano y Grande), 10 partículas `.particle.json`, entidad 3D `fcx:firework_prop` (6 variantes + 3 modos físicos), 7 recetas de crafteo y traducciones.
- `tools/generate-christmas-posada-assets.py`: genera la Piñata de 7 Picos (`fcx:pinata_estrella`), 4 bloques decorativos 3D (`nutcracker_decor`, `snowman_decor`, `candy_cane_lamp`, `candle_centerpiece`), 6 comidas de Posada Mexicana, 11 recetas de crafteo y traducciones.
- `tools/generate-christmas-decor-pack2.py`: genera 6 bloques decorativos 3D adicionales (`christmas_fireplace`, `christmas_sleigh`, `santa_mailbox` interactivo, `posada_table`, `snow_globe`, `star_of_bethlehem`), 5 ítems interactivos (`christmas_bell`, `frost_snowball`, `confetti_cannon`, `snow_wand`, `christmas_music_box`), partícula `fcx:confetti_burst`, 9 recetas de crafteo y traducciones.
- `tools/generate-christmas-firework-cakes.py`: genera las 5 Baterías Pirotécnicas 3D (`fcx:firework_cake` en 5 variantes incl. `fcx:bateria_imperial_1000` + atlas `128x256` + animaciones `idle_fuse`/`firing`), 9 partículas emisivas `particles_add` con `MolangVariableMap`, 5 ítems (`bateria_chica`/`mediana`/`grande`/`suprema`/`imperial_1000`), 5 recetas escalonadas, traducciones duales y preview QA en `docs/qa_audit/phase9_imperial_1000_cakes.png`.
- `tools/generate-christmas-firework-sfx.py`, `tools/generate-christmas-feria-sfx.py` y `tools/generate-christmas-firework-sfx-v2.py`: sintetizan y re-masterizan el banco de **20 SFX custom OGG Vorbis** (16 SFX de Baterías + 4 de Feria, `22050 Hz` mono, `-1.0 dBFS`, ~191 KB totales) en `sounds/fcx/fw/*.ogg` y actualizan `sounds/sound_definitions.json`.
- `tools/generate-christmas-feria-9b.py`: genera la **Gran Feria Pirotécnica Mexicana (Fase 9B v1.9.0)**: entidad `fcx:firework_feria_prop` (11 variantes 3D + atlas `128x128` + 4 animaciones), 3 partículas dinámicas con `MolangVariableMap`, 16 íconos `16x16` + ítems BP `1.21.50`, 12 recetas crafteables, traducciones duales y panel QA en `docs/qa_audit/phase9b_feria_pirotecnia.png`.
- `tools/generate-christmas-pirotecnia-stall.py`: genera el **Puesto 3D de Pirotecnia Mexicana «El Puesto de Don Cohete» (Fase 9C v1.10.0)**: entidad compuesta `fcx:pirotecnia_stall` (atlas `128x128` + geometría + 3 animaciones + animation controller + render controller + BP `1.21.0` persistente/invulnerable/interactivo + traducciones duales + panel QA en `docs/qa_audit/phase9c_pirotecnia_stall.png`).

### Behavior Pack (`behavior_packs/christmas_event_addon/`)
- **Economía aislada:** scoreboard `candy_canes` independiente de `money` y `emission_earned`, con tope diario anti-granjas AFK (`150`/día) en drops de combate, acumulado histórico `earned` en SQLite (`christmas_candy_stats_v1`) sincronizado al scoreboard `fcx_bastones_top` y vista Top 10 en `/s:navidad`.
- **Hub Navideño (`/s:navidad`):** accesible vía comando custom, `scriptevent navidad:open_menu` o clic en `fcx:santa_npc`.
- **Calendario de Adviento (24 días):** estado persistido en SQLite (`christmas_advent_v1`) con guardado atómico antes de entrega e hitos especiales (días 5, 10, 12, 15, 20 y 24).
- **Tienda de Bastones:** compra de ítems navideños y Llave Navideña, más canje asimétrico de bastones físicos a saldo.
- **Consumibles e ítems interactivos:** `fcx:candy_cane` y `fcx:christmas_cookie` con efectos vía `player.addEffect(...)`; `fcx:christmas_gift_item` con consumo atómico de 1 unidad y loot ponderado.
- **Airdrops 3D de Santa (`fcx:christmas_gift`):** programador automático cada 50 minutos, búsqueda sin lag con `getTopmostBlock`, reclamo atómico con lock por entidad y limpieza automática a los 15 minutos.
- **3 Jefes Navideños 2.0 en Rotación (`BOSS_ROSTER`: `fcx:frost_golem_boss` 750 HP, `fcx:krampus_boss` 680 HP, `fcx:snow_colossus_boss` 850 HP):** invocables desde selector en Panel Admin o programados cada 180 min (TTL 25 min, máx. 1 activo), con **3 fases** (`100%–70%` / `70%–35% Despertar` / `<35% Furia Final`), escalado grupal anti-zerg (`>= 3` jugadores), **mecánica anti-camper** contra torres (`dy >= 3.2`), habilidades telegrafiadas no destructivas con ActionBar + partículas custom + `EntityDamageCause.entityAttack` respetando `GameMode`, y botín escalado por puesto (Top 1 MVP con Llave Navideña garantizada + premio temático, Top 2–3 y participantes `>= 30` daño).
- **Sistema Social "Amigo Secreto / Buzón" (`christmas_mailbox_v1`):** envío/recepción de regalos envueltos con dedicatoria (opción anónima), límite de 20 pendientes por buzón, cooldown de 30s, blindaje anti-dupeo (bloquea shulkers, bundles, cheques y llaves), entrega/descuento atómicos y acceso directo al interactuar con el bloque 3D `fcx:santa_mailbox` (`playerInteractWithBlock`, debounce 15 ticks).
- **5 Ítems Interactivos Festivos ("Juguetes e Interactivos", 100% no destructivos):** `fcx:christmas_bell` (escala de 8 notas según ángulo de vista + repique de 3 notas agachado), `fcx:frost_snowball` (proyectil de nieve con estela y `slowness` I 3s sin daño letal), `fcx:confetti_cannon` (cono frontal de `fcx:confetti_burst`), `fcx:snow_wand` (nube cosmética de nieve 3.5s sin modificar bloques + `speed` I agachado) y `fcx:christmas_music_box` (menú con 3 villancicos en radio 12: *Jingle Bells*, *Noche de Paz*, *Campanas de Posada* + silenciar, con lock por zona).
- **Bienvenida Navideña «Laniatek Server's», Música y Nevada Global Opcional:** al entrar (`initialSpawn`, delay 35 ticks, cooldown 120s, unificada sin duplicado con `home_spawn_addon`), muestra título + subtítulo en pantalla, banner de 4 líneas, lluvia ligera de copos y arreglo musical navideño de 2 voces (`welcome_song`, ~5.5s, 0 KB extra, respetando toggle de ambiente y previsualizable desde Panel Admin); nieve personal de 3 niveles en SQLite (`OFF` / `Eventos y Spawn` / `Nevada Global`).
- **Pirotecnia Mexicana 2.0 + Castillos y 5 Baterías 3D de 100 a 1,000 Tiros (100% no destructivos):** 7 ítems base (`fcx:cebollita`, `fcx:coheton_mexicano`, `fcx:luz_bengala`, `fcx:christmas_firework`, y 3 castillos 3D) + **5 Baterías Pirotécnicas 3D (`fcx:bateria_chica` 100 tiros ~32s, `fcx:bateria_mediana` 200 tiros ~48s, `fcx:bateria_grande` 300 tiros ~65s, `fcx:bateria_suprema` 500 tiros ~90s con anuncio global, y la exclusiva `fcx:bateria_imperial_1000` de 1,000 tiros en 8 actos ~2m15s con anuncio épico, contador por acto en `nameTag` y bloqueo exclusivo `MAX_ACTIVE_IMPERIAL = 1`)** impulsadas por un **Motor de 24 Diseños Gigantes de Fuegos Artificiales** (15 potenciados + `crossette_split`, `kamuro_curtain`, `saturn_ring`, `double_break`, `tourbillon_spinner`, `horsetail_cascade`, `crown_diadem`, `bowtie_butterfly`, `mega_salute_flash`) + **10 patrones de trayectoria** (`I`, `V`, `W`, `FAN_5`, `FAN_7`, `Z_SWEEP_FAST`, `CROSS_X`, `SPIRAL_RING`, `DOUBLE_WAVE`, `SALVO_BARRAGE`) + **24+ paletas RGB dinámicas** (bicolor, tricolor, camaleón `fcx:fw_color_shift` y degradado arcoíris angular) + presupuesto dinámico por tick (`PARTICLE_TICK_BUDGET`) + limitador de voces de audio + 16 SFX dedicados (`sounds/fcx/fw/*.ogg`), límites anti-lag globales (`MAX_ACTIVE_FIREWORKS = 6`, `MAX_ACTIVE_CASTLES = 2`, `MAX_ACTIVE_CAKES = 2`, `MAX_ACTIVE_IMPERIAL = 1`), cooldowns escalonados (`30s`/`45s`/`60s`/`90s`/`180s`), consumo atómico con rollback y recetas de crafteo.
- **Gran Feria Pirotécnica Mexicana 9B (16 Pirotecnias Reales + Torito 3D, 100% no destructivo):** arrojadizos con física de rebote (`fcx:brujita`, `fcx:huevo_codorniz`, `fcx:bomba_humo`, `fcx:buscapies`, `fcx:paloma_r15`, `fcx:abejita`, `fcx:flash_strobe`), de mano (`fcx:vela_romana` 8 tiros, `fcx:luz_bengala` 10s arcoíris al agachar, `fcx:chiflador`, `fcx:mortero_mano` reutilizable con 6 diseños de Fase 9A), de piso 3D (`fcx:volcan_dorado`, `fcx:rehilete`, `fcx:metralleta` 24 tiros, `fcx:tubo_mortero` mega-bomba a 24b) y **`fcx:torito_feria` 3D** (16s de embestidas por terreno válido + chispas + gran final tricolor), con límites globales (`MAX_ACTIVE_THROWABLES_9B = 10`, `MAX_ACTIVE_GROUND_FX_9B = 4`, `MAX_ACTIVE_TORITOS = 1`, `MAX_ACTIVE_HANDHELD_FX = 6`), 3 submenús en `/s:navidad` y **Kit Gran Feria 9B** en Panel Admin.
- **Puesto 3D de Pirotecnia «El Puesto de Don Cohete» (Fase 9C v1.10.0):** entidad compuesta interactiva `fcx:pirotecnia_stall` (debounce 15 ticks, saludo animado `wave_greet` + `actionBar` + `note.bell`) con catálogo completo de las 26 pirotecnias por categoría + **4 Combos de Fiesta exclusivos (-15% ahorro: Bolsa Callejera, Pack Posada Familiar, Pack Gran Feria Mexicana y Pack Show Supremo)**, selector de cantidad (`ModalFormData`) y **pago dual atómico con rollback** (**Bastones `candy_canes`** o **Dinero `$` `money`** sin conversión entre divisas), ambiente nocturno TPS-safe cada `110 ticks` (2 chispas doradas si hay jugador `< 14b`), bloque de luz cálida reversible (`minecraft:light_block_12`, coordenadas persistidas en SQLite `christmas_stall_lights_v1`) y submenú **Puesto de Pirotecnia (Spawn)** en Panel Admin (colocar alineado al eje cardinal, girar 90° y retirar limpiando entidad + luz).
- **Posada Mexicana (Piñata de 7 Picos + 6 Comidas):** Piñata colgante rompible a 6 golpes (`MAX_ACTIVE_PINATAS = 4`, cooldown 10s, lluvia de dulces + bono `15–25` bastones en radio 8, expiración 5 min) y 6 comidas con buffs nativos (`ponche_navideno`, `chocolate_caliente`, `bunuelo`, `tamal_navideno`, `pavo_horneado`, `rosca_reyes` con 25% de probabilidad de "Muñequito" + anuncio global + tamal + 10 bastones con cooldown 20s).

### Contratos `scriptevent`
- `navidad:open_menu`: abre el Hub Navideño para el jugador indicado (disparado por `core_commands_addon` y `home_spawn_addon`).
- `crates:give_navidad_key`: emite 1 Llave de Crate Navideño con ID único anti-dupeo desde `crates_addon` (debe dispararse server-side con `system.sendScriptEvent` pasando `player.id` o `player.name`).

### Cómo activar o desactivar la temporada (ej. en enero)
1. **Apagar los 6 hooks reversibles** cambiando `const CHRISTMAS_EVENT_ENABLED = true;` a `false` en:
   - `behavior_packs/core_commands_addon/scripts/main.js` (botón y ruta `/s:navidad` en el menú principal).
   - `behavior_packs/home_spawn_addon/scripts/main.js` (delegación limpia de bienvenida al evento navideño en `initialSpawn` y enrutamiento de NPCs con `"santa"`).
   - `behavior_packs/crates_addon/scripts/main.js` (tipo de cofre/llave `"navidad"` y listener `crates:give_navidad_key`).
   - `behavior_packs/lag_cleaner_addon/scripts/main.js` (protección de entidades `fcx:santa_npc` / `fcx:pirotecnia_stall` / `fcx:christmas_gift` / `fcx:frost_golem_boss` / `fcx:krampus_boss` / `fcx:snow_colossus_boss` / `fcx:firework_prop` / `fcx:firework_cake` / `fcx:firework_feria_prop` / `fcx:pinata_estrella` e ítems `fcx:*`).
   - *(Antes de desactivar en enero)* usar `/s:navidad` → Panel Admin → **Puesto de Pirotecnia (Spawn)** → **Retirar Puesto cercano** para eliminar cada `fcx:pirotecnia_stall` y restaurar su `minecraft:light_block_12` a aire dejando el Spawn intacto.
   - `behavior_packs/shop_addon/scripts/main.js` (categoría `"Navidad"` solo compra con los 57 ítems/bloques/juguetes/pirotecnia 2.0/baterías/gran feria 9B/posada `fcx:*`).
   - `behavior_packs/currency_addon/scripts/main.js` (sidebar navideño compacto alternando cada 12s entre `BANCA` y `BASTONES` vía `fcx_bastones_top`).
2. **Retirar el BP y RP del mundo** (sin afectar al resto de los 26 addons):
   - Quitar la entrada de `christmas_event_addon` (`b0c9ebbf-946a-4bc3-8f34-8e8f82c983a7`) de `world_config/world_behavior_packs.json`.
   - Quitar la entrada de `christmas_event_rp` (`d4e4083d-a51a-4e31-944d-287d76d882c7`) de `world_config/world_resource_packs.json`.
   - Opcionalmente conservar los ítems en inventario si deseas que los jugadores mantengan recuerdos, o mantener solo el RP/BP si prefieres que sigan visibles.

---

## 5. Comandos de Validación Obligatorios antes de cualquier Commit

Ejecutar estas comprobaciones antes de preparar un commit:

```bash
# 1. Sintaxis de todos los scripts JS modificados
node --check behavior_packs/<addon>/scripts/main.js

# 2. Validación JSON de manifests y configuraciones de mundo
node -e 'for (const f of ["manifest_addons.json","world_config/world_behavior_packs.json","world_config/world_resource_packs.json"]) JSON.parse(require("fs").readFileSync(f,"utf8")); console.log("JSON OK");'

# 3. Sintaxis del instalador Linux
bash -n install.sh

# 4. Validación estructural y Microsoft Creator Tools del pack navideño (obligatorio al editar assets 3D/texturas)
node tools/validate-christmas-pack.mjs --mct
# (Además, al modificar modelos 3D o texturas, inspeccionar visualmente los renders locales en docs/ antes de hacer push)

# 5. Empaquetado (cuando se modifiquen packs o manifests)
node tools/build-mcpacks.js

# 6. Revisión estricta de archivos staged (NUNCA usar git add . ni git add -A)
git diff --cached --name-only
```

### Política de Git para este repositorio público
- Usar siempre `git add <rutas explícitas>` y confirmar con `git diff --cached --name-only` que:
  - **Nunca** se incluye `OwnerProvisioning.js`.
  - **Nunca** se incluyen carpetas temporales (`.tmp/`) ni reportes/previews locales en `docs/` no solicitados.
  - **Nunca** se filtran rutas locales de máquina, IPs privadas, webhooks ni credenciales.

---

## 6. Sincronización con la Web Oficial (`web-catalog/`)

- **Web oficial:** `https://fcx-bedrock-addons.pages.dev/` (proyecto **FCX Bedrock Addons** en Cloudflare Pages, desplegado desde `ElOmar3/fcx-bedrock-addons-web`).
- **Mecanismo:** cualquier `push` a `master` que modifique rutas dentro de `web-catalog/**` dispara automáticamente `.github/workflows/sync-web-deploy.yml`, que valida `web-catalog/catalog.json` y ejecuta el Deploy Hook de Cloudflare Pages (`secrets.CF_PAGES_DEPLOY_HOOK_URL`) para recompilar la web sin tocar el repositorio web.

### Cuándo SÍ actualizar `web-catalog/`

Actualizar la documentación pública cuando el cambio:
- Agrega, renombra o elimina un Behavior Pack o Resource Pack.
- Cambia una versión en `manifest.json` o `manifest_addons.json`, o cambia `min_engine_version`.
- Cambia comandos, permisos, crafteos, ítems, bloques, precios, topes, cooldowns, recompensas, mecánicas visibles al jugador o dependencias entre addons.
- Cambia requisitos de instalación, Script APIs o configuración del puente SQLite (reflejarlo en `web-catalog/installation.md`).
- Corrige un bug o discrepancia que ya estaba documentada en la ficha del addon.

### Cuándo NO tocar `web-catalog/`

No modificar `web-catalog/` en refactors internos, limpieza de código, comentarios o ajustes internos que no alteren comportamiento, comandos, valores, versiones ni compatibilidad. Evitar deploys innecesarios de la web.

### Protocolo obligatorio cuando aplica

1. Ejecutar `node scripts/export-web-catalog.mjs` para sincronizar versiones, UUIDs y dependencias reales desde los manifests y el código.
2. Actualizar únicamente las fichas afectadas en `web-catalog/addons/<slug>.md` leyendo siempre el código real. Respetar `web-catalog/addons/_TEMPLATE.md`: 6 secciones `##` en orden, solo encabezados `#`/`##`/`###` (sin `####`), sin HTML crudo fuera de código y sin emojis.
3. Si cambió la funcionalidad principal del addon, actualizar su `summary` en `web-catalog/catalog.json` (150–220 caracteres, sin saltos de línea).
4. Si cambiaron la instalación o los requisitos, actualizar `web-catalog/installation.md`.
5. Registrar los cambios en `web-catalog/changelog.md` y agregar un bloque corto (máx. 10 líneas) al inicio de `web-catalog/WEB_DELTA.md`.
6. Al hacer commit y `git push origin master`, incluir los archivos afectados de `web-catalog/` (omitiendo siempre `docs/` y `mcpacks/`) e informar al usuario si se disparará el redeploy automático de la web o si los cambios fueron internos y no requirieron actualización web.
