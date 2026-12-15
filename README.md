<div align="center">

# Pack de Addons Survival para Minecraft BDS (`1.26.x`)

**Ecosistema survival modular, interconectado y 100% en español compuesto por 31 Behavior Packs + 3 Resource Packs, con persistencia externa SQLite V3 y cero toggles experimentales.**

[![Web Oficial](https://img.shields.io/badge/Web%20Oficial-fcx--bedrock--addons.pages.dev-0ea5e9?style=for-the-badge&logo=cloudflare&logoColor=white)](https://fcx-bedrock-addons.pages.dev/)
[![BDS 1.26.x](https://img.shields.io/badge/BDS-1.26.x%20(1.26.60%2B)-2ea44f?style=for-the-badge&logo=minecraft&logoColor=white)](#instalacion)
[![Script API 2.11.0](https://img.shields.io/badge/Script%20API-%40minecraft%2Fserver%202.11.0-0969da?style=for-the-badge)](AGENTS.md)
[![Addons](https://img.shields.io/badge/Suite-31%20Behavior%20Packs%20%2B%203%20RP-8250df?style=for-the-badge)](#los-27-addons)
[![SQLite V3](https://img.shields.io/badge/Persistencia-SQLite%20V3%20(WAL)-bf8700?style=for-the-badge&logo=sqlite&logoColor=white)](#arquitectura-sqlite)
[![Cero Experimentales](https://img.shields.io/badge/Experimentales-0%20Toggles-1a7f37?style=for-the-badge)](#pilares-del-ecosistema)
[![Licencia Source-Available (ARR)](https://img.shields.io/badge/Licencia-Source--Available%20%28ARR%29-6e7781?style=for-the-badge)](LICENSE)

[Pilares del Ecosistema](#pilares-del-ecosistema) · [Cómo se Conectan](#como-se-conectan) · [Los 31 Addons](#los-27-addons) · [Arquitectura SQLite](#arquitectura-sqlite) · [Módulo Estacional](#modulo-estacional) · [Instalación](#instalacion) · [Herramientas](#herramientas)

</div>

---

Esta suite convierte un servidor dedicado vanilla de **Minecraft Bedrock Dedicated Server (`BDS 1.26.x`)** en un **servidor survival multijugador listo para producción 24/7**, usando `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`. En lugar de depender de scripts aislados o propiedades dinámicas propensas a corrupción, todos los módulos comparten contratos económicos, seguridad por capas y un demonio externo en Node.js con **SQLite en modo WAL**.

> **Web Oficial:** [fcx-bedrock-addons.pages.dev](https://fcx-bedrock-addons.pages.dev/) — Catálogo interactivo de los 31 addons, fichas técnicas con comandos y crafteos, guía de instalación y changelog.
>
> Accesos directos: [Catálogo de Addons](https://fcx-bedrock-addons.pages.dev/addons) · [Instalación](https://fcx-bedrock-addons.pages.dev/instalacion) · [Changelog](https://fcx-bedrock-addons.pages.dev/changelog)

---

<a id="pilares-del-ecosistema"></a>
## Los 6 Pilares del Ecosistema

| Pilar | Qué resuelve en un servidor survival real | Módulos protagonistas |
|---|---|---|
| **1. Economía Viva y Anti-Inflación** | Emisión diaria acotada (`reserveEmission()`), banco con intereses, tienda oficial con **precios dinámicos flotantes** hasta piso del **60%** contra granjas AFK, subastas globales con **anti-sniper (+60s)** e intercambio mixto cara a cara con cuenta regresiva de **3s**. | `currency_addon`, `shop_addon`, `auction_house_addon`, `trade_addon` |
| **2. Progresión, Empleos y Comunidad** | Oficios con pasivas reales en el mundo (**Treecapitator de 16 troncos**, auto-replantado y **25%** doble mena) + cuota diaria (`$1,000`), meta colectiva de **30 misiones** que activa un **Booster Global +50%**, 5 rangos jugables, racha de 30 días y clanes hasta nivel 5 (**24 miembros**). | `jobs_addon`, `quests_addon`, `ranks_addon`, `rewards_addon`, `clans_addon` |
| **3. Protección y Seguridad Survival** | Reclamos con partículas perimetrales, banderas (`pvp`, `explosions`, `visitor_doors`), **SafeZones** admin anti-fuego/mecheros/fireballs/propagación, duelos en coliseo, inmunidad PvP de **30 min** para novatos, tumbas seguras, hogares/TPA y moderación por token + roles con topes de castigo. | `protection_addon`, `newbie_addon`, `home_spawn_addon`, `fcx_limited_admin`, `anticheat_addon`, `antidupe_addon` |
| **4. Persistencia Externa SQLite V3** | Cero `dynamicProperties` para estado de negocio: la economía, zonas, clanes, subastas y progreso viven fuera de LevelDB en `data/pacifico_server.db` (modo WAL ACID), con batching de `50 ms`, chunking bidireccional, respaldo cada 60 min y rehidratación *fail-closed* tras `/reload` o reinicios de BDS. | `bridge/sqlite-daemon.js`, `bridge/database.js`, `tools/sync-shared.js` |
| **5. Módulos Estacionales Reversibles** | Arquitectura de temporada desacoplada mediante flags (`CHRISTMAS_EVENT_ENABLED`) y economía propia (`candy_canes`), permitiendo activar eventos masivos con modelos 3D, pirotecnia y jefes sin contaminar LevelDB ni la economía principal al apagarlos. | `christmas_event_addon`, `christmas_event_rp` |
| **6. Cero Experimentales y Listo para Móvil** | Sin toggles experimentales frágiles ante actualizaciones de BDS; toda la experiencia se centraliza en menús nativos (`/s:menu`) tolerantes a estado ocupado y un Resource Pack ligero (**~1.70 MB**) optimizado para clientes móviles. | `core_commands_addon`, `christmas_event_rp` |

---

<a id="como-se-conectan"></a>
## Cómo se Conectan los Addons

Todos los sistemas orbitan alrededor de un **Hub gráfico unificado (`/s:menu`)**, la **Economía Central (`currency_addon`)** y el **Puente SQLite V3**, evitando dependencias en LevelDB:

```mermaid
flowchart LR
    classDef core fill:#1f6feb,stroke:#58a6ff,color:#ffffff
    classDef econ fill:#9e6a03,stroke:#d29922,color:#ffffff
    classDef prog fill:#238636,stroke:#3fb950,color:#ffffff
    classDef sec fill:#b62324,stroke:#f85149,color:#ffffff
    classDef db fill:#6e40c9,stroke:#a371f7,color:#ffffff
    classDef season fill:#0e8a8d,stroke:#39c5cf,color:#ffffff

    HUB["Hub Central\n(core_commands_addon · /s:menu)"]:::core
    SQLITE["Puente SQLite V3 (WAL)\n(bridge/ · scriptevent + console)"]:::db

    subgraph PROG["Progresión e Ingresos"]
        JOBS["Empleos y Pasivas\n(jobs_addon)"]:::prog
        QUESTS["Misiones y Meta x30\n(quests_addon · server_boosters_addon)"]:::prog
        EVENTS["Horda · Fiebre Minera · Luna Roja\n(horde · mining_fever · blood_moon)"]:::prog
        REWARDS["Racha 30d y Cajas\n(rewards_addon · crates_addon)"]:::prog
    end

    CURR["Economía Central\n(currency_addon · Banco + Techo Emisión)"]:::econ

    subgraph SINK["Mercados, Social y Sumideros"]
        SHOP["Tienda Flotante 60%\n(shop_addon)"]:::econ
        AH["Subastas Anti-Sniper\n(auction_house_addon)"]:::econ
        TRADE["Comercio Mixto 3s\n(trade_addon · casino_addon)"]:::econ
        SOCIAL["Rangos y Clanes Nv1-5\n(ranks_addon · clans_addon)"]:::prog
    end

    subgraph GUARD["Protección, Mundo y Moderación"]
        PROT["Terrenos, SafeZones y Coliseos\n(protection_addon)"]:::sec
        WORLD["Hogares, Tumbas, Warps y Novatos\n(home_spawn · warps · newbie)"]:::sec
        ADMIN["Token Admin, Anticheat, Antidupe\n(fcx_limited_admin · block_audit · lag_cleaner)"]:::sec
    end

    XMAS["Temporada Navideña Reversible\n(christmas_event_addon + christmas_event_rp)\nEconomía aislada: candy_canes"]:::season

    HUB --> PROG
    HUB --> CURR
    HUB --> SINK
    HUB --> GUARD
    HUB -.->|"Hook CHRISTMAS_EVENT_ENABLED"| XMAS

    JOBS -->|"reserveEmission()"| CURR
    QUESTS -->|"Booster Global +50%"| JOBS
    EVENTS -->|"Botín + Emisión controlada"| CURR
    REWARDS -->|"Llaves y Rachas"| CURR

    CURR <--> SHOP
    CURR <--> AH
    CURR <--> TRADE
    CURR --> SOCIAL

    GUARD ---|"Custodia mundo, PvP, inventarios y TPS"| PROG
    GUARD ---|"Custodia intercambios y coliseos"| SINK

    PROG <==> SQLITE
    CURR <==> SQLITE
    SINK <==> SQLITE
    GUARD <==> SQLITE
    XMAS <==> SQLITE
```

---

<a id="los-27-addons"></a>
## Catálogo Completo: 28 Behavior Packs + 2 Resource Packs

Todos los módulos utilizan comandos nativos con espacio de nombres `/s:` (`customCommandRegistry`) normalizados al español y organizados en **6 dominios** (**4 + 5 + 10 + 6 + 5 + 1 = 31 Behavior Packs** y **3 Resource Packs**).

<details open>
<summary><strong>1. Núcleo, Navegación y Calidad de Vida (4 Behavior Packs)</strong></summary>

| Addon | Comandos Clave | Qué aporta al ecosistema |
|---|---|---|
| `core_commands_addon` | `/s:menu`, `/s:ayuda`, `/s:ping`, `/s:cmd` | Centro de control gráfico en `server-ui` que integra servicios, buscador de comandos, utilidades y acceso directo a la temporada navideña. |
| `home_spawn_addon` | `/s:guardarcasa [1-5]`, `/s:casa [1-5]`, `/s:borrarcasa [1-5]`, `/s:aparicion`, `/s:pedirtp`, `/s:tpaaceptar`, `/s:tparechazar`, `/s:tumba`, `/s:tumbatp`, `/s:guias`, `/s:reglas` | Hasta **5 hogares** por jugador, spawn central (`/s:estableceraparicion` admin), sistema TPA, guías/reglas y **tumbas seguras** al morir con coordenadas persistidas en SQLite. |
| `warps_addon` | `/s:destinos`, `/s:fijardestino`, `/s:borrardestino` | Red pública de destinos del servidor (tienda, mina, coliseo, eventos) administrable por operadores. |
| `camera_follower_addon` | `/s:camara`, `/s:spectate` | Cámara espectadora cinemática para creadores de contenido, eventos comunitarios y supervisión discreta del staff. |

</details>

<details>
<summary><strong>2. Economía, Comercio y Mercados (5 Behavior Packs)</strong></summary>

| Addon | Comandos Clave | Qué aporta al ecosistema |
|---|---|---|
| `currency_addon` | `/s:dinero`, `/s:bal`, `/s:pagar`, `/s:banco`, `/s:dineroagregar`, `/s:dineroremover` | Motor monetario central (`money` y `bank_vault`), transferencias P2P, banco con ahorros/préstamos, pagos por minar menas **naturales** (bloquea menas recolocadas o movidas con pistón) y techo diario anti-inflación (`emission_day` / `emission_earned`). |
| `shop_addon` | `/s:tienda`, `/s:shop`, `/s:maquinacomida` | Tienda oficial por categorías con **precios dinámicos flotantes** que descienden progresivamente ante ventas masivas hasta un **piso protector del 60%** y se recuperan cuando baja la oferta. |
| `auction_house_addon` | `/s:subastas`, `/s:ah`, `/s:vender <precio>` | Mercado global asíncrono con catálogo en español y **protección Anti-Sniper**: cualquier interacción en los últimos segundos extiende el cierre en **+60s**. |
| `trade_addon` | `/s:comerciar <jugador>`, `/s:aceptartrato`, `/s:rechazartrato` | Comercio cara a cara con soporte **mixto** (objetos + dinero en una sola oferta) y **cuenta regresiva de 3 segundos** que aborta ante cualquier cambio. |
| `casino_addon` | `/s:casino`, `/s:apostar`, `/s:slots` | Minijuegos opcionales como sumidero de dinero: Cara o Cruz (`2x`), **Blackjack 21** (crupier planta/pide a `17`, pago `2.5x` natural), Ruleta y Tragamonedas. |

</details>

<details>
<summary><strong>3. Progresión, Empleos, Clanes y Eventos PVE (10 Behavior Packs)</strong></summary>

| Addon | Comandos Clave | Qué aporta al ecosistema |
|---|---|---|
| `jobs_addon` | `/s:trabajos`, `/s:trabajosnpc`, `/s:maquinatrabajo` | Profesiones activas con pasivas reales: **Leñador (Treecapitator hasta 16 troncos)**, **Granjero (auto-replantado)** y **Minero (25% probabilidad de doble mena natural)**, además de cuotas diarias de **+$1,000**. |
| `quests_addon` | `/s:misiones`, `/s:mision`, `/s:quests` | Retos diarios individuales conectados a una **meta comunitaria**: al completar **30 misiones globales** se dispara automáticamente el Booster de Trabajos (**+50%** por 30 min). |
| `ranks_addon` | `/s:rankup`, `/s:ascender`, `/s:rango`, `/s:titulos`, `/s:tebex` | Escalafón de supervivencia con **5 rangos jugables** (**Recluta**, **Explorador**, **Veterano**, **Héroe**, **Leyenda**) basados en horas (`playtime_state_v1`) y dinero, prefijos en chat y títulos cosméticos. |
| `rewards_addon` | `/s:recompensas`, `/s:kitinicial` | Kit inicial único y racha diaria de **30 días** con ventana de 48h e hitos progresivos (días 7, 14, 21 y jackpot día 30 de `$50,000` + Netherite + 5 Llaves Legendarias). |
| `clans_addon` | `/s:clan`, `/s:c <mensaje>`, `/s:adminclanes` | Clanes con fuego amigo bloqueado, chat privado (`/s:c`), banco compartido y **5 niveles** de expansión (de 8 hasta **24 miembros** en nivel 5). |
| `crates_addon` | `/s:fijarcaja`, `/s:borrarcaja`, `/s:darllave` | Cajas físicas misteriosas en el mundo con llaves anti-duplicación y soporte para recompensas estacionales (ej. Llave Navideña). |
| `server_boosters_addon` | `/s:potenciadores`, `/s:mejoras`, `/s:boosters` | Potenciadores globales temporales activables por comunidad o economía para multiplicar recompensas del servidor. |
| `horde_event_addon` | `/s:iniciarhorda`, `/s:iniciarapocalipsis`, `/s:expedicion`, `/s:adminhorda` | Invasión PVE adaptativa que escala vida/oleadas según jugadores conectados (`+12%`), modo Apocalipsis de 5 oleadas (con Titán Zombi y Señor del Apocalipsis) y podio Top 3. |
| `mining_fever_addon` | `/s:iniciarfiebre`, `/s:fiebrestart` | Evento temporal que multiplica la recompensa por minar minerales en cavernas. |
| `blood_moon_addon` | *(Automático por ciclo nocturno)* | Evento de Luna de Sangre (`is_blood_moon`) que eleva agresividad y equipamiento de hostiles a cambio de botines exclusivos y eventos asociados. |

</details>

<details>
<summary><strong>4. Protección, PvP, Combate Pirotécnico y Survival+ (6 Behavior Packs + 2 Resource Packs)</strong></summary>

| Addon | Comandos Clave | Qué aporta al ecosistema |
|---|---|---|
| `survival_utility_addon` + `survival_plus_rp` | `/s:qol`, `/s:mochila`, `/s:mascotas` | **Survival+ Paso 1 (`v1.0.0`)**: Tala Inteligente con replanteo (`48` máx), Minería en Veta (`28` máx) con Silk Touch/Fortune y Cosecha Rápida (conectados a `protecciones_db`, Spawn y `fcx_ac_break_grace_until`), **Mochilas Tácticas mejorables en 4 niveles** (9–36 ranuras en SQLite V3 con bloqueo anti-dupe) y **Silbato de Mascotas** (guardar, invocar, llamar y revivir mascotas caídas en SQLite V3 + partícula emisiva + SFX OGG). |
| `survival_world_addon` + `survival_plus_rp` | `/s:mitienda`, `/s:waystones`, `/s:cocina` | **Survival+ Mundo & Cocina Gourmet 3D (`v1.1.0` / `v1.3.0`)**: **Tiendas Físicas 3D de Jugadores** (`fcx:tienda_jugador`, ventas offline 24/7 en SQLite V3, anti-dupe), **Red de Obeliscos / Waystones 3D** (`fcx:obelisco_waystone`, Privado/Clan/Público con peaje y gracia `fcx_ac_move_grace_until`) y **Estación de Cocina Gourmet 3D** (`fcx:estacion_cocina`, `variant 5` de `fcx:survival_prop` con 12 platillos/bebidas consumibles y buffs útiles compatibles con Anticheat V2 + `fcx:sp_kitchen_steam` + 2 SFX OGG). |
| `survival_rpg_addon` + `survival_plus_rp` | `/s:arcana`, `/s:habilidades`, `/s:rpg` | **Survival+ Paso 3 (`v1.2.0`)**: **Mesa Arcana & Desencantador 3D** (`fcx:mesa_arcana`, `variant 4` de `fcx:survival_prop` con libro flotante), **10 Encantamientos Custom** (Imán, Auto-Fundición, Sabiduría, **Blindaje Anti-Pólvora** conectado a `pyro_combat_addon`, Vampirismo, Cazador de Hordas, Paso Veloz, Pluma Real, Reconstrucción, Toque Vital), extracción atómica a `minecraft:enchanted_book` o `fcx:pergamino_arcano` y **Árbol de 6 Habilidades Pasivas RPG** (`Nv.1..25`) con Top 10 en SQLite V3 (`10 SFX OGG` + `5` partículas `1.10.0`). |
| `protection_addon` | `/s:pos1`, `/s:pos2`, `/s:proteger`, `/s:desproteger`, `/s:zonas`, `/s:zona`, `/s:duelo`, `/s:coliseopvp`, `/s:adminproteger`, `/s:admincomunidad`, `/s:admincoliseo` | Reclamos por volumen (`$2,000 + $4/bloque`), bordes en partículas (`villager_happy`), banderas (`pvp`, `explosions`, `visitor_doors`), **SafeZones admin** que bloquean fuego/mecheros/fireballs/propagación, zonas comunitarias y coliseos de duelo 1v1 (`clans:sync_coliseums`). |
| `newbie_addon` | `/s:pvp`, `/s:rtp` | Experiencia de primer ingreso con persistencia *fail-closed*: **30 min de inmunidad PvP**, guía interactiva única en primer ingreso (5 pasos) y teletransporte aleatorio seguro (`/s:rtp`). |
| `pyro_combat_addon` + `pyro_combat_rp` | `/s:arena`, `/s:caos` *(Admin)* | **Pirotecnia Clandestina (`v1.5.0`)**: **50 explosivos destructivos (Hito 50)** con **Rebalanceo Letal «Modo Terror»** (4 Tiers de penetración anti-armadura `30%..75%`, desgaste real `2..8` pts, Candado Tótem de Inmortalidad, acoplamiento a *Blindaje Anti-Pólvora* y multiplicador `1.0x/1.5x/2.0x` en `/s:caos`) + **Arena PvP Auto-Regenerable (`/s:arena`)** con snapshots RLE compactos (`<= 64,000` bloques), restauración diferencial sin lag (`160b/t`), kits seguros `§8[Arena Pirotecnia]`, premios unificados (`$1,500` victoria + `$300` baja) y Top 10, además de **44 modelos 3D (`v0..v43`, 27 animaciones)**, **20 partículas emisivas**, **32 SFX OGG** y neutralización total fuera de Arena en Spawn, claims, clanes, mascotas y novatos. |

</details>

<details>
<summary><strong>5. Administración, Anticheat y Rendimiento (5 Behavior Packs)</strong></summary>

| Addon | Comandos Clave | Qué aporta al ecosistema |
|---|---|---|
| `fcx_limited_admin` | `/s:admin`, `/s:roles`, `/s:warn`, `/s:mute`, `/s:kick`, `/s:tempban`, `/s:ban`, `/s:desban`, `/s:freeze`, `/s:reports`, `/s:audit`, `/s:lockdown` | Gobernanza jerárquica (`OWNER`, `SECURITY_ADMIN`, `MODERATOR`, `SHERIFF`, `SUPPORT`, `ESTELAR`, `AUDITOR`) con **enrolamiento del Owner por token local**, topes estrictos de sanción, rate-limits, detección anti-abuso de staff y diario de auditoría inmutable. |
| `anticheat_addon` | `/s:anticheat`, `/s:acdebug` | **Anticheat V2** (`v1.1.0`) *event-driven* + muestreo escalonado (`5t` movimiento / `20t` inventarios round-robin), auto-pausa por TPS (`dt > 90ms`), **6 módulos** (Combate, Movimiento, Bloques, Inventario/32k, Anti-XRay pasivo y Anti-Flood), ventanas de gracia (`fcx_ac_move_grace_until`, `fcx_ac_break_grace_until`), modos `MONITOR`/`BALANCEADO`/`ESTRICTO` y panel admin persistente en SQLite V3. |
| `antidupe_addon` | *(Automático en segundo plano)* | Detección y neutralización contra duplicación por pistones, contenedores, desincronización de paquetes y objetos restringidos (`bundles`). |
| `block_audit_addon` | `/s:varaauditoria`, `/s:auditarbloques`, `/s:historialbloque` | Registro forense de colocación y rotura de bloques por coordenada, fecha y jugador, consultable con vara o comando. |
| `lag_cleaner_addon` | `/s:limpiar` | Recolección automática programada y limpieza manual de ítems en el suelo, flechas y entidades excedentes para sostener 20 TPS. |

</details>

<details>
<summary><strong>6. Contenido Estacional y Resource Pack (1 Behavior Pack + 1 Resource Pack)</strong></summary>

| Pack | Acceso / Versión | Qué aporta al ecosistema |
|---|---|---|
| `christmas_event_addon` | `/s:navidad` (`v1.11.0`) | Temporada navideña completa y reversible: Adviento 24 días, 3 Jefes 2.0 en rotación, Airdrops 3D, Buzón/Amigo Secreto, Posada, Puesto 3D «Don Cohete», Gran Feria Pirotécnica 9B, 5 Baterías 3D (100–1,000 tiros), bienvenida musical y nevada global opcional sobre moneda aislada `candy_canes`. |
| `christmas_event_rp` *(Resource Pack)* | `v1.11.0` (~`1.70 MB`) | Pack visual/audio sin toggles experimentales: accesorios 3D en **62 mobs vanilla** (incluidas variantes climáticas 1.26 de `chicken` y `cow`), 15 bloques 3D iluminados, atmósfera invernal, jefes/NPCs/pirotecnia 3D, 29 partículas custom, **20 SFX OGG Vorbis** y 42+ ítems pixel-art `16x16`. |

</details>

---

<a id="arquitectura-sqlite"></a>
## Arquitectura de Persistencia SQLite V3 (`bridge/`)

En servidores Bedrock con decenas de addons activos, guardar datos de juego mediante `world.setDynamicProperty` satura la base LevelDB del mundo, impone límites de ~32 KB por valor y expone los chunks a corrupción ante caídas o apagados forzosos. Para evitarlo, la suite desacopla el estado mediante el **Puente SQLite V3** (`data/pacifico_server.db`):

```text
Minecraft BDS (RAM ultrarrápida, 0 escrituras de negocio en LevelDB)
   ├── stdout: [SQLITE_REQUEST_SYNC] / [SQLITE_SAVE_V1] / [SQLITE_SAVE_CHUNK_V1] (>1,800 chars)
   ▼
bridge/sqlite-daemon.js + bridge/database.js (Node.js >= 22.5, SQLite modo WAL)
   ├── Gate de arranque de BDS + envío por lotes (batching 50 ms, <= 100 ops)
   ├── Respaldos automáticos en caliente cada 60 min (rotación de 24 copias en backups/sqlite/)
   ├── Cierre seguro ante SIGINT/SIGTERM: comando `stop` -> flushSync() -> wal_checkpoint(TRUNCATE)
   ▼
stdin -> scriptevent sqlite:load / sqlite:load_chunk / sqlite:sync_complete
   └── Los addons validan completitud, rechazan eventos originados por jugadores y aplican gating fail-closed
```

Consulta la arquitectura completa, los pragmas WAL y el procedimiento de restauración de respaldos en [docs/SISTEMA_PERSISTENCIA_SQLITE.md](docs/SISTEMA_PERSISTENCIA_SQLITE.md).

---

<a id="modulo-estacional"></a>
## Módulo Estacional: Navidad & Pirotecnia 3D (`v1.11.0`)

La temporada navideña está diseñada como una capa **100% contenida y reversible**: usa el scoreboard aislado `candy_canes` (nunca se convierte ni contamina `money`) y se activa/desactiva desde el flag `CHRISTMAS_EVENT_ENABLED` presente en los 5 hooks (`core_commands_addon`, `home_spawn_addon`, `crates_addon`, `lag_cleaner_addon`, `shop_addon`), además de poder retirar `christmas_event_addon` y `christmas_event_rp` de `world_config/` al finalizar la fecha sin dejar entidades rotas ni afectar al survival base.

<div align="center">

![Showcase 3D de Pirotecnia Mexicana y Puesto de Don Cohete](.github/assets/christmas_showcase.jpg)

</div>

| Área estacional | Contenido incluido en `v1.11.0` |
|---|---|
| **Puesto 3D «Don Cohete» & Feria 9B** | Entidad interactiva `fcx:pirotecnia_stall` para el Spawn (pago dual Bastones o `$`, **4 combos -15%** y colocación/giro/retiro admin), **16 pirotecnias físicas 3D** + **Torito de Feria 3D** y **20 SFX OGG Vorbis** custom. |
| **5 Baterías 3D (100 a 1,000 Tiros)** | `fcx:bateria_chica` (100), `mediana` (200), `grande` (300), `suprema` (500) y la exclusiva **`fcx:bateria_imperial_1000`** (8 actos con límite anti-lag), impulsadas por **24 diseños gigantes**, **10 trayectorias** y **24+ paletas camaleón** con partículas `MolangVariableMap`. |
| **Mundo, Decoración y Mobs 3D** | Accesorios 3D en **62 mobs vanilla** sin alterar sus texturas base, **15 bloques decorativos 3D** rotables (Árbol, Chimenea, Trineo, Buzón interactivo, Estrella de Belén, etc.), 4 cofres festivos y atmósfera invernal en **~1.70 MB**. |
| **Jefes 2.0, Posada y Social** | Rotación de **3 Jefes 2.0** (`frost_golem_boss` 750 HP, `krampus_boss` 680 HP, `snow_colossus_boss` 850 HP) con 3 fases y anti-camper, Adviento de 24 días, Amigo Secreto / Buzón anti-dupe, Piñata de 7 Picos, 5 juguetes interactivos, 6 comidas de Posada, Airdrops 3D y nevada opcional por jugador. |

---

<a id="instalacion"></a>
## Guía Rápida de Despliegue (BDS + Puente SQLite)

### Requisitos previos
- **Minecraft Bedrock Dedicated Server (`BDS 1.26.x`):** probado en `1.26.60.0+`.
- **Node.js `>= 22.5.0`** (requerido por `bridge/sqlite-daemon.js` y `node:sqlite` / `better-sqlite3`).
- **Bash** en Linux/VPS para ejecutar [`install.sh`](install.sh) y [`start-server.sh`](start-server.sh) (en Windows se incluye [`start-server.bat`](start-server.bat)).

### Paso a paso en Linux / VPS

```bash
# 1. Clona el repositorio junto a tu carpeta BDS (o en tu directorio de trabajo)
git clone https://github.com/ElOmar3/pack-minecraft-survival-addons.git
cd pack-minecraft-survival-addons

# 2. Instala los 31 Behavior Packs, los 3 Resource Packs, bridge/, tools/ y world_config/
chmod +x install.sh start-server.sh
./install.sh /ruta/a/tu/servidor-bds
```

Asegúrate de habilitar las siguientes opciones en el `server.properties` de tu BDS para que el puente SQLite capture `stdout` correctamente y las APIs funcionen sin restricciones:

```properties
allow-cheats=true
content-log-file-enabled=true
content-log-console-output-enabled=true
```

Inicia siempre el servidor mediante el supervisor SQLite (no ejecutes `bedrock_server` directo si deseas persistencia WAL y respaldo horario automático):

```bash
# En Linux / VPS (dentro de screen o tmux para sesiones 24/7)
cd /ruta/a/tu/servidor-bds
./start-server.sh
```

> [!NOTE]
> Si prefieres instalar por paquetes individuales en un mundo existente o cliente local, puedes usar los `.mcpack` compilados en `mcpacks/` junto con las listas de activación de `world_config/world_behavior_packs.json` y `world_config/world_resource_packs.json`.

> [!IMPORTANT]
> **Seguridad de Privilegios (`OWNER`):** `behavior_packs/fcx_limited_admin/scripts/config/OwnerProvisioning.example.js` es solo una plantilla deshabilitada. En tu servidor local o VPS de producción ejecuta `node tools/generate_admin_token.js` para generar `OwnerProvisioning.js` con tu token temporal, inicia el servidor y vincúlate en juego con `/s:admin enroll-owner <token>`. **Nunca subas `OwnerProvisioning.js` al repositorio.** Consulta el flujo completo en [docs/GUIA_ADMINISTRACION_Y_ROLES.md](docs/GUIA_ADMINISTRACION_Y_ROLES.md).

### Guías Completas del Repositorio
- [GUIA_DETALLADA_ADDONS.md](GUIA_DETALLADA_ADDONS.md) — Explicación interna, fórmulas y comandos de cada módulo base.
- [GUIA_JUGADORES.md](GUIA_JUGADORES.md) — Manual de bienvenida, mecánicas survival y tabla de comandos para tu comunidad.
- [docs/GUIA_ADMINISTRACION_Y_ROLES.md](docs/GUIA_ADMINISTRACION_Y_ROLES.md) — Enrolamiento de Owner por token, roles de staff, rate-limits y anti-abuso.
- [docs/SISTEMA_PERSISTENCIA_SQLITE.md](docs/SISTEMA_PERSISTENCIA_SQLITE.md) — Detalles del Puente SQLite V3, modo WAL, chunking y restauración de backups.
- [AGENTS.md](AGENTS.md) — Contratos inter-addon, reglas estrictas de `@minecraft/server` `2.11.0`, seguridad y arquitectura de temporada.

---

<a id="herramientas"></a>
## Estructura del Repositorio, Validación y Licencia

```text
.
├── behavior_packs/       # 31 Behavior Packs modulares (ES Modules, @minecraft/server 2.11.0)
├── resource_packs/       # 3 Resource Packs oficiales (christmas_event_rp + pyro_combat_rp + survival_plus_rp)
├── bridge/               # Demonio supervisor SQLite V3 (sqlite-daemon.js, database.js, test-bridge.js)
├── world_config/         # Orden oficial de carga (world_behavior_packs.json / world_resource_packs.json)
├── mcpacks/              # Paquetes .mcpack listos para distribución generados sin secretos
├── tools/                # Sincronizador SQLite, builder .mcpack, suites de test y generadores de assets
├── sources/              # Localización base (es_MX.lang)
├── docs/                 # Guías operativas de administración y persistencia SQLite
├── .github/assets/       # Material visual optimizado para documentación
├── manifest_addons.json  # Inventario maestro de UUIDs y versiones (31 BP + 3 RP)
├── install.sh            # Instalador automatizado para Linux / VPS (preserva OwnerProvisioning.js)
├── start-server.sh       # Lanzador supervisado Linux / VPS con SQLite V3
└── start-server.bat      # Lanzador supervisado Windows con SQLite V3
```

### Validación y Empaquetado (`tools/` y `bridge/`)

```bash
# Verificar alineación del bloque SQLite V3 compartido en los 31 Behavior Packs
node tools/sync-shared.js --check

# Probar el puente SQLite V3 (modo WAL, batching, chunking y reinicios)
node bridge/test-bridge.js

# Validar estructura JSON/geometrías de los módulos con Resource Pack (con Creator Tools)
node tools/validate-christmas-pack.mjs
node tools/validate-christmas-pack.mjs --mct
node tools/validate-pyro-combat-pack.mjs --mct
node tools/validate-survival-plus-pack.mjs --mct
node tools/test-survival-utility.js
node tools/test-survival-world.js
node tools/test-survival-rpg.js

# Ejecutar pruebas clave de seguridad, protección y contratos compartidos
node tools/test-shared-block.js
node tools/test-protection-fire.js
node tools/test-protection-phase3.js

# Recompilar paquetes .mcpack en POSIX ZIP omitiendo secretos locales
node tools/build-mcpacks.js
```

### Contribuir y Licencia

Este proyecto se distribuye bajo la **[Licencia Source-Available (All Rights Reserved) de FCX Bedrock Addons](LICENSE)**: uso gratuito en mundos personales, Realms y servidores dedicados (públicos o privados), con código visible para aprendizaje, auditoría de seguridad y reportes, y crédito obligatorio a ElOmar3 / FCX Bedrock Addons al crear contenido. La redistribución, reempaquetado, venta o monetización de enlaces sin permiso escrito está prohibida; las versiones anteriores publicadas bajo MIT conservan su licencia original. Si detectas un bug en BDS `1.26.x`, problemas de TPS o quieres proponer un nuevo módulo compatible con `@minecraft/server` `2.11.0`, abre un *Issue* indicando versión de BDS, pasos de reproducción y extracto de logs, o revisa primero las reglas técnicas en [AGENTS.md](AGENTS.md) antes de enviar un *Pull Request*.
