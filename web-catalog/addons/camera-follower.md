---
slug: camera-follower
name: Camera Follower Addon
version: 1.0.0
category: Utilidades
status: estable
packs: [BP]
bpUuid: "a86f7881-8b9a-4c9f-8dfa-3f9cfb9f9e80"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/camera_follower_addon"]
dependencies: []
lastUpdated: 2026-12-15
---

# Camera Follower Addon

> Camera Follower v1.0.0: /s:camara y /s:spectate (Admin/OP) activan modo espectador con salto aleatorio cada 15 s y fundido; al desactivar restaura modo de juego y posición originales.

## Qué añade

- **Modo cámara con seguimiento aleatorio:** `scripts/main.js` (570 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias ni Resource Pack. Usa `@minecraft/server` `2.11.0` (sin `@minecraft/server-ui`).
- **Dos comandos de alternancia:** `/s:camara` y `/s:spectate` activan o desactivan el modo espectador para el jugador que los ejecuta; no reciben parámetros ni permiten elegir objetivo.
- **Cambio de modo y salto periódico:** al activarse guarda la posición, dimensión y modo de juego originales, cambia al jugador a `GameMode.Spectator` y lo teletransporta a un jugador online aleatorio con un fundido de cámara; repite el salto cada 15 segundos.
- **Salida segura al desactivar:** al ejecutar de nuevo el comando se limpia el temporizador, se restaura el modo de juego original y se teletransporta al jugador a la posición y dimensión guardadas.
- **Estado solo en memoria:** el mapa `activeSpectators` y los temporizadores viven en RAM; el addon incluye el handshake SQLite V3 compartido pero no guarda claves de negocio.

## Mecánicas clave

### Comandos, permisos y activación

- **Registro:** `registerCustomCommands` escucha `system.beforeEvents.startup` y registra `/s:camara` y `/s:spectate` con `CommandPermissionLevel.Admin`, descripción "Activa o desactiva la camara".
- **Validaciones del callback:** exige `origin.sourceEntity` (solo jugadores) y comprueba `isPlayerOp(sender)`: devuelve verdadero si `player.playerPermissionLevel === PlayerPermissionLevel.Operator`, si `isOp === true` o `isOp()` devuelve verdadero, o si el jugador tiene los tags `op` o `admin`. Si no cumple, devuelve error "Solo para administradores.".
- **Alternancia:** si `activeSpectators.has(sender.name)` es verdadero, programa `stopSpectating(sender)` en `system.run`; si no, programa `startSpectating(sender)`. El callback devuelve `CustomCommandStatus.Success` con "Alternando camara.".
- **Sin otros canales:** no hay `scriptevent` de apertura, comandos de chat, atajos por ítem ni formularios UI. El único listener de `scripteventReceive` propio es el handshake SQLite compartido.

### Inicio del modo cámara (`startSpectating`)

- **Estado guardado:** si el jugador ya está en `activeSpectators` (clave `player.name`), retorna sin hacer nada. Guarda `originalPosition` con las coordenadas actuales, `originalDimension` con la dimensión actual y `originalGameMode` obtenido con `player.getGameMode()`; si la lectura falla, usa `GameMode.Survival` como valor por defecto.
- **Cambio de modo:** inserta el estado en `activeSpectators` antes de llamar a `player.setGameMode(GameMode.Spectator)`. Si el cambio lanza un error, lo registra y envía "Error al cambiar a modo espectador.", pero continúa con el primer ciclo y programa el temporizador igualmente.
- **Primer objetivo:** llama de inmediato a `cycleSpectator(player)` y después registra `system.runInterval` cada `CYCLE_TIME_SECS * 20 = 300 ticks` (15 segundos). En cada intervalo busca al jugador por `player.name` con `world.getAllPlayers().find(...)`; si ya no está online, elimina su estado de `activeSpectators` y limpia el intervalo.

### Selección de objetivo y salto de cámara (`cycleSpectator`)

- **Objetivo aleatorio:** `getRandomTarget(spectatorName)` obtiene todos los jugadores online y filtra únicamente `p.name !== spectatorName`; si la lista queda vacía, devuelve `null` y el ciclo muestra "No hay otros jugadores online para seguir." sin detener el temporizador. Si hay candidatos, elige uno con `Math.floor(Math.random() * eligible.length)`.
- **Sin filtros de elegibilidad:** el objetivo puede ser otro espectador activo, un administrador, un jugador AFK, un jugador en otra dimensión o cualquier jugador conectado; no se comprueba modo de juego, distancia, protección, clan, estado de combate ni si el objetivo está en una zona permitida.
- **Fundido:** ejecuta como el jugador `spectator.runCommand("camera @s fade time 0.3 0.4 0.3")`; los errores del comando se capturan y se reportan, pero no abortan el salto.
- **Teletransporte:** 6 ticks (0.3 segundos) después, si tanto el espectador como el objetivo siguen válidos, ejecuta `spectator.teleport(target.location, { dimension: target.dimension, rotation: target.rotation || target.getRotation?.() })` y envía el mensaje "Siguiendo a:" seguido del nombre del objetivo. El espectador no queda vinculado al objetivo: si el objetivo se mueve, el espectador permanece en el punto del último salto hasta el siguiente ciclo de 15 segundos.
- **Fallos del objetivo:** si el objetivo deja de ser válido durante los 6 ticks del fundido, el callback retorna sin avisar ni reintentar; el siguiente intento ocurre en el ciclo de 15 segundos.

### Salida del modo cámara (`stopSpectating`)

- **Limpieza:** obtiene el estado por `player.name`; si no existe, retorna. Si hay `timerId`, llama a `system.clearRun`; elimina la entrada de `activeSpectators` antes de comprobar si el jugador sigue válido. Si el jugador ya no es válido, no restaura nada.
- **Restauración:** vuelve a `player.setGameMode(state.originalGameMode ?? GameMode.Survival)` y después ejecuta `player.teleport(state.originalPosition, { dimension: state.originalDimension })`. Si el teletransporte falla, registra el error y avisa "Modo cámara desactivado." sin restaurar la posición. No guarda ni restaura la rotación original, la salud, los efectos ni el inventario; el fundido de cámara solo modifica la vista temporalmente.
- **Desconexión (`playerLeave`):** si el jugador que sale tenía estado y temporizador, limpia el intervalo y elimina la entrada de `activeSpectators`. No restaura el modo de juego ni la posición (el jugador ya no está online) y no deja estado persistido para corregirlo al reconectar; si el modo espectador se guardó en el mundo, el jugador puede volver a conectarse en ese modo y en la última ubicación de cámara, sin que `/s:camara` recuerde su estado anterior.

### Persistencia y estado

- **Memoria:** `activeSpectators` es un `Map` en RAM indexado por nombre de jugador con `{ originalPosition, originalDimension, originalGameMode, timerId }`; los temporizadores son IDs de `system.runInterval` y se pierden en `/reload` o reinicio.
- **SQLite:** el archivo incluye el bloque estándar de handshake SQLite V3 y el listener `sqlite:*`, pero no lee ni escribe claves de negocio (`stores` vacío). No usa `dynamicProperties`, scoreboards ni archivos propios.
- **Eventos:** `playerLeave` limpia el estado en memoria; no hay `playerSpawn`, `entityHurt` ni otros listeners de juego.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Su uso es únicamente por comandos:

1. **Activar cámara:** un jugador con permiso administrativo y `isPlayerOp` ejecuta `/s:camara` o `/s:spectate`. El addon guarda su posición, dimensión y modo de juego, lo pasa a espectador y lo teletransporta al primer jugador aleatorio con fundido.
2. **Observar:** cada 15 segundos se elige otro jugador online al azar y se repite el fundido y el teletransporte. Si no hay otros jugadores, se avisa y se conserva el modo espectador hasta que haya alguien.
3. **Salir:** ejecutar de nuevo `/s:camara` o `/s:spectate`. Se detiene la rotación, se restaura el modo de juego original y se vuelve a la posición y dimensión guardadas.
4. **Cierre por desconexión:** si el jugador sale mientras la cámara está activa, el addon solo limpia el temporizador y el estado en memoria; no restaura automáticamente el modo ni la ubicación al reconectar.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:camara` | `CommandPermissionLevel.Admin` y comprobación `isPlayerOp` (`Operator`, `isOp()` o tags `op`/`admin`); solo jugadores | Activa o desactiva el modo cámara en modo espectador para el emisor |
| `/s:spectate` | `CommandPermissionLevel.Admin` y comprobación `isPlayerOp`; solo jugadores | Alias exacto de `/s:camara` |
| `world.afterEvents.playerLeave` | Automático | Limpia el temporizador y el estado en memoria del jugador que sale |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Handshake del puente SQLite V3 compartido |

- No existe `/s:camera` ni un comando para elegir objetivo, pausar la rotación, cambiar el intervalo o expulsar a otro espectador. No hay `scriptevent` propio de entrada o salida.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.0` (UUID `a86f7881-8b9a-4c9f-8dfa-3f9cfb9f9e80`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0`; el manifiesto solo declara ese módulo. Importa `CommandPermissionLevel`, `CustomCommandStatus`, `GameMode`, `PlayerPermissionLevel`, `world` y `system`. Incluye `scripts/ErrorReporter.js`.
- **Dependencias del catálogo:** ninguna.
- **Interacciones verificadas:**
  - No importa ni llama a `fcx_limited_admin`, `anticheat_addon`, `protection_addon`, `core_commands_addon` ni a otros addons. El permiso `isPlayerOp` es local y acepta tags `op`/`admin`, por lo que no consulta el sistema de roles ni tokens de FCX.
  - No escribe `fcx_ac_move_grace_until`, no agrega el tag `event_mode` y no solicita exención de movement/combate a `anticheat_addon`; los teletransportes repetidos cada 15 segundos no llevan ventana de gracia declarada.
  - No comprueba `protecciones_db`, Spawn, claims, clanes ni estado de combate; el teletransporte puede cruzar dimensiones siguiendo al objetivo.
  - No usa `@minecraft/server-ui` ni `safeOpenForm`; no hay interfaz gráfica.
- **Persistencia:** el handshake SQLite V3 se registra y se solicita sincronización, pero no existen claves de negocio. Todo el estado del modo cámara es volátil y se pierde al recargar o reiniciar.

## Notas de versión

- Versión actual del manifiesto: `1.0.0`, min_engine `1.26.0`; descripción del manifiesto: "Sigue a jugadores de forma automatica y aleatoria cada cierto tiempo". No existen archivos de changelog por addon.
- **Discrepancias y observaciones detectadas en código:**
  - **Alias `/s:camera` inexistente:** las guías del repositorio listan `/s:camera` como alias de `/s:camara`; el código solo registra `/s:camara` y `/s:spectate`.
  - **No es un seguimiento suave ni cinemático:** las guías describen "seguimiento suave de objetivos" y una "cámara cinemática"; el código solo cambia a modo espectador, ejecuta un comando de fundido y teletransporta al espectador a la ubicación del objetivo elegido al azar cada 15 segundos. No hay entidad de cámara, interpolación continua, seguimiento del movimiento del objetivo ni selección nominal de objetivo.
  - **Permisos no documentados con claridad:** el comando exige `CommandPermissionLevel.Admin` y además `isPlayerOp`; no es una herramienta para cualquier jugador ni para creadores sin permisos administrativos.
  - **Pérdida de estado al desconectarse o recargar:** `activeSpectators` y los temporizadores viven solo en RAM. `playerLeave` limpia el temporizador y el estado sin restaurar el modo de juego ni la posición, y no existe listener de `playerSpawn` para corregirlo; si el mundo conserva el modo espectador, el jugador puede quedar atrapado en espectador en la ubicación de la cámara. Un `/reload` durante la sesión produce el mismo efecto.
  - **Fallo al cambiar de modo:** si `setGameMode(GameMode.Spectator)` falla, el estado ya fue guardado en `activeSpectators` y el ciclo de teletransporte se inicia igualmente, por lo que el jugador podría ser teletransportado sin estar en modo espectador.
  - **Rotación y estado no restaurados:** `stopSpectating` restaura modo de juego, posición y dimensión, pero no la rotación original (queda la del último objetivo), ni otros estados que pudieran haberse modificado durante la sesión. Si el jugador ya era espectador antes de activar el comando, `originalGameMode` se guarda como `Spectator` y al salir se le restaura `Spectator`.
  - **Objetivos sin filtros:** el sorteo incluye a cualquier otro jugador online, incluso otro espectador activo, jugadores AFK o en dimensiones distintas; no notifica al objetivo ni le ofrece opt-out. Si el objetivo se invalida durante los 6 ticks del fundido, el salto se pierde hasta el siguiente ciclo.
  - **Posible fallo de `camera fade`:** el fundido se ejecuta con `player.runCommand("camera @s fade time 0.3 0.4 0.3")`; si el jugador no tiene permiso de comando suficiente o la build no acepta esa sintaxis, el error se captura y el teletransporte ocurre igualmente sin fundido.
  - **SQLite sin uso:** el bloque de handshake SQLite V3 se incluye y sincroniza aunque el addon no tiene estado persistente que guardar.
