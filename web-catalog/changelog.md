# Historial de versiones — FCX Bedrock Addons

Historial reconstruido a partir de `git log` (68 commits entre el 2026-11-07 y el 2026-12-15), `manifest_addons.json` y los manifiestos de los packs. El repositorio local no contiene tags; desde `v1.12.0` la versión oficial de la suite es `manifest_addons.json.release_version` y la automatización `.github/workflows/auto-release.yml` publica el tag y la release cuando ese valor cambia. Las versiones `v1.1.0` a `v1.11.0` corresponden a los bumps explícitos de `christmas_event_addon` / `christmas_event_rp` registrados en los mensajes de commit y en sus manifiestos antes de existir `release_version`. Los commits anteriores a `v1.1.0`, sin número de release asignado, se agrupan como hitos iniciales con la fecha real de su commit.

## Hitos iniciales (sin versión de release registrada) — 2026-11-07 a 2026-12-08

### 2026-11-07 — Base de 26 addons, migración a BDS 1.26.x y SQLite V3

- **Añadido:** commit inicial `eacd1a0` con 26 Behavior Packs: `anticheat`, `antidupe`, `auction-house`, `block-audit`, `blood-moon`, `camera-follower`, `casino`, `clans`, `core-commands`, `crates`, `currency`, `fcx-limited-admin`, `home-spawn`, `horde-event`, `jobs`, `lag-cleaner`, `mining-fever`, `newbie`, `protection`, `quests`, `ranks`, `rewards`, `server-boosters`, `shop`, `trade` y `warps`.
- **Cambiado:** auditoría y migración a BDS `1.26.x` con Script API `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0` (`e496b18`); normalización de comandos a español mexicano/neutro en `block-audit`, `core-commands`, `crates`, `fcx-limited-admin`, `home-spawn`, `horde-event`, `mining-fever`, `protection`, `trade` y `warps` (`3d3b972`); corrección de sintaxis de registro de comandos en `crates`, `warps`, `protection` y `home-spawn` (`25e6345`).
- **Añadido:** fases de mejoras `002e9e8`, `16c517d` y `639054f`: seguridad y onboarding en `anticheat`, `fcx-limited-admin`, `newbie`, `protection` y `trade`; progresión, economía y PVE en `auction-house`, `casino`, `horde-event`, `jobs` y `quests`; niveles de clan, precios flotantes de tienda, rachas de 30 días y rangos en `clans`, `core-commands`, `ranks`, `rewards` y `shop`.
- **Añadido:** guía de jugadores `GUIA_JUGADORES.md` y menús/ayuda en español (`11393c2`); puente SQLite V3 con demonio WAL, batching atómico, chunking, respaldos en caliente y documentación (`468d92e`); guía exhaustiva de 26 addons, manual de administración y generador de tokens (`47ac3c6`); licencia MIT inicial, `.gitignore` endurecido y verificación de cero filtraciones (`3275d82`).

### 2026-11-11 a 2026-11-13 — Endurecimiento del puente, seguridad y rendimiento

- **Cambiado:** Fase 1 de normalización del puente (`2f3efe9`): gating por `sync_complete`, versionado de escrituras, modo degradado, demonio con `--auto-restart` y `.mcpack` POSIX con exclusión de secretos y verificación de paridad (`antidupe`, `auction-house`, `camera-follower`, `core-commands`, `quests`, `trade`, `warps` y `bridge`).
- **Corregido:** Fase 2 (`041f2c5`): autoridad por token sin fallback de tags en `fcx-limited-admin`, anticheat indexado por XUID con combat-log y `bans_db` (`anticheat`), relay de bans y tumbas por XUID (`home-spawn`), bloqueo de préstamos y atomicidad en `currency`, purga selectiva en `lag-cleaner` y `jobs`; `OwnerProvisioning.js` sale del índice de Git y solo se distribuye la plantilla de ejemplo.
- **Cambiado:** Fase 3 (`16011b8`): reconexión y reembolso atómico en `casino`, liderazgo y anti-farm en `clans`, SSOT de playtime para `ranks` y `rewards`, `recordMarketSupply` en `shop`, recompensas de horda por kill de jugador en `horde-event`, `/delhome` en `home-spawn`, namespaces y búfer circular de auditoría en `block-audit`; ajustes en `blood-moon`, `newbie`, `server-boosters` y `shop`.
- **Cambiado:** Fase 4 (`b84a97b`): caché de identidad de zonas y marcadores con throttling de partículas en `protection`, pre-filtro O(1) en `crates`, TTL de llaves/facturas y LRU de menas en `mining-fever`, y `ErrorReporter` canónico sin telemetría muerta en 22 packs.
- **Corregido:** valor por defecto seguro de `OwnerProvisioning.js` inyectado en `.mcpack` desde la plantilla `OwnerProvisioning.example.js` (`90d5646`) y definición faltante de `isDoorOrGateBlock` en `protection` (`e713a48`, 2026-11-13).

### 2026-12-08 — Hotfixes bloques 1-4 y fases navideñas 5a-6b

