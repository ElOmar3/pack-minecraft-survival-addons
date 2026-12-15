---
slug: pyro-combat
name: FCX Pirotecnia Clandestina — Combate y Explosivos
version: 1.5.0
category: Combate
status: estable
packs: [BP, RP]
bpUuid: "d30f9799-dc27-46a4-a8ed-08e1afb8a59c"
rpUuid: "b938f693-0823-4619-b21d-ff68f4fd0313"
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/pyro_combat_addon", "resource_packs/pyro_combat_rp"]
dependencies: ["clans", "currency", "home-spawn", "newbie", "protection"]
lastUpdated: 2026-12-15
---

# FCX Pirotecnia Clandestina — Combate y Explosivos

> Addon de combate con 50 explosivos y armas pirotécnicas destructivas, física por tick, modelo de letalidad "Modo Terror" de 4 tiers, salvaguardas de Spawn/claims/clanes y una Arena PvP auto-regenerable (`/s:arena`).

## Qué añade

- **50 ítems pirotécnicos con receta propia** (50 recetas shaped en `crafting_table`, `format_version: 1.20.10`), repartidos en 4 fases históricas: 22 base/Fase 2, 10 de Arsenal Prohibido (Fase 3), 9 de Furia Cinética (Fase 4A) y 9 de Autónomos/Caos Festivo/Hito 50 (Fase 4B).
- **Entidad 3D `fcx:pyro_combat_prop`** con 44 variantes visuales (`v0..v43`) y modos `mode_static`, `mode_thrown`, `mode_projectile`; su definición BP está en `entities/fcx_pyro_combat_prop.json`.
- **Resource Pack `pyro_combat_rp` v1.4.0:** 44 variantes 3D, atlas `128x256`, 50 iconos `16x16`, **20 partículas** `.particle.json` (`fcx_pc_*`), **32 SFX OGG Vorbis** en `sounds/fcx/pc/*.ogg`, 1 archivo de animaciones, 1 render controller y entidad cliente `fcx:pyro_combat_prop`.
- **Rebalanceo Letal «Modo Terror»:** 4 tiers con penetración de armadura, desgaste de armadura, Candado de Tótem de Inmortalidad y multiplicador admin (`1.0x` / `1.5x` / `2.0x`).
- **Arena PvP auto-regenerable (`/s:arena`):** snapshot RLE por paleta, reconstrucción diferencial en lotes, kits seguros con lore `§8[Arena Pirotecnia]`, suministros exóticos y premios económicos con tope diario de emisión.
- **Panel admin (`/s:caos`):** toggles de destrucción de bloques y daño a jugadores, cambio de letalidad, entrega de kits por fase y desarme global en radio 48.

## Mecánicas clave

### Uso, munición y límites

- Todos los ítems se activan con `world.afterEvents.itemUse`. Existe un lock de uso por jugador (`useLocks`) que se libera 4 ticks después, cooldown por ítem (`COOLDOWNS_MS`) y consumo atómico de 1 unidad de la ranura seleccionada con rollback si falla la creación de la entidad o el disparo.
- **Reutilizables (no se consumen):** `fcx:bazuca_cohete`, `fcx:trabuco_chispas` y `fcx:detonador_remoto`. El resto de los 47 ítems consume 1 unidad por uso.
- **Munición de armas:**
  - Bazuca Calibre 70: consume `2x minecraft:gunpowder` + `1x minecraft:paper`, o como alternativa `1x minecraft:firework_rocket`. Dentro de la Arena en modo Kit con la bazuca etiquetada no consume munición. Si se consumió pólvora, puede reembolsarse 1 unidad por la probabilidad de ahorro de Ingeniería RPG (`fcx_rpg_gunpowder_save_chance`).
  - Trabuco de Metralla: consume `1x minecraft:gunpowder` (con la misma probabilidad de ahorro de 1 pólvora).
  - Detonador Remoto: no consume munición ni objeto.
- **Límites globales simultáneos:** 12 proyectiles de combate, 16 minas, 20 barriles, 1 batería de caos compartida entre las 4 baterías de 50/150/300/500 tiros, 6 C4 por jugador y 24 C4 globales, 1 torito infernal, 1 bombardeo aéreo, 1 singularidad, 1 tormenta, 1 tornado, 1 rayo orbital, 2 ruedas, 1 dragón, 1 prisma, 2 nubes tóxicas, 1 lluvia de meteoritos, 1 cúpula crono, 12 minas catapulta, 2 drones, 1 portal, 2 torretas, 2 piñatas, 1 ventisca y 3 discos sierra.
- **TTL:** minas, barriles, C4 y minas catapulta 10 minutos; torretas 25 segundos. Presupuesto de partículas de combate: `COMBAT_PARTICLE_BUDGET = 80`.

### Motor de daño y Modo Terror

- **Explosión segura (`safeDestructiveExplosion`):** reproduce partículas/sonido, valida la política de Arena, bloquea la explosión en Spawn (radio 36) o zonas/claims protegidos (fail-closed si `protection_addon` no está hidratado) y luego ejecuta `dimension.createExplosion` (si el toggle de bloques está ON y no se pidió `skipBlockExplosion`) más daño determinístico (`applyLethalBlastDamage`). El radio de daño es `max(radio * 1.35, radio + 1.2)`.
- **Atenuación por distancia:** `falloff = max(0.25, 1 - distancia / (damageRadius + 0.5))`; el daño escalado es `baseDamage * multiplicadorModo * falloff`.
- **Multiplicadores de modo:** `classic` = `1.0x` (Clásico), `lethal` = `1.5x` (Letal, valor por defecto) y `brutal` = `2.0x` (Brutal); se persisten en SQLite V3 bajo `fcx_pc_lethality_mode`.
- **Tiers de letalidad:**

| Tier | Nombre en código | Penetración | Desgaste base de armadura | Efecto en impacto directo |
|---:|---|---:|---:|---|
| 1 | Petardos / Tácticos Ligeros | 30% | 2 | Ninguno |
| 2 | Demolición / Armas Pesadas | 45% | 3 | Ninguno |
| 3 | Arsenal Prohibido Exótico | 60% | 5 | `weakness` 40 ticks (2 s) |
| 4 | Armas Definitivas / Mega-Bombas | 75% | 8 | Ninguno |

