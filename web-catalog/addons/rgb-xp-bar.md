---
slug: rgb-xp-bar
name: FCX Barra XP RGB
version: 1.0.1
category: Utilidades
status: estable
packs: [BP, RP]
bpUuid: "3b5d09d6-ab57-4286-806d-ba78905abdf7"
rpUuid: "42c23c8b-8703-4adf-8b1d-502a154005dc"
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/rgb_xp_bar_addon", "resource_packs/rgb_xp_bar_rp"]
dependencies: ["fcx-limited-admin", "java-combat"]
lastUpdated: 2026-12-15
---

# FCX Barra XP RGB

> Barra XP RGB v1.0.0: 7 temas animados a 60 FPS en barra y nivel (Arcoíris, Ciclo RGB, Neón, OLED, Magma, Galaxia, Aurora), 2 velocidades, modo Vanilla en /s:xprgb y protocolo HUD §f§c§.

## Qué añade

- **Barra animada en `rgb_xp_bar_rp` (RP 6):** namespaces aislados en `ui/_ui_defs.json` (`ui/fcx_xp_hud.json`) y parches mínimos en `ui/hud_screen.json` sobre `resizing_xp_bar_with_hotbar` (ancho fijo `[182, 5]` en Classic sin ciclos `100%c` y `100%` acoplado a `#exp_bar_size_x` en Pocket), puente global `#hud_title_text_string -> #text` con `binding_condition: "always"`, marco oscuro `xp_empty_frame.png` (`182x5`) y 7 tiras pixel-art de 16 cuadros (`2912x5`, `uv_size: [182, 5]`) en `textures/ui/fcx_xp_rgb/`.
- **Estilos visuales con animación en cliente (`0` ticks de servidor por cuadro):** combina `anim_type: "flip_book"` (`12` y `24` FPS) con cadenas cíclicas `anim_type: "color"` a 60 FPS para ondas y pulsos cromáticos fluidos, más teñido opcional sincronizado del número de nivel.
- **Control y persistencia en `rgb_xp_bar_addon` (BP 34):** módulos `Themes.js`, `ConfigStore.js`, `XpBarHud.js`, `XpBarMenus.js`, `ErrorReporter.js` y `main.js`, con preferencias por jugador en `rgb_xp_prefs_v1` y configuración global en `rgb_xp_config_v1` (SQLite V3).
- **Comandos `/s:xprgb` (alias `/s:barraxprgb`, `/s:xpcolor`) y `/s:adminxprgb`:** menús para elegir tema, velocidad o modo Vanilla y fijar los valores por defecto del servidor.

## Mecánicas clave

### Catálogo de 8 modos (`Themes.js` y `ui/hud_screen.json`)

| ID | Tema | Técnica JSON UI | Número de nivel |
|---:|---|---|---|
| `0` | Vanilla (Desactivado) | Oculta overlays FCX y conserva textura vanilla | Verde vanilla |
| `1` | Arcoíris Fluido (RGB Wave) | Strip `flip_book` 16 frames (`xp_wave_rainbow`) | Arcoíris animado |
| `2` | Ciclo RGB Suave | `flip_book` brillo + ciclo `color` 6 paradas 60 FPS | Arcoíris animado |
| `3` | Neón Cian–Magenta | Strip `flip_book` 16 frames (`xp_cyber_neon`) | Cian eléctrico |
| `4` | Esmeralda OLED FCX | `flip_book` escaneo + pulso `color` `#22C55E` | Esmeralda OLED |
| `5` | Fuego / Magma | Strip `flip_book` 16 frames (`xp_magma_fire`) | Dorado brasa |
| `6` | Galaxia Amatista | Strip `flip_book` 16 frames (`xp_galaxy_amethyst`) | Lila amatista |
| `7` | Aurora Boreal | Strip `flip_book` 16 frames (`xp_ice_aurora`) | Menta boreal |

- **Dos velocidades:** Normal (`1`: `12` FPS / ciclos largos) y Rápida (`2`: `24` FPS / ciclos cortos), más toggle independiente para teñir o mantener vanilla (`§f§c§3`) el número de nivel.
- **Progreso real y monturas:** cada capa conserva `clip_direction: "left"` con el binding global `#exp_progress -> #clip_ratio` (`0%` a `100%`) y permanece bajo `progress_bar_nub`, `horse_jump_renderer` y `dash_renderer` para no tapar la barra de salto al montar caballos o camellos.

