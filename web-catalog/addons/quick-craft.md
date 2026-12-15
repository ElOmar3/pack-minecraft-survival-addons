---
slug: quick-craft
name: FCX Crafteo Rápido
version: 1.0.0
category: Utilidades
status: estable
packs: [BP, RP]
bpUuid: "c8a6f075-061b-4f34-8768-19a8522de1d5"
rpUuid: "263bb168-aff7-47c9-a100-9fc0fb396220"
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/quick_craft_addon", "resource_packs/quick_craft_rp"]
dependencies: ["fcx-limited-admin"]
lastUpdated: 2026-12-15
---

# FCX Crafteo Rápido

> Crafteo Rápido v1.0.0: botón táctil x64 en Pocket/Classic UI (Mesa, 2x2 y Cortapiedras), más /s:craftear con compresor 9→1 / 4→1, descompresor seguro 1→9 y stack craft atómico anti-dupe.

## Qué añade

- **Botón táctil `x64` en `quick_craft_rp` (RP 5):** modificaciones JSON UI no destructivas en `ui/inventory_screen.json` (Classic 3x3 y 2x2), `ui/inventory_screen_pocket.json` (Pocket 3x3 y 2x2), `ui/stonecutter_screen.json` y `ui/stonecutter_screen_pocket.json`, respaldadas por controles compartidos en `ui/fcx_quick_craft_common.json` y texturas pixel-art `24x24` con nineslice en `textures/ui/fcx_quick_craft/`.
- **Compresor, Descompresor y Stack Craft en `quick_craft_addon` (BP 33):** cuatro módulos JavaScript (`QuickCraftRecipes.js`, `QuickCraftEngine.js`, `QuickCraftMenus.js`, `ConfigStore.js`, además de `ErrorReporter.js` y `main.js`).
- **Comandos de jugador y administrador:** `/s:craftear` (alias `/s:quickcraft` y `/s:stackcraft`) y `/s:admincrafteo` con configuración persistida en SQLite V3 (`quick_craft_config_v1`).

## Mecánicas clave

### Botón táctil `x64` en interfaz nativa (RP)

- En Mesa de Crafteo (`3x3`) e inventario (`2x2`), tanto en perfil **Pocket** como **Classic**, el botón `x64` junto a la ranura de resultado dispara la acción nativa `button.crafting_output_tertiary` de Bedrock `1.26.0`, entregando el stack completo directamente al inventario para recetas vanilla y custom del servidor (Survival+, Pirotecnia, Navidad).
- En **Cortapiedras** (`stonecutter` y `stonecutter_pocket`), el botón dispara `button.container_auto_place` sobre el panel de resultado.
- Las pantallas de comercio con aldeanos (`trade_2`) quedaron excluidas por diseño al verificarse en los layouts de `1.26.0` límites estrechos de anchura en móviles.

### Motor atómico anti-dupe (`/s:craftear`)

- **Compresor 9→1 (20 recetas) y 4→1 (6 recetas):** convierte pepitas de hierro/oro a lingotes y, en cascada, minerales, lingotes, bloques crudos, trigo, slime, polvo de hueso, alga seca, hielo a compacto y hielo azul, cuarzo, glowstone, arcilla, nieve, ladrillos y ladrillos del Nether.
- **Descompresor seguro 1→9 / 1→4 (20 recetas):** calcula exactamente las ranuras libres del inventario (incluyendo las liberadas al vaciar bloques completos y topes de stack `16` en bolas de nieve) para detenerse antes de desbordar sin tirar ítems al suelo.
- **Crafteos frecuentes en stack (7 grupos):** tablones desde las 12 familias de madera vanilla (4 o 2 si es bambú), palos, antorchas (carbón o carbón vegetal), cofres, hornos (roca, pizarra profunda o piedra negra), escaleras de mano y cohetes simples de vuelo 1.
- **Guardias anti-dupe:** rechaza ítems con nombre personalizado (`nameTag`), lore (`getLore`), encantamientos, `lockMode`, `keepOnDeath`, durabilidad gastada, propiedades dinámicas o ítems contenedores/escritos (`bundle`, `shulker_box`, `fcx:mochila_*`, `written_book`); ejecuta plan virtual previo, aplica rollback si falla algún `setItem` e impone cooldown táctil de `10` ticks (`0.5 s`).

## Crafteos/Uso

1. Activa `quick_craft_addon` en `world_behavior_packs.json` y `quick_craft_rp` en `world_resource_packs.json`.
2. En cualquier Mesa de Crafteo, inventario `2x2` o Cortapiedras, selecciona la receta deseada y pulsa el botón `x64` junto a la casilla de salida para fabricar el lote completo en un toque.
3. Para compactar o fabricar en masa directamente desde tu mochila o inventario sin abrir mesa, ejecuta `/s:craftear` y elige **Comprimir Todo**, **Descomprimir Todo**, **Elegir Bloque a Descomprimir** o **Crafteos Rápidos en Stack**.

## Comandos y permisos

| Comando | Permisos | Descripción |
|---|---|---|
| `/s:craftear` | Todos los jugadores (`Any`) | Abre el menú móvil de compresión, descompresión segura, stack craft y guía táctil |
| `/s:quickcraft` | Todos los jugadores (`Any`) | Alias de `/s:craftear` |
| `/s:stackcraft` | Todos los jugadores (`Any`) | Alias de `/s:craftear` |
| `/s:admincrafteo` | `GameDirectors` / OP o rol/tag admin (`isPlayerQuickCraftAdmin`) | Activa o desactiva globalmente el addon o cada categoría del menú en SQLite V3 |

## Compatibilidad/Dependencias

- **Versiones:** Behavior Pack `1.0.0` + Resource Pack `1.0.0`, `min_engine_version` `1.26.0`, `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`. El BP y el RP funcionan de forma complementaria pero desacoplada (sin dependencia dura en manifiesto).
- **Seguridad con `antidupe_addon` y `survival-utility`:** excluye explícitamente `bundle`, cajas shulker, libros escritos y mochilas `fcx:mochila_*` para impedir clonaciones o pérdida de metadatos.
- **Persistencia SQLite V3:** la clave global `quick_craft_config_v1` está protegida en `CRITICAL_CONFIG_VALUE_KEYS` dentro de `bridge/database.js`.

## Notas de versión

- **Versión `1.0.0` (release `v1.22.0`, 2026-12-15):** estreno de `quick_craft_addon` (BP 33) y `quick_craft_rp` (RP 5) con suite de pruebas `tools/test-quick-craft.js` (`8/8`) y validador `tools/validate-quick-craft-pack.mjs`.
- **Limitación conocida:** el botón `x64` del RP depende de las acciones nativas del cliente Bedrock (`crafting_output_tertiary` y `container_auto_place`); por diseño móvil se omitió en la pantalla de aldeanos (`trade_2`) para evitar solapamientos.