- **Desglose de daño:** contra jugadores se calcula `explosiveDamage = max(1, round(scaledBase * (1 - resist)))` y `penetratingDamage = round(scaledBase * penetracion * (1 - resist))`, ambos reducidos por `fcx_rpg_blast_resist` (0 a 0.45) del jugador. La parte penetrante se aplica 1 tick después con `EntityDamageCause.override`, evitando i-frames; contra mobs, los tiers 2+ añaden 50% del daño penetrante.
- **Desgaste de armadura:** puntos `max(2, min(8, round(desgasteTier * max(0.5, falloff))))` por impacto; con `Unbreaking` cada pieza tiene probabilidad de recibir el punto `0.6 + 0.4 / (nivel + 1)`. Se aplica a las 4 piezas equipadas y puede romperlas.
- **Candado Tótem de Inmortalidad:** si el jugador tiene `minecraft:totem_of_undying` en mano principal o secundaria y el daño penetrante sería letal, el `override` se limita a dejar al jugador en 1 HP y se programa 1 tick después un remate con `entityExplosion` de `max(12, ceil(penetracion * 2.5))` para que el Tótem se active legítimamente.
- **Impacto directo (`applyLethalDirectHit`):** usado por perdigones, discos, cadenas y explosiones de contacto; aplica el multiplicador de modo, desglose, desgaste y efecto, con la misma onda penetrante y candado de Tótem.

### Salvaguardas, protección y clanes

- **Zonas bloqueadas:** una explosión fuera de Arena ACTIVE se neutraliza (solo efecto cosmético `breaksBlocks: false`, `causesFire: false`, daño 0, aviso por ActionBar) si su radio intersecta el Spawn (36 bloques), zonas admin/SafeZone, zonas comunitarias, coliseos, claims con `flags.explosions !== true` o `flags.pvp === false`, o si `protection_addon` no está hidratado.
- **Toggles admin:** `fcx_pc_block_break` y `fcx_pc_player_damage` (dynamic properties de mundo, por defecto `true`) permiten desactivar destrucción de bloques o daño a jugadores. Con daño a jugadores desactivado, los jugadores reciben solo cosmética/knockback según el caso; el daño a mobs y bloques sigue las reglas de la explosión.
- **Inmunidades:** jugadores en creativo/espectador no reciben daño; novatos con tag `newbie_pvp_immune` o `pvp_immune_until` futuro en `newbie_addon` están protegidos; mascotas domesticadas (`minecraft:tameable` con `isTamed`) no reciben daño; props `fcx:pyro_combat_prop`, `fcx:survival_prop`, armor stands y orbes de XP están excluidos.
- **Clanes:** dron kamikaze y torreta respetan `respectClan`/ `areSameClan` leyendo `clan_key` de `clans_addon` o tag `clan:`. En Arena ACTIVE los participantes pueden dañarse entre sí dentro del volumen.
- **Efectos exóticos y rayos:** `canApplyExoticEffect` centraliza la validación para efectos de estado/terreno; `spawnProtectedLightningBolt` es la única ruta para rayos (valida Arena/protecciones y toggles). En Arena usa el radio recortado con margen interior de 1 bloque.
- **Anticheat V2:** el knockback a jugadores concede `fcx_ac_move_grace_until` por 4500 ms.

### Arena PvP Auto-Regenerable (`/s:arena`)

- **Configuración admin:** dos esquinas (`Pos1`/`Pos2`), volumen máximo **64,000 bloques**, dimensiones mínimas `5 x 3 x 5`, lobby obligatoriamente fuera del cubo, entre **2 y 8 spawns** dentro del volumen interior, snapshot RLE por paleta y modo `Kit Automático` o `Trae tu Pirotecnia`. El snapshot se captura en lotes de **400 bloques/tick** y se restaura de forma diferencial en lotes de **160 bloques/tick**; margen de seguridad de borde de **1 bloque**.
- **Estados:** `IDLE`, `QUEUED`, `COUNTDOWN`, `ACTIVE`, `RESTORING`. Con 2 o más jugadores en cola inicia cuenta regresiva de **12 segundos**; un admin puede lanzar una ronda de prueba de 1 jugador.
- **Ronda:** duración de **180 segundos** (3 minutos). En modo Kit se exigen al menos **6 ranuras libres**; al inicio se entrega el kit etiquetado, se restaura vida, se apaga el fuego y se aplica Resistencia V (amp. 4) 60 ticks (3 s) y Saturación (amp. 5) 40 ticks.
- **Kit de Arena:** `4x fcx:cara_diablo`, `3x fcx:garra_tigre`, `4x fcx:bomba_impulso`, `2x fcx:esfera_plasma`, `2x fcx:buscapies_cazador` y `1x fcx:bazuca_cohete`. Cada **45 s** (900 ticks) en modo Kit se entrega 1 explosivo exótico aleatorio de la lista de 10 (`bomba_singularidad`, `cohete_tormenta`, `tornado_fuego`, `dragon_fuego`, `bomba_crono`, `dron_kamikaze`, `cadena_tesla`, `disco_sierra`, `ventisca_glacial`, `rayo_orbital`).
- **Ítems etiquetados:** los ítems de Arena llevan lore `§8[Arena Pirotecnia]`; se eliminan al morir, al salir de la ronda, al hacer `playerSpawn` a no participantes y al unirse a una nueva ronda; están bloqueados en mochilas de `survival-utility` y tiendas 3D de `survival-world`.
- **Eliminación y bajas:** morir, salir del volumen o abandonar la partida elimina al participante; la baja se atribuye al último atacante válido dentro de una ventana de **10 s**. Gana el último sobreviviente o, al agotarse el tiempo, el sobreviviente con más bajas.
- **Premios:** `$1,500` al ganador (`ARENA_WIN_REWARD`) y `$300` por baja (`ARENA_KILL_REWARD`) pagados con `payArenaEconomyReward`, que respeta el tope diario de emisión de `$50,000` (`emission_day`/`emission_earned`), el saldo operativo máximo y envía `currency:sync_tx` / `currency:wealth_ping`. Las estadísticas (`wins`, `kills`, `matches`, `earnings`) se guardan en SQLite V3 y alimentan el Top 10 de campeones.
- **Persistencia SQLite V3:** `pyro_arena_config_v1`, `pyro_arena_snapshot_v1`, `pyro_arena_stats_v1` y `fcx_pc_lethality_mode`.

