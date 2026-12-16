---
slug: java-combat
name: FCX Combate Java Edition
version: 1.0.3
category: Combate
status: estable
packs: [BP, RP]
bpUuid: "e7b4c92a-5d31-4f8a-9c6b-1a2e4f8d3b91"
rpUuid: "38b1f35a-9c87-4fd0-a48a-1cb49159f431"
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/java_combat_addon", "resource_packs/java_combat_rp"]
dependencies: ["clans", "fcx-limited-admin", "home-spawn", "newbie", "protection", "rgb-xp-bar"]
lastUpdated: 2026-12-15
---

# FCX Combate Java Edition

> Combate Java Edition: Attack Cooldown por tick, golpes débiles sin cancelar (piso 0.5), barrido con partícula y 8 SFX, críticos 1.5x, ruptura de escudo de 5 s, saturación e indicador en mira.

## Qué añade

- **Motor modular en `java_combat_addon` (BP 32):** ocho módulos JavaScript en `scripts/` (`WeaponData.js`, `CooldownManager.js`, `CombatEngine.js`, `ShieldManager.js`, `RegenEngine.js`, `ProtectionGuard.js`, `HudBridge.js`, `CombatMenus.js`, más `ConfigStore.js`, `ErrorReporter.js` y `main.js`).
- **Indicador HUD y gráficos en `java_combat_rp` (RP 4, `v1.0.5`):** definiciones aisladas en `ui/_ui_defs.json` (`ui/fcx_combat_hud.json`) con puente global `#hud_title_text_string -> #text` (`binding_condition: "always"` y `resolve_sibling_scope: true`), barra de 16 pasos bajo la mira (`§f§c§1§a`), indicador en hotbar (`§f§c§1§b`), iconos exclusivos de `+` y crítico al apuntar a una entidad viva (`<= 3.5` bloques), escudo roto y filtro completo en `hud_title_text`. Preserva intacto el `player.entity.json` nativo de Bedrock para no interferir con skins Persona ni personalizadas.
- **Partícula animada de barrido:** `fcx:sweep_attack` (`particles/sweep_attack.particle.json`) con hoja flipbook de 8 cuadros (`textures/particle/fcx_sweep.png`, `256×32`).
- **8 efectos de sonido originales OGG Vorbis (44.1 kHz mono):** `fcx.combat.attack.strong`, `weak`, `crit`, `sweep`, `knockback`, `nodamage`, `fcx.combat.shield.block` y `shield.break`.
- **Comandos de jugador y administrador:** `/s:combate` (alias `/s:combat` y `/s:javacombat`) y `/s:admincombate`, con preferencias e interruptores globales persistidos en SQLite V3 (`java_combat_prefs_v1` y `java_combat_config_v1`).

## Mecánicas clave

### Tabla de armas, APS y escalado de daño (`WeaponData.js` y `CooldownManager.js`)

La carga de ataque progresa cada tick como `charge = clamp(elapsedTicks / requiredTicks, 0, 1)`, donde `requiredTicks = 20 / effectiveAps`. El tiempo se reinicia al impactar (`entityHitEntity`, incluso durante i-frames de `10` ticks o contra escudo, o mediante respaldo de `1` tick si `beforeEvents.entityHurt` no dispara `entityHitEntity`), tras `2` ticks sin contacto al iniciar un swing al aire (`afterEvents.playerSwingStart` con `EntitySwingSource.Attack` sin pisar `beforeEvents.entityHurt`) y al cambiar de slot o ítem en mano principal. Con `charge <= 0.848` (incluido spam al `0%`), ningún ataque válido se cancela: aplica la fórmula Java `0.2 + 0.8 * (charge ** 2)` con piso mínimo seguro (`>= 0.5` HP) y reproduce `fcx.combat.attack.weak`. En `0%` el multiplicador base es `0.2x`, en `50%` `0.4x`, en `85%` `0.778x` y en `100%` `1.0x`.