### Protocolo HUD compartido sin conflictos (`§f§c§`)

- Emite un token invisible de solo códigos `§` (`§f§c§2§<temaHex>§<velocidadHex>[§f§c§3]§r`) mediante `fcx_hud_xp_token` y `scriptevent fcx:hud_sync`.
- Tanto `rgb_xp_bar_rp` como `java_combat_rp` (`v1.0.2`) aplican el filtro unificado en `hud_title_text/title_frame/title` y `hud_title_text/title_frame/title_background` (`not (#text = '') and ((#text - '§f§c§') = #text)`) para ocultar por completo texto y caja gris sin afectar títulos vanilla ni eventos del servidor.
- En modo Creativo o Espectador (`XpBarHud.js`), la emisión de `§f§c§2...` se suprime automáticamente para no disparar `setTitle` sin necesidad y mantener la hotbar centrada sin barra XP.
- Cuando `java_combat_addon` está activo (`fcx_hud_combat_active_until`), concatena `combatPayload + xpToken` en el mismo `setTitle`; cuando entra un título real del servidor (`fcx_hud_server_title_until` o los primeros `4000 ms` tras `initialSpawn`), `XpBarHud` cede el canal y el RP cae sin parpadeos al estilo base.

## Crafteos/Uso

1. Activa `rgb_xp_bar_addon` en `world_behavior_packs.json` y `rgb_xp_bar_rp` en `world_resource_packs.json`.
2. Ejecuta `/s:xprgb` en el juego para elegir uno de los 7 temas RGB o volver a Vanilla, alternar entre velocidad Normal y Rápida, y decidir si el número de nivel se tiñe con el tema.
3. Si administras el servidor, usa `/s:adminxprgb` para definir el tema y velocidad por defecto de nuevos jugadores o pausar el módulo globalmente.

## Comandos y permisos

| Comando | Permisos | Descripción |
|---|---|---|
| `/s:xprgb` | Todos los jugadores (`Any`) | Abre el selector personal de tema RGB, velocidad y color del número de nivel |
| `/s:barraxprgb` | Todos los jugadores (`Any`) | Alias de `/s:xprgb` |
| `/s:xpcolor` | Todos los jugadores (`Any`) | Alias de `/s:xprgb` |
| `/s:adminxprgb` | `GameDirectors` / OP o rol/tag admin (`isPlayerXpBarAdmin`) | Configura el estado global y tema/velocidad por defecto en SQLite V3 |

## Compatibilidad/Dependencias

- **Versiones:** Behavior Pack `1.0.1` + Resource Pack `1.0.1`, `min_engine_version` `1.26.0`, `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`.
- **Coordinación con `java-combat`:** comparte el canal `setTitle` mediante `fcx_hud_xp_token`, `fcx_hud_combat_active_until` y `scriptevent fcx:hud_sync` (rechazando eventos originados por jugadores) para evitar sobrescrituras durante el combate.
- **Persistencia SQLite V3:** `rgb_xp_config_v1` está protegida en `CRITICAL_CONFIG_VALUE_KEYS` dentro de `bridge/database.js`; las preferencias individuales se guardan en `rgb_xp_prefs_v1`.

## Notas de versión

- **Versión `1.0.1` (release `v1.22.2`, 2026-12-15):** corrige `unsolvable layout rule set` en Classic/Pocket eliminando dependencias cíclicas `100%` dentro de `empty_progress_bar`/`full_progress_bar`, separa definiciones en `ui/_ui_defs.json` (`ui/fcx_xp_hud.json`), introduce puente `#hud_title_text_string -> #text` con `binding_condition: "always"`, oculta `title_background` ante tokens `§f§c§` y cadenas vacías, y suprime tokens en modo Creativo/Espectador (`XpBarHud.js`).
- **Versión `1.0.0` (release `v1.22.0`, 2026-12-15):** estreno de `rgb_xp_bar_addon` (BP 34) y `rgb_xp_bar_rp` (RP 6) junto al protocolo HUD `§f§c§` unificado en `java-combat` `v1.0.1`, pruebas `tools/test-rgb-xp-bar.js` y validador `tools/validate-rgb-xp-bar-pack.mjs`.
- **Limitación conocida:** cuando se muestra un título real del servidor (por ejemplo bienvenida, Potenciador o Luna de Sangre), la barra retorna suavemente a verde vanilla durante ese aviso para no sobrescribir el título en pantalla.