- **Corregido:** bloque 1 de hotfixes críticos de runtime, UI y despliegue (`03dad77`) en `anticheat`, `auction-house`, `core-commands`, `currency`, `horde-event`, `mining-fever`, `ranks` y `trade`; bloque 2 de blindaje anti-exploits, protecciones y control de emisión (`2f78540`) en `anticheat`, `auction-house`, `blood-moon`, `casino`, `clans`, `crates`, `currency`, `horde-event`, `jobs`, `protection`, `quests` y `rewards`; bloque 3 de optimización MSPT, cachés LRU y estabilidad UI/eventos (`2ccae30`) en `auction-house`, `blood-moon`, `camera-follower`, `clans`, `home-spawn`, `horde-event`, `lag-cleaner`, `newbie`, `quests` y `server-boosters`; bloque 4 de limpieza de código muerto y ajustes de seguridad/UI (`23311fb`) en `antidupe`, `block-audit`, `blood-moon`, `clans`, `fcx-limited-admin`, `jobs`, `quests`, `shop` y `warps`.
- **Añadido:** base navideña `christmas_event_addon` y `christmas_event_rp` `v1.0.0` (`bc65428`, `9a9116e`, `ed6c5fc`) con hooks reversibles `CHRISTMAS_EVENT_ENABLED` en `core-commands`, `crates`, `home-spawn` y `lag-cleaner`: texturas navideñas para mobs vanilla, ítems y entidades custom, lógica de Adviento, tienda de bastones, economía aislada `candy_canes` y accesorios 3D en mobs (`c09176c`).
- **Añadido:** fase 6a (`55bbbae`, `46014e9`) con bloques decorativos 3D iluminados y atmósfera invernal del mundo; fase 6b (`ad011c0`) con el jefe 3D `fcx:frost_golem_boss` ("Rey de la Escarcha"), Amigo Secreto, jingles navideños y nevada global; guía `AGENTS.md` y README navideño (`816069d`).
- **Corregido:** cierre de `handleClanCommand` en `clans`, colisión de `s:desvetar` y conteo dinámico en `install.sh` (`86db6ca`, 2026-12-09, sin bump de versión).

## v1.1.0 — 2026-12-09

### Añadido

- Fase 6c de Navidad (`2b63906`): bloques 3D visibles, `display_name` en español, integración con `shop_addon`, recetas de crafteo y rediseño de mobs 3D; suben `christmas_event_addon` y `christmas_event_rp` a `1.1.0` y se actualiza `manifest_addons.json`.

### Corregido

- Fase 6c (`2b63906`): corrección de bloques 3D visibles, nombres en español y recetas de crafteo, con rediseño de mobs 3D en `christmas_event_addon`, `christmas_event_rp`, `shop_addon` y `manifest_addons.json`.

## v1.1.1 — 2026-12-09

### Corregido

- Corrección de alineación 3D, auditoría visual/MCT y polish hero en `christmas_event_addon` y `christmas_event_rp` (`05f8ef5`); `display_name` string plano en bloques 3D, guardrail del validador y limpieza de packs en `install.sh` (`69d34bc`).

## v1.2.0 — 2026-12-09

### Añadido

- Fase 7a (`c725068`): corrección de mobs para `1.26` (zombi, creeper, variantes climáticas y enderman) y Pirotecnia Mexicana con cebollita, cohetón mexicano, luz bengala, cohete navideño y castillos pirotécnicos; afecta a `christmas_event_addon`, `christmas_event_rp`, `lag_cleaner_addon`, `shop_addon` y `manifest_addons.json`.

## v1.3.0 — 2026-12-09

### Añadido

- Fase 7b (`cb7055c`): piñata de 7 picos interactiva (`fcx:pinata_estrella`), 4 bloques decorativos 3D (cascanueces, muñeco de nieve, poste de bastón luminoso y centro de velas), 6 comidas de Posada Mexicana, 11 recetas y corrección adicional de enderman; actualiza `christmas_event_addon`, `christmas_event_rp`, `lag_cleaner_addon`, `shop_addon` y `manifest_addons.json`.

## v1.4.0 — 2026-12-09

### Añadido

- Fase 7c (`93650ed`): jefes 3D `fcx:krampus_boss` ("Krampus Navideño") y `fcx:snow_colossus_boss` ("Coloso de Nieve"), polish de la Posada 3D y rotación de los 3 jefes (`fcx:frost_golem_boss`, `fcx:krampus_boss`, `fcx:snow_colossus_boss`) en `christmas_event_addon`, `christmas_event_rp`, `lag_cleaner_addon`, `manifest_addons.json` y `world_config`.

## v1.5.0 — 2026-12-09

### Añadido

- Fase 8a (`f432de0`): pirotecnia arrojadiza y castillos pirotécnicos 3D por niveles (Chico, Mediano y Grande) con la entidad `fcx:firework_prop`, modos físicos de proyectil/cohete/castillo, partículas custom y recetas; actualiza `christmas_event_addon`, `christmas_event_rp`, `lag_cleaner_addon`, `shop_addon`, `manifest_addons.json` y `world_config`.

## v1.6.0 — 2026-12-09

### Añadido

- Fase 8b (`7c95698`): jefes navideños 2.0 con 3 fases, habilidades telegrafiadas, escalado grupal anti-zerg y anti-camper (`fcx:frost_golem_boss` 750 HP, `fcx:krampus_boss` 680 HP, `fcx:snow_colossus_boss` 850 HP) más bienvenida musical "Laniatek Server's", partículas de combate y actualización de `home_spawn_addon` y `christmas_event_rp`.

