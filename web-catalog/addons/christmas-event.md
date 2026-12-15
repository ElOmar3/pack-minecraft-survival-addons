---
slug: christmas-event
name: FCX Navidad — Evento y Recompensas
version: 1.11.0
category: Mundo
status: estable
packs: [BP, RP]
bpUuid: "b0c9ebbf-946a-4bc3-8f34-8e8f82c983a7"
rpUuid: "d4e4083d-a51a-4e31-944d-287d76d882c7"
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/christmas_event_addon", "resource_packs/christmas_event_rp"]
dependencies: ["crates", "currency"]
lastUpdated: 2026-12-15
---

# FCX Navidad — Evento y Recompensas

> Evento navideño reversible y autocontenido (v1.11.0) con economía aislada en `candy_canes`, Adviento de 24 días, tienda estacional, buzón/Amigo Secreto, airdrops, 3 jefes 2.0 de 3 fases, posada, 15 bloques 3D, 5 juguetes, pirotecnia mexicana no destructiva de 100 a 1,000 tiros, Gran Feria 9B y el Puesto 3D de Don Cohete con pago dual.

## Qué añade

- **43 ítems personalizados** (comida, regalos, consumibles, juguetes, pirotecnia, piñata, gorro, 5 baterías) y **15 bloques decorativos 3D colocables** (árbol, luces, corona, bota, regalo, cascanueces, muñeco de nieve, poste de bastón, centro de velas, chimenea, trineo, buzón interactivo, mesa de posada, esfera de nieve y estrella de Belén).
- **10 entidades BP propias:** `fcx:christmas_gift` (Airdrop), `fcx:santa_npc` (NPC Santa), `fcx:pirotecnia_stall` (Puesto 3D de Don Cohete), `fcx:pinata_estrella` (Piñata de Posada), `fcx:firework_prop` (pirotecnia arrojadiza/cohetes/castillos), `fcx:firework_cake` (5 baterías 3D), `fcx:firework_feria_prop` (pirotecnia de feria 9B) y los 3 jefes `fcx:frost_golem_boss` (Rey de la Escarcha, 750 HP), `fcx:krampus_boss` (Krampus Navideño, 680 HP) y `fcx:snow_colossus_boss` (Coloso de Nieve, 850 HP).
- **51 archivos de receta shaped** (`format_version: 1.20.10`, `crafting_table`) para ítems, bloques, comidas y pirotecnia; incluye dos recetas alternativas para `fcx:luz_bengala` (`fcx_luz_bengala.json` y `fcx_luz_bengala_recipe.json`).
- **Resource Pack `christmas_event_rp` v1.11.0:** overlay 3D de accesorios navideños sobre **62 mobs vanilla** (72 entidades cliente en total: 62 vanilla + 10 propias), 15 modelos de bloques, 12 modelos de entidad, **29 partículas** `.particle.json`, **20 SFX OGG Vorbis** en `sounds/fcx/fw/*.ogg`, 10 archivos de animaciones, 1 animation controller, 11 render controllers, 44 texturas de iconos de ítems y texturas de bloques/entidades/atmósfera (incluye `moon_phases.png` y `weather.png`).
- **Economía estacional aislada:** scoreboard `candy_canes` (saldo, tope 1,000,000) y `fcx_bastones_top` (acumulado histórico), persistencia de estadísticas en SQLite `christmas_candy_stats_v1`, sin tocar `money` ni `emission_earned` salvo la compra con dinero en el Puesto de Don Cohete.

### Bloques decorativos 3D (15)

Todos usan `format_version: "1.21.50"`, geometría 3D propia, `explosion_resistance: 2` y texto `tile.fcx:...`; la colisión indica si el bloque tiene caja de colisión sólida (los bloques sin colisión conservan selection box para interactuar/romper).

| Bloque | ID | Luz | Colisión | Segundos para destruir |
|---|---|---:|---|---:|
| Árbol de Navidad 3D | `fcx:christmas_tree` | 10 | Sí | 0.4 |
| Luces Navideñas 3D | `fcx:christmas_lights` | 13 | No | 0.2 |
| Corona Navideña 3D | `fcx:christmas_wreath` | 4 | No | 0.25 |
| Bota Navideña 3D | `fcx:christmas_stocking` | 0 | No | 0.25 |
| Regalo Decorativo 3D | `fcx:gift_decor_block` | 2 | Sí | 0.35 |
| Cascanueces 3D | `fcx:nutcracker_decor` | 0 | Sí | 0.4 |
| Muñeco de Nieve Mini 3D | `fcx:snowman_decor` | 2 | Sí | 0.4 |
| Poste de Bastón Luminoso | `fcx:candy_cane_lamp` | 14 | Sí | 0.4 |
| Centro de Mesa con Velas | `fcx:candle_centerpiece` | 10 | Sí | 0.4 |
| Chimenea Navideña 3D | `fcx:christmas_fireplace` | 14 | Sí | 0.4 |
| Trineo de Santa 3D | `fcx:christmas_sleigh` | 2 | Sí | 0.4 |
| Buzón de Santa 3D | `fcx:santa_mailbox` | 3 | Sí | 0.4 |
| Mesa de Posada 3D | `fcx:posada_table` | 5 | Sí | 0.4 |
| Esfera de Nieve 3D | `fcx:snow_globe` | 8 | Sí | 0.4 |
| Estrella de Belén 3D | `fcx:star_of_bethlehem` | 15 | No | 0.4 |

El Buzón de Santa 3D es el único bloque con componente custom (`fcx:santa_mailbox_interact`) para abrir el Buzón/Amigo Secreto al interactuar.

## Mecánicas clave

### Economía de Bastones (`candy_canes`) y Tienda de Bastones

