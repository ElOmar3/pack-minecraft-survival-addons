---
slug: ranks
name: Ranks & Titles Addon
version: 1.0.0
category: RPG
status: estable
packs: [BP]
bpUuid: "b31a4504-27f2-4be4-970a-a441725b303d"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/ranks_addon"]
dependencies: ["currency", "rewards"]
lastUpdated: 2026-12-15
---

# Ranks & Titles Addon

> Ranks & Titles v1.0.0: 5 rangos de supervivencia (Recluta a Leyenda) por horas y dinero, 6 títulos cosméticos, etiquetas especiales y Tebex, formato de chat con clanes/roles y persistencia SQLite V3.

## Qué añade

- **Progresión y cosméticos de identidad:** `scripts/main.js` (1356 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias ni Resource Pack. Toda la interacción usa comandos custom, formularios `@minecraft/server-ui` y el formateador de chat.
- **Escalafón de supervivencia:** 5 rangos progresivos (Recluta, Explorador, Veterano, Héroe y Leyenda) que se compran secuencialmente con saldo del scoreboard `money` y horas jugadas leídas de `rewards_addon`.
- **Títulos cosméticos:** 6 títulos comprables por única vez (Cazador gratuito por defecto, Aventurero, Guerrero, VIP, Millonario y Rey) que se equipan o desequipan desde un menú y solo tienen efecto visual en el chat.
- **Etiquetas especiales y rol visual:** 16 etiquetas asignables desde consola (`/s:etiqueta`) y 8 etiquetas cosméticas integradas con Tebex; también muestra prefijos de rol administrativo de `fcx_limited_admin` mediante tag o propiedad SQLite.
- **Formateo de chat:** intercepta el chat para anteponer rango de supervivencia, insignia, título, etiqueta especial, clan, rol y nombre, además de comprobar claves de silencio.
- **Integración Tebex:** canal de vinculación por código y entrega/revocación idempotente de etiquetas cosméticas mediante comandos exclusivos de consola y marcadores de consola.

## Mecánicas clave

### Escalafón de supervivencia (`/s:rankup`)

| Rango | Prefijo de chat | Costo | Horas jugadas requeridas |
|---|---|---:|---:|
| Recluta | `§7[Recluta]` | $0 | 0 |
| Explorador | `§a[Explorador]` | $5,000 | 2 |
| Veterano | `§b[Veterano]` | $25,000 | 10 |
| Héroe | `§d[Héroe]` | $75,000 | 24 |
| Leyenda | `§6§l[Leyenda]` | $200,000 | 50 |

- **Estado persistido:** el rango actual se guarda por jugador en `ranks_addon` con la clave `player_survival_rank` (por defecto `recluta`). El ascenso es estrictamente secuencial: el menú calcula el siguiente rango y exige `saldo >= costo` y `horasJugadas >= horasRequeridas`.
- **Horas jugadas:** `getPlayerPlaytimeHours` lee `rewards_addon` del jugador, clave `playtime_state_v1`, y calcula `floor(totalSeconds / 3600)`. Si no existe el dato, devuelve 0 horas.
- **Cobro y ascenso:** al pulsar el botón de ascenso se toma un lock en memoria por nombre en minúsculas (`rankPurchaseLocks`), se relee el saldo, se descuenta con `setBalance` (verificación por relectura) y se guarda el nuevo ID de rango. Después se anuncia el ascenso en el chat global y se reproducen `random.levelup` y `random.toast`.
- **Revalidación:** se vuelve a comprobar el saldo dentro del callback, pero no se vuelven a comprobar las horas jugadas. El costo se descuenta con el scoreboard `money`; no se usa tarjeta de débito, ahorros ni emisión.
- **Efecto real:** el rango solo aporta el prefijo coloreado en el chat y el anuncio global al ascender. No otorga ítems, dinero, multiplicadores, tags, ventajas de juego ni cambios de `nameTag`.

### Títulos cosméticos (`/s:titulos`)

| Título | Precio | Color en menú y chat |
|---|---:|---|
| Cazador | $0 | `§a` |
| Aventurero | $5,000 | `§b` |
| Guerrero | $15,000 | `§e` |
| VIP | $50,000 | `§d` |
| Millonario | $100,000 | `§6` |
| Rey | $250,000 | `§c` |

- **Desbloqueo por jugador:** `unlocked_titles` guarda una lista separada por comas de IDs desbloqueados; si no existe, `getUnlockedTitles` devuelve `["cazador"]`. El título equipado se guarda como nombre visible en `equipped_title`.
- **Compra y equipado:** al seleccionar un título bloqueado se toma el mismo lock de compra, se revalida que siga bloqueado y que haya saldo, se cobra con `setBalance` y se añade el ID a `unlocked_titles`. Si falla el guardado del título, se revierte el cobro con `setBalance`; si el saldo no se puede revertir se registra `[ECONOMY_CRITICAL] rank_purchase_rollback_failed`. Si el título ya estaba desbloqueado, el clic solo lo equipa sin cobrar.
- **Desequipar:** el último botón del menú guarda `equipped_title` vacío. El menú también incluye un botón de guía.
- **Efecto real:** solo añade el prefijo `[Título]` en el chat. No escribe `nameTag`, no añade tags y no concede beneficios económicos ni de juego. La guía del menú afirma que los títulos aparecen sobre la cabeza, pero el código no modifica el nametag.
- **Interacción VIP:** si la etiqueta especial es `VIP` y el título equipado es `VIP`, `getSpecialLabelPrefix` oculta la etiqueta especial para evitar el prefijo duplicado; el título se sigue mostrando.

### Etiquetas especiales, roles y Tebex

- **Etiquetas especiales (16):** `APOYADOR`, `VIP`, `DONADOR`, `DONADOR_PLUS`, `MVP`, `ELITE`, `LEYENDA`, `VETERANO`, `FUNDADOR`, `PIONERO`, `CAMPEON`, `CREADOR`, `STREAMER`, `YOUTUBER`, `BUILDER` y `COLECCIONISTA`. Se asignan solo desde consola con `/s:etiqueta`; el valor se normaliza (mayúsculas, sin acentos, `+` como `_PLUS`) y se admite `NINGUNA`, `NONE`, `QUITAR` o `REMOVE` para limpiarla. Cada operación escribe `[RANK_LABEL_AUDIT_V1]` en consola y verifica la escritura.
- **Etiquetas Tebex (8):** `label.apoyador` (APOYADOR), `label.vip` (VIP), `label.donador` (DONADOR), `label.donador_plus` (DONADOR_PLUS), `label.mvp` (MVP), `label.elite` (ELITE), `label.leyenda` (LEYENDA) y `label.coleccionista` (COLECCIONISTA). La prioridad descendente es `leyenda`, `elite`, `mvp`, `donador_plus`, `vip`, `donador`, `apoyador`, `coleccionista`.
- **Estado Tebex:** se guarda por jugador en `ranks:tebex_cosmetic_state_v1` como JSON `{ schemaVersion: 1, entitlements, receipts }`, con máximo 32 entitlements, 64 recibos y 4096 caracteres. Los recibos tienen formato `GRANT:<32 hex>` o `REVOKE:<32 hex>` y hacen idempotente la entrega. `reconcilePaidLabel` no sobrescribe etiquetas manuales que no pertenezcan al conjunto de etiquetas Tebex.
- **Vinculación:** `/s:tebex` exige que exista una sesión Tebex activa de 32 hex; aplica un cooldown de 30 segundos por `player.id`, crea una solicitud con TTL de 2 minutos y emite `[FCX_TEBEX_LINK_REQUEST_V1]` a consola. Los comandos internos de consola crean el principal (token y hash de 64 hex), muestran el código de vinculación de 16 caracteres y la URL HTTPS de la tienda, o entregan/revocan cosméticos.
- **Roles administrativos y tags de chat:** `getFcxAdminRolePrefix` reconoce los roles `OWNER`, `SECURITY_ADMIN`, `MODERATOR`, `SHERIFF`, `SUPPORT`, `ESTELAR` y `AUDITOR`, leyendo la propiedad/lease de `ranks_addon` o, si no hay lease vigente de 10 segundos, el tag `fcx_admin:badge_role:<ROL>`. El formateador también lee los tags `clan:<nombre>`, `clan_color:<color>`, `badge:<texto>`, `badge_color:<color>` y `rol:<texto>`.

### Formato de chat y claves de silencio

- **Prefijo compuesto:** el orden emitido es `rango de supervivencia` + `badge` + `título` + `etiqueta especial` + `clan` + `rol` + `§7nombre: §fmensaje`. Los tags `clan:` y `clan_color:` provienen de `clans_addon`; los títulos y etiquetas especiales se leen de `ranks_addon`.
- **Cancelación y reenvío:** el listener de `world.beforeEvents.chatSend` (con respaldo de lectura `afterEvents.chat` si no existe el primero, aunque solo formatea si `beforeChat` está disponible) ignora mensajes que empiezan por `/s:`, cancela el mensaje original y lo reenvía con `world.sendMessage`; también registra `[CHAT] <nombre> mensaje` en consola.
- **Silencio:** antes de formatear consulta en `ranks_addon` las claves de mundo `mute_<nombre>` (timestamp de expiración) y `mute_reason_<nombre>`; si `Date.now() < muteExpiry`, cancela el mensaje y avisa al jugador con el tiempo restante y el motivo. Estas claves no tienen comando de escritura en este addon.

### Persistencia y economía

- **SQLite V3 (`ranks_addon`):** por jugador `player_survival_rank`, `unlocked_titles`, `equipped_title`, `ranks:special_label_v1`, `ranks:tebex_player_token_v1`, `ranks:tebex_principal_hash_v1` y `ranks:tebex_cosmetic_state_v1`; en mundo se leen `fcx_admin:visual_role_v1`, `fcx_admin:visual_role_lease_v1`, `mute_<nombre>` y `mute_reason_<nombre>`. No usa `dynamicProperties`.
- **Lectura cruzada:** lee `rewards_addon` del jugador, `playtime_state_v1`, solo para calcular horas jugadas. No escribe en `rewards_addon`.
- **Scoreboard y eventos:** lee y escribe `money` con `setBalance`, que valida entero seguro `0..2147483647`, confirma por relectura, registra `[ECONOMY_TX]` y emite `currency:wealth_ping` con el nombre del jugador. No usa `reserveEmission`, `emission_day`, `emission_earned`, ahorros ni bóveda.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. El uso es por comandos, menús y chat:

1. **Ascender de rango:** ejecutar `/s:rankup`, `/s:rango` o `/s:ascender`; el menú muestra rango actual, siguiente rango, saldo y horas. Si se cumplen ambos requisitos, pulsar el botón de ascenso descuenta el costo y actualiza el rango.
2. **Comprar o equipar títulos:** ejecutar `/s:titulos` o `/s:titles`; seleccionar un título bloqueado lo compra y equipa automáticamente; seleccionar uno desbloqueado solo lo equipa; el botón final quita el título actual. No hay confirmación adicional.
3. **Solicitar vinculación Tebex:** un jugador con sesión Tebex activa ejecuta `/s:tebex`; recibirá en el chat un código de un solo uso y la URL de la tienda cuando el proceso de consola responda a la solicitud.
4. **Etiquetas especiales:** un operador de consola ejecuta `/s:etiqueta <jugador> <etiqueta>` para asignar o quitar una de las 16 etiquetas; el jugador debe estar conectado con nombre exacto.
5. **Chat:** los prefijos se aplican automáticamente al escribir en el chat global; no existe un comando de jugador para ocultar o cambiar el formato.
6. **Tebex interno:** los comandos de sesión, vinculación, aprovisionamiento y entitlements se ejecutan exclusivamente desde consola y no están pensados para uso manual de jugadores.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:rankup`, `/s:rango`, `/s:ascender` | `CommandPermissionLevel.Any`; solo jugadores | Abre el menú de ascenso de rango de supervivencia |
| `/s:titulos`, `/s:titles` | `CommandPermissionLevel.Any`; solo jugadores | Abre el menú de títulos cosméticos |
| `/s:tebex` | `CommandPermissionLevel.Any`; solo jugadores | Solicita un código privado de vinculación con la tienda Tebex si hay sesión activa |
| `/s:etiqueta <jugador> <etiqueta>` | `CommandPermissionLevel.Owner`; rechaza origen con entidad (solo consola BDS) | Asigna o quita una etiqueta especial a un jugador online por nombre exacto |
| `/s:tebex_session <session_id>` | `CommandPermissionLevel.Owner`; solo consola | Handshake interno con `session_id` de 32 hex y emite `[FCX_TEBEX_SESSION_READY_V1]` |
| `/s:tebex_provision <jugador> <entity_id> <request_id> <token> <principal_hash> <link_code> <store_url>` | `CommandPermissionLevel.Owner`; solo consola | Crea el principal Tebex y muestra el código de vinculación |
| `/s:tebex_link <jugador> <entity_id> <request_id> <principal_hash> <link_code> <store_url>` | `CommandPermissionLevel.Owner`; solo consola | Reutiliza un principal existente para mostrar el código de vinculación |
| `/s:tebex_entitlement <jugador> <entity_id> <principal_hash> <accion> <entitlement> <delivery_id>` | `CommandPermissionLevel.Owner`; solo consola | Aplica `GRANT` o `REVOKE` de una etiqueta Tebex y emite el resultado de entrega |
| Listener de `world.beforeEvents.chatSend` | Cualquier jugador con chat; depende de que la API de chat esté disponible | Formatea el chat global y comprueba las claves de silencio de `ranks_addon` |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Rehidratación y handshake del puente SQLite V3 |

- No hay comandos de chat `s:rankup` ni `scriptevent` propios de rangos/títulos. El único evento saliente verificado es `currency:wealth_ping` tras modificar `money`.
- El registro de comandos se realiza en `system.beforeEvents.startup` con `customCommandRegistry`; los comandos internos Tebex comprueban que `origin.sourceEntity` no exista.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.0` (UUID `b31a4504-27f2-4be4-970a-a441725b303d`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`. `safeOpenForm` reintenta `UserBusy` hasta 5 veces con 10 ticks de espera y captura errores de formulario.
- **Dependencias del catálogo:** `currency` y `rewards`.
- **Interacciones verificadas:**
  - `currency_addon`: lectura/escritura del scoreboard `money` y emisión de `currency:wealth_ping`; no usa ahorros, tarjeta de débito, bóveda ni techo de emisión.
  - `rewards_addon`: lectura de `playtime_state_v1` para calcular las horas de juego; no modifica el tiempo ni las recompensas.
  - `clans_addon` y `fcx_limited_admin`: lectura de tags de clan, insignia y rol para el chat. Los tags de clan los escribe `clans_addon`; el tag `fcx_admin:badge_role:` lo escribe `fcx_limited_admin`.
- **Persistencia:** SQLite V3 con el bloque estándar `sqlite:*`, rechazo de eventos originados por jugadores y solicitud de sincronización al arrancar. Los datos de solicitudes Tebex, cooldowns y sesión viven en memoria y se reinician al recargar.
- **UI y errores:** `ErrorReporter` local deduplica errores en consola; no hay telemetría externa.

## Notas de versión

- Versión actual del manifiesto: `1.0.0`, min_engine `1.26.0`; descripción del manifiesto: "Sistema de Títulos y Rangos Cosméticos". No existen archivos de changelog por addon.
- **Discrepancias y observaciones detectadas en código:**
  - **Nametags de títulos:** la guía de títulos afirma que los títulos aparecen sobre la cabeza y reflejan el rango, pero `ranks_addon` nunca asigna `player.nameTag` ni agrega tags. Los títulos y etiquetas especiales solo se anteponen en el chat formateado por este addon.
  - **Doble origen de nametags:** `clans_addon` es quien escribe `player.nameTag` periódicamente, pero lee `equipped_title` y `ranks:special_label_v1` desde el namespace SQLite `clans_addon`, no desde `ranks_addon`; por ello los títulos y etiquetas de `ranks_addon` tampoco aparecen en el nametag mediante ese bucle.
  - **Silencio no compartido:** `ranks_addon` busca `mute_<nombre>` y `mute_reason_<nombre>` en `ranks_addon/world`, mientras `home_spawn_addon` escribe esas claves en `home_spawn_addon/world`. Ningún addon escribe las claves que consulta `ranks_addon`, por lo que su comprobación de silencio no detecta los silenciamientos reales; además ambos addons compiten por `beforeEvents.chatSend` y `ranks_addon` reenvía el mensaje aunque otro listener lo cancele.
  - **Revalidación de horas:** el callback de ascenso vuelve a comprobar el saldo antes de cobrar, pero no vuelve a comprobar las horas jugadas si el jugador permanece con el menú abierto.
  - **Guía de títulos:** el tutorial menciona que se puede comprar un título con el saldo del scoreboard; el código no muestra confirmación ni desglose antes de cobrar, y el botón de compra ejecuta el cargo directamente.
  - **Persistencia de Tebex:** la sesión (`tebexSessionId`), las solicitudes pendientes y los cooldowns viven en memoria; un `/reload` o reinicio exige un nuevo handshake de sesión y descarta solicitudes en curso, aunque el estado cosmético y los tokens ya guardados en SQLite permanecen.
  - **Dependencia de chat:** el formateo y la aplicación de prefijos dependen de que `world.beforeEvents.chatSend` exista y sea suscribible; el código también referencia `beforeEvents.chatSend`, que no está entre las APIs recomendadas para 2.11.0. Si solo existiera el evento posterior, el addon no formatea el chat.
  - **Etiquetas manuales:** una etiqueta asignada por consola que no sea de las 8 etiquetas Tebex no se sobrescribe durante la reconciliación de `playerSpawn`; las etiquetas Tebex sí se recalculan según la prioridad y los entitlements vigentes.
