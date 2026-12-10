# 🎮 Paquete Completo de Addons para Minecraft Bedrock Dedicated Server (BDS 1.26.x)

Este repositorio contiene la suite completa de **27 Behavior Packs + 1 Resource Pack** actualizada, optimizada y normalizada al **español neutro / mexicano** para servidores dedicados de Minecraft Bedrock (**BDS 1.26.x**, `@minecraft/server` `2.11.0`, `@minecraft/server-ui` `2.3.0`) con persistencia mediante **Puente SQLite V3** en modo WAL.

Incluye sistemas avanzados de economía, protección con partículas y banderas, comercio mixto anti-estafas, trabajos con habilidades pasivas, misiones cooperativas, clanes con niveles, tienda con precios dinámicos flotantes, racha de 30 días de recompensas, escalafón de supervivencia con rangos, anticheat con congelamiento estricto y un **Evento de Navidad modular y reversible** con modelos 3D y texturas festivas para todos los mobs vanilla.

---

## 🎄 Edición / Evento de Navidad (Modular y Reversible)

La suite incluye una actualización estacional completa sin toggles experimentales, diseñada para funcionar en survival 24/7 sin alterar la economía principal:

- **Accesorios 3D Reales + Atmósfera Invernal (`resource_packs/christmas_event_rp`, v1.1.0):** **accesorios 3D reales en 62 mobs vanilla** (35 Gorros de Santa 3D, 5 Moños de Regalo 3D, 21 Cuernos de Reno + Nariz Roja 3D incluyendo conejos, lobos, zorros, caballos y ganado, más sombrero festivo de bruja) mediante overlay independiente que conserva 100% de las animaciones y skins vanilla limpias sin parches 2D rotos, 4 cofres festivos y **atmósfera invernal del mundo** (faroles festivos, pastel navideño con acebo, hojas de abeto escarchadas, copos de nieve definidos y luna llena con halo invernal), todo empaquetado en **~1.23 MB** para descarga rápida en dispositivos móviles.
- **5 Bloques Decorativos 3D Colocables e Iluminados + Crafteos (sin experimentales):** **Árbol de Navidad 3D** (`fcx:christmas_tree`, luz 10), **Luces Navideñas 3D** (`fcx:christmas_lights`, luz 13), **Corona Navideña 3D** (`fcx:christmas_wreath`, luz 4), **Bota Navideña 3D** (`fcx:christmas_stocking`) y **Regalo Decorativo 3D** (`fcx:gift_decor_block`, luz 2), rotables en 4 direcciones, crafteables en mesa de trabajo y disponibles en la categoría **Navidad** de `/s:tienda` y en la Tienda de Bastones.
- **Modelos 3D, Mini-Jefe e Ítems Custom (sin experimentales):** **Mini-Jefe 3D "Rey de la Escarcha"** (`fcx:frost_golem_boss`, 450 HP con barra de jefe, ataques de escarcha y fase enraged), **Gorro de Santa 3D** equipable (`fcx:santa_hat`), **Caja de Regalo 3D** en 3 variantes (`fcx:christmas_gift`), **NPC Santa Claus 3D** (`fcx:santa_npc`), **Bastón de Caramelo** (`fcx:candy_cane`) y **Galleta Navideña** (`fcx:christmas_cookie`).
- **Sistemas de Temporada (`behavior_packs/christmas_event_addon`):**
  - Hub gráfico en `/s:navidad` (también accesible interactuando con `fcx:santa_npc`).
  - **Calendario de Adviento (24 días)** con recompensas progresivas persistidas en SQLite.
  - **Mini-Jefe Comunitario "Rey de la Escarcha"** (invocable o automático cada 180 min) con recompensas por participación, bono MVP y podio Top 3.
  - **Sistema Social "Amigo Secreto / Buzón"** para envolver y enviar ítems con dedicatoria (o anónimos) con blindaje anti-dupeo y persistencia SQLite.
  - **Airdrops de Santa 3D** automáticos y manuales con reclamo atómico, **Jingles Navideños** (`note.bell`/`note.chime`) y **Nieve Ambiental de 3 niveles** (`OFF` / `Eventos` / `Nevada Global`).
  - **Tienda de Bastones** con economía aislada (`candy_canes`, separada de `money`) y **Cofre/Llave Navideña anti-dupe** integrada con `crates_addon`.