### Detalle de los 50 ítems

CD = cooldown por jugador del ítem; T = tier de letalidad. Los ítems marcados como reutilizables no se consumen al usarse.

| Ítem | Tier / CD | Mecánica verificada |
|---|---|---|
| Cara de Diablo / Hulk (`fcx:cara_diablo`) | T1 / 2.5 s | Arrojadizo; mecha de 2.2 s (44 ticks), explosión r=3.5, daño 14, ceguera 50 ticks (2.5 s), knockback 1.45 |
| Garra de Tigre · Racimo (`fcx:garra_tigre`) | T1 / 3.0 s | Arrojadizo; impacto/suelo: explosión r=2.0 daño 8 y 4 sub-petardos en cruz que estallan a 1.1 s con r=1.8 daño 7 c/u |
| Bomba Incendiaria (Napalm) (`fcx:bomba_napalm`) | T2 / 3.5 s | Arrojadiza; impacto r=2.2 daño 8 con fuego 6 s en radio de daño 4.0 e ignición de 8 bloques en r=3.5 |
| Cebollón Mina de Proximidad (`fcx:mina_cebollon`) | T2 / 3.0 s | Estática; se arma a los 3.0 s; detecta objetivos en 2.3 bloques (ignora dueño/creativos/mascotas), alarma 0.5 s y explode r=3.2 daño 16; TTL 10 min; máximo 16 |
| Bazuca Calibre 70 (`fcx:bazuca_cohete`) | T2 / 3.5 s | Reutilizable; munición 2 pólvoras + 1 papel o 1 cohete; proyectil recto (34 bloques), explosión r=3.0 daño 14 |
| Trabuco de Metralla (`fcx:trabuco_chispas`) | T1 / 2.2 s | Reutilizable; consume 1 pólvora; abanico de 5 perdigones (±0.22 rad) hasta 12 bloques, 4 de daño por impacto con fuego 3 s y corte de bloques blandos |
| Vela Romana Bélica · 6 Tiros (`fcx:vela_belica`) | T1 / 5.0 s | 6 bolas explosivas disparadas cada 7 ticks; cada una r=1.6, daño 6 y fuego 3 s |
| Buscapiés Perseguidor (`fcx:buscapies_cazador`) | T1 / 3.5 s | Colocado; persigue en zigzag durante 5.5 s en radio 14 bloques, explota a menos de 1.6 bloques del objetivo o al agotar tiempo: r=2.4 daño 12 |
| Barril Clandestino de Pólvora 3D (`fcx:barril_polvora`) | T2 / 1.5 s | Estático; se activa por golpe, proyectil, fuego o agachado+clic; mecha 2.5 s; r=4.5 daño 18; reacción en cadena con otros barriles a 6.5 bloques con retraso de 8 ticks; TTL 10 min; máximo 20 |
| Manojo de Dinamita Pirotécnica 3D (`fcx:manojo_dinamita`) | T2 / 3.0 s | Arrojadizo o plantado agachado; mecha 3.0 s; explosión r=4.2 daño 16 |
| Mortero de Artillería 3D (`fcx:mortero_artilleria`) | T2 / 8.0 s | Se planta mirando la vista; mecha 2.0 s; dispara 5 obuses en abanico (±0.30 rad) a 10–18 bloques cada 8 ticks; cada obús r=2.8, daño 12 y fuego |
| Batería del Caos · 50 Bombas 3D (`fcx:bateria_caos_50`) | T4 / 90 s | Estática; máximo 1 batería de caos compartida; anuncio 64 bloques; mecha 3.5 s; 30 s de 50 bombas en anillo 6–22 m (r=2.2, daño 9) + 1 mega-bomba termobárica a 10 m (r=5.5, daño 20) |
| Flashbang Pirotécnica (`fcx:bomba_cegadora`) | T1 / 2.5 s | Arrojadiza; no rompe bloques; r=1.8 daño 4 en radio de daño 5.5; ceguera 4 s + náusea 5 s; rompe cristales en r=3.0 si no está protegida |
| Bomba Criogénica (`fcx:granada_criogenica`) | T2 / 3.5 s | Arrojadiza; impacto r=2.0 daño 10 en radio 4.5, Slowness III (amp. 2) 5 s y congelación de agua/nieve en r=3.5; no rompe bloques |
| Bomba de Impulso (`fcx:bomba_impulso`) | T1 / 2.0 s | Arrojadiza; r=2.0 daño 4 en radio 4.5, knockback 2.35 / vertical 0.98, permite auto-impulso (rocket jump) sin dañar al usuario; no rompe bloques |
| Torpedo Submarino (`fcx:torpedo_agua`) | T2 / 3.0 s | Proyectil submarino con burbujas; explosión r=3.2 daño 14 con `allowUnderwater: true` |
| Carga C4 de Pólvora 3D (`fcx:carga_c4_polvora`) | T2 / 1.0 s | Estática; límite 6 activas por jugador (al superar 6 se desarma la más antigua) y 24 globales; TTL 10 min; se detona con el Detonador Remoto: r=3.8 daño 16 y fuego 4 s |
| Detonador Remoto (`fcx:detonador_remoto`) | T2 / 1.5 s | Reutilizable; detona en cascada (3 ticks entre objetivos) las C4 propias en radio 64 y los barriles en radio 32; muestra C4 activas y más cercana |
| Cohete Taladro Perforador (`fcx:taladro_tunel`) | T2 / 4.0 s | Proyectil; perfora en línea recta con 4 explosiones encadenadas cada 5 ticks, cada una r=1.7 daño 9 |
| Torito Infernal 3D (`fcx:torito_infernal`) | T2 / 25 s | Estático; máximo 1 activo; mecha 2.0 s; 12 s persiguiendo objetivos en 16 bloques (ignora novatos/mascotas) con 4 mini-explosiones r=1.5 daño 6 y autodestrucción final r=4.2 daño 18 |
| Bengala de Bombardeo Aéreo (`fcx:lluvia_cohetes`) | T2 / 15 s | Arrojadiza; máximo 1 bombardeo activo; humo 3.5 s + sirena y luego 8 misiles diagonales desde +32 bloques cada 6 ticks barriendo radio 9 m; cada impacto r=2.8 daño 14 y fuego 4 s |
| Batería Apocalipsis · 150 Bombas 3D (`fcx:bateria_apocalipsis_150`) | T4 / 150 s | Estática; comparte el límite de 1 batería de caos; anuncio 96 bloques; mecha 4.0 s; 45 s en 4 fases con 147 ráfagas + 3 mega-bombas termobáricas = 150 impactos; mega r=5.5 daño 20 |
| Bomba de Singularidad 3D (`fcx:bomba_singularidad`) | T3 / 12 s | Arrojadiza; máximo 1; levita 1.5 bloques, succiona 3.5 s en radio 11 y luego implosiona r=4.5 daño 18 con `wither` |
| Cohete Tormenta Tesla 3D (`fcx:cohete_tormenta`) | T3 / 10 s | Proyectil; máximo 1; asciende 12 bloques, forma nube 6 s y lanza 5 descargas cada 22 ticks en radio 9 con rayo protegido; cada descarga r=2.0 daño 10 |
| Bomba Sísmica Tectónica 3D (`fcx:bomba_sismica`) | T2 / 5.0 s | Arrojadiza; genera 3 fisuras (0 y ±35°) de 10 bloques que avanzan 2 bloques cada 3 ticks; explosiones r=1.8 daño 9; se detiene en bedrock o claim |
| Tornado de Fuego 3D (`fcx:tornado_fuego`) | T3 / 20 s | Estático; máximo 1; mecha 1.5 s; vórtice de 8 s y 8 bloques de altura que persigue objetivos en radio 15 sin invadir claims; 6 detonaciones incendiarias r=1.8 daño 6 y fuego 4 s, aspirando/levantando entidades cercanas |
| Baliza de Rayo Orbital 3D (`fcx:rayo_orbital`) | T4 / 25 s | Estática; máximo 1; anuncio 64 bloques; haz guía desde +45 bloques durante 3.0 s; explosión r=5.2 daño 20 (fuego 5 s) y segunda explosión 6 ticks después 3 bloques más abajo r=3.6 daño 12 |
| Bomba Antigravedad 3D (`fcx:bomba_antigravedad`) | T2 / 6.0 s | Arrojadiza; cúpula visual r=6; aplica Levitación 55 ticks (amp. 4) a objetivos y 2.8 s después pulso seco r=2.2 daño 6 en radio 6.5 con impulso descendente; no rompe bloques |
| Géiser de Magma Volcánico 3D (`fcx:geiser_magma`) | T2 / 5.0 s | Estático; tiembla 2.2 s; columna volcánica de 14 bloques, explosión base r=2.6 daño 12 en radio 4.0 con fuego 5 s y knockback vertical 1.25; convierte 1–2 bloques centrales a magma solo fuera de zonas protegidas; lanza 6 bombas de magma en r=4–11 (r=2.2 daño 9) |
| Esfera de Plasma Rebotante 3D (`fcx:esfera_plasma`) | T3 / 4.0 s | Proyectil; 5 rebotes físicos con eje invertido y aceleración 1.08x por rebote; explosiones iniciales/finales r=3.8 daño 15 y rebotes intermedios r=2.2 daño 8; el 5.º rebote es sobrecargado T3 |
| Cápsula Enjambre de Cohetes 3D (`fcx:enjambre_cohetes`) | T2 / 7.0 s | Proyectil; asciende 12 bloques, frena 0.4 s y se divide en 8 micro-misiles guiados hacia hasta 8 entidades distintas en radio 18 (o patrón espiral); cada micro-misil r=2.0 daño 9 |
| Batería Supernova · 300 Tiros 3D (`fcx:bateria_supernova_300`) | T4 / 210 s | Estática; comparte el límite de 1 batería de caos; anuncio 112 bloques; mecha 4.5 s; 60 s en 5 actos con 297 tiros secuenciales cada 4 ticks + 3 mega-explosiones orbitales = 300 impactos; mega r=5.5 daño 20 |
| Rueda Catalina Pirotécnica 3D (`fcx:rueda_catalina`) | T2 / 8.0 s | Estática; máximo 2; gira disparando chispas explosivas tangenciales cada 12 ticks a 4–8 bloques (r=1.5 daño 6 con fuego), fase rodante de 1.5 s y explosión final r=3.4 daño 14 con fuego 4 s |
| Dragón de Fuego Chino 3D (`fcx:dragon_fuego`) | T3 / 16 s | Proyectil; máximo 1; 8 s de ondas sinusoidales ascendiendo 6 bloques; escupe bola de fuego cada 18 ticks (r=1.8 daño 8 con fuego) y en los últimos 2.0 s fija objetivo en r=20 o terreno y se lanza en picada explosiva r=4.2 daño 18 con fuego y wither |
| Prisma Láser Mortal 3D (`fcx:prisma_laser`) | T3 / 18 s | Proyectil; máximo 1; levita 1.8 bloques; 5 s girando 4 haces de 10 bloques que aplican 5 de daño con fuego (T3) y cortan bloques blandos fuera de claims; destello final explosivo r=3.2 daño 12 |
| Cohete Doble Hélice 3D (`fcx:cohete_helice`) | T2 / 4.0 s | Proyectil recto con dos estelas helicoidales cian/magenta; explosión central r=2.8 daño 12 y 4 nodos cruzados a 2.5 bloques que estallan 1 tick después con r=1.5 daño 6 c/u |
| Bomba de Esporas Tóxicas 3D (`fcx:bomba_toxica`) | T3 / 6.0 s | Arrojadiza; impacto r=1.6 daño 5 y despliega nube tóxica de 7 s en r=5.5: `poison` amp. 1 (4 s) + `wither` amp. 0 (2 s), corroe hasta 3 bloques orgánicos/blandos por pulso fuera de claims y reacciona a fuego/explosiones con explosión r=4.8 daño 18; máximo 2 nubes |
| Orbe Lluvia de Meteoritos 3D (`fcx:lluvia_meteoros`) | T3 / 22 s | Arrojadiza; máximo 1; alerta radio 64; abre portal a +36 bloques y lanza 5 meteoritos lentos en radio 12; cada impacto r=3.4 daño 15 con fuego y convierte superficie a magma/basalt solo fuera de claims |
| Mina Catapulta Aérea 3D (`fcx:mina_catapulta`) | T2 / 3.0 s | Estática; máximo 12; TTL 10 min; se arma en 3.0 s; detecta objetivos en 2.2 bloques (ignora dueño/creativos/mascotas), lanza al objetivo hacia arriba y 1.1 s después explosiona debajo r=2.2 daño 10 (rompe techo si hay bloque sólido encima) |
| Bomba Dominó Rebotante 3D (`fcx:bomba_domino`) | T1 / 4.5 s | Proyectil con 7 rebotes parabólicos progresivos: en el rebote `i` el radio es `1.4 + i * 0.25` y el daño `5 + i`; se detiene si toca claim o Spawn |
| Bomba Crono Temporal 3D (`fcx:bomba_crono`) | T3 / 20 s | Arrojadiza; máximo 1; levita 2 bloques; cúpula 4.5 s en r=6.5 que aplica Slowness IV (amp. 4) y Mining Fatigue (amp. 2) cada 10 ticks a objetivos y dibuja 6 nodos suspendidos; al final detonan todos: núcleo r=3.5 daño 12 y 6 nodos r=2.2 daño 8 |
| Dron Kamikaze 3D (`fcx:dron_kamikaze`) | T2 / 12 s | Proyectil; máximo 2; despega +4 bloques, escanea objetivo cada 4 ticks en radio 22 y se lanza en picada; explota al contactar (<1.8 bloques), al chocar pared o a los 7 s: r=3.6 daño 16, fuego 4 s y respeta clan |
| Bomba Portal de Caos 3D (`fcx:bomba_portal`) | T3 / 14 s | Arrojadiza; máximo 1; grieta 4.5 s con 4 micro-cargas cada 18 ticks (r=1.7 daño 7); a los 2.0 s teletransporta entidades válidas a un destino seguro validado (suelo sólido + 2 bloques de aire) y a los 4.5 s colapsa con r=3.2 daño 12 |
| Torreta Pirotécnica 3D (`fcx:torreta_pirotecnica`) | T2 / 20 s | Estática; máximo 2; TTL 25 s; dispara hasta 12 proyectiles cada 28 ticks (1.4 s) durante 20 s en radio 16, ignorando dueño/clan/claims; cada proyectil r=1.6 daño 7 |
| Piñata Explosiva 3D (`fcx:pinata_explosiva`) | T2 / 10 s | Arrojadiza; máximo 2; flota +2.5 bloques; explota al ser golpeada/disparada o a los 10 s: explosión principal r=2.2 daño 8, 6 mini-bombas en arco r=1.8 daño 8 (1.0 s) y suelta 3–5 ítems festivos (`gunpowder`, `sugar`, `firework_rocket`, `cookie`, `gold_nugget`) solo fuera de zonas protegidas |
| Granada Cadena Tesla 3D (`fcx:cadena_tesla`) | T2 / 6.0 s | Arrojadiza; encadena hasta 5 objetivos únicos dentro de 7 bloques con 3 ticks entre saltos; cada salto aplica 9 de daño (T2), Slowness amp. 1 (2.5 s) y explosión intermedia r=1.4 sin romper bloques (final r=2.2); si no hay objetivo, explosión en suelo r=2.2 daño 8 |
| Disco Sierra Llameante 3D (`fcx:disco_sierra`) | T2 / 5.0 s | Proyectil; máximo 3; vuela a altura de torso (+1.0), alcance 24 bloques, 1 rebote en muro, corta bloques blandos fuera de claims y perfora varios enemigos con 10 de daño (T2) + fuego 4 s; explosión final r=2.6 daño 10 con fuego |
| Núcleo Ventisca Glacial 3D (`fcx:ventisca_glacial`) | T3 / 14 s | Arrojadizo; máximo 1; ventisca de 6 s en r=7.0 que cada 15 ticks aplica Slowness amp. 2 (3 s) y 3 de daño gélido (T3), y congela hasta 4 bloques de agua/nieve por pulso; cierre explosivo r=3.4 daño 14 |
| Cañón Fiesta Confeti 3D (`fcx:fiesta_confeti`) | T1 / 6.0 s | Arrojadizo; explosión festiva de confeti r=5.5 con náusea 4 s y empuje/brinco suave; 1.5 s después lanza 5 petardos sorpresa en círculo con r=1.9 daño 8 c/u |
| Batería Armagedón · 500 Tiros 3D (`fcx:bateria_armagedon_500`) | T4 / 300 s | Estática; comparte el límite de 1 batería de caos; anuncio 128 bloques; mecha 5.0 s; 75 s en 6 actos con 496 tiros secuenciales + 4 mega-explosiones orbitales = 500 impactos; mega r=5.5 daño 20 con fuego 6 s |

