---
slug: warps
name: Warps Addon
version: 1.0.0
category: Mundo
status: estable
packs: [BP]
bpUuid: "d11a4504-27f2-4be4-970a-a441725b303d"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/warps_addon"]
dependencies: []
lastUpdated: 2026-12-15
---

# Warps Addon

> Warps v1.0.0: menú /s:warps con 8 alias y guía, nombres de hasta 15 caracteres en cualquier dimensión, alta y baja solo para operadores con /s:setwarp y /s:delwarp, teletransporte con fundido y SQLite V3.

## Qué añade

- **Red de destinos públicos:** `scripts/main.js` (715 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias, partículas, sonidos ni Resource Pack. Usa `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`.
- **Menú gráfico de viaje:** un `ActionFormData` titulado "Puntos de Warp" con un botón de guía y un botón por cada warp guardado; al pulsar un destino ejecuta un fundido de cámara y teletransporta al jugador a las coordenadas, dimensión y rotación almacenadas.
- **Alta y baja de warps por operadores:** cuatro comandos alias para crear o sobrescribir un warp (`/s:setwarp` y variantes) y cuatro para eliminarlo (`/s:delwarp` y variantes), con validación del nombre a minúsculas, caracteres `[a-z0-9_-]` y máximo 15 caracteres.
- **Persistencia SQLite V3:** un único registro mundial `warps_db` dentro del namespace `warps_addon`, con las coordenadas redondeadas a un decimal, el ID de dimensión y la rotación entera; no usa `dynamicProperties`.
- **Sin economía ni protecciones integradas:** no cobra costo, no aplica cooldown ni warmup, no consulta `protection_addon`/`protecciones_db`, Spawn, claims, clanes ni ventanas de gracia de anticheat. Tampoco añade límite de cantidad de warps ni paginación del menú.

## Mecánicas clave

### Almacenamiento y formato del registro

- **Lectura (`loadWarps`):** obtiene `globalThis.__sqlite_get_prop_v2__("warps_addon", "world", "warps_db")`. Si no existe devuelve un objeto vacío; si ya es objeto lo devuelve tal cual; si es cadena intenta `JSON.parse` y ante error devuelve un objeto vacío.
- **Escritura (`saveWarps`):** llama a `globalThis.__sqlite_set_prop_v2__("warps_addon", "world", "warps_db", data)` sin opciones `immediate` ni `intentional`; el demonio SQLite considera `warps_db` una colección crítica y aplica sus guardias anti-wipe.
- **Forma de cada warp:** `{ x, y, z, dimension, rotation: { x, y } }`. Las coordenadas se redondean a un decimal (`Math.round(valor * 10) / 10`); la rotación se redondea a grados enteros desde `player.getRotation()`; `dimension` guarda `player.dimension.id`. No se almacenan propietario, fecha, icono, descripción ni nombre visible distinto de la clave.
- **Claves:** `handleSetWarp` normaliza el nombre con `warpName.toLowerCase().replace(/[^a-z0-9_-]/g, "")` y rechaza si queda vacío o supera 15 caracteres. `handleDelWarp` solo aplica `warpName.toLowerCase()` y busca esa clave exacta; un nombre con caracteres especiales o espacios no se limpia al borrar. Crear un warp con una clave existente la sobrescribe sin confirmación.
- **Handshake SQLite V3:** el bloque compartido se registra como addon local `warps_addon`, solicita sincronización al arrancar y en los ticks 20, 120 y 400, rechaza eventos `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync` y `sqlite:sync_complete` cuyo `sourceEntity` sea `minecraft:player`, y entra en modo degradado tras unos 10 segundos sin demonio. Sin puente, los warps viven solo en RAM y se pierden al reiniciar.

### Menú y teletransporte

- **Apertura:** los ocho comandos de apertura registran `CommandPermissionLevel.Any`, exigen `origin.sourceEntity` (solo jugadores) y llaman a `openWarpsMenu(sender)` dentro de `system.run`; el resultado del comando es siempre `Success` con el texto "Abriendo" seguido del alias usado.
- **Contenido del menú:** `loadWarps()` se ejecuta al abrir el formulario y se toma una instantánea de las claves en ese momento. El botón 0 abre la guía "Guía de Warps" (explica qué son, cómo viajar y los comandos de administración; su botón "Volver" reabre el menú). Los botones siguientes muestran `nombre.toUpperCase()` y la leyenda "Haz clic para viajar". No se muestran coordenadas, dimensión ni dueño, no hay buscador, no hay ordenación explícita y no hay paginación: todos los destinos se añaden como botones de un único `ActionFormData`.
- **Guía:** el texto de la guía menciona `/s:warps`, `/s:setwarp <nombre>` y `/s:delwarp <nombre>`, y describe el fundido a negro.
- **Viaje:** al seleccionar un warp, intenta ejecutar `player.runCommand("camera @s fade time 0.2 0.3 0.2")` y programa un `system.runTimeout` de 4 ticks (0.2 segundos). En el tick 4, si el jugador sigue siendo válido (`!player.isValid` como propiedad), resuelve la dimensión con `getDimensionSafe(warp.dimension)` y ejecuta `player.teleport({ x, y, z }, { dimension, rotation: warp.rotation })`. Si la llamada síncrona al comando de cámara lanza una excepción, el bloque `catch` teletransporta de inmediato sin fundido y avisa "Teletransportado a". Los errores del teletransporte diferido muestran "Error al teletransportar a la dimensión destino." o "Error de teletransporte." según el caso.
- **Resolución de dimensión (`getDimensionSafe`):** si no hay ID usa `overworld`; si recibe un objeto con `.id` lo usa; si recibe cadena prueba `world.getDimension(dimensionId)`, luego sin el prefijo `minecraft:`, luego con `minecraft:` añadido y, si todo falla, cae a `world.getDimension("overworld")`. No restringe dimensiones ni valida que el destino sea seguro.
- **Alcance del viaje:** no hay cooldown, costo, warmup, cancelación por movimiento o daño, comprobación de combate, de zona protegida ni de modo de juego; el teletransporte es directo hacia la ubicación guardada. No avisa a otros jugadores ni registra en anticheat.

### Formularios y permisos

- **`safeOpenForm` local:** envuelve `form.show(player)`, reintenta hasta 5 veces cada 10 ticks cuando la cancelación es `UserBusy`, ejecuta `onSelect` o `onCancel` dentro de `system.run` y registra errores con `console.warn`. Las cancelaciones normales del menú o de la guía no tienen callback `onCancel`.
- **`ADMIN_PERMISSION`:** se resuelve como `CommandPermissionLevel.GameDirectors` con respaldos `Admin`, `Host`, `Owner` y `Any`. Se usa en los comandos de creación y borrado.
- **`isPlayerOp`:** devuelve verdadero si `player.playerPermissionLevel === PlayerPermissionLevel.Operator`; si el jugador tiene alguno de los tags `op`, `OP`, `admin`, `Admin`, `staff`, `Staff`, `mod`, `Mod`, `owner`, `Owner`, `clan_admin_bypass`, `zone_admin_bypass` o `protection_bypass`; si la cadena `player.permission` o `player.commandPermissionLevel` contiene `operator`, `admin`, `host`, `owner` o `director`; o si `player.isOp()` devuelve `true` o la propiedad `player.isOp` es `true`. No consulta roles ni tokens de `fcx_limited_admin` ni exige `GameMode` concreto.
- **Doble control en comandos de administración:** el callback del comando comprueba `isPlayerOp(sender)` antes de programar `handleSetWarp`/`handleDelWarp`, y las funciones de manejo vuelven a comprobarlo y a validar que el nombre no esté vacío. Si el permiso de comando del motor ya bloqueó la ejecución, el mensaje "Solo para operadores." no llega a mostrarse.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Su uso es exclusivamente por comandos y menú:

1. **Viajar:** cualquier jugador escribe `/s:warps` (o cualquiera de los otros siete alias de apertura), pulsa un destino en la lista y espera el fundido de 0.2 segundos. El botón "¿Cómo funciona? / Guía" abre las instrucciones y permite volver al menú.
2. **Crear o actualizar un destino:** un operador se sitúa en el punto exacto y ejecuta `/s:setwarp <nombre>` (o `/s:fijardestino`, `/s:creardestino`, `/s:establecerpunto`). El nombre se pasa a minúsculas, se eliminan caracteres fuera de `[a-z0-9_-]` y debe quedar entre 1 y 15 caracteres. Si la clave ya existe, se sobrescribe con la nueva ubicación, dimensión y rotación.
3. **Eliminar un destino:** un operador ejecuta `/s:delwarp <nombre>` (o `/s:borrardestino`, `/s:eliminardestino`, `/s:eliminarpunto`). El nombre se compara en minúsculas contra la clave guardada; si no existe muestra "El warp no existe.".
4. **Listar:** no existe un comando de listado en texto; el listado es el propio menú gráfico, que se refresca cada vez que se abre. Los cambios de un operador no actualizan un menú ya abierto por otro jugador.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:destinos` (alias `/s:puntos`, `/s:teletransportes`, `/s:warps`, `/s:destino`, `/s:punto`, `/s:teletransportar`, `/s:warp`) | `CommandPermissionLevel.Any`; solo jugadores | Abre el menú de warps con botón de guía y destinos guardados |
| `/s:fijardestino <nombre>` (alias `/s:creardestino`, `/s:establecerpunto`, `/s:setwarp`) | `ADMIN_PERMISSION` (`GameDirectors`, respaldo `Admin`/`Host`/`Owner`/`Any`); solo jugadores; además `isPlayerOp` | Guarda o sobrescribe un warp en la posición, dimensión y rotación actuales |
| `/s:borrardestino <nombre>` (alias `/s:eliminardestino`, `/s:eliminarpunto`, `/s:delwarp`) | `ADMIN_PERMISSION` (`GameDirectors`, respaldo `Admin`/`Host`/`Owner`/`Any`); solo jugadores; además `isPlayerOp` | Elimina el warp indicado si existe |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea `minecraft:player` | Handshake del puente SQLite V3 compartido para `warps_db` |

- No hay comandos `/s:listarwarps`, `/s:infowarp`, `/s:editwarp` ni `scriptevent` de negocio. Toda la administración se realiza con los comandos anteriores o editando el menú, que solo permite guía y viaje.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.0` (UUID `d11a4504-27f2-4be4-970a-a441725b303d`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`; incluye `scripts/ErrorReporter.js`.
- **Dependencias del catálogo:** ninguna.
- **Interacciones verificadas:**
  - **`core_commands_addon`:** el hub delega en `s:destinos` para abrir esta lista de destinos, por lo que el alias `/s:destinos` es el punto de entrada esperado desde `/s:menu`.
  - **`protection_addon`, `home_spawn_addon`, `clans_addon`, `newbie_addon` y `anticheat_addon`:** sin integración. El teletransporte no comprueba `protecciones_db`, Spawn, claims, clanes, inmunidad PvP, modo de juego ni ventana `fcx_ac_move_grace_until`; puede llevarse a un jugador a una zona protegida o en combate sin restricciones.
  - **`fcx_limited_admin`:** sin integración; los permisos se resuelven con `ADMIN_PERMISSION`, `isPlayerOp` y tags del jugador, sin consultar roles ni tokens.
  - **`currency_addon`:** sin integración; no hay costo, pago, scoreboard ni evento `currency:wealth_ping`.
- **Persistencia:** clave mundial `warps_db` en SQLite V3; no usa `dynamicProperties` ni scoreboards. Si el addon arranca sin el demonio SQLite, opera en modo degradado con los warps solo en memoria.

## Notas de versión

- Versión actual del manifiesto: `1.0.0`, `min_engine_version` `1.26.0`; descripción del manifiesto: "Sistema de Teletransporte por Warps Visuales". No existen archivos de changelog por addon.
- **Discrepancias y observaciones detectadas en código:**
  - **No hay warps "visuales" ni entidades:** la descripción del manifiesto habla de warps visuales, pero el addon solo usa un menú `ActionFormData` y un fundido de cámara; no crea hologramas, marcadores, partículas, bloques ni entidades.
  - **Alias documentados incompletos:** `GUIA_JUGADORES.md` y `GUIA_DETALLADA_ADDONS.md` solo mencionan `/s:destinos`, `/s:warps`, `/s:fijardestino`, `/s:setwarp`, `/s:borrardestino` y `/s:delwarp`; el código registra además `/s:puntos`, `/s:teletransportes`, `/s:destino`, `/s:punto`, `/s:teletransportar`, `/s:warp`, `/s:creardestino`, `/s:establecerpunto`, `/s:eliminardestino` y `/s:eliminarpunto`.
  - **Referencia desactualizada de auditoría:** `docs/AUDITORIA_GENERAL.md` afirma que `isPlayerOp` acepta modo `"creative"` en `L321-L324`; el script actual no comprueba `GameMode` ni `creative`, y esas líneas corresponden a otra sección del archivo. Sí acepta tags amplios como `staff`, `mod`, `owner` y sufijos `_bypass`.
  - **Sin protección ni costos:** no existe cooldown, warmup, cobro, comprobación de combate, de claims, de Spawn ni de anticheat. Un jugador en combate o un operador puede crear un warp dentro de una zona protegida y cualquier jugador puede viajar allí; los documentos no advierten de esta ausencia de validaciones.
  - **Diferencia de normalización al crear y borrar:** crear limpia caracteres inválidos y limita a 15 caracteres; borrar solo pasa a minúsculas. Un intento de borrar con mayúsculas funciona, pero con espacios, acentos o símbolos no coincide con la clave creada.
  - **Menú sin paginación ni límite:** todos los warps se pintan como botones de un único `ActionFormData`; con muchos destinos el formulario puede superar los límites prácticos de la UI. No hay ordenación, búsqueda ni confirmación al sobrescribir un warp existente.
  - **Persistencia dependiente del puente:** `warps_db` es la única clave SQLite del addon; sin `bridge/` los warps se pierden al reiniciar o recargar y no hay respaldo en `dynamicProperties` ni scoreboards.