- **Saldo:** scoreboard `candy_canes` con tope 1,000,000; el acumulado histórico se guarda por jugador en `christmas_candy_stats_v1` y se refleja en `fcx_bastones_top`. `/s:navidad` muestra el Top 10 histórico de Bastones Ganados.
- **Ganancia por combate:** al morir mobs hostiles, 18% de probabilidad (`COMBAT_DROP_CHANCE`) de soltar 2–5 Bastones (`COMBAT_DROP_MIN/MAX`), con cooldown de 3 s por jugador, tope diario de 150 Bastones (`COMBAT_DAILY_CAP`, estado `christmas_combat_daily_v1`) y aviso por ActionBar.
- **Canje físico:** el ítem `fcx:candy_cane` se canjea a **5 Bastones de saldo por unidad** (`EXCHANGE_CANDY_TO_SCORE = 5`); comprar el pack de 4 Bastones físicos cuesta 25 Bastones (canje asimétrico).
- **Tienda de Bastones (precios en Bastones):** Gorro de Santa 120, Caja de Regalo Sorpresa 60, Llave Cofre Navideño 90, pack 4 Galletas 20, pack 4 Bastones físicos 25. Decoración: árbol 45, luces 20 (x2), corona 25, bota 20, regalo decorativo 25 (x2), cascanueces 35, muñeco 30, poste 40, velas 28, chimenea 55, trineo 65, buzón 42, mesa de posada 38, esfera de nieve 35, estrella 45. Juguetes: campana 55, bola escarchada 14 (x4), cañón de confeti 16 (x2), varita de nieve 140, cajita musical 125. Posada: piñata 55, ponche 16 (x2), chocolate 16 (x2), buñuelo 14 (x3), tamal 20 (x2), pavo 28 (x1), rosca 24 (x2). Pirotecnia y baterías: ver tablas de pirotecnia y Puesto de Don Cohete.
- Las compras descuentan Bastones de forma atómica con rollback si falla la entrega (`buyShopItem`).

### Calendario de Adviento (24 días)

- Un reclamo por día calendario en zona horaria **UTC-6** (fecha `YYYY-MM-DD` calculada con desplazamiento de -6 h); estado en SQLite `christmas_advent_v1` (`lastClaimDate`, `totalClaims` de 0 a 24). El guardado ocurre antes de entregar los ítems para evitar doble cobro.
- **Días 1–23 (fórmula):** Bastones `15 + (día % 5) * 5` (15 a 35), Galletas `2 + (día % 3)` (2 a 4) y Bastones físicos `2 + (día % 2)` (2 a 3). Hitos extra: día 5 y 15 añaden 1 Caja de Regalo; día 8 añade 2 Luces Navideñas 3D; día 12 añade 1 Gorro de Santa 3D; día 18 añade 1 Árbol de Navidad 3D.
- **Días 10, 20 y 24:** otorgan 1 Llave de Crate Navideño mediante el contrato `crates:give_navidad_key` (evento `system.sendScriptEvent` con token único; el addon `crates` debe tener el hook activo).
- **Día 24 (Gran Premio de Nochebuena):** 100 Bastones, 2 Cajas de Regalo, 1 Gorro de Santa 3D, 1 Árbol de Navidad 3D y 1 Llave Navideña.
- Al reclamar se reproduce el jingle de Adviento (`note.bell`/`note.chime`) y partículas `minecraft:villager_happy`; si falta espacio se avisa que algunos ítems pueden caer al suelo.

### Caja de Regalo Sorpresa y Airdrops de Santa

- **Caja de Regalo Sorpresa (`fcx:christmas_gift_item`):** consume exactamente 1 unidad con lock por jugador; aplica una tabla ponderada de 10 premios (`GIFT_ITEM_LOOT_TABLE`): 30 Bastones (peso 18), 4 Galletas (14), 4 Bastones físicos (12), 3 Diamantes (11), 6 Esmeraldas (9), 2 Manzanas Doradas (8), 1 Árbol 3D (6), 2 Luces 3D (6), 1 Llave Navideña (9), 1 Gorro de Santa 3D (7). Reproduce jingle y 6 partículas `villager_happy`.
- **Airdrops automáticos y manuales:** entidad `fcx:christmas_gift` con 3 variantes visuales (`Rojo Clásico`, `Verde Pino`, `Azul Hielo`); intervalo automático de **50 minutos**, TTL de **15 minutos**, máximo **2 airdrops activos** (`activeAirdrops.size < 2`), búsqueda de superficie segura en Overworld con 8 intentos (`AIRDROP_MAX_ATTEMPTS`) dentro de un radio de **60 a 180 bloques** respecto a un jugador del Overworld, altura entre -58 y 300 y rechazo de superficies peligrosas (agua, lava, nieve en polvo, cactus, magma, campfire, fuego, berry bush).
- **Recompensa al abrir:** 35–60 Bastones + 3 Galletas; bono aleatorio: 25% 1 Llave Navideña, 40% 1 Caja de Regalo, 35% 4 Diamantes. Se anuncia la coordenada en el chat global y se elimina al expirar.

### Amigo Secreto / Buzón de Santa

- **Acceso:** bloque 3D `fcx:santa_mailbox` (componente custom `fcx:santa_mailbox_interact` + interacción con debounce de 15 ticks) o la opción Buzón en `/s:navidad`. Estado por jugador en SQLite `christmas_mailbox_v1`.
- **Envío:** se envuelve el ítem de la mano principal (cantidad elegida entre 1 y la cantidad en mano) a un jugador conectado o del registro histórico de conocidos (hasta 250 nombres, `KNOWN_PLAYERS_MAX = 250`); no se permite autoenvío. Dedicatoria saneada de máximo 80 caracteres; opción de envío anónimo como "Amigo Secreto"; cooldown de **30 segundos** por remitente; buzón destino con máximo **20 regalos pendientes**. El envío descuenta primero del inventario y persiste después, restaurando el ítem si falla el guardado.
- **Serialización del regalo:** conserva `typeId`, cantidad, `nameTag` (48 caracteres), hasta 4 líneas de lore (64 caracteres cada una) y encantamientos.
- **Bloqueos anti-dupe:** rechaza Shulker Boxes, Bundles, ítems cuyo nombre o lore contenga `cheque`, `bank check`, `llave`, `crate key`, `fcx_key` o un patrón de ID `id: xxxx` (cheques/llaves de crates).
- **Reclamo:** requiere al menos 1 ranura libre; retira del buzón y guarda antes de entregar, restaurando el registro si `addItem` falla. Avisa al destinatario conectado y reproduce jingle; al entrar al servidor se avisa si hay regalos pendientes en el buzón.

### Niebla, bienvenida y ambiente navideño