## v1.7.0 — 2026-12-09

### Añadido

- Fase 8c (`5cb64dc`): 6 bloques decorativos 3D adicionales (chimenea, trineo, buzón de Santa interactivo, mesa de posada, esfera de nieve y estrella de Belén), 5 ítems interactivos (campana, bola de nieve, cañón de confeti, varita de nieve y caja musical navideña), partícula `fcx:confetti_burst` y 9 recetas; actualiza `christmas_event_addon`, `christmas_event_rp`, `lag_cleaner_addon`, `shop_addon`, `manifest_addons.json` y `world_config`.

### Corregido

- Nieve global visible y rehidratación compatible con `/reload` (`8ece121`); regalo de Santa clickable, sidebar navideño compacto con bastones y corrección de desbordamiento de bienvenida (`78e14bf`, también en `currency_addon`); interacción nativa de mano vacía y clic en el buzón `fcx:santa_mailbox` (`074b91d`).

## v1.8.0 — 2026-12-09

### Añadido

- Fase 9a (`2bb5b42`): 5 baterías pirotécnicas 3D por niveles con la entidad `fcx:firework_cake`, motor de 15 diseños de fuegos artificiales, 5 ítems y recetas, y 9 partículas emisivas con `MolangVariableMap`; añade banco de 8 SFX custom OGG Vorbis e integración por capas (`a3bf298`); actualiza `christmas_event_addon`, `christmas_event_rp`, `lag_cleaner_addon`, `shop_addon`, `manifest_addons.json` y `world_config`.

## v1.9.0 — 2026-12-09

### Añadido

- Fase 9b (`a1c3c17`): Gran Feria Pirotécnica Mexicana con 16 pirotecnias físicas 3D, Torito de Feria 3D, entidad `fcx:firework_feria_prop` de 11 variantes, 3 partículas dinámicas, 16 íconos/ítems, recetas y SFX de feria; actualiza `christmas_event_addon`, `christmas_event_rp`, `lag_cleaner_addon`, `shop_addon`, `manifest_addons.json` y `world_config`.

## v1.10.0 — 2026-12-09

### Añadido

- Fase 9c (`b793338`): Puesto 3D de Pirotecnia Mexicana "El Puesto de Don Cohete" (`fcx:pirotecnia_stall`) con NPC interactivo, animaciones, catálogo de 26 pirotecnias, 4 combos con descuento y pago dual con `candy_canes` o `money`; ambiente nocturno TPS-safe, luz cálida reversible persistida en SQLite (`christmas_stall_lights_v1`) y submenú admin para colocar, girar y retirar el puesto; actualiza `christmas_event_addon`, `christmas_event_rp`, `lag_cleaner_addon`, `manifest_addons.json` y `world_config`.

## v1.11.0 — 2026-12-09

### Añadido

- Ampliación pirotécnica (`ac25ffd`): baterías de 100 a 500 tiros y batería imperial exclusiva `fcx:bateria_imperial_1000` de 1,000 tiros, 24 diseños gigantes, 10 trayectorias, 24+ paletas dinámicas y 16 SFX OGG de baterías; límite `MAX_ACTIVE_IMPERIAL = 1`; actualiza `christmas_event_addon` (`v1.11.0`), `christmas_event_rp` (`v1.11.0`), `lag_cleaner_addon`, `shop_addon`, `manifest_addons.json` y `world_config`.

## Hitos de endurecimiento previos a v1.12.0 (sin bump de versión) — 2026-12-10 a 2026-12-14

- **Corregido:** bloqueo de fuego, mecheros, fireballs y propagación en safezones `adminproteger` (`f187c74`, `protection_addon`).
- **Cambiado:** endurecimiento del puente SQLite V3, protección de zonas y guía al reiniciar BDS y corrección de hallazgos de auditoría en los 27 Behavior Packs entonces existentes y `bridge/` (`49e961b`): bloqueo de eventos `sqlite:*` de jugadores, gating y reintentos, protección de zonas/guía tras reinicio y ajustes en `newbie`, `protection`, `rewards`, `casino`, `antidupe` y `auction-house`.
- **Cambiado:** README con el ecosistema de 27 addons, arquitectura SQLite y catálogo modular (`86e315e`); CI de release automatizado con validaciones, empaquetado y publicación en GitHub Actions (`bdce978`).
- **Añadido:** `pyro_combat_addon` `v1.0.0` y `pyro_combat_rp` (`9a3e2d6`, 2026-12-14): nuevo addon de pirotecnia clandestina destructiva con 12 explosivos 3D, 8 SFX OGG, física por tick y protección de claims; actualiza `lag_cleaner_addon`, `shop_addon`, `manifest_addons.json` y `world_config`. Este commit es la base del addon que se versiona como release en `v1.12.0`.

## v1.12.0 — 2026-12-14

### Añadido

- Primera release con `release_version: "1.12.0"` en `manifest_addons.json` (`4dff42a`): fase 2 de `pyro_combat_addon` `v1.1.0` y `pyro_combat_rp` con 10 explosivos tácticos, C4 remoto, Torito Infernal, batería Apocalipsis 150, nuevas armas/ítems, recetas, partículas y SFX; actualiza `lag_cleaner_addon`, `shop_addon`, `manifest_addons.json` y `world_config`.

