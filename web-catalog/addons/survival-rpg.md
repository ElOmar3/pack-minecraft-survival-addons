---
slug: survival-rpg
name: FCX Survival+ RPG y Mesa Arcana
version: 1.0.0
category: RPG
status: estable
packs: [BP, RP]
bpUuid: "8ddedbd2-3760-43ca-8ddd-93218d76f16b"
rpUuid: "f31d8843-a973-4ab8-9390-ee5736f114d2"
minEngineVersion: "1.21.50"
sourcePaths: ["behavior_packs/survival_rpg_addon", "resource_packs/survival_plus_rp"]
dependencies: ["currency", "home-spawn", "protection", "pyro-combat", "survival-utility"]
lastUpdated: 2026-12-15
---

# FCX Survival+ RPG y Mesa Arcana

> Módulo Survival+ Paso 3 (v1.0.0) con Mesa Arcana y Desencantador 3D, 10 encantamientos custom verificables en lore, árbol de 6 habilidades pasivas hasta nivel 25, Top 10 persistente y acoplamiento de Blindaje Anti-Pólvora con `pyro-combat`.

## Qué añade

- **3 ítems:** `fcx:mesa_arcana` (Mesa Arcana 3D, apilamiento máximo 4, con brillo), `fcx:pergamino_arcano` (Pergamino Arcano, apilamiento máximo 16, con brillo) y `fcx:esencia_arcana` (Esencia Arcana, apilamiento máximo 64).
- **Estructura 3D:** reutiliza la entidad compartida `fcx:survival_prop` con **variante 4** para la Mesa Arcana & Desencantador; no duplica la definición de entidad (vive en `survival_world_addon`).
- **10 encantamientos custom** guardados como líneas de lore con prefijo `§d` + signo de cuatro puntas (U+2726) + espacio y verificados por parseo de lore, con tope de **3 encantamientos custom por ítem**.
- **Sistema de desencantamiento/extracción:** extrae encantamientos vanilla a `minecraft:enchanted_book` (más 1 Esencia Arcana bonus) o encantamientos custom a `fcx:pergamino_arcano` grabado, con tarifa de `$350`.
- **Árbol RPG de 6 habilidades pasivas** (`mining`, `gathering`, `combat`, `defense`, `agility`, `engineering`) de nivel 1 a 25, con Top 10 persistente en SQLite V3.
- **Recursos del RP compartido `survival_plus_rp` v1.3.0:** iconos de los 3 ítems, partículas `fcx:sp_arcane_runes` y `fcx:sp_rpg_levelup` (más `fcx:sp_pet_sparkle` reutilizada), y SFX `fcx.sp.arcane_enchant`, `fcx.sp.arcane_disenchant`, `fcx.sp.rpg_levelup`.

## Mecánicas clave

### Mesa Arcana & Desencantador 3D

- **Colocación:** usar `fcx:mesa_arcana` mirando a un bloque sólido a menos de 5.5 bloques (se coloca sobre la cara superior); requiere dos bloques de aire libres encima. Consume 1 ítem y, si falla la creación de la entidad, lo devuelve.
- **Límite:** máximo **3 Mesas Arcanas por jugador** (los OP pueden superar el límite). Registro en SQLite V3 bajo `arcane_tables_db`.
- **Permisos de colocación (`evaluateArcaneTablePlacementPermission`):** bloquea Spawn en radio 36 salvo OP; bloquea zonas admin, comunitarias y coliseos salvo OP; bloquea claims ajenos; permite claim propio/autorizado o mundo abierto. Si `protection_addon` no está hidratado, bloquea.
- **Interacción:** debounce de 450 ms por jugador; la variante 4 abre el menú de la mesa registrada. El menú permite encantar el ítem en mano, aplicar un pergamino o desencantar/extraer. El dueño u OP puede recoger la mesa (devuelve 1 `fcx:mesa_arcana` si hay espacio) y reparar/reinvocar el prop a 48 bloques o menos.
- **Compatibilidad de ítems:** `classifyEnchantableItem` acepta herramientas y armas vanilla por sufijo (`_pickaxe`, `_axe`, `_shovel`, `_hoe`, `_sword`, `bow`, `crossbow`) y armaduras (`_helmet` o `turtle_helmet`, `_chestplate`, `_leggings`, `_boots`); rechaza cualquier ítem `fcx:*`.
- **Límite de lore:** un ítem puede tener hasta **3 encantamientos custom** distintos; cada encantamiento puede subir de nivel según su máximo, sin duplicar el mismo ID.