- **100% Reversible al terminar la temporada:** basta cambiar `CHRISTMAS_EVENT_ENABLED = false` en los 5 hooks (`core_commands_addon`, `home_spawn_addon`, `crates_addon`, `lag_cleaner_addon`, `shop_addon`) y retirar `christmas_event_addon` / `christmas_event_rp` de `world_config/` sin afectar el resto del servidor. Consulta el detalle técnico en [AGENTS.md](AGENTS.md).

---

## 📚 Documentación y Guías Disponibles

- 📖 **[Guía Detallada de Addons (GUIA_DETALLADA_ADDONS.md)](GUIA_DETALLADA_ADDONS.md):** Explicación a fondo de cada addon: qué es, para qué sirve, cómo funciona por dentro, eventos, fórmulas y comandos.
- 🔑 **[Guía de Administración Segura y Enrolamiento con Token (docs/GUIA_ADMINISTRACION_Y_ROLES.md)](docs/GUIA_ADMINISTRACION_Y_ROLES.md):** Manual de seguridad para administradores: cómo generar tu token único, enrolarte como OWNER en el servidor, jerarquía de roles y límites automáticos contra abusos de staff.
- 📜 **[Guía Maestra de Jugadores y Comandos (GUIA_JUGADORES.md)](GUIA_JUGADORES.md):** Manual para jugadores con tabla completa de comandos en español, guía de bienvenida (30m de inmunidad PvP, RTP) y mecánicas de supervivencia.
- 🛡️ **[Sistema de Persistencia SQLite V3 (docs/SISTEMA_PERSISTENCIA_SQLITE.md)](docs/SISTEMA_PERSISTENCIA_SQLITE.md):** Arquitectura técnica del puente SQLite en modo WAL, prevención de corrupción de LevelDB, respaldos automáticos y guía de restauración.
- 🤖 **[Guía Técnica para Contribuidores y Agentes de IA (AGENTS.md)](AGENTS.md):** Contratos inter-addon, reglas obligatorias de `@minecraft/server` `2.11.0`, seguridad, TPS y control de temporada navideña.

---

## 📦 Estructura del Proyecto

| Carpeta / Archivo | Descripción |
|---|---|
| `behavior_packs/` | Código fuente modular de los 27 Behavior Packs en JavaScript moderno (ES Modules). |
| `resource_packs/` | Resource Pack oficial (`christmas_event_rp` v1.11.0) con accesorios 3D en 62 mobs, 15 bloques 3D (Buzón interactivo), **Puesto 3D de Pirotecnia «Don Cohete»** (`fcx:pirotecnia_stall`), **Gran Feria Pirotécnica 9B** (16 pirotecnias 3D + Torito + 20 SFX OGG), **5 baterías pirotécnicas 3D (100 a 1,000 tiros + 24 diseños gigantes + 24+ paletas)**, 5 juguetes interactivos, Piñata 7 Picos, 3 jefes 2.0 (+6 VFX), pirotecnia 2.0 (3 castillos), comidas de posada y traducciones. |
| `mcpacks/` | Paquetes compilados en formato `.mcpack` (Behavior Packs y Resource Packs) listos para despliegue. |
| `bridge/` | Demonio supervisor en Node.js y motor de persistencia SQLite V3 con modo WAL. |
| `world_config/` | Archivos `world_behavior_packs.json` y `world_resource_packs.json` con el orden exacto de carga. |
| `tools/` | Utilidades de empaquetado (`build-mcpacks.js`), sincronización SQLite (`sync-shared.js`), pruebas y generadores reproducibles de assets navideños. |
| `sources/` | Traducción y localización `es_MX.lang`. |
| `manifest_addons.json` | Registro de UUIDs, versiones y dependencias de los 27 Behavior Packs y 1 Resource Pack. |
| `install.sh` | Script instalador automatizado para servidores Linux / VPS (despliega `behavior_packs/`, `resource_packs/` y ambos archivos `world_*_packs.json`). |
| `start-server.sh` | Lanzador supervisado para Linux / VPS con protección SQLite activa. |
| `start-server.bat` | Lanzador supervisado para Windows con protección SQLite activa. |
| `AGENTS.md` | Guía técnica de arquitectura, reglas de código y mantenimiento del repositorio. |
| `GUIA_DETALLADA_ADDONS.md` | Documentación técnica exhaustiva de los addons de la suite. |
| `GUIA_JUGADORES.md` | Guía detallada para la comunidad y jugadores del servidor. |

---