### Cambiado

- Se estrena la automatización de release (`auto-release.yml`) que detecta `release_version`, valida, empaqueta y publica el tag `v1.12.0`.

## v1.13.0 — 2026-12-14

### Añadido

- Fase 3 "Arsenal Prohibido" (`cfd175d`): `pyro_combat_addon` `v1.2.0` y `pyro_combat_rp` incorporan 10 pirotecnias exóticas 3D (bomba singularidad, cohete tormenta, bomba sísmica, tornado de fuego, rayo orbital, bomba antigravedad, géiser de magma, esfera de plasma, enjambre de cohetes y batería supernova 300) con recetas, partículas y SFX; actualiza `lag_cleaner_addon`, `shop_addon`, `manifest_addons.json` y `world_config`.

## v1.14.0 — 2026-12-14

### Añadido

- Fase 4a "Furia Cinética" (`56d695c`): `pyro_combat_addon` `v1.3.0` y `pyro_combat_rp` añaden 9 pirotecnias animadas 3D (rueda catalina, dragón de fuego, prisma láser, cohete hélice, bomba tóxica, lluvia de meteoros, mina catapulta, bomba dominó y bomba crono) con nuevas animaciones, variantes y SFX; actualiza `lag_cleaner_addon`, `shop_addon`, `manifest_addons.json` y `world_config`.

## v1.15.0 — 2026-12-14

### Añadido

- Fase 4b "Autónomos, Caos Festivo y Hito 50" (`05e3728`): `pyro_combat_addon` `v1.4.0` y `pyro_combat_rp` alcanzan 50 explosivos con 9 nuevas pirotecnias (dron kamikaze, bomba portal, torreta pirotécnica, piñata explosiva, cadena tesla, disco sierra, ventisca glacial, fiesta confeti y batería armagedón 500), 44 variantes 3D (`variant 0..43`), 27 animaciones, 20 partículas y 32 SFX OGG; actualiza `lag_cleaner_addon`, `shop_addon`, `manifest_addons.json` y `world_config`.

### Cambiado

- Reescritura de `anticheat_addon` como Anticheat V2 `v1.1.0` (`9e278a2`): arquitectura event-driven anti-lag, 6 módulos toggleables, modos `MONITOR`/`BALANCEADO`/`ESTRICTO`, panel admin, ventanas de gracia `fcx_ac_move_grace_until` y `fcx_ac_break_grace_until`, e integración con `home_spawn_addon` y `pyro_combat_addon`; actualiza `manifest_addons.json`.

### Corregido

- Endurecimiento de persistencia contra borrado en frío en reinicios de BDS (`8d19673`): guardias anti-wipe en `bridge/database.js` y `bridge/sqlite-daemon.js`, cambios en los 28 Behavior Packs entonces existentes (incluidos `home_spawn_addon` y `protection_addon`) y ampliación de `install.sh` para preservar `OwnerProvisioning.js`.
- CI de release (`112c7ae`): instalación de `ffmpeg`/`ffprobe`, uso de Node 22 y respaldo OGG en el validador.

## v1.16.0 — 2026-12-14

### Añadido

- Survival+ Paso 1 (`9eb28b7`): nuevos `survival_utility_addon` `v1.0.0` (BP 29) y `survival_plus_rp` `v1.0.0`: Tala Inteligente con replanteo (hasta 48 troncos en lotes de 8 por tick), Minería en Cadena/Vetas (hasta 28 menas en lotes de 6 por tick con Silk Touch/Fortune), Cosecha Rápida, Mochilas Tácticas de 4 niveles (9 a 36 ranuras con persistencia SQLite V3 `bp_inv_v1` y bloqueo anti-dupe) y Silbato de Mascotas (guardar, invocar, llamar y revivir mascotas caídas en `pets_db_v1`); protección en `lag_cleaner_addon`, integración en `shop_addon`, claves en `bridge/` y actualización de `manifest_addons.json` y `world_config`.

## v1.17.0 — 2026-12-14

### Añadido

- Survival+ Paso 2 (`1056631`): nuevo `survival_world_addon` `v1.0.0` (BP 30) y `survival_plus_rp` `v1.1.0`: Tiendas Físicas 3D de jugadores (`fcx:tienda_jugador`, máximo 6 por jugador, restricción a claims propios, anti-dupe y pagos offline 24/7 en `player_shops_db`/`offline_payouts_db`) y Red de Obeliscos/Waystones 3D (`fcx:obelisco_waystone`, acceso privado/clan/público con peaje de `$0` a `$500`, cooldown de 10 s, destino seguro y ventana de gracia de anticheat) sobre la entidad compartida `fcx:survival_prop` y el atlas de `survival_plus_rp`; actualiza `lag_cleaner_addon`, `shop_addon`, `pyro_combat_addon`, `bridge/`, `manifest_addons.json` y `world_config`.

## v1.18.0 — 2026-12-14

### Añadido