- **Nieve ambiental de 3 niveles (por jugador, SQLite `christmas_snow_pref_v1`):** `OFF`, `Eventos y Spawn` (valor por defecto; nieva cerca del Spawn en radio 96 bloques, airdrops y jefes en radio 80, solo Overworld y al aire libre) y `Nevada Global` (todo el Overworld exterior). El loop corre cada **8 ticks**, alterna eventos cada 2 pasadas y respeta los límites verticales -60 a 315; caché LRU acotada a 200 entradas. En Ajustes del Hub se alterna OFF / Eventos / Global.
- **Bienvenida "Laniatek Server's":** al `initialSpawn`, 35 ticks después (con polling de hasta 240 ticks si el puente no está listo), muestra título y subtítulo, banner de 4 líneas, aviso de regalos pendientes en el buzón, arreglo musical `welcome_song` de 2 voces (~5.5 s, sin archivos de audio extra) y pulsos de copos de nieve si la nieve no está en OFF. Cooldown anti-spam de **120 segundos** y flag `CHRISTMAS_WELCOME_ENABLED = true`.
- **Jingles integrados:** patrones `gift`, `advent`, `boss`, `welcome`, `welcome_song` y `castle_fanfare` reproducidos con sonidos nativos (`note.bell`, `note.chime`, `note.harp`).

### Piñata de Posada, comidas y consumibles

- **Piñata de Posada (`fcx:pinata_estrella`):** item colocable a 2.3 bloques al frente; cooldown de 10 s por jugador, máximo **4 piñatas activas**, TTL de **5 minutos**, requiere **6 golpes** (con debounce de 8 ticks entre golpes) para romperse. Al romperse suelta 2 Bastones físicos, 2 Galletas, 2 Buñuelos, 1 Chocolate y reparte un bono directo de **15–25 Bastones de saldo** a los jugadores en radio 8 bloques; reacciona a golpes de jugador (`entityHitEntity`) e interacción (`playerInteractWithEntity`).
- **Comidas de Posada (6):** Ponche Navideño (Ingnífugo 30 s + Regeneración I 8 s), Chocolate Caliente (Velocidad I 20 s + Regeneración I 8 s), Buñuelo con Miel (Velocidad I 15 s + Salto I 15 s), Tamal Navideño (Fuerza I 15 s + Saturación 2 s), Pavo Horneado (Absorción I 30 s + Regeneración I 10 s) y Rosca de Reyes (Regeneración I 8 s; 25% de probabilidad, con cooldown de 20 s, de "muñequito": +10 Bastones, 1 Tamal Navideño, anuncio global y jingle).
- **Bastón de Caramelo consumible:** Velocidad II 15 s + Salto I 15 s (100% de comercio seguro); **Galleta Navideña:** Regeneración I 10 s + Velocidad I 20 s.
- **Gorro de Santa 3D (`fcx:santa_hat`):** prenda de armadura para cabeza (`slot.armor.head`, protección 2, apilamiento 1).

### 3 Jefes Navideños 2.0 en rotación

- **Roster:** Rey de la Escarcha (`fcx:frost_golem_boss`, 750 HP, daño de ataque 13, caja 1.4x2.8), Krampus Navideño (`fcx:krampus_boss`, 680 HP, daño 12, caja 1.1x2.4) y Coloso de Nieve (`fcx:snow_colossus_boss`, 850 HP, daño 13, caja 1.5x2.9). Solo hay **1 jefe activo** a la vez; rotación automática cada **180 minutos**, TTL de **25 minutos**, requiere al menos 2 jugadores en Overworld para el spawn automático y reintenta en 5 minutos si falla.
- **Fases (umbrales de vida):** Fase 1 normal; Fase 2 "Despertar" al **≤70% HP** (gana Speed I 6000 ticks = 5 min y habilidad secundaria); Fase 3 "Furia Final" al **≤35% HP** con adds y mejora específica.
- **Escalado grupal anti-zerg:** si hay **3 o más jugadores** de combate en 32 bloques al invocar, aplica Resistencia I (3600 t = 3 min) y Absorción (2400 t = 2 min) con amp. 1 (`≥ 6` jugadores usa amp. 2); se anuncia por chat.
- **Anti-camper:** cada 5 s (`nextAntiCamperTick = +100` ticks) detecta al jugador más cercano a ≤16 bloques con `dy ≥ 3.2` (torre/campero); telegrafía 0.8 s (16 ticks) con partícula `boss_telegraph_fire`/`boss_telegraph_ice`, ActionBar y sonido, e impacta en radio 3.2 con daño 5 / 6 / 7 según fase.
- **Habilidades por jefe (telegrafiadas y no destructivas):**
  - **Rey de la Escarcha:** Salto Aplastante Glacial (telegraph 1.1 s; al caer, radio 7, daño 7/8/10 según fase, Slowness amp. 1 4 s y knockback) y Picos de Escarcha en Fase 2+ (hasta 3 objetivos, telegraph 1.2 s, radio 2.5, daño 8, Slowness amp. 2 2.5 s). En Fase 3 gana Resistencia I 240 t e invoca **3 Strays**.
  - **Krampus Navideño:** Embestida Sombría (telegraph 0.95 s; impacto radio 3.6, daño 8/9/11, Wither amp. 0 3 s, Darkness 2.5 s y knockback) y Lluvia de Carbón Ardiente en Fase 2+ (3 zonas telegrafiadas 1.1 s, radio 2.8, daño 7 y knockback). En Fase 3 gana Speed II 300 t, invoca **3 Esqueletos Wither** y atrae presas en radio 14.
  - **Coloso de Nieve:** Descarga de Bolas de Nieve Pesadas (3 ráfagas con 0.35 s entre cada una, radio 2.6, daño 5/6/7, Slowness amp. 0 3 s y knockback) y Ventisca Empujadora en Fase 2+ (telegraph 1.2 s, radio 10, daño 6/8, Slowness amp. 1 4 s y knockback 1.45/0.38). En Fase 3 se cura **+100 HP** (respetando el máximo), gana Resistencia I 200 t e invoca **3 Strays**.