## 🧩 Los 27 Behavior Packs + 1 Resource Pack Incluidos

1. **`core_commands_addon`**: Menú gráfico interactivo (`/s:menu`), buscador integrado de comandos, guías y utilidades base.
2. **`currency_addon`**: Economía monetaria central, transferencias (`/s:pagar`), banco (`/s:banco`) y pagos directos por picar menas naturales.
3. **`home_spawn_addon`**: Hasta 5 hogares personales (`/s:guardarcasa`, `/s:casa`), spawn central (`/s:aparicion`), TPA y tumbas seguras (`/s:tumbatp`).
4. **`protection_addon`**: Reclamo de parcelas (`/s:proteger`), visualización de límites con partículas esmeralda (`/s:zona bordes`) y banderas configurables de PvP, monstruos, explosiones y puertas (`/s:zona banderas`).
5. **`trade_addon`**: Intercambio seguro cara a cara con soporte mixto (objetos + dinero en una sola oferta) y cuenta regresiva de 3 segundos anti-estafas.
6. **`auction_house_addon`**: Mercado global de subastas (`/s:subastas`, `/s:vender`) con catálogo en español y protección anti-sniper (+60s por interacción al expirar).
7. **`shop_addon`**: Tienda oficial (`/s:tienda`) con precios dinámicos flotantes que protegen la economía contra la venta masiva de granjas AFK.
8. **`jobs_addon`**: Empleos con pasivas en el mundo (Leñador Treecapitator de hasta 16 troncos, Granjero auto-replantado y Minero duplicador de menas) más cuotas diarias de $1,000 extra.
9. **`quests_addon`**: Misiones secundarias (`/s:misiones`) con meta comunitaria: 30 misiones globales activan un Booster Global de Trabajos (+50% ganancia por 30m).
10. **`ranks_addon`**: Escalafón de supervivencia (`/s:rankup`): 5 rangos progresivos (Recluta, Explorador, Veterano, Héroe y Leyenda) por tiempo jugado y dinero, con prefijo visible en el chat.
11. **`rewards_addon`**: Racha de 30 días de conexión continua (`/s:recompensas`) con jackpot acumulado de dinero, lingotes de Netherite y llaves.
12. **`clans_addon`**: Clanes comunitarios (`/s:clan crear`), niveles de clan (1 al 5) para expandir capacidad hasta 24 miembros, banco de clan y fuego amigo permanentemente bloqueado.
13. **`newbie_addon`**: Inmunidad PvP de 30 minutos al ingresar por primera vez (`/s:pvp`), tutorial guiado en actionbar y teletransporte seguro aleatorio (`/s:rtp`).
14. **`horde_event_addon`**: Invasión adaptativa (`/s:iniciarhorda`): escala vida y hostiles según los jugadores conectados (+12%), mini-jefes (Titán Zombi y Señor del Apocalipsis) y tabla de líderes para el Top 3.
15. **`casino_addon`**: Minijuegos de azar (`/s:casino`): Cara o Cruz (probabilidades 50/50, pago 2x), Blackjack 21 (pago 2.5x por 21 natural), Ruleta y Tragamonedas.
16. **`crates_addon`**: Cajas de recompensas misteriosas con llaves únicas anti-dupe (`/s:cajas`), incluyendo cofre y llave de temporada navideña.
17. **`warps_addon`**: Puntos de teletransporte públicos (`/s:destinos`).
18. **`server_boosters_addon`**: Potenciadores de economía y minería globales temporales (`/s:potenciadores`).
19. **`mining_fever_addon`**: Evento de fiebre minera con multiplicadores al picar en cavernas.
20. **`blood_moon_addon`**: Evento de Luna de Sangre con dificultad extrema y botines exclusivos.
21. **`camera_follower_addon`**: Cinemáticas y cámara espectadora (`/s:camara`).
22. **`anticheat_addon`**: Detección de combate, velocidad y vuelo en tiempo real; alerta automática al Staff ante sospechas $\ge 80\%$.
23. **`antidupe_addon`**: Protección activa contra bugs de clonación de objetos y desincronización de paquetes.
24. **`fcx_limited_admin`**: Sistema seguro de moderación con congelamiento total (`/s:congelar`), silenciamiento y veto.
25. **`block_audit_addon`**: Registro histórico de colocación y rotura de bloques (`/s:varaauditoria`).
26. **`lag_cleaner_addon`**: Limpieza periódica y manual de ítems en el suelo (`/s:limpiar`).
27. **`christmas_event_addon`**: Evento estacional de Navidad (`/s:navidad`, v1.11.0): Calendario de Adviento de 24 días, **Puesto 3D de Pirotecnia «El Puesto de Don Cohete» (`fcx:pirotecnia_stall`)** para el Spawn con NPC artesanal animado, catálogo directo de las 27 pirotecnias con pago dual atómico (Bastones o Dinero `$`), **4 Combos de Fiesta (-15% ahorro)**, ambiente nocturno TPS-safe y controles Admin 100% reversibles (colocar/girar/retirar con limpieza de luz invisible), **3 Jefes Navideños 2.0 en rotación** ("Rey de la Escarcha" 750 HP, "Krampus Navideño" 680 HP y "Coloso de Nieve" 850 HP) con 3 fases, escalado grupal, mecánica anti-camper y habilidades telegrafiadas con partículas custom, **15 bloques decorativos 3D** (incluyendo Chimenea, Trineo, **Buzón de Santa interactivo**, Mesa de Posada, Esfera de Nieve y Estrella de Belén), **Gran Feria Pirotécnica Mexicana (16 pirotecnias físicas 3D + Torito de Feria 3D + 20 SFX OGG custom)**, **5 Baterías Pirotécnicas 3D por Niveles** (Chica 100 tiros, Mediana 200, Grande 300, Suprema 500 y la exclusiva **Batería Imperial de 1,000 tiros** en 8 actos con anuncio épico y **Motor de 24 Diseños Gigantes + 10 patrones + 24+ paletas camaleón**), **5 juguetes interactivos** (Campana musical, Bola Escarchada, Cañón de Confeti, Varita de Nieve y Cajita Musical con 3 villancicos), Piñata Mexicana de 7 Picos, 6 comidas de Posada Mexicana, Pirotecnia Mexicana 2.0 no destructiva (arrojadizos + 3 castillos 3D), **Bienvenida Navideña unificada de «Laniatek Server's» con música navideña**, sistema social "Amigo Secreto / Buzón", economía aislada `candy_canes`, nevada global opcional y Airdrops 3D de Santa.