| Categoría | Arma | Daño Java | Daño Bedrock | Velocidad (APS) | Recarga base |
|---|---|---:|---:|---:|---:|
| Espadas | Madera / Oro | 4 | 5 | 1.6 | 12.5 ticks |
| Espadas | Piedra / Hierro / Diamante / Netherita | 5 / 6 / 7 / 8 | 6 / 7 / 8 / 9 | 1.6 | 12.5 ticks |
| Hachas | Madera / Oro | 7 / 7 | 4 / 4 | 0.8 / 1.0 | 25.0 / 20.0 ticks |
| Hachas | Piedra / Hierro | 9 / 9 | 5 / 6 | 0.8 / 0.9 | 25.0 / 22.2 ticks |
| Hachas | Diamante / Netherita | 9 / 10 | 7 / 8 | 1.0 / 1.0 | 20.0 ticks |
| Picos | Madera a Netherita | 2 a 6 | 3 a 7 | 1.2 | 16.7 ticks |
| Palas | Madera a Netherita | 2.5 a 6.5 | 2 a 6 | 1.0 | 20.0 ticks |
| Azadas | Madera / Oro / Piedra / Hierro / Diamante / Netherita | 1 | 2 a 6 | 1.0 / 1.0 / 2.0 / 3.0 / 4.0 / 4.0 | 20.0 a 5.0 ticks |
| Especiales | Tridente / Maza | 9 / 6 | 9 / 6 | 1.1 / 0.6 | 18.2 / 33.3 ticks |
| Otros | Mano vacía y cualquier otro ítem | 1 | 1 | 4.0 | 5.0 ticks |

- **Modificadores de estado:** Prisa (`haste`) suma `+10%` APS por nivel y Fatiga de minería (`mining_fatigue`) resta `-10%` APS por nivel (mínimo `0.1x`).
- **Rebalanceo y encantamientos:** en `beforeEvents.entityHurt`, el daño ya mitigado por armadura y protección se escala proporcionalmente para llevar el daño base al valor Java y ajustar Filo (`sharpness`) de `1.25 * nivel` a `0.5 * nivel + 0.5`; Castigo (`smite`) y Perdición de artrópodos (`bane_of_arthropods`) mantienen `+2.5 * nivel` escalado por la carga. Si el atacante cae con Maza y Bedrock ya aplicó daño de aplastamiento (`> 9.6`), ese daño se preserva sin achatarlo.

### Prioridad exacta de golpes (`CombatEngine.js`)

1. **NoDamage (`nodamage`):** objetivo en ventana de invulnerabilidad (`< 10` ticks desde el último golpe efectivo); reproduce `fcx.combat.attack.nodamage`.
2. **Weak Attack (`weak`):** `charge <= 0.848`; aplica escalado cuadrático, anula críticos aunque el jugador esté cayendo y reproduce `fcx.combat.attack.weak`.
3. **Sprint-Knockback (`knockback`):** `charge > 0.848` e `isSprinting`; aplica empuje horizontal adicional `(0.58, 0.36)`, anula crítico y barrido y reproduce `fcx.combat.attack.knockback`.
4. **Critical Hit (`crit`):** `charge > 0.848`, sin sprint, en el aire (`!isOnGround` y `velocityY < -0.05`) y sin agua, escalera, planeo, montura ni ceguera; aplica `1.5x`, emite `minecraft:critical_hit_emitter` y reproduce `fcx.combat.attack.crit`.
5. **Sweep Attack (`sweep`):** `charge > 0.848` con espada, en el suelo, sin sprint y velocidad horizontal `<= 0.24` bloques/tick; daña objetivos válidos dentro de `3.0` bloques del atacante y caja `<= 1.25` XZ / `<= 1.1` Y del objetivo principal con daño base `1` (o `floor(1 + base * nivel / (nivel + 1))` si detecta `sweeping`/`sweeping_edge` o lore `Barrido I-III`), emite `fcx:sweep_attack` y reproduce `fcx.combat.attack.sweep`.
6. **Strong Attack (`strong`):** resto de golpes con carga `> 0.848`; daño completo y sonido `fcx.combat.attack.strong`.

### Escudo y ruptura con hacha (`ShieldManager.js`)

- Detecta escudo equipado en mano principal o secundaria cuando el jugador está usando ítem o agachado (`isSneaking`) y el ataque entra por el hemisferio frontal (`dot >= -0.05`).
- Cualquier hacha equipada o mob con hacha (`minecraft:vindicator` y `minecraft:piglin_brute`) desactiva el escudo durante `100` ticks (`5.0 s`) mediante `startItemCooldown("shield", 100)` y estado lógico `disabledUntilTick`, reproduce `fcx.combat.shield.break` y avisa en HUD y chat al atacante. Si el jugador sigue agachado durante los 5 segundos y Bedrock bloquea el daño base, el impacto posterior aplica el daño Java directo.
- Si el ataque bloqueado no usa hacha, reproduce `fcx.combat.shield.block`.

### Regeneración rápida por saturación (`RegenEngine.js`)