- **Ciclo de habilidades:** cada 20 ticks; cooldown por fase en ticks 110 / 84 / 68 (5.5 s / 4.2 s / 3.4 s) y habilidad secundaria cada dos lanzamientos en Fase 2+.
- **Botín por daño (mínimo 30 de daño para calificar):** Top 1 (MVP) recibe 120 Bastones, 2 Cajas de Regalo, 1 Llave Navideña garantizada y un premio temático (Frost: 1 Castillo Pirotécnico Mediano; Krampus: 1 Piñata de 7 Picos; Coloso: 2 Pavos Horneados). Top 2–3 recibe 80 Bastones, 1 Caja de Regalo, 70% Llave Navideña (si no, 1 Árbol 3D) y 2 unidades temáticas (Cohete Navideño / Cohetón Mexicano / Chocolate Caliente). Resto de participantes con ≥30 de daño recibe 45 Bastones, 1 Caja de Regalo, 2 Galletas y 2 Bastones físicos; se anuncia el podio.

### Juguetes e ítems interactivos (5)

- **Campana Navideña (`fcx:christmas_bell`, reutilizable, CD 1.5 s):** 8 notas según el ángulo de vista (`BELL_SCALE_PITCHES` de 0.707 a 1.414), sonido `note.bell` en radio 12; agachado toca una secuencia de 3 notas (0, 3 y 6 ticks).
- **Bola de Nieve Escarchada (`fcx:frost_snowball`, consume 1, CD 1.2 s):** lanza una bola de nieve (`minecraft:snowball`) con estela de copos durante 14 pasos de 2 ticks; al impactar entidad aplica Slowness I (amp. 0) 60 ticks (3 s) a jugadores distintos al tirador y mobs hostiles, y partículas/sonido de nieve; no aplica a creativos/espectadores.
- **Cañón de Confeti Navideño (`fcx:confetti_cannon`, consume 1, CD 2.5 s):** lanza 4 ráfagas de partículas `fcx:confetti_burst` en cono frontal a 1.1–4.4 bloques con sonidos `firework.blast` y `firework.twinkle` (radio 14); no destructivo.
- **Varita de Nieve (`fcx:snow_wand`, reutilizable, CD 4.0 s):** crea una nube cosmética de nieve 3 bloques al frente (7 pulsos de 10 ticks = 3.5 s con 6 copos por pulso y end rods); agachado añade Speed I (amp. 0) 80 ticks (4 s).
- **Cajita Musical Navideña (`fcx:christmas_music_box`, reutilizable, CD 2.0 s):** menú con 3 villancicos (`Jingle Bells` ~7.4 s, `Noche de Paz` ~8.2 s, `Campanas de Posada` ~6.6 s) o silenciar; reproduce notas nativas en radio 12 bloques con partículas de nota y bloquea overlap de dos cajitas en un radio de 18 bloques.

### Pirotecnia Mexicana 2.0, Castillos y 5 Baterías 3D (100 a 1,000 tiros)

- **100% no destructiva:** las secuencias de pirotecnia no usan explosiones de terreno ni daño PvP; usan partículas, sonidos y empujones cosméticos suaves (`applyCosmeticNudge9B`).
- **Arrojadizos y cohetes base:** `fcx:cebollita` (vuelo parabólico y giro de 4.2 s con brincos y chispas), `fcx:coheton_mexicano` (vuelo, mecha de 1.4 s y estallido doble), `fcx:luz_bengala` (10 s en mano; agachado arcoíris), `fcx:christmas_firework` (cohete navideño con doble corona en el cielo), `fcx:castillo_pirotecnico` (12 s = 48 pasos de 5 ticks, 1 rueda + 3 cohetes), `fcx:castillo_mediano` (20 s = 80 pasos, 2 ruedas + 6 cohetes) y `fcx:castillo_grande` (30 s = 120 pasos, 5 actos + 10 cohetes + anuncio global).
- **Límites globales:** máximo **6** pirotecnias arrojadizas/cohetes activas, **2** castillos, **2** baterías, **1** Batería Imperial exclusiva (mientras corre bloquea encender otras baterías; la Imperial espera a que no haya baterías activas), **10** arrojadizos 9B, **4** efectos de piso 9B, **1** Torito de Feria y **6** efectos de mano 9B.
- **Cooldowns:** normal 3 s; bengala 2 s; castillo chico/mediano/grande 15/25/40 s; batería chica/mediana/grande/suprema/imperial 30/45/60/90/180 s.
- **5 Baterías Pirotécnicas 3D (`fcx:firework_cake`, variantes 0..4):**

| Batería | Tiros | Actos / duración | Detalles verificados |
|---|---:|---|---|
| Chica (`fcx:bateria_chica`) | 100 | 4 tandas, ~32 s (`ttlMs` 44,000; `endTick` 630) | Diseños como peony, ring, chrysanthemum, star_5, saturn_ring, heart, palm, kamuro_curtain, tricolor_finale y salvas finales; apertura con minas terrestres |
| Mediana (`fcx:bateria_mediana`) | 200 | 5 tandas, ~48 s (`ttlMs` 64,000; `endTick` 995) | Figuras grandes, camaleón, crossettes, cascadas y cierre con salvas de 9–10 tiros |
| Grande (`fcx:bateria_grande`) | 300 | 6 actos, ~65 s (`ttlMs` 82,000; `endTick` 1,365) | Actos de 50 tiros con figuras navideñas (snowflake, pine_tree, creeper_face), doble ruptura y gran cierre Kamuro |
| Suprema (`fcx:bateria_suprema`) | 500 | 6 actos, ~90 s (`ttlMs` 108,000; `endTick` 1,845) | Anuncio global al encender, 6 actos con 22+ diseños y salvas finales de hasta 16 tiros; máximo 1 en inventario |
| Imperial (`fcx:bateria_imperial_1000`) | 1,000 | 8 actos, ~2 min 15 s (`ttlMs` 155,000; `endTick` 2,660) | Exclusiva: anuncio global épico, 8 actos (120+100+130+130+120+120+110+170 tiros), pausa dramática de 1.8 s y 12 mega salutes finales; máximo 1 en inventario y bloqueo de otras baterías mientras corre |