## Crafteos/Uso

Todas las recetas son `minecraft:recipe_shaped`, `format_version: 1.20.10`, estación `crafting_table`. En el patrón, `·` representa una celda vacía.

| Resultado | Patrón (· = celda vacía) | Ingredientes |
|---|---|---|
| Barril Clandestino de Pólvora 3D (`fcx:barril_polvora`) x1 | `BTB / GTG / BIB` | B=minecraft:coal_block, G=minecraft:gunpowder, I=minecraft:iron_ingot, T=minecraft:tnt |
| Batería Apocalipsis · 150 Bombas 3D (`fcx:bateria_apocalipsis_150`) x1 | `CTC / DND / ONO` | C=minecraft:fire_charge, D=minecraft:diamond, N=minecraft:nether_star, O=minecraft:obsidian, T=minecraft:tnt |
| Batería Armagedón · 500 Tiros 3D (`fcx:bateria_armagedon_500`) x1 | `NDN / ETE / OBO` | B=minecraft:gold_block, D=minecraft:diamond_block, E=minecraft:ender_eye, N=minecraft:nether_star, O=minecraft:crying_obsidian, T=minecraft:tnt |
| Batería del Caos · 50 Bombas 3D (`fcx:bateria_caos_50`) x1 | `CTC / DND / BTB` | B=minecraft:coal_block, C=minecraft:fire_charge, D=minecraft:diamond, N=minecraft:nether_star, T=minecraft:tnt |
| Batería Supernova · 300 Tiros 3D (`fcx:bateria_supernova_300`) x1 | `DND / ETE / ONO` | D=minecraft:diamond_block, E=minecraft:ender_eye, N=minecraft:nether_star, O=minecraft:crying_obsidian, T=minecraft:tnt |
| Bazuca Calibre 70 (`fcx:bazuca_cohete`) x1 | `IIG / RCI / I·B` | B=minecraft:coal_block, C=minecraft:fire_charge, G=minecraft:gunpowder, I=minecraft:iron_ingot, R=minecraft:redstone |
| Bomba Antigravedad 3D (`fcx:bomba_antigravedad`) x2 | `IEI / FBF / IGI` | B=minecraft:shulker_shell, E=minecraft:ender_pearl, F=minecraft:feather, G=minecraft:gunpowder, I=minecraft:iron_ingot |
| Flashbang Pirotécnica (`fcx:bomba_cegadora`) x2 | `·G· / IQI / ·R·` | G=minecraft:gunpowder, I=minecraft:iron_ingot, Q=minecraft:glowstone_dust, R=minecraft:redstone |
| Bomba Crono Temporal 3D (`fcx:bomba_crono`) x1 | `GDG / ATA / ERE` | A=minecraft:amethyst_shard, D=minecraft:diamond, E=minecraft:ender_pearl, G=minecraft:gold_ingot, R=minecraft:clock, T=minecraft:tnt |
| Bomba Dominó Rebotante 3D (`fcx:bomba_domino`) x2 | `SGS / FTF / SGS` | F=minecraft:fire_charge, G=minecraft:gunpowder, S=minecraft:slime_ball, T=minecraft:tnt |
| Bomba de Impulso (`fcx:bomba_impulso`) x2 | `IRI / FGF / ·P·` | F=minecraft:feather, G=minecraft:gunpowder, I=minecraft:iron_ingot, P=minecraft:paper, R=minecraft:redstone |
| Bomba Incendiaria (Napalm) (`fcx:bomba_napalm`) x2 | `IGI / CTC / BGB` | B=minecraft:blaze_powder, C=minecraft:fire_charge, G=minecraft:gunpowder, I=minecraft:iron_ingot, T=minecraft:tnt |
| Bomba Portal de Caos 3D (`fcx:bomba_portal`) x2 | `OAO / ETE / OGO` | A=minecraft:amethyst_shard, E=minecraft:ender_pearl, G=minecraft:gunpowder, O=minecraft:obsidian, T=minecraft:tnt |
| Bomba de Singularidad 3D (`fcx:bomba_singularidad`) x2 | `OAO / AEA / OGO` | A=minecraft:amethyst_shard, E=minecraft:ender_pearl, G=minecraft:gunpowder, O=minecraft:obsidian |
| Bomba Sísmica Tectónica 3D (`fcx:bomba_sismica`) x2 | `BIB / GTG / PIP` | B=minecraft:basalt, G=minecraft:gunpowder, I=minecraft:iron_ingot, P=minecraft:piston, T=minecraft:tnt |
| Bomba de Esporas Tóxicas 3D (`fcx:bomba_toxica`) x2 | `FSF / GTG / IRI` | F=minecraft:fermented_spider_eye, G=minecraft:gunpowder, I=minecraft:iron_ingot, R=minecraft:redstone, S=minecraft:slime_ball, T=minecraft:tnt |
| Buscapiés Perseguidor (`fcx:buscapies_cazador`) x2 | `·R· / PGP / GCG` | C=minecraft:fire_charge, G=minecraft:gunpowder, P=minecraft:paper, R=minecraft:redstone |
| Granada Cadena Tesla 3D (`fcx:cadena_tesla`) x2 | `C·C / RTR / IGI` | C=minecraft:copper_ingot, G=minecraft:gunpowder, I=minecraft:iron_ingot, R=minecraft:redstone, T=minecraft:tnt |
| Cara de Diablo / Hulk (`fcx:cara_diablo`) x2 | `PGP / GTG / PGP` | G=minecraft:gunpowder, P=minecraft:paper, T=minecraft:tnt |
| Carga C4 de Pólvora 3D (`fcx:carga_c4_polvora`) x2 | `RIR / TTT / GCG` | C=minecraft:coal_block, G=minecraft:gunpowder, I=minecraft:iron_ingot, R=minecraft:redstone, T=minecraft:tnt |
| Cohete Doble Hélice 3D (`fcx:cohete_helice`) x2 | `PRP / GTG / IRI` | G=minecraft:gunpowder, I=minecraft:iron_ingot, P=minecraft:paper, R=minecraft:redstone, T=minecraft:tnt |
| Cohete Tormenta Tesla 3D (`fcx:cohete_tormenta`) x2 | `·C· / CRC / ITI` | C=minecraft:copper_ingot, I=minecraft:iron_ingot, R=minecraft:redstone, T=minecraft:tnt |
| Detonador Remoto (`fcx:detonador_remoto`) x1 | `·T· / IRI / IGI` | G=minecraft:gold_ingot, I=minecraft:iron_ingot, R=minecraft:redstone, T=minecraft:redstone_torch |
| Disco Sierra Llameante 3D (`fcx:disco_sierra`) x2 | `·I· / ITI / FGF` | F=minecraft:fire_charge, G=minecraft:gunpowder, I=minecraft:iron_ingot, T=minecraft:tnt |
| Dragón de Fuego Chino 3D (`fcx:dragon_fuego`) x1 | `CGC / BTB / RGR` | B=minecraft:blaze_rod, C=minecraft:fire_charge, G=minecraft:gold_ingot, R=minecraft:redstone, T=minecraft:tnt |
| Dron Kamikaze 3D (`fcx:dron_kamikaze`) x1 | `IRI / GTG / C·C` | C=minecraft:copper_ingot, G=minecraft:gunpowder, I=minecraft:iron_ingot, R=minecraft:redstone, T=minecraft:tnt |
| Cápsula Enjambre de Cohetes 3D (`fcx:enjambre_cohetes`) x2 | `CCC / GTG / IRI` | C=minecraft:fire_charge, G=minecraft:gunpowder, I=minecraft:iron_ingot, R=minecraft:redstone, T=minecraft:tnt |
| Esfera de Plasma Rebotante 3D (`fcx:esfera_plasma`) x2 | `SRS / LGL / SRS` | G=minecraft:gunpowder, L=minecraft:glowstone_dust, R=minecraft:redstone, S=minecraft:slime_ball |
| Cañón Fiesta Confeti 3D (`fcx:fiesta_confeti`) x2 | `YMP / GTG / ICI` | C=minecraft:fire_charge, G=minecraft:gunpowder, I=minecraft:gold_ingot, M=minecraft:magenta_dye, P=minecraft:paper, T=minecraft:tnt, Y=minecraft:yellow_dye |
| Garra de Tigre · Racimo (`fcx:garra_tigre`) x2 | `·G· / GTG / CGC` | C=minecraft:fire_charge, G=minecraft:gunpowder, T=minecraft:tnt |
| Géiser de Magma Volcánico 3D (`fcx:geiser_magma`) x2 | `OMO / GTG / MBM` | B=minecraft:blaze_powder, G=minecraft:gunpowder, M=minecraft:magma_cream, O=minecraft:obsidian, T=minecraft:tnt |
| Bomba Criogénica (`fcx:granada_criogenica`) x2 | `ICI / GTG / ·S·` | C=minecraft:packed_ice, G=minecraft:gunpowder, I=minecraft:iron_ingot, S=minecraft:snowball, T=minecraft:tnt |
| Bengala de Bombardeo Aéreo (`fcx:lluvia_cohetes`) x1 | `RCR / TTT / IGI` | C=minecraft:fire_charge, G=minecraft:gunpowder, I=minecraft:iron_ingot, R=minecraft:redstone, T=minecraft:tnt |
| Orbe Lluvia de Meteoritos 3D (`fcx:lluvia_meteoros`) x1 | `CQC / OTO / GBG` | B=minecraft:blaze_powder, C=minecraft:fire_charge, G=minecraft:gunpowder, O=minecraft:obsidian, Q=minecraft:magma_cream, T=minecraft:tnt |
| Manojo de Dinamita Pirotécnica 3D (`fcx:manojo_dinamita`) x2 | `TTT / RGR / TTT` | G=minecraft:gunpowder, R=minecraft:redstone, T=minecraft:tnt |
| Mina Catapulta Aérea 3D (`fcx:mina_catapulta`) x2 | `IPI / STS / GRG` | G=minecraft:gunpowder, I=minecraft:iron_ingot, P=minecraft:heavy_weighted_pressure_plate, R=minecraft:redstone, S=minecraft:slime_ball, T=minecraft:tnt |
| Cebollón Mina de Proximidad (`fcx:mina_cebollon`) x2 | `IRI / GTG / III` | G=minecraft:gunpowder, I=minecraft:iron_ingot, R=minecraft:redstone, T=minecraft:tnt |
| Mortero de Artillería 3D (`fcx:mortero_artilleria`) x1 | `I·I / ICI / BTB` | B=minecraft:coal_block, C=minecraft:fire_charge, I=minecraft:iron_ingot, T=minecraft:tnt |
| Piñata Explosiva 3D (`fcx:pinata_explosiva`) x2 | `PMP / GTG / SBS` | B=minecraft:string, G=minecraft:gunpowder, M=minecraft:magenta_dye, P=minecraft:paper, S=minecraft:sugar, T=minecraft:tnt |
| Prisma Láser Mortal 3D (`fcx:prisma_laser`) x1 | `AGA / ITI / AOA` | A=minecraft:amethyst_shard, G=minecraft:glowstone_dust, I=minecraft:iron_ingot, O=minecraft:obsidian, T=minecraft:tnt |
| Baliza de Rayo Orbital 3D (`fcx:rayo_orbital`) x1 | `GSG / DND / ITI` | D=minecraft:diamond, G=minecraft:gold_block, I=minecraft:iron_block, N=minecraft:nether_star, S=minecraft:spyglass, T=minecraft:tnt |
| Rueda Catalina Pirotécnica 3D (`fcx:rueda_catalina`) x2 | `SGS / CTC / SGS` | C=minecraft:fire_charge, G=minecraft:gunpowder, S=minecraft:stick, T=minecraft:tnt |
| Cohete Taladro Perforador (`fcx:taladro_tunel`) x2 | `III / GTG / ·C·` | C=minecraft:fire_charge, G=minecraft:gunpowder, I=minecraft:iron_ingot, T=minecraft:tnt |
| Torito Infernal 3D (`fcx:torito_infernal`) x1 | `CGC / BTB / IGI` | B=minecraft:blaze_powder, C=minecraft:fire_charge, G=minecraft:gunpowder, I=minecraft:iron_ingot, T=minecraft:tnt |
| Tornado de Fuego 3D (`fcx:tornado_fuego`) x1 | `CBC / FTF / GBG` | B=minecraft:blaze_rod, C=minecraft:fire_charge, F=minecraft:feather, G=minecraft:gunpowder, T=minecraft:tnt |
| Torpedo Submarino (`fcx:torpedo_agua`) x2 | `IGI / CTC / ·P·` | C=minecraft:copper_ingot, G=minecraft:gunpowder, I=minecraft:iron_ingot, P=minecraft:prismarine_shard, T=minecraft:tnt |
| Torreta Pirotécnica 3D (`fcx:torreta_pirotecnica`) x1 | `CGC / ITI / RDR` | C=minecraft:fire_charge, D=minecraft:dispenser, G=minecraft:gold_ingot, I=minecraft:iron_block, R=minecraft:redstone, T=minecraft:tnt |
| Trabuco de Metralla (`fcx:trabuco_chispas`) x1 | `II· / IGC / ··B` | B=minecraft:coal_block, C=minecraft:fire_charge, G=minecraft:gunpowder, I=minecraft:iron_ingot |
| Vela Romana Bélica · 6 Tiros (`fcx:vela_belica`) x1 | `·C· / PGP / RTR` | C=minecraft:fire_charge, G=minecraft:gunpowder, P=minecraft:paper, R=minecraft:redstone, T=minecraft:tnt |
| Núcleo Ventisca Glacial 3D (`fcx:ventisca_glacial`) x2 | `BGB / PTP / BGB` | B=minecraft:blue_ice, G=minecraft:gunpowder, P=minecraft:packed_ice, T=minecraft:tnt |