**Costos de encantamiento**

- **Costo normal:** niveles de XP del jugador + dinero + esencia arcana opcional. La mejora puede pagarse primero con efectivo y luego con débito bancario (`chargePlayerEconomy`), con rollback de esencia/pergamino si falla el pago o la escritura del lore.
- **Descuento con Esencia Arcana:** si el jugador lleva la cantidad requerida de `fcx:esencia_arcana`, puede aplicar `-35%` al costo de XP (redondeo hacia arriba, mínimo 1 nivel) y al dinero (redondeo a múltiplos de 50, mínimo `$50`), consumiendo la esencia indicada por nivel.
- **Aplicación desde Pergamino Arcano:** el pergamino grabado ya contiene el encantamiento y nivel en su lore; aplicarlo cuesta **50% del XP** (redondeo hacia arriba, mínimo 1) y **50% del dinero** (redondeo a múltiplos de 50, mínimo `$100`), con **0 esencia**. Se valida que el pergamino siga en su ranura y se revierte si falla el pago/actualización.
- Cada aplicación exitosa otorga **18 XP de Ingeniería** al jugador.

| Encantamiento | Nivel máx. | Categorías compatibles | Efecto (según código) | Costos por nivel (Nv. XP / dinero / esencia) |
|---|---:|---|---|---|
| Imán (`iman`) | 1 | pico, hacha, pala | Absorbe al inventario los drops de bloques rotos en radio 3.5 bloques | Nv.1: 4 / $800 / 1 |
| Auto-Fundición (`auto_fundicion`) | 1 | pico | Convierte menas de hierro, oro y cobre a lingotes sin Silk Touch (tope 4 de hierro/oro y 20 de cobre por bloque; aplica a drops `raw_*` cercanos) | Nv.1: 6 / $1,400 / 2 |
| Sabiduría (`sabiduria`) | 3 | pico, espada, hacha | +25% / +50% / +80% de XP extra al minar o derrotar mobs (bonos de 3/5/8 XP al matar; multiplicador 1.25/1.5/1.8 en Auto-Fundición; bono de 25/50/80% del 25% del XP de mina en menas) | Nv.1: 3 / $500 / 1; Nv.2: 5 / $1,100 / 2; Nv.3: 8 / $2,000 / 3 |
| Blindaje Anti-Pólvora (`blindaje_antipolvora`) | 3 | casco, pechera, pantalones, botas | +4% por nivel de resistencia real contra explosiones de `pyro-combat`, TNT y Creepers (suma entre las 4 piezas) | Nv.1: 4 / $700 / 1; Nv.2: 7 / $1,500 / 2; Nv.3: 11 / $2,800 / 3 |
| Vampirismo (`vampirismo`) | 2 | espada, hacha | 15% / 25% de probabilidad de curar 1–2 HP al golpear con espada/hacha; cooldown 1.5 s | Nv.1: 5 / $1,000 / 1; Nv.2: 9 / $2,200 / 2 |
| Cazador de Hordas (`cazador_hordas`) | 3 | espada, arco/ballesta | +1.5 / +3.0 / +4.5 de daño extra solo contra mobs hostiles | Nv.1: 3 / $600 / 1; Nv.2: 6 / $1,300 / 2; Nv.3: 9 / $2,400 / 3 |
| Paso Veloz (`paso_veloz`) | 1 | botas | Otorga Speed I nativo mientras se usen las botas (renovado en el loop de 40 ticks) | Nv.1: 6 / $1,500 / 2 |
| Pluma Real (`pluma_real`) | 2 | botas | Reduce 25% / 50% el daño real de caída | Nv.1: 4 / $800 / 1; Nv.2: 7 / $1,700 / 2 |
| Reconstrucción (`reconstruccion`) | 2 | pico, hacha, pala, azada, espada, arco/ballesta, casco, pechera, pantalones, botas | Repara 1 / 2 puntos de durabilidad cada 10 s en mano principal y armadura equipada | Nv.1: 6 / $1,400 / 2; Nv.2: 10 / $3,000 / 3 |
| Toque Vital (`toque_vital`) | 2 | pechera | Aplica Absorción (amp. 0 en Nv.1 / amp. 1 en Nv.2) durante 10 s al bajar a 30% o menos de vida; cooldown 60 s | Nv.1: 5 / $1,200 / 1; Nv.2: 9 / $2,500 / 2 |