- Las 5 baterías usan el estado de entidad `fcx:firework_cake` con `variant 0..4`, mecha inicial de 2 s (nameTag de cuenta regresiva), eventos `fcx:start_firing` / `fcx:stop_firing` y un presupuesto de partículas de 95 por tick.
- **Gran Feria Pirotécnica Mexicana 9B:** 15 ítems nuevos más la mejora de `fcx:luz_bengala` (16 pirotecnias). Arrojadizos: `fcx:brujita` (impacto instantáneo, CD 250 ms), `fcx:huevo_codorniz` (1 rebote corto + lluvia crepitante 1.2 s), `fcx:bomba_humo` (rueda 1 s + nube RGB densa 5 s), `fcx:buscapies` (zigzag 3.5 s a ras de suelo + pop final), `fcx:paloma_r15` (arco pesado + mecha 2.2 s + detonación masiva + empujón cosmético), `fcx:abejita` (gira 0.7 s y despega 10 bloques en espiral), `fcx:flash_strobe` (mecha 0.8 s + 12 flashes acelerados durante 4 s). De mano: `fcx:vela_romana` (8 bolas luminosas cada 10 ticks, 4 s), `fcx:chiflador` (trayectoria ondulante con silbido y tronido a 20 bloques), `fcx:mortero_mano` (reutilizable, agachado cicla 6 diseños: Corazón, Estrella, Copo de Nieve, Cara de Creeper, Pino Navideño y Bomba Tricolor; consume munición de polvo/cohete). De piso 3D: `fcx:volcan_dorado` (mecha 1.5 s + erupción 8 s de 2 a 7 bloques y crackle final), `fcx:rehilete` (giro 7 s con espiral centrífuga multicolor), `fcx:metralleta` (24 tiros en 4.5 s + remate heavy_cannon), `fcx:tubo_mortero` (mecha 2 s + sube 24 bloques + mega-bomba doble capa). **Torito de Feria 3D (`fcx:torito_feria`, máximo 1):** 16 s de embestidas erráticas con chispas, buscapiés, empujón suave y gran final tricolor.
- **Recetas y precios de pirotecnia:** las 51 recetas de la tabla siguiente incluyen los ítems 9B; los precios del Puesto de Don Cohete se detallan más abajo.

### Puesto 3D de Pirotecnia «El Puesto de Don Cohete»

- **Entidad:** `fcx:pirotecnia_stall` (2.2x2.3, salud 9999, persistente, invulnerable, física sin gravedad, nombre visible, interacción "Ver Pirotecnia"). Se coloca desde el Panel Admin con alineación cardinal a 2.5 bloques al frente y añade un `minecraft:light_block_12` dos bloques arriba si es aire, guardado en `christmas_stall_lights_v1` para restauración al retirar.
- **Interacción:** al golpear/interactuar (con debounce de 15 ticks en el bloque equivalente de interacción del puesto) muestra saludo de Don Cohete con cooldown de 10 s, sonido `note.bell` y abre el catálogo con 4 categorías: Arrojadizos y Chispas, De Mano y Apuntados, Piso 3D y Torito de Feria, Baterías y Castillos.
- **Pago dual atómico:** cada artículo define precio en **Bastones** (`candy_canes`) y en **Dinero** (`money`); el jugador elige la moneda en el ModalForm. Se valida la moneda, el saldo y las ranuras necesarias; se cobra, se entrega y, si algo falla, se revierte la entrega y se devuelve el pago. Los pagos con dinero usan el scoreboard `money` (tope 2,147,483,647) y notifican `currency:wealth_ping`.
- **Combos de Fiesta (-15% de ahorro):**

| Combo | Contenido | Precio Bastones (regular) | Precio Dinero (regular) |
|---|---|---:|---:|
| Bolsa Callejera | 16x Brujitas, 4x Cebollitas, 4x Bengala, 2x Buscapiés | 40 (48) | $465 ($550) |
| Pack Posada Familiar | 1x Batería Chica, 2x Volcán, 1x Rehilete, 2x Vela Romana | 114 (134) | $799 ($940) |
| Pack Gran Feria Mexicana | 1x Batería Grande, 1x Torito, 1x Metralleta, 2x R-15 | 465 (549) | $2,355 ($2,775) |
| Pack Show Supremo | 1x Batería Suprema, 1x Castillo Mediano, 2x Mortero Calibre Grueso, 1x Torito | 879 (1,034) | $4,315 ($5,080) |

- **Catálogo y precios del Puesto (Bastones / Dinero):** Cebollita 3/$25, Cohetón 8/$40, Brujita 1/$15, Huevo de Codorniz 3/$35, Bomba de Humo 4/$45, Buscapiés 4/$45, R-15 11/$95, Abejita 4/$50, Bomba Estroboscópica 6/$65, Cohete Navideño 6/$50, Luz de Bengala 3/$30, Chiflador 4/$45, Vela Romana 13/$110, Mortero de Mano 240/$1,200, Volcán Dorado 14/$140, Rehilete 15/$160, Metralleta 17/$185, Mortero Calibre Grueso 42/$240, Torito de Feria 210/$950, Batería Chica 65/$280, Mediana 150/$680, Grande 300/$1,450, Suprema 550/$2,800, Imperial 1,800/$12,500, Castillo Chico 85/$350, Castillo Mediano 190/$850 y Castillo Grande 380/$1,800.
- **Ambiente:** cada 110 ticks (~5.5 s) y si hay un jugador a ≤14 bloques, emite 2 chispas doradas `fcx:fw_point_star` cerca de las linternas; el Panel Admin permite colocar, girar 90° y retirar el puesto cercano (radio 8 bloques) restaurando la luz.

## Crafteos/Uso

Todas las recetas son `minecraft:recipe_shaped`, `format_version: 1.20.10`, estación `crafting_table`. En el patrón, `·` representa una celda vacía. Se listan los 51 archivos de receta; `fcx:luz_bengala` aparece dos veces por tener dos recetas alternativas válidas.