- Survival+ Paso 3 (`62dfbe4`): nuevo `survival_rpg_addon` `v1.0.0` (BP 31) y `survival_plus_rp` `v1.2.0`: Mesa Arcana y Desencantador 3D (`fcx:mesa_arcana` sobre `variant 4` de `fcx:survival_prop`, máximo 3 por jugador en `arcane_tables_db`, 10 encantamientos custom en lore con tope 3 por ítem, descuento con `fcx:esencia_arcana`, extracción de encantamientos vanilla/custom por `$350`) y árbol de 6 habilidades pasivas RPG hasta nivel 25 (`rpg_skills_db`, Top 10, flush cada 18 s); integración con `pyro_combat_addon` mediante `fcx_rpg_blast_resist` (hasta 0.45) y `fcx_rpg_gunpowder_save_chance` (hasta 25%); actualiza `survival_world_addon`, `lag_cleaner_addon`, `shop_addon`, `bridge/`, `manifest_addons.json` y `world_config`. El catálogo queda en 31 Behavior Packs + 3 Resource Packs.

## v1.18.1 — 2026-12-14

### Añadido

- Guías in-game de Pirotecnia Clandestina y Survival+ (mochilas, mascotas, tiendas 3D, waystones, Mesa Arcana y RPG) en `core_commands_addon` y `home_spawn_addon` (`efc4b7e`); actualiza `manifest_addons.json`.

### Corregido

- Auditoría y unificación del sistema económico (`5d1440b`): nuevo `EconomyLogic.js` en `currency_addon`, sincronización del Top de más ricos (`currency:wealth_ping`), blindaje de exploits en SQLite V3 y ajustes en `auction_house`, `blood-moon`, `casino`, `christmas-event`, `clans`, `crates`, `home-spawn`, `horde-event`, `jobs`, `mining-fever`, `protection`, `quests`, `ranks`, `rewards`, `server-boosters`, `shop`, `survival-rpg`, `survival-utility`, `survival-world`, `trade`, `bridge/` y nuevo `tools/test-economy-audit.js`.

## v1.19.0 — 2026-12-15

### Añadido

- `pyro_combat_addon` `v1.5.0` y `pyro_combat_rp` (`1bc58db`): Rebalanceo Letal "Modo Terror" con 4 tiers de penetración anti-armadura (30%, 45%, 60% con debilidad/marchitez y 75%), desgaste de armadura de 2 a 8 puntos, Candado Tótem de Inmortalidad, acoplamiento a Blindaje Anti-Pólvora (hasta 45%) y multiplicador admin `1.0x`/`1.5x`/`2.0x` en `/s:caos` (`fcx_pc_lethality_mode`).
- Arena PvP auto-regenerable `/s:arena` (`PyroArenaLogic.js`): volumen acotado de hasta 64,000 bloques con snapshot RLE por paleta, restauración diferencial sin lag, kits temporales bloqueados en mochilas/tiendas 3D, premios unificados de `$1,500` por victoria y `$300` por baja vía `currency:wealth_ping`, y Top 10 persistido en SQLite V3 (`pyro_arena_config_v1`, `pyro_arena_snapshot_v1`, `pyro_arena_stats_v1`); actualiza `core-commands`, `home-spawn`, `survival-utility`, `survival-world`, `bridge/`, `manifest_addons.json` y `world_config`.

## v1.20.0 — 2026-12-15

### Añadido

- Cocina Gourmet 3D (`13ec40e`): `survival_world_addon` `v1.1.0` y `survival_plus_rp` `v1.3.0` con la estación `fcx:estacion_cocina` (`variant 5` de `fcx:survival_prop`), límite de 4 estaciones por jugador en `kitchen_stations_db`, recetario de 12 platillos y bebidas consumibles cocinables en porciones de 1, 4 y 8, cooldown de 2.0 s, curación/limpieza de negativos y buffs vanilla compatibles con Anticheat V2; añade ítems, recetas, texturas, partícula `fcx_sp_kitchen_steam`, SFX `kitchen_cook.ogg` y `gourmet_eat.ogg`; actualiza `core-commands`, `home-spawn`, `lag-cleaner`, `shop`, `survival-utility`, `bridge/`, `manifest_addons.json`, `world_config` y las guías del repositorio.
- Catálogo web Fase 1 (`e1d1704`): exportador `scripts/export-web-catalog.mjs`, `web-catalog/catalog.json`, plantilla `web-catalog/addons/_TEMPLATE.md` y flujo `web-catalog/WEB_DELTA.md` para la Fuente Única de Verdad de addons.
- Licencia Source-Available ARR (`5529ff0`): sustituye la licencia MIT inicial por la licencia Source-Available (All Rights Reserved) de FCX Bedrock Addons y actualiza el catálogo web; afecta a `LICENSE`, `README.md`, `scripts/export-web-catalog.mjs` y `web-catalog/catalog.json`.

## v1.20.1 — 2026-12-15

### Corregido