- Respeta `world.gameRules.naturalRegeneration` y omite jugadores en creativo o espectador.
- Con `hunger >= 20` y `saturation > 0`, cura `1 HP` cada `10` ticks (`0.5 s`) consumiendo `1.5` de saturación por curación.
- Con `hunger >= 18` y `saturation <= 0`, cura `1 HP` cada `80` ticks (`4.0 s`) sumando `1.5` de agotamiento gradual (`4.0` agotamiento equivalen a `1` punto de hambre).

### Puente HUD (`HudBridge.js` y `java_combat_rp/ui/hud_screen.json`)

- **Crosshair (por defecto):** emite `§f§c§1§a§<0..f>§<a|b|c|d>§r` vía `setTitle` (`stayDuration: 15`, refresco cada `4` ticks). `ui/fcx_combat_hud.json` muestra **únicamente** la barra `18×5` mientras `charge < 1.0` (`§b§r`), **únicamente** el icono `+` (`§a§r`) o crítico (`§c§r`) al `100%` mientras apuntas a una entidad viva atacable (`getEntitiesFromViewDirection({ maxDistance: 3.5 })`), o **únicamente** el icono de escudo roto (`§d§r`). Al `100%` en reposo sin apuntar a entidades oculta barra e iconos de inmediato conservando intacto `rgb_xp_bar`.
- **Hotbar:** emite `§f§c§1§b§<0..f>§<a|b|c|d>§r` y dibuja la espada de carga `18×18` a la derecha de la hotbar (`offset: [104, -3]`).
- **ActionBar ASCII:** alternativa textual sin Resource Pack para clientes que no usen `java_combat_rp`.
- **Off:** desactiva el indicador del jugador.
- **Filtro anti-conflicto y protocolo compartido `§f§c§` (`v1.0.1` / RP `v1.0.2`):** modifica `hud_title_text/title_frame/title` (`((#text - '§f§c§') = #text)`) y `hud_title_text/title_frame/title_background` (`not (#text = '') and ((#text - '§f§c§') = #text)`) para ocultar por completo texto y fondo ante señales internas o limpiezas vacías sin alterar títulos normales del servidor. `HudBridge.js` lee `fcx_hud_xp_token` / `fcx:hud_sync` de `rgb_xp_bar_addon`: durante el combate concatena `combatPayload + xpToken` en el mismo `setTitle` (marcando `fcx_hud_combat_active_until`), y al quedar inactivo preserva `xpToken` en pantalla en lugar de limpiar con `""` salvo cuando ambos módulos están apagados.

## Crafteos/Uso

El addon no agrega ítems ni recetas de crafteo nuevas: aplica automáticamente las reglas Java a armas vanilla y coordina el HUD con `java_combat_rp`.

1. Activa `java_combat_addon` en `world_behavior_packs.json` y `java_combat_rp` en `world_resource_packs.json`.
2. Entra al servidor y ejecuta `/s:combate` para elegir indicador (`Mira Central`, `ActionBar ASCII`, `Junto a Hotbar` o `Desactivado`), silenciar/activar los 8 sonidos o consultar la tabla de velocidades y daños.
3. Si eres administrador o Staff OP, usa `/s:admincombate` para activar o pausar de forma independiente el motor global, Attack Cooldown, rebalanceo Java, golpes críticos, ataque de barrido, ruptura de escudo, regeneración por saturación o modo debug.

## Comandos y permisos

| Comando | Permisos | Descripción |
|---|---|---|
| `/s:combate` | Todos los jugadores (`Any`) | Abre el menú personal de indicador HUD, sonidos y tabla de armas Java |
| `/s:combat` | Todos los jugadores (`Any`) | Alias de `/s:combate` |
| `/s:javacombat` | Todos los jugadores (`Any`) | Alias de `/s:combate` |
| `/s:admincombate` | `GameDirectors` / OP o rol/tag admin (`isPlayerCombatAdmin`) | Abre el panel de módulos globales persistidos en SQLite V3 |

## Compatibilidad/Dependencias