**Desencantar / Extraer**

- **Tarifa fija:** `$350` (`DISENCHANT_COST_MONEY`) por extracción, con débito/rollback atómico.
- **Encantamiento vanilla → libro:** requiere 1 `minecraft:book`, 2 espacios libres (libro encantado + esencia bonus); genera `minecraft:enchanted_book` con el encantamiento y nivel extraídos y entrega 1 `fcx:esencia_arcana` adicional.
- **Encantamiento custom → pergamino:** requiere 1 `fcx:pergamino_arcano` vacío (sin encantamiento custom en lore) y 1 espacio libre; retira la línea de lore del ítem y crea un `fcx:pergamino_arcano` con nombre `§d` + texto `Pergamino: Nombre Nivel`, la línea de lore del encantamiento y la pista `§8Aplícalo en Mesa Arcana (/s:arcana)`.
- Cada extracción exitosa otorga **16 XP de Ingeniería**.

### Árbol de 6 habilidades pasivas RPG

- **Progresión:** cada habilidad empieza en nivel 1 y llega hasta nivel 25 (`MAX_SKILL_LEVEL = 25`); el XP necesario para el siguiente nivel es `floor(120 * nivel^1.35)`. El perfil guarda `totalLevel` (máximo 150) y `totalXp`; se persiste en SQLite V3 bajo `rpg_skills_db` y se vuelca cada 360 ticks (18 s), de forma inmediata al subir de nivel, al aplicar/extraer encantamientos y al salir el jugador.
- **Top 10:** ordena por `totalLevel` descendente, luego `totalXp` descendente y luego nombre; se muestra desde `/s:habilidades` o `/s:rpg` junto con un interruptor `muteActionBar`.
- **Anti-exploit:** buffer circular de 500 bloques colocados (`PlacedBlockRingBuffer`) para no dar XP ni drops por bloques colocados por jugadores; los jugadores en creativo/espectador no ganan XP RPG.

| Habilidad | Bono pasivo máximo | Fuentes de XP verificadas |
|---|---|---|
| Minería (`mining`) | +1% de probabilidad de doble drop en menas naturales por nivel, tope +25% (requiere sin Silk Touch y usa la tabla de drops extra de menas) | Romper bloques naturales: piedra 2, adoquín 1, deepslate 3, netherrack 1, end stone 2, blackstone 2, basalto 2; carbón 6/7, cobre 7/8, hierro 9/10, oro 12/14, redstone 10/11, lapislázuli 12/13, diamante 24/26, esmeralda 28/30, oro nether 8, cuarzo 10, escombros antiguos 45 (valores piedra/ deepslate) |
| Tala y Granja (`gathering`) | +1.2% de probabilidad de madera/cosecha extra por nivel, tope +30% | Troncos naturales 6 XP; cosechar cultivos maduros (wheat/carrots/potatoes 8, beetroot 9, nether_wart 10) tanto al romper como con cosecha rápida por clic derecho (cooldown 400 ms por jugador y bloque) |
| Combate (`combat`) | +0.8% de daño PvE por nivel, tope +20%; con nivel ≥ 5, 20% de golpe crítico visual con +1.5 de daño | Golpe PvP válido 8 XP (cooldown 2.5 s); matar mob hostil 14 XP; matar jefe `fcx:*_boss` 40 XP |
| Defensa (`defense`) | +0.6% de mitigación ambiental/PvE por nivel, tope 15%; Absorción al 50% o menos de vida en nivel 15 (amp. 0, 180 t, CD 45 s) y nivel 25 (amp. 1, 180 t, CD 45 s) | Recibir daño como jugador: `max(4, min(18, round(daño * 2.2)))` XP con cooldown de 4 s |
| Agilidad (`agility`) | -1.5% de daño de caída por nivel, tope -37.5%; ráfaga Speed I de 3 s (60 t) al recibir golpe en combate si nivel ≥ 3, CD 20 s | Explorar a pie en survival/adventure sin volar ni planear: cada 2 s, recorrer entre 6 y 28 bloques da `max(2, min(8, round(distancia * 0.35)))` XP; recibir daño de caída da `max(3, min(18, round(daño * 2)))` XP |
| Ingeniería y Pólvora (`engineering`) | Hasta +15% de Blindaje Anti-Pólvora adicional (0% en nivel 1, 15% en nivel 25) y hasta 25% de probabilidad de ahorrar 1 pólvora (+1% por nivel) | Menas de carbón/cobre/redstone/cuarzo 4–8 XP; colocar TNT 5 XP (CD 2 s); usar cualquier arma de los 50 ítems de `pyro-combat` 9 XP (CD 1.5 s); aplicar encantamiento 18 XP; desencantar 16 XP |