Pasos de uso:
1. Craftear cualquier ítem en mesa de crafteo y sostenerlo en la mano; usar el ítem dispara su lanzador/colocador. Los arrojadizos y artefactos desplegables se colocan frente al jugador; los de mortero/torreta/batería se ubican en el bloque apuntado o al frente.
2. Para la Bazuca y el Trabuco, llevar munición en el inventario (`2 pólvoras + 1 papel` o `1 cohete` para la Bazuca; `1 pólvora` para el Trabuco) si no se está en creativo; el Detonador Remoto no consume ítems.
3. Para C4: colocar una o varias cargas (máximo 6 propias) y usar el Detonador Remoto para detonarlas en cascada junto con barriles dentro de 32 bloques.
4. Los administradores pueden abrir `/s:caos` para alternar destrucción de bloques/daño a jugadores, cambiar la letalidad y recibir kits de las 4 fases, o desarmar todo en radio 48. `/s:arena` abre la cola/gestión de la arena.

## Comandos y permisos

| Comando / Trigger | Descripción | Permiso requerido |
|---|---|---|
| `/s:arena` | Abre la Arena PvP de Pirotecnia: unirse/salir de cola, Top 10, reglas, ronda de prueba y administración de arena para admins | `CommandPermissionLevel.Any`, solo jugadores; el menú admin exige `isPyroAdmin` |
| `/s:caos` | Abre el Panel Admin: toggles de destrucción de bloques y daño a jugadores, ciclo de letalidad, kits Fase 1–2 / 3 / 4A / 4B y desarme en radio 48 | Nivel de permiso admin/GameDirectors y `isPyroAdmin` (`PlayerPermissionLevel.Operator`, `isOp` o tags `op`/`admin`) |
| Uso de cualquiera de los 50 ítems | Dispara el lanzador/colocador correspondiente con cooldown y consumo atómico | Cualquier jugador |
| Golpe/proyectil/interacción con barril, C4 o mina | Dispara la mecha o detonación según reglas del ítem | Cualquier jugador |
| `/summon fcx:pyro_combat_prop` | Entidad 3D de carga pirotécnica (`variant 0..43`, `mark_variant` de estado) | Comandos de operador del mundo |