- Hotfix crítico de economía y seguridad: suben `server_boosters_addon` a `v1.0.1`, `quests_addon` a `v1.0.1`, `currency_addon` a `v1.0.1`, `shop_addon` a `v1.0.1`, `auction_house_addon` a `v1.0.1`, `fcx_limited_admin` a `v1.0.1`, `protection_addon` a `v1.1.2`, `clans_addon` a `v1.0.2` y `core_commands_addon` a `v1.0.2`; `manifest_addons.json.release_version` queda en `1.20.1`.
- `server-boosters`: separa débito y guardado de `perm_speed`, `perm_haste` y `perm_nightvision` para no reembolsar si el débito falla; `persistExtraZones` revierte escrituras previas ante fallos; se retira la recuperación hardcodeada de `adz866` y `quests_addon` activa `booster_jobs_*` en caliente mediante `boosters:activate_jobs` y relectura periódica.
- `currency` + `shop` + `protection` + `auction-house`: contrato único de `currency:vault_tx` para que solo `currency_addon` modifique `bank_vault_funds`/`bank_vault`; `currency` elimina el liderazgo hardcodeado `elomar3`, consulta `clans_db`/`clan_key` y las tags de respaldo, e implementa `openBankTierInfoDialog` con los niveles reales.
- `fcx-limited-admin`: `AdminRegistry.load()` respeta `adminSystemLocked` persistido y usa `ADMIN_CONFIG` solo como default sin estado previo.
- `protection`: `isRestrictedLiquidZoneAt` excluye `zoneType === "coliseum"` para permitir cubetas de agua/lava en coliseos manteniendo el bloqueo en safezones y zonas admin.
- `clans`: valida `maxMembers` según el nivel del clan al invitar y al unirse; corrige la lectura de `equipped_title` y `ranks:special_label_v1` en el namespace `ranks_addon` e incluye el prefijo `badge:` en el bucle de nametags.
- `core-commands`: el formulario "MODERACIÓN: TEMPBAN" invoca `s:tempban "<jugador>" "<duracion>" "<motivo>"` con el orden de parámetros esperado por `fcx_limited_admin`.
- Catálogo web sincronizado: `web-catalog/catalog.json` refleja las 9 versiones actualizadas preservando los 31 `summary`; se actualizan las fichas de los addons modificados.

## v1.21.0 — 2026-12-15

### Añadido

- Motor de combate tipo Java Edition (`java_combat_addon` `v1.0.0`, BP 32 + `java_combat_rp` `v1.0.0`, RP 4):
  - Tabla de armas Java (`WeaponData.js`: espadas, hachas, picos, palas, azadas, tridente y maza) con modificadores Prisa (`+10%`/nivel) y Fatiga (`-10%`/nivel), multiplicador `0.2 + 0.8 * charge^2` y reinicio por golpe y cambio de slot (`CooldownManager.js`).
  - Prioridad Java exacta (`NoDamage > Weak > Sprint-Knockback > Critical > Sweep > Strong`), neutralización de críticos falsos de Bedrock, barrido AOE respetando safezones, Spawn, claims no-PvP, clanes, novatos, mascotas y entidades `fcx:*` (`CombatEngine.js` y `ProtectionGuard.js`).
  - Bloqueo frontal y ruptura de escudo por `100` ticks (`5.0 s`) contra hachas (`ShieldManager.js`), regeneración rápida por saturación (`10` ticks) y lenta (`80` ticks) respetando `naturalRegeneration` (`RegenEngine.js`).
  - Resource Pack `java_combat_rp`: indicador JSON UI bajo la mira (`§f§c§1§a`) y junto a la hotbar (`§f§c§1§b`) con filtro en `hud_title_text/title_frame/title`, partícula flipbook `fcx:sweep_attack` (`256×32`) y 8 SFX OGG Vorbis 44.1 kHz (`fcx.combat.*`).
  - Menús `/s:combate` y `/s:admincombate` con persistencia SQLite V3 (`java_combat_config_v1` protegida en `bridge/database.js`), suite `tools/test-java-combat.js` y validador `tools/validate-java-combat-pack.mjs`.

### Cambiado

- `anticheat_addon` sube a `v1.1.1`: incorpora `fcx_ac_combat_grace_until` y listeners servidor-exclusivos `anticheat:combat_grace` y `anticheat:move_grace` para evitar falsos positivos durante barridos AOE y sprint-knockback.
- Actualizados `manifest_addons.json` (`release_version: "1.21.0"`, `32` BP / `4` RP), `world_config/`, `scripts/export-web-catalog.mjs` y `web-catalog/`.

## v1.22.0 — 2026-12-15

### Añadido

- **Crafteo Rápido para Móviles (`quick_craft_addon` `v1.0.0`, BP 33 + `quick_craft_rp` `v1.0.0`, RP 5):**
  - Botón táctil `x64` no destructivo en `quick_craft_rp` para Pocket UI (`ui/inventory_screen_pocket.json`, `ui/stonecutter_screen_pocket.json`) y Classic UI (`ui/inventory_screen.json`, `ui/stonecutter_screen.json`), disparando las acciones nativas `button.crafting_output_tertiary` y `button.container_auto_place`.
  - Comandos `/s:craftear` (alias `/s:quickcraft`, `/s:stackcraft`) y `/s:admincrafteo` con compresor 9→1 (20 recetas en cascada) y 4→1 (6 recetas), descompresor seguro 1→9 / 1→4 respetando slots libres y 7 grupos de crafteos frecuentes en stack, con validación anti-dupe atómica y cooldown de `10` ticks.
  - Pruebas `tools/test-quick-craft.js` (`8/8`) y validador `tools/validate-quick-craft-pack.mjs`; clave `quick_craft_config_v1` protegida en `bridge/database.js`.