| Resultado | Patrón (· = celda vacía) | Ingredientes |
|---|---|---|
| Abejita Giratoria (`fcx:abejita`) x4 | `P·P / ·G· / ·Y·` | G=minecraft:gunpowder, P=minecraft:paper, Y=minecraft:yellow_dye |
| Batería Pirotécnica Chica · 100 Tiros (`fcx:bateria_chica`) x1 | `RFR / PGP / PIP` | F=fcx:christmas_firework, G=minecraft:gunpowder, I=minecraft:iron_ingot, P=minecraft:paper, R=minecraft:red_dye |
| Batería Pirotécnica Grande · 300 Tiros (`fcx:bateria_grande`) x1 | `FDF / CMC / BGB` | B=minecraft:gold_block, C=fcx:bateria_chica, D=minecraft:diamond, F=fcx:christmas_firework, G=minecraft:gunpowder, M=fcx:bateria_mediana |
| Batería Imperial · 1,000 Tiros (`fcx:bateria_imperial_1000`) x1 | `SNS / FGF / DGD` | D=minecraft:diamond_block, F=fcx:christmas_firework, G=minecraft:gold_block, N=minecraft:nether_star, S=fcx:bateria_suprema |
| Batería Pirotécnica Mediana · 200 Tiros (`fcx:bateria_mediana`) x1 | `FGF / DCD / PBP` | B=minecraft:gunpowder, C=fcx:bateria_chica, D=minecraft:green_dye, F=fcx:christmas_firework, G=minecraft:gold_ingot, P=minecraft:paper |
| Batería Pirotécnica Suprema · 500 Tiros (`fcx:bateria_suprema`) x1 | `FEF / LGL / DND` | D=minecraft:diamond, E=minecraft:emerald_block, F=fcx:christmas_firework, G=minecraft:gunpowder, L=fcx:bateria_grande, N=minecraft:gold_block |
| Bomba de Humo de Colores (`fcx:bomba_humo`) x4 | `·D· / PGP / ·P·` | D=minecraft:red_dye, G=minecraft:gunpowder, P=minecraft:paper |
| Brujitas / Tronadores (`fcx:brujita`) x8 | `PPP / PSP / PPP` | P=minecraft:paper, S=minecraft:sand |
| Buñuelo con Miel (`fcx:bunuelo`) x3 | `·S· / WEW / ·S·` | E=minecraft:egg, S=minecraft:sugar, W=minecraft:wheat |
| Buscapiés / Ratón Loco (`fcx:buscapies`) x4 | `··P / ·G· / P··` | G=minecraft:gunpowder, P=minecraft:paper |
| Centro de Mesa con Velas (`fcx:candle_centerpiece`) x1 | `CCC / LGL` | C=minecraft:candle, G=minecraft:gold_nugget, L=minecraft:spruce_leaves |
| Bastón de Caramelo (`fcx:candy_cane`) x2 | `SR· / S·S / S··` | R=minecraft:red_dye, S=minecraft:sugar |
| Poste de Bastón Luminoso (`fcx:candy_cane_lamp`) x1 | `·CL / ·C· / ·G·` | C=fcx:candy_cane, G=minecraft:gold_nugget, L=minecraft:lantern |
| Castillo Pirotécnico Grande (`fcx:castillo_grande`) x1 | `FDF / CMC / BGB` | B=minecraft:gold_block, C=fcx:castillo_pirotecnico, D=minecraft:diamond, F=fcx:christmas_firework, G=minecraft:gunpowder, M=fcx:castillo_mediano |
| Castillo Pirotécnico Mediano (`fcx:castillo_mediano`) x1 | `FGF / WCW / TBT` | B=minecraft:gold_block, C=fcx:castillo_pirotecnico, F=fcx:christmas_firework, G=minecraft:gold_ingot, T=minecraft:stick, W=minecraft:gunpowder |
| Castillo Pirotécnico Chico (`fcx:castillo_pirotecnico`) x1 | `TYT / RGD / TPT` | D=minecraft:green_dye, G=minecraft:gunpowder, P=minecraft:paper, R=minecraft:red_dye, T=minecraft:stick, Y=minecraft:yellow_dye |
| Cebollita Pirotécnica (`fcx:cebollita`) x4 | `·S· / RGP / ·P·` | G=minecraft:gunpowder, P=minecraft:paper, R=minecraft:red_dye, S=minecraft:string |
| Chiflador de Varita (`fcx:chiflador`) x4 | `·P· / ·G· / ·S·` | G=minecraft:gunpowder, P=minecraft:paper, S=minecraft:stick |
| Chocolate Caliente (`fcx:chocolate_caliente`) x2 | `·C· / SMS / ·B·` | B=minecraft:glass_bottle, C=minecraft:cocoa_beans, M=minecraft:milk_bucket, S=minecraft:sugar |
| Campana Navideña (`fcx:christmas_bell`) x1 | `·R· / GGG / ·G·` | G=minecraft:gold_ingot, R=minecraft:red_dye |
| Galleta Navideña (`fcx:christmas_cookie`) x4 | `·S· / WCW / ·B·` | B=minecraft:sweet_berries, C=minecraft:cocoa_beans, S=minecraft:sugar, W=minecraft:wheat |
| Chimenea Navideña 3D (`fcx:christmas_fireplace`) x1 | `BBB / BCB / SSS` | B=minecraft:brick, C=minecraft:campfire, S=minecraft:stone_bricks |
| Cohete Navideño (`fcx:christmas_firework`) x3 | `RYD / PGP / ·T·` | D=minecraft:green_dye, G=minecraft:gunpowder, P=minecraft:paper, R=minecraft:red_dye, T=minecraft:stick, Y=minecraft:yellow_dye |
| Luces Navideñas 3D (`fcx:christmas_lights`) x2 | `SSS / RGY` | G=minecraft:glowstone_dust, R=minecraft:red_dye, S=minecraft:string, Y=minecraft:yellow_dye |
| Trineo de Santa 3D (`fcx:christmas_sleigh`) x1 | `R·R / RWR / G·G` | G=minecraft:gold_ingot, R=minecraft:red_wool, W=minecraft:spruce_planks |
| Bota Navideña 3D (`fcx:christmas_stocking`) x1 | `WW· / RR· / RRR` | R=minecraft:red_wool, W=minecraft:white_wool |
| Árbol de Navidad 3D (`fcx:christmas_tree`) x1 | `·G· / LSL / ·P·` | G=minecraft:gold_nugget, L=minecraft:spruce_leaves, P=minecraft:flower_pot, S=minecraft:spruce_sapling |
| Corona Navideña 3D (`fcx:christmas_wreath`) x1 | `·L· / L·L / BRB` | B=minecraft:sweet_berries, L=minecraft:spruce_leaves, R=minecraft:red_wool |
| Paloma / Cohetón (`fcx:coheton_mexicano`) x2 | `·S· / PGP / RGR` | G=minecraft:gunpowder, P=minecraft:paper, R=minecraft:red_dye, S=minecraft:string |
| Cañón de Confeti Navideño (`fcx:confetti_cannon`) x2 | `RGY / ·P· / ·G·` | G=minecraft:gunpowder, P=minecraft:paper, R=minecraft:red_dye, Y=minecraft:yellow_dye |
| Bola de Nieve Escarchada (`fcx:frost_snowball`) x4 | `·S· / SIS / ·S·` | I=minecraft:packed_ice, S=minecraft:snowball |
| Regalo Decorativo 3D (`fcx:gift_decor_block`) x2 | `RGR / GPG / RGR` | G=minecraft:gold_nugget, P=minecraft:paper, R=minecraft:red_wool |
| Huevo de Codorniz (`fcx:huevo_codorniz`) x4 | `·P· / PGP / ·S·` | G=minecraft:gunpowder, P=minecraft:paper, S=minecraft:sand |
| Luz de Bengala (`fcx:luz_bengala`) x4 | `··L / ·G· / S··` | G=minecraft:gunpowder, L=minecraft:glowstone_dust, S=minecraft:stick |
| Luz de Bengala (`fcx:luz_bengala`) x4 | `·Y· / ·G· / ·T·` | G=minecraft:gunpowder, T=minecraft:stick, Y=minecraft:yellow_dye |
| Metralleta / Ristra 24 Tiros 3D (`fcx:metralleta`) x2 | `GPG / DDD / GPG` | D=minecraft:red_dye, G=minecraft:gunpowder, P=minecraft:paper |
| Cascanueces 3D (`fcx:nutcracker_decor`) x1 | `·B· / GRG / ·W·` | B=minecraft:black_wool, G=minecraft:gold_nugget, R=minecraft:red_wool, W=minecraft:oak_planks |
| R-15 Cañón Trueno (`fcx:paloma_r15`) x2 | `PGP / GDG / PGP` | D=minecraft:red_dye, G=minecraft:gunpowder, P=minecraft:paper |
| Pavo Horneado (`fcx:pavo_horneado`) x1 | `·A· / CCC / ·B·` | A=minecraft:apple, B=minecraft:bread, C=minecraft:cooked_chicken |
| Piñata de Posada (7 Picos) (`fcx:pinata_estrella`) x1 | `·S· / RPY / ·B·` | B=minecraft:sugar, P=minecraft:paper, R=minecraft:red_dye, S=minecraft:string, Y=minecraft:yellow_dye |
| Ponche Navideño (`fcx:ponche_navideno`) x2 | `·A· / SGC / ·B·` | A=minecraft:apple, B=minecraft:glass_bottle, C=minecraft:sugar_cane, G=minecraft:sweet_berries, S=minecraft:sugar |
| Mesa de Posada 3D (`fcx:posada_table`) x1 | `RWR / PPP / S·S` | P=minecraft:spruce_planks, R=minecraft:red_carpet, S=minecraft:stick, W=minecraft:white_carpet |
| Rehilete de Santa Catarina 3D (`fcx:rehilete`) x2 | `GPG / PSP / ·S·` | G=minecraft:gunpowder, P=minecraft:paper, S=minecraft:stick |
| Rosca de Reyes (`fcx:rosca_reyes`) x2 | `SWS / WEW / GBG` | B=minecraft:apple, E=minecraft:egg, G=minecraft:sweet_berries, S=minecraft:sugar, W=minecraft:wheat |
| Buzón de Santa 3D (`fcx:santa_mailbox`) x1 | `RRR / RPG / ·S·` | G=minecraft:gold_nugget, P=minecraft:paper, R=minecraft:red_dye, S=minecraft:spruce_fence |
| Esfera de Nieve 3D (`fcx:snow_globe`) x1 | `·G· / GSG / ·P·` | G=minecraft:glass, P=minecraft:dark_oak_slab, S=minecraft:snowball |
| Muñeco de Nieve Mini 3D (`fcx:snowman_decor`) x1 | `·B· / CSC / ·S·` | B=minecraft:black_wool, C=minecraft:carrot, S=minecraft:snow |
| Estrella de Belén 3D (`fcx:star_of_bethlehem`) x1 | `·G· / GDG / ·G·` | D=minecraft:glowstone_dust, G=minecraft:gold_ingot |
| Tamal Navideño (`fcx:tamal_navideno`) x2 | `·P· / WMW / ·R·` | M=minecraft:cooked_porkchop, P=minecraft:paper, R=minecraft:beetroot, W=minecraft:wheat |
| Vela Romana (8 Tiros) (`fcx:vela_romana`) x2 | `LGL / PGP / ·S·` | G=minecraft:gunpowder, L=minecraft:glowstone_dust, P=minecraft:paper, S=minecraft:stick |
| Volcán Pirotécnico 3D (`fcx:volcan_dorado`) x2 | `·L· / PGP / GGG` | G=minecraft:gunpowder, L=minecraft:glowstone_dust, P=minecraft:paper |

