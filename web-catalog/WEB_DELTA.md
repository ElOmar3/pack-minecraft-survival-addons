# WEB_DELTA — Cambios para la web

## Protocolo de actualización para futuras sesiones de IA
Seguir estos pasos tras cualquier cambio en addons:
1. Modificar el addon en `behavior_packs/` o `resource_packs/`.
2. Ejecutar `node scripts/export-web-catalog.mjs`.
3. Actualizar la ficha `web-catalog/addons/<slug>.md`, el `summary` si cambió, `web-catalog/changelog.md` y anotar el delta en `web-catalog/WEB_DELTA.md`.
4. Hacer `git push origin master`: GitHub Actions dispara Cloudflare Pages automáticamente.

Instrucciones: añade un bloque al inicio por cada release. Máximo 10 líneas por bloque (ideal 3–4). Sin prosa adicional.

## Plantilla de release
```md
## vX.Y.Z — YYYY-MM-DD
- **Entró:** addons, ítems, mecánicas o docs nuevos.
- **Cambió:** versiones, categorías, resúmenes o rutas modificadas.
- **Eliminó:** addons, ítems, mecánicas o docs retirados.
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs` y publicar `web-catalog/catalog.json` + docs de `web-catalog/addons/` tocados.
```

## v1.22.5 — 2026-12-15
- **Entró:** reinicio diferido de swing al aire (`+2t`), respaldo de impacto (`+1t`), piso mínimo `0.5` HP y regla anti-override de `player.entity.json` en `tools/validate-java-combat-pack.mjs`.
- **Cambió:** `java_combat_addon` (`1.0.3`), `java_combat_rp` (`1.0.5`), `manifest_addons.json` (`1.22.5`), `world_config/`, `addons/java-combat.md`, `changelog.md` y `catalog.json`.
- **Eliminó:** `resource_packs/java_combat_rp/{entity/player.entity.json,animations/fcx_player_cooldown.animation.json}` (restaura skins Persona/custom) y `shouldCancelSpamAttack()`.
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs` y publicar `web-catalog/` (`34/34/6`).

## v1.22.4 — 2026-12-15
- **Entró:** guarda estricta `(v.is_first_person && !v.is_paperdoll && !v.map_face_icon)` y validación anti-`is_item_name_any` en `tools/validate-java-combat-pack.mjs`.
- **Cambió:** `java_combat_rp` (`1.0.4`: `entity/player.entity.json` usa `q.get_equipped_item_name('main_hand') == '<item>'` en lugar de `is_item_name_any`), `world_config/world_resource_packs.json`, `manifest_addons.json` (`1.22.4`), `addons/java-combat.md`, `changelog.md` y `catalog.json`.
- **Eliminó:** llamadas a `is_item_name_any` que disparaban `[Molang][error]-persona-*` en vestidor/paperdoll.
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs` y publicar `web-catalog/` (`34/34/6`).

## v1.22.3 — 2026-12-15
- **Entró:** `entity/player.entity.json` + `animations/fcx_player_cooldown.animation.json` en `java_combat_rp`, soporte `playerSwingStart` (`EntitySwingSource.Attack`), anti-spam `< 0.25` y mira por raycast (`<= 3.5 b`).
- **Cambió:** `java_combat_addon` (`1.0.2`), `java_combat_rp` (`1.0.3`), `ui/fcx_combat_hud.json` (barra e iconos `+`/crit exclusivos), `manifest_addons.json` (`1.22.3`), `world_config/`, `addons/java-combat.md`, `changelog.md` y `catalog.json`.
- **Eliminó:** solapamiento simultáneo de barra + `+` en reposo bajo la mira.
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs` y publicar `web-catalog/` (`34/34/6`).