- **Barra de Experiencia RGB Configurable (`rgb_xp_bar_addon` `v1.0.0`, BP 34 + `rgb_xp_bar_rp` `v1.0.0`, RP 6):**
  - `rgb_xp_bar_rp`: 7 temas animados a 60 FPS (`Arcoíris Fluido`, `Ciclo RGB Suave`, `Neón Cian–Magenta`, `Esmeralda OLED FCX`, `Fuego / Magma`, `Galaxia Amatista` y `Aurora Boreal`) + modo `Vanilla`, 2 velocidades (`12`/`24` FPS) y teñido opcional del número de nivel en `ui/hud_screen.json` compatible con Classic, Pocket y monturas.
  - `rgb_xp_bar_addon`: comandos `/s:xprgb` (alias `/s:barraxprgb`, `/s:xpcolor`) y `/s:adminxprgb` con preferencias por jugador (`rgb_xp_prefs_v1`) y config global (`rgb_xp_config_v1`) protegida en `bridge/database.js`.
  - Pruebas `tools/test-rgb-xp-bar.js` y validador `tools/validate-rgb-xp-bar-pack.mjs`.

### Cambiado

- **Protocolo HUD compartido `§f§c§` sin conflictos:** `java_combat_addon` y `java_combat_rp` suben a `v1.0.1`. Ambos Resource Packs usan el filtro unificado `((#text - '§f§c§') = #text)` en `hud_title_text/title_frame/title`, y `HudBridge.js` multiplexa `combatPayload + xpToken` vía `fcx_hud_xp_token` / `fcx:hud_sync` preservando la barra RGB tras salir de combate.
- Actualizados `manifest_addons.json` (`release_version: "1.22.0"`, `34` BP / `6` RP físicos), `world_config/`, `scripts/export-web-catalog.mjs` y `web-catalog/`.

## v1.22.1 — 2026-12-15

### Corregido

- **Persistencia SQLite V3 habilitada en el demonio para los 3 addons recientes:** `bridge/sqlite-daemon.js` registra `java_combat_addon`, `quick_craft_addon` y `rgb_xp_bar_addon` dentro de `KNOWN_ADDONS` (completando los 34 addons reconocidos) y añade `java_combat_config_v1`, `quick_craft_config_v1` y `rgb_xp_config_v1` en `CRITICAL_LOG_KEYS`.
- **Sincronía 1:1 de `world_config/`:** `world_config/world_behavior_packs.json` actualiza las versiones de los 9 packs del hotfix `v1.20.1` (`core_commands_addon` `1.0.2`, `currency_addon` `1.0.1`, `shop_addon` `1.0.1`, `quests_addon` `1.0.1`, `auction_house_addon` `1.0.1`, `clans_addon` `1.0.2`, `protection_addon` `1.1.2`, `fcx_limited_admin` `1.0.1`, `server_boosters_addon` `1.0.1`) para coincidir exactamente con cada `manifest.json` (`34` BP + `6` RP).
- **Guardia automática anti-regresión:** `bridge/test-bridge.js` (Prueba 9) y `tools/sync-shared.js --check` ahora verifican automáticamente que todas las carpetas de `behavior_packs/` estén en `KNOWN_ADDONS` y que `world_behavior_packs.json` / `world_resource_packs.json` coincidan en UUID y versión con todos los manifiestos.
- **Catálogo web `v1.22.1`:** actualizado `manifest_addons.json` (`release_version: "1.22.1"`) y regenerado `web-catalog/catalog.json` preservando los `34` resúmenes manuales sin fichas pendientes.

## v1.22.2 — 2026-12-15

### Corregido

- **Layout JSON UI de Barra XP RGB (`rgb_xp_bar_rp` `v1.0.1`):** elimina `unsolvable layout rule set` en Bedrock `1.26.70` retirando las modificaciones sobre `empty_progress_bar` / `full_progress_bar` (`100%c`) y moviendo el overlay al namespace aislado `fcx_xp` (`ui/_ui_defs.json`, `ui/fcx_xp_hud.json`) con ancho fijo `[182, 5]` en Classic y `["100%", "100%"]` acoplado a `#exp_bar_size_x` en Pocket.
- **Ocultamiento completo de caja de título:** tanto `rgb_xp_bar_rp` (`v1.0.1`) como `java_combat_rp` (`v1.0.2`) reemplazan `#hud_title_text_string` en `title` con `binding_condition: "always"` y añaden filtro `#visible` sobre `hud_title_text/title_frame/title_background` (`not (#text = '') and ((#text - '§f§c§') = #text)`) para eliminar el rectángulo gris flotante sobre la mira.
- **Visibilidad de indicadores HUD en Bedrock 1.26.70 (`java_combat_rp` `v1.0.2` y `rgb_xp_bar_rp` `v1.0.1`):** separa `ui/fcx_combat_hud.json` en `ui/_ui_defs.json` e introduce controles puente `label` siempre activos (`fcx_crosshair_title_bridge`, `fcx_hotbar_title_bridge`, `fcx_xp_title_bridge`, `fcx_xp_level_bridge`) enlazados con `resolve_sibling_scope: true` para que `#hud_title_text_string` no quede congelado en `#visible: false`.
- **Supresión en Creativo / Espectador (`rgb_xp_bar_addon` `v1.0.1`):** `XpBarHud.js` suprime la emisión de tokens `§f§c§2...` en modo Creativo o Espectador sin disparar `setTitle` innecesariamente.
- **Validadores endurecidos:** `tools/validate-rgb-xp-bar-pack.mjs` y `tools/validate-java-combat-pack.mjs` validan ciclos `100%`/`100%c`, filtro en `title_background` y puentes `#hud_title_text_string -> #text`.