Nota: los 8 ítems sin archivo de receta en `recipes/` son `fcx:santa_hat`, `fcx:christmas_gift_item`, `fcx:christmas_music_box`, `fcx:flash_strobe`, `fcx:mortero_mano`, `fcx:snow_wand`, `fcx:torito_feria` y `fcx:tubo_mortero`; se obtienen por la Tienda de Bastones, el catálogo del Puesto de Don Cohete, Adviento, recompensas de jefe, buzón del evento o los kits del Panel Admin. Los 15 bloques decorativos sí tienen receta y se colocan en el mundo; el buzón usa el componente custom `fcx:santa_mailbox_interact`.

Pasos de uso:
1. Ejecutar `/s:navidad` (o interactuar con `fcx:santa_npc` / recibir `navidad:open_menu`) para abrir el Hub: Adviento, Tienda de Bastones, Amigo Secreto/Buzón, Eventos (Airdrops y Jefe), Top Bastones Ganados y cambio de nieve OFF / Eventos / Global.
2. Reclamar el regalo diario de Adviento; usar los Bastones en la Tienda de Bastones en sus subcategorías de decoración, juguetes, pirotecnia y posada; canjear Bastones físicos por saldo desde la propia tienda.
3. Enviar regalos desde el Buzón (ítem en mano + dedicatoria, opcionalmente anónimo) o abrir el bloque `fcx:santa_mailbox`; reclamar regalos pendientes desde el buzón.
4. Colocar decoración y bloques 3D; usar los juguetes con clic derecho; colocar la Piñata de Posada y golpearla 6 veces; consumir las comidas de Posada para obtener sus buffs.
5. Encender pirotecnia y baterías con clic derecho desde la mano; en el Puesto 3D `fcx:pirotecnia_stall` (o mediante administrador) comprar con Bastones o Dinero usando el catálogo, combos y selector de moneda.
6. Los administradores pueden abrir el Panel Admin del Hub para invocar Santa, colocar/girar/retirar el Puesto, lanzar airdrops, invocar jefes (Escarcha/Krampus/Coloso), entregar kits (decoración, Fase 8C, 5 baterías, Gran Feria 9B), dar Bastones/ítems, probar bienvenida y ráfaga de nieve, o pausar la rotación automática de airdrops/jefes.