### 🎨 Resource Pack Incluido
- **`christmas_event_rp`** (`resource_packs/christmas_event_rp`, v1.11.0): Pack visual de temporada (~1.70 MB) con accesorios 3D reales en 62 mobs vanilla (incluyendo variantes climáticas 1.26 de `chicken` y `cow`), 4 cofres festivos, 15 bloques decorativos 3D colocables, atmósfera invernal del mundo, modelos 3D propios (`fcx:pirotecnia_stall`, `fcx:frost_golem_boss`, `fcx:krampus_boss`, `fcx:snow_colossus_boss`, `fcx:santa_hat`, `fcx:christmas_gift`, `fcx:santa_npc`, `fcx:firework_prop` en 6 variantes, `fcx:firework_cake` en 5 niveles incl. Imperial 1,000, `fcx:firework_feria_prop` en 11 variantes con Torito de Feria 3D y `fcx:pinata_estrella`), 29 partículas custom `.particle.json` (10 de pirotecnia + 12 dinámicas emisivas con `MolangVariableMap` + 6 de Jefes 2.0 + `fcx:confetti_burst`), **20 SFX custom OGG Vorbis** (`sounds/fcx/fw/*.ogg`), 43 ítems pixel-art (`16x16`) y traducciones (`es_MX`, `es_ES`, `en_US`).

---

## ⚡ Comandos Rápidos del Servidor