## v1.22.3 — 2026-12-15

### Añadido

- **Animación en primera persona tipo Java (`java_combat_rp` `v1.0.3`):** incorpora `entity/player.entity.json` (`1.26.0`, basado en `Mojang/bedrock-samples` conservando arcos, ballestas, escudos, tridente, lanza y uso de ítems) y `animations/fcx_player_cooldown.animation.json` con bajada y subida fluida de armas/herramientas controlada en cliente por Molang al cambiar de ítem/slot o atacar (incluyendo swings al aire), respetando las duraciones Java (`0.625s` espadas, `1.0–1.25s` hachas, `0.91s` tridente, `1.67s` maza, `0.83s` picos, `1.0s` palas) sin aplicar `mining_fatigue`.

### Corregido

- **Anti-spam real de Bedrock (`java_combat_addon` `v1.0.2`):** conecta `world.afterEvents.playerSwingStart` (`EntitySwingSource.Attack`) y reinicia `CooldownManager` en todo golpe cuerpo a cuerpo (incluidos fallos al aire, i-frames de `10` ticks y bloqueo con escudo), añade `peekPreAttackCharge` seguro ante el orden de eventos y cancela en `beforeEvents.entityHurt` los golpes spam (`charge < 0.25`) para evitar daño y empuje/juggle constante manteniendo el sonido de ataque débil.
- **Indicador bajo la mira fiel a Java (`HudBridge.js` + `ui/fcx_combat_hud.json`):** en modo `crosshair`, separa la barra (`§b§r` mientras recarga `< 100%`) de los iconos `+` (`§a§r`) y crítico (`§c§r`) mostrados solo al `100%` apuntando a una entidad viva en `<= 3.5` bloques (`getEntitiesFromViewDirection`), dejando la mira totalmente limpia en reposo y preservando el token `§f§c§2...` de `rgb_xp_bar`.
- **Validadores y catálogo (`v1.22.3`):** actualiza `manifest_addons.json`, `world_config/`, `tools/validate-java-combat-pack.mjs`, `tools/test-java-combat.js` y `web-catalog/addons/java-combat.md`.

## v1.22.4 — 2026-12-15

### Corregido

- **Error Molang en `java_combat_rp` (`v1.0.4`, `entity/player.entity.json`):** reemplaza `q.is_item_name_any('slot.weapon.mainhand', 'minecraft:<item>')` por `q.get_equipped_item_name('main_hand') == '<item>'` (conservando `q.equipped_item_any_tag` como respaldo para armas custom) y envuelve todo el bloque de cálculo `fcx_weapon_id` / `fcx_cd_offset_y` en `(v.is_first_person && !v.is_paperdoll && !v.map_face_icon) ? { ... } : { v.fcx_cd_offset_y = 0.0; };` para evitar errores `persona-*` en el vestidor/paperdoll y restablecer la animación en primera persona en Bedrock `1.26.70`.
- **Validador (`tools/validate-java-combat-pack.mjs`):** falla explícitamente si reaparece `is_item_name_any` o prefijo `minecraft:` en `q.get_equipped_item_name`, y verifica la guarda `!v.is_paperdoll && v.is_first_person && !v.map_face_icon` envolviendo `fcx_cd_offset_y`.
- **Registro y catálogo (`v1.22.4`):** sube `manifest.json` (`1.0.4`), `world_config/world_resource_packs.json`, `manifest_addons.json` (`release_version: "1.22.4"`) y `web-catalog/`.

## v1.22.5 — 2026-12-15

### Corregido

- **Restauración total de skins en `java_combat_rp` (`v1.0.5`):** elimina `entity/player.entity.json` y `animations/fcx_player_cooldown.animation.json` del Resource Pack para que Bedrock use su definición nativa de jugador sin afectar skins Persona ni personalizadas, conservando intactos HUD, `fcx:sweep_attack` y los 8 sonidos `.ogg`.
- **Sin golpes cancelados y sincronía `playerSwingStart` vs `beforeEvents.entityHurt` (`java_combat_addon` `v1.0.3`):** elimina `shouldCancelSpamAttack()` (`CombatEngine.js`) garantizando escalado cuadrático Java con piso mínimo seguro (`MIN_SCALED_DAMAGE_FLOOR = 0.5`); `playerSwingStart` programa ahora un reinicio diferido de `2` ticks (`CooldownManager.scheduleSwingReset`) cancelado automáticamente ante contacto real (`markAttackContact`), con respaldo de `1` tick (`scheduleHurtFallbackReset`) y guarda de `1` tick anti-doble-reset en `resetCooldown()`.
- **Validadores, pruebas y catálogo (`v1.22.5`):** `tools/validate-java-combat-pack.mjs` prohíbe `entity/player.entity.json` y cancelación por spam; `tools/test-java-combat.js` valida golpes 0%/16% sin cancelar, carrera BDS `T -> T+1` al 100%, swing al aire `+2t` y fallback `1t`; actualiza `manifest_addons.json` (`1.22.5`), `world_config/` y `web-catalog/`.