- **Versiones:** Behavior Pack `1.0.3` + Resource Pack `1.0.5`, `min_engine_version` `1.26.0`, Script APIs `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`. El RP es opcional para no bloquear clientes sin pack visual (`ActionBar ASCII` disponible como respaldo), pero requerido para el indicador gráfico bajo la mira, la partícula `fcx:sweep_attack` y los 8 SFX.
- **Coordinación con `rgb-xp-bar` `v1.0.1`:** comparte el canal `setTitle` sin sobrescrituras mediante `fcx_hud_xp_token`, `fcx_hud_combat_active_until` y `scriptevent fcx:hud_sync` (solo servidor).
- **Protecciones y filtros en `ProtectionGuard.js`:** consulta `protection_addon` (`protecciones_db`, fail-closed en safezones,Spawn `SPAWN_SAFE_RADIUS = 36` de `home_spawn_addon` y claims con PvP desactivado, permitiendo PvP en coliseos), `clans_addon` (`clan_key` y tags `clan:` para evitar fuego amigo), `newbie_addon` (`pvp_immune_until` y tag `newbie_pvp_immune`), mascotas domesticadas (`fcx_pet` / `minecraft:tameable`), aldeanos dentro de claims/safezones, `fcx:survival_prop`, `fcx:pyro_combat_prop`, entidades `fcx:*` no jefes y NPCs con tags `npc_interactivo`/`protected_npc`.
- **Integración con `anticheat_addon` `v1.1.1`:** `CombatEngine.js` otorga `fcx_ac_combat_grace_until` y emite `scriptevent anticheat:combat_grace` durante el barrido AOE y sprint-knockback, además de `fcx_ac_move_grace_until` al objetivo empujado, evitando falsos positivos de Reach, Angle o CPS sin apagar el Combat Tag PvP.
- **Persistencia SQLite V3:** `java_combat_config_v1` está protegida en `CRITICAL_CONFIG_VALUE_KEYS` de `bridge/database.js`; las preferencias de jugador se guardan en `java_combat_prefs_v1`.

## Notas de versión

- **Versión `1.0.3` / RP `1.0.5` (release `v1.22.5`, 2026-12-15):** elimina `entity/player.entity.json` y `animations/fcx_player_cooldown.animation.json` de `java_combat_rp` para restaurar al 100% las skins Persona y personalizadas; elimina la cancelación de golpes por carga baja manteniendo escalado Java con piso mínimo seguro (`>= 0.5`), y difiere `2` ticks el reinicio por `playerSwingStart` para evitar que pise la carga antes de `beforeEvents.entityHurt` en BDS.
- **RP `1.0.4` (release `v1.22.4`, 2026-12-15):** corrige error Molang en vestidor/paperdoll (`persona-*`) reemplazando `q.is_item_name_any` por `q.get_equipped_item_name('main_hand')`.
- **Versión `1.0.2` / RP `1.0.3` (release `v1.22.3`, 2026-12-15):** agrega animación aditiva en primera persona (`entity/player.entity.json` + `animations/fcx_player_cooldown.animation.json`) sin `mining_fatigue`, reinicio estricto en golpes al aire (`playerSwingStart` con `EntitySwingSource.Attack`) e i-frames, cancelación anti-spam/anti-juggle con carga `< 0.25`, y separación visual en mira (`crosshair`) entre barra de recarga, `+`/crítico apuntando a entidad (`<= 3.5 b`), escudo roto e inactividad limpia.
- **RP `1.0.2` (release `v1.22.2`, 2026-12-15):** corrige visibilidad de indicadores bajo la mira y hotbar en Bedrock 1.26.70 separando `ui/fcx_combat_hud.json` en `ui/_ui_defs.json` con controles puente `#hud_title_text_string -> #text` (`global` + `always`, `resolve_sibling_scope: true`) y oculta `title_background` ante payloads `§f§c§` y cadenas vacías.
- **Versión `1.0.1` (release `v1.22.0`, 2026-12-15):** actualiza `HudBridge.js` y el filtro `((#text - '§f§c§') = #text)` en `java_combat_rp/ui/hud_screen.json` para multiplexar señales sin conflictos con `rgb_xp_bar_addon` y `rgb_xp_bar_rp`.
- **Versión `1.0.0` (release `v1.21.0`, 2026-12-15):** estreno de `java_combat_addon` (BP 32) y `java_combat_rp` (RP 4) con pruebas unitarias automatizadas (`tools/test-java-combat.js`) y validador de pack (`tools/validate-java-combat-pack.mjs`).
- **Limitaciones inherentes a Minecraft Bedrock:**
  - En Bedrock Edition el escudo se activa al agacharse (`isSneaking`) y el control del botón secundario depende del cliente; no es posible interceptar ni bloquear desde Script API un golpe recibido antes de que el jugador suelte el escudo si mantiene agacharse presionado.
  - Los encantamientos vanilla en Bedrock no incluyen `Sweeping Edge` nativo; el escalado de barrido soporta `sweeping`/`sweeping_edge` si existe o lore `Barrido I-III`.
  - Si un jugador entra sin `java_combat_rp` usando modo `crosshair` o `hotbar`, las señales invisibles (`§f§c§1...`) no mostrarán gráfico en pantalla y deberá cambiar a `ActionBar ASCII` en `/s:combate`.