Los triggers de arena (entrada/salida de cola, compra de kits no aplica) se manejan desde formularios; no hay comandos adicionales de jugador.

## Compatibilidad/Dependencias

- **Versiones:** Behavior Pack `1.5.0`; Resource Pack `pyro_combat_rp` `1.4.0` (UUID `b938f693-0823-4619-b21d-ff68f4fd0313`); `min_engine_version` `1.26.0`.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`.
- **Dependencias e integraciones observadas en código:**
  - `protection_addon`: `protecciones_db` para bloquear explosiones/efectos en claims, SafeZones, zonas comunitarias y coliseos; fail-closed si el puente no está hidratado.
  - `home_spawn_addon`: coordenadas de Spawn (`spawn_x/y/z`, `spawn_dimension`) para el radio protegido de 36 bloques.
  - `newbie_addon`: tag `newbie_pvp_immune` y propiedad `pvp_immune_until` para inmunidad PvP de novatos.
  - `clans_addon`: `clan_key`/tag `clan:` para `areSameClan` y protección aliada en dron/torreta.
  - `currency_addon`: `money`, scoreboards `emission_day`/`emission_earned` (tope diario `$50,000` en premios de Arena) y eventos `currency:sync_tx` / `currency:wealth_ping`.
  - `survival_rpg_addon`: propiedades `fcx_rpg_blast_resist` (reducción de daño y knockback con tope 45%/40%) y `fcx_rpg_gunpowder_save_chance` (ahorro de 1 pólvora hasta 25%).
  - `survival_utility_addon` y `survival_world_addon`: bloquean ítems con lore `§8[Arena Pirotecnia]` en mochilas y tiendas 3D; la Arena retira esos ítems a no participantes.
  - Anticheat V2: knockback concede `fcx_ac_move_grace_until` por 4500 ms; la detección de otros addons no se modifica.
- **Persistencia SQLite V3:** `pyro_arena_config_v1`, `pyro_arena_snapshot_v1`, `pyro_arena_stats_v1`, `fcx_pc_lethality_mode`; los toggles de bloque/daño usan dynamic properties de mundo `fcx_pc_block_break` y `fcx_pc_player_damage` (por defecto activos).
- **Recursos propios del RP:** 44 variantes 3D, 20 partículas, 32 SFX, 50 iconos, atlas `pyro_combat_atlas.png` y entidad cliente `fcx:pyro_combat_prop`.

## Notas de versión

- Versión actual del BP: `1.5.0` ("Pirotecnia Clandestina v1.5.0: Rebalanceo Letal Modo Terror (4 Tiers + Candado Tótem) y Arena PvP Auto-Regenerable (/s:arena) para los 50 explosivos").
- RP actual: `1.4.0`; el manifiesto del RP describe 44 variantes 3D (`v0..v43`), atlas `128x256`, 50 iconos `16x16`, 20 partículas emisivas y 32 SFX OGG. La versión del RP es inferior a la del BP (`1.5.0`).
- El código conserva comentarios de fases anteriores (v1.2.0 Arsenal Prohibido, v1.4.0 Hito 50) y la lista de 50 ítems se reparte en 22 + 10 + 9 + 9; no hay changelog por addon en el repositorio.
- Advertencia de datos: el nombre del RP y el manifiesto BP coinciden en el proyecto, pero la versión numérica difiere entre ambos (`1.4.0` vs `1.5.0`).