| Acción | Comando Principal (Español MX) | Alias en Segundo Plano |
|---|---|---|
| **Menú Principal** | `/s:menu` | `/s:hub` |
| **Evento de Navidad** | `/s:navidad` | Botón en `/s:menu` / NPC Santa |
| **Ayuda General** | `/s:ayuda` | `/s:help` |
| **Guías Visuales** | `/s:guias` | `/s:guides` |
| **Ir a Base** | `/s:casa [1-5]` | `/s:home [1-5]` |
| **Guardar Base** | `/s:guardarcasa [1-5]` | `/s:sethome [1-5]` |
| **Spawn Central** | `/s:aparicion` | `/s:spawn` |
| **Destinos Públicos**| `/s:destinos` | `/s:warps` |
| **Pedir Teletransporte**| `/s:pedirtp <jugador>` | `/s:tpa <jugador>` |
| **Aceptar TP** | `/s:tpaaceptar` | `/s:tpaccept` |
| **Teletransporte Salvaje**| `/s:rtp` | `/s:wild` |
| **Ver Saldo** | `/s:dinero` / `/s:saldo` | `/s:money`, `/s:bal` |
| **Pagar Monedas** | `/s:pagar <jugador> <monto>` | `/s:pay` |
| **Tienda Oficial** | `/s:tienda` | `/s:shop` |
| **Banco General** | `/s:banco` | `/s:bank` |
| **Casa de Subastas**| `/s:subastas` | `/s:ah` |
| **Vender en Mano** | `/s:vender <precio>` | `/s:subastar` |
| **Comerciar Seguro**| `/s:comerciar <jugador>` | `/s:trade` |
| **Proteger Terreno**| `/s:proteger <nombre>` | `/s:claim` |
| **Bordes de Terreno**| `/s:zona bordes` | `/s:claim borders` |
| **Banderas de Terreno**| `/s:zona banderas` | `/s:claim flags` |
| **Trabajos** | `/s:trabajos` | `/s:jobs` |
| **Misiones** | `/s:misiones` | `/s:quests` |
| **Ascender Rango** | `/s:rankup` / `/s:ascender` | `/s:rango` |
| **Racha Diaria** | `/s:recompensas` | `/s:rewards` |
| **Clanes** | `/s:clan crear <nombre>` | `/s:clan create` |
| **Nivel de Clan** | `/s:clan nivel` / `/s:clan mejorar` | `/s:clan upgrade` |
| **Duelo 1v1** | `/s:duelo <jugador>` | `/s:duel` |
| **Inmunidad Novato**| `/s:pvp [activar]` | `/s:pvp on` |
| **Casino** | `/s:casino` | `/s:gamble` |
| **Congelar Sospechoso**| `/s:congelar <jugador>` | `/s:freeze` |

*Para la lista completa de comandos y explicaciones detalladas, consulta [GUIA_JUGADORES.md](GUIA_JUGADORES.md).*

---

## 🚀 Despliegue y Empaquetado en Servidor BDS

### Requisitos
- **Minecraft Bedrock Dedicated Server (BDS):** Versión 1.26.x (`1.26.60.0` o superior).
- Módulos de Script API habilitados (sin toggles experimentales):
  - `@minecraft/server: "2.11.0"`
  - `@minecraft/server-ui: "2.3.0"`

### Instalación Automatizada (Linux / VPS)
`install.sh` instala automáticamente todos los paquetes de `behavior_packs/` y `resource_packs/`, junto con `world_config/world_behavior_packs.json` y `world_config/world_resource_packs.json` en la carpeta del servidor BDS:
```bash
./install.sh
```

### Empaquetado en `.mcpack`
Para compilar tanto los Behavior Packs (`behavior_packs/`) como los Resource Packs (`resource_packs/`) en archivos `.mcpack` listos para distribución:
```bash
node tools/build-mcpacks.js
```

### Pasos de Instalación Manual
1. **Detén tu servidor BDS.**
2. Copia los **27 Behavior Packs** de `behavior_packs/` en `behavior_packs/` de tu servidor BDS y el **Resource Pack** de `resource_packs/` (`christmas_event_rp`) en `resource_packs/` (o utiliza los `.mcpack` generados en `mcpacks/`).
3. Copia `world_config/world_behavior_packs.json` y `world_config/world_resource_packs.json` dentro de la carpeta de tu mundo (`worlds/<nombre_mundo>/`).
4. Configura en tu archivo `server.properties`:
   ```properties
   allow-cheats=true
   content-log-file-enabled=true
   content-log-console-output-enabled=true
   ```
5. Inicia el servidor con el supervisor SQLite (recomendado para cero pérdida de datos):
   - **En Linux / VPS:**
     ```bash
     ./start-server.sh
     ```
   - **En Windows:**
     Ejecuta `start-server.bat` haciendo doble clic o desde PowerShell.

6. Si actualizas con el servidor encendido, escribe en la consola de comandos de BDS:
   ```text
   reload
   ```

Toda la base de datos persistente se conservará en `data/pacifico_server.db` en modo WAL y se sincronizará de forma transparente mediante el puente SQLite (`[SQLITE_SAVE_V1]`). Consulta la documentación técnica en [docs/SISTEMA_PERSISTENCIA_SQLITE.md](docs/SISTEMA_PERSISTENCIA_SQLITE.md).