### Acoplamiento con Blindaje Anti-Pólvora y `pyro-combat`

- **Cálculo de resistencia (`computeTotalBlastResistance`):** suma `0.04 * nivel` por cada pieza de armadura equipada con Blindaje Anti-Pólvora, más el bono de Ingeniería (`0` en nivel 1 a `0.15` en nivel 25, lineal) y limita el total a **45% (`0.45`)**.
- **Propiedades dinámicas del jugador:** `fcx_rpg_blast_resist` (0 a 0.45) y `fcx_rpg_gunpowder_save_chance` (0 a 0.25), sincronizadas cada 40 ticks, al entrar al servidor (10 ticks tras `playerSpawn`), al subir de nivel y tras operaciones de mesa. `pyro-combat` lee `fcx_rpg_blast_resist` para reducir daño/knockback y `fcx_rpg_gunpowder_save_chance` para reembolsar 1 pólvora al consumir munición.
- **Daño y knockback:** `applyRpgBlastResistDamage` reduce el daño con mínimo 1; el knockback se escala con `max(0.60, 1 - min(0.40, resistencia))`, es decir, reducción máxima del 40%. En explosiones vanilla, este addon aplica la mitigación solo si `globalThis.__pyro_applying_damage_tick__ !== system.currentTick` para evitar doble descuento con `pyro-combat`; en ese caso `pyro-combat` aplica la resistencia desde la propiedad dinámica.
- **Loop ligero:** cada 40 ticks (2 s) sincroniza propiedades, renueva Speed I de Paso Veloz (100 t, amp. 0, sin partículas), repara Reconstrucción en mano principal/armadura cada 5 ciclos (10 s) y otorga XP de Agilidad por exploración.

## Crafteos/Uso

Todas las recetas son `minecraft:recipe_shaped`, `format_version: 1.20.10`, estación `crafting_table`. En el patrón, `·` representa una celda vacía.

| Resultado | Patrón (· = celda vacía) | Ingredientes |
|---|---|---|
| Esencia Arcana (`fcx:esencia_arcana`) x1 | `·A· / LBL / ·G·` | A=minecraft:amethyst_shard, B=minecraft:blaze_powder, G=minecraft:glass_bottle, L=minecraft:lapis_lazuli |
| Mesa Arcana 3D (`fcx:mesa_arcana`) x1 | `·A· / GLG / OEO` | A=minecraft:amethyst_shard, E=minecraft:lapis_block, G=minecraft:gold_ingot, L=minecraft:enchanting_table, O=minecraft:obsidian |
| Pergamino Arcano (`fcx:pergamino_arcano`) x1 | `·A· / LPL / ·G·` | A=minecraft:amethyst_shard, G=minecraft:glowstone_dust, L=minecraft:lapis_lazuli, P=minecraft:paper |

Pasos de uso:
1. Craftear la Mesa Arcana 3D y colocarla con clic derecho sobre un bloque sólido (dos bloques de aire libres encima, fuera de Spawn/zona ajena salvo OP).
2. Interactuar con la mesa sosteniendo en la mano principal una herramienta, arma o armadura compatible; elegir "Encantar Ítem en Mano", seleccionar uno de los encantamientos compatibles y confirmar el costo normal o con descuento de Esencia Arcana.
3. Para transferir un encantamiento, primero extraerlo en la mesa: sostener el ítem con el encantamiento y elegir "Desencantar / Extraer Encantamientos" (libro para vanilla, pergamino vacío para custom), pagando `$350`. Luego sostener el ítem destino y usar "Aplicar Pergamino Arcano".
4. Ejecutar `/s:arcana` para la guía de los 10 encantamientos y la lista/reparación de mesas propias; `/s:habilidades` o `/s:rpg` para consultar el árbol, el Top 10 y silenciar avisos.