## v1.22.2 — 2026-12-15
- **Entró:** archivos separados `ui/_ui_defs.json` + `ui/fcx_xp_hud.json` y `ui/fcx_combat_hud.json` con controles puente `#hud_title_text_string -> #text` (`global` + `always`) y validadores anti-ciclo/fondo.
- **Cambió:** `rgb_xp_bar_rp` (`1.0.1`: elimina `unsolvable layout rule set` en `empty_progress_bar`/`full_progress_bar`), `java_combat_rp` (`1.0.2`: indicadores crosshair/hotbar visibles), filtro en `title_background`, `rgb_xp_bar_addon` (`1.0.1`: sin tokens en Creativo), `manifest_addons.json` (`1.22.2`), `addons/{java-combat,rgb-xp-bar}.md` y `changelog.md`.
- **Eliminó:** —
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs` y publicar `web-catalog/` (`34/34/6`).

## v1.22.1 — 2026-12-15
- **Entró:** validación automática de `KNOWN_ADDONS` y paridad `world_config/` vs manifiestos en `bridge/test-bridge.js` y `tools/sync-shared.js --check`.
- **Cambió:** `bridge/sqlite-daemon.js` (agrega `java_combat_addon`, `quick_craft_addon` y `rgb_xp_bar_addon` a `KNOWN_ADDONS`), `world_config/world_behavior_packs.json` (sincroniza versiones de los 9 packs `v1.20.1`), `manifest_addons.json` (`1.22.1`), `installation.md`, `changelog.md` y `catalog.json`.
- **Eliminó:** —
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs` y publicar `web-catalog/` (`34/34/6`).

## v1.22.0 — 2026-12-15
- **Entró:** `quick_craft_addon` `v1.0.0` (BP 33), `quick_craft_rp` `v1.0.0` (RP 5), `rgb_xp_bar_addon` `v1.0.0` (BP 34), `rgb_xp_bar_rp` `v1.0.0` (RP 6) y fichas `addons/quick-craft.md` + `addons/rgb-xp-bar.md`.
- **Cambió:** `java_combat_addon` y `java_combat_rp` a `v1.0.1` (protocolo HUD compartido `§f§c§`), `manifest_addons.json` a `1.22.0` (`34` BP / `6` RP), `installation.md`, `changelog.md`, `addons/java-combat.md` y `catalog.json`.
- **Eliminó:** —
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs` y publicar `web-catalog/` (`34/34/6`).

## v1.21.0 — 2026-12-15
- **Entró:** `java_combat_addon` `v1.0.0` (BP 32), `java_combat_rp` `v1.0.0` (RP 4: HUD JSON UI bajo mira/hotbar, partícula `fcx:sweep_attack` y 8 SFX `fcx.combat.*`) y ficha `web-catalog/addons/java-combat.md`.
- **Cambió:** `anticheat_addon` a `v1.1.1` (gracia `anticheat:combat_grace`), `manifest_addons.json` a `release_version: "1.21.0"` (`32` BP / `4` RP), `installation.md`, `changelog.md`, `addons/anticheat.md` y `catalog.json`.
- **Eliminó:** —
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs` y publicar `web-catalog/` (`32/32/4`).

## 1.20.1 — 2026-12-15
- **Entró:** hotfix crítico de economía y seguridad en 9 Behavior Packs (`server-boosters`, `quests`, `currency`, `shop`, `protection`, `auction-house`, `fcx-limited-admin`, `clans`, `core-commands`): reembolsos, rollback de terrenos extra, sincronización `boosters:activate_jobs`, contrato único `currency:vault_tx`, liderazgo real de clan, `openBankTierInfoDialog`, `adminSystemLocked` persistido, líquidos en coliseos, `maxMembers`, nametags `ranks_addon`/`badge:` y TEMPBAN.
- **Cambió:** versiones de los 9 packs (`1.0.1`/`1.1.2`/`1.0.2`), `manifest_addons.json.release_version` a `1.20.1`, `web-catalog/catalog.json` y fichas de los addons modificados; 31 `summary` preservados.
- **Eliminó:** —
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs`; publicar `web-catalog/catalog.json`, `addons/`, `changelog.md` y `WEB_DELTA.md` (el push a `master` dispara `Sync Web Deploy`).

## 1.20.0 — 2026-12-15
- **Entró:** catálogo `web-catalog/catalog.json` (31 BP + 3 RP + rutas `docs.installation` y `docs.changelog`), 31 fichas en `web-catalog/addons/`, guía global `web-catalog/installation.md` e historial `web-catalog/changelog.md`.
- **Cambió:** 31 `summary` manuales actualizados y 31/31 `detailDoc` sincronizados como línea base para futuras actualizaciones (sin pendientes).
- **Eliminó:** —
- **Acción web:** ejecutar `node scripts/export-web-catalog.mjs`; publicar `web-catalog/catalog.json`, `addons/`, `installation.md` y `changelog.md` para `/instalacion` y `/changelog`.