## Comandos y permisos

| Comando / Trigger | Descripción | Permiso requerido |
|---|---|---|
| `/s:navidad` | Abre el Hub Navideño del jugador | `CommandPermissionLevel.Any`, solo jugadores |
| Scriptevent `navidad:open_menu` | Abre el Hub Navideño al jugador origen o al jugador indicado por ID/nombre en el mensaje | Disparado por otros addons del servidor (`core_commands_addon`, `home_spawn_addon`); no requiere jugador origen |
| Interacción con `fcx:santa_npc` | Abre el Hub Navideño (debounce de 15 ticks) | Cualquier jugador |
| Interacción con `fcx:pirotecnia_stall` | Abre el catálogo del Puesto de Don Cohete | Cualquier jugador |
| Interacción con `fcx:christmas_gift` / golpe | Reclama el Airdrop de Santa | Cualquier jugador |
| Interacción con `fcx:pinata_estrella` / golpe | Registra golpes a la Piñata; al 6.º golpe la rompe y reparte premios | Cualquier jugador |
| Interacción con bloque `fcx:santa_mailbox` | Abre el Buzón / Amigo Secreto (componente `fcx:santa_mailbox_interact`, debounce de 15 ticks) | Cualquier jugador |
| Uso de ítems de pirotecnia, juguetes, comida o regalo | Ejecuta la secuencia, buff, apertura o compra correspondiente | Cualquier jugador |
| Botón "Panel Admin Navidad" en el Hub | Invocar Santa, gestionar Puesto 3D, lanzar Airdrops, invocar Jefes, kits, entregar Bastones/ítems, probar bienvenida/nieve y pausar automatizaciones | `isChristmasAdmin` (`PlayerPermissionLevel.Operator`, `isOp` o tags `op`/`admin`) |

Contratos de salida: el addon emite `crates:give_navidad_key` para entregar Llaves Navideñas (Adviento, tienda, jefes y airdrops) y `currency:wealth_ping` al modificar el saldo de dinero del Puesto 3D. No registra comandos admin adicionales aparte de `/s:navidad`.

## Compatibilidad/Dependencias

- **Versiones:** Behavior Pack `1.11.0`; Resource Pack `christmas_event_rp` `1.11.0` (UUID `d4e4083d-a51a-4e31-944d-287d76d882c7`); `min_engine_version` `1.26.0`.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`.
- **Dependencias e integraciones observadas:**
  - `crates_addon`: contrato `crates:give_navidad_key` (el RP/BP asume el hook `CHRISTMAS_EVENT_ENABLED` del lado de crates para entregar Llaves Navideñas con ID único).
  - `currency_addon`: scoreboard `money` para el pago en Dinero del Puesto 3D y evento `currency:wealth_ping` al actualizar el saldo; la economía de Bastones usa scoreboards aislados `candy_canes` y `fcx_bastones_top`.
  - SQLite V3: claves `christmas_advent_v1`, `christmas_snow_pref_v1`, `christmas_combat_daily_v1`, `christmas_candy_stats_v1`, `christmas_airdrop_config_v1`, `christmas_boss_config_v1`, `christmas_mailbox_v1`, `christmas_known_players_v1`, `christmas_stall_lights_v1`.
  - Hooks del ecosistema (fuera de este BP): el flag `CHRISTMAS_EVENT_ENABLED` y las rutas `/s:navidad`/NPCs/categoría de tienda/protección de entidades viven en `core_commands_addon`, `home_spawn_addon`, `crates_addon`, `shop_addon` y `lag_cleaner_addon`; desactivar el evento requiere apagar esos hooks y retirar los packs del mundo.
- **Recursos propios del RP:** 62 mobs vanilla con overlay 3D, 15 bloques 3D, 10 entidades custom, 29 partículas, 20 SFX OGG, 44 iconos de ítems, texturas de atmósfera invernal (`lantern`, `soul_lantern`, `cake_*`, `cookie`, `leaves_spruce*`, `weather.png`, `moon_phases.png`).

## Notas de versión

- Versión actual del BP y del RP: `1.11.0` (RP v1.11.0).
- El manifiesto del BP describe: «Evento Navideño FCX: Puesto 3D de Don Cohete (combos y pago dual), 15 bloques 3D, Gran Feria Pirotécnica (16 pirotecnias 3D + Torito), 5 baterías 3D (100-1,000 tiros · 24 diseños · 24+ paletas), Piñata, 5 juguetes y 3 jefes 2.0.»
- El código contiene comentarios de fases previas (Fase 6B, 7C, 8C, 9B, 9C) y algunos `console.warn` conservan textos de versiones anteriores (`v1.10.0 - Fase 9C` y "Fase 6B inicializando"); la versión vigente del manifiesto es `1.11.0`.
- No hay archivos de changelog por addon en el repositorio; el detalle proviene de los scripts, recetas, ítems, bloques, entidades, textos y recursos actuales.
- La cifra de 24 diseños/24+ paletas y los totales de 62 mobs/20 SFX provienen del manifiesto del RP y de los recursos presentes; el código de coreografía confirma 6 actos en la Batería Suprema y 8 actos en la Batería Imperial, y los 20 SFX OGG están presentes en `sounds/fcx/fw/`.