## Comandos y permisos

| Comando / Trigger | Descripción | Permiso requerido |
|---|---|---|
| `/s:arcana` | Abre la guía de encantamientos custom y "Mis Mesas Arcanas" (reparar/reinvocar a 48 bloques o abrir) | `CommandPermissionLevel.Any`, solo jugadores |
| `/s:habilidades` | Abre el árbol de 6 habilidades RPG, progreso, Top 10 y toggle de ActionBar | `CommandPermissionLevel.Any`, solo jugadores |
| `/s:rpg` | Alias exacto de `/s:habilidades` | `CommandPermissionLevel.Any`, solo jugadores |
| Uso de ítem `fcx:mesa_arcana` | Coloca la Mesa Arcana 3D si pasa permisos y espacio | Cualquier jugador |
| Interacción con `fcx:survival_prop` variante 4 | Abre la Mesa Arcana & Desencantador registrada | Cualquier jugador |
| Recoger mesa | Devuelve 1 `fcx:mesa_arcana` si hay espacio | Dueño de la mesa u OP (`PlayerPermissionLevel.Operator` / `isOp` / tags `op`/`admin`) |

No se registran comandos exclusivos de administrador; los privilegios OP se usan para omitir el límite de 3 mesas, colocar en Spawn/zonas administrativas y recoger mesas.

## Compatibilidad/Dependencias

- **Versiones:** Behavior Pack `1.0.0`; Resource Pack compartido `survival_plus_rp` `1.3.0` (UUID `f31d8843-a973-4ab8-9390-ee5736f114d2`); `min_engine_version` `1.21.50`.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`.
- **Dependencias e integraciones observadas:**
  - `protection_addon`: `protecciones_db` para permisos de colocación/bloqueo (fail-closed si no está hidratado).
  - `home_spawn_addon`: coordenadas de Spawn (`spawn_x/y/z`, `spawn_dimension`) para el radio de 36 bloques bloqueado salvo OP.
  - `currency_addon`: `money`, débito con tarjeta (`bank_savings_v1`, `bank_debit_card_enabled_v1`) y eventos `currency:sync_tx` / `currency:wealth_ping` en cobros y reembolsos.
  - `pyro_combat_addon`: consume las propiedades `fcx_rpg_blast_resist` y `fcx_rpg_gunpowder_save_chance`, el set de 50 ítems pirotécnicos para XP de Ingeniería y la marca `__pyro_applying_damage_tick__` para evitar doble mitigación.
  - `survival_utility_addon`: la cosecha rápida con clic derecho alimenta XP de Tala y Granja; se respeta el cooldown local de 400 ms.
  - `survival_world_addon`: provee la definición de entidad `fcx:survival_prop` (variante 4 reutilizada aquí; `survival_world` ignora la variante 4).
  - Anticheat V2: Paso Veloz usa Speed I nativo con amp. 0 y sin partículas; no hay comandos nativos de efecto.
- **Persistencia SQLite V3:** claves `rpg_skills_db` (mundo) y `arcane_tables_db` (mundo).
- **Recursos compartidos:** `survival_plus_rp` provee iconos, entidad 3D, partículas y SFX del módulo.

## Notas de versión

- Versión actual del BP: `1.0.0` ("Survival+ Paso 3 v1.0.0: Mesa Arcana & Desencantador 3D, 10 Encantamientos Custom (incluyendo Blindaje Anti-Pólvora para pyro_combat_addon) y Árbol de 6 Habilidades Pasivas RPG en SQLite V3").
- El RP compartido `survival_plus_rp` está en `1.3.0` y cubre recursos de los tres módulos Survival+.
- No hay archivos de changelog por addon en el repositorio; las mecánicas documentadas reflejan el código vigente de esta versión.
- El manifiesto menciona `pyro_combat_addon` por nombre de carpeta; el acoplamiento real se hace mediante propiedades dinámicas y la lista de ítems de pirotecnia en el script.
