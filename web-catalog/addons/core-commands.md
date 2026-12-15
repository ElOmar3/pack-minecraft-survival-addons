---
slug: core-commands
name: Core Commands Addon
version: 1.0.1
category: Utilidades
status: estable
packs: [BP]
bpUuid: "1cb55f74-69ff-4b7f-9b2a-5c9fa0a45e61"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/core_commands_addon"]
dependencies: ["christmas-event"]
lastUpdated: 2026-12-15
---

# Core Commands Addon

> Core Commands v1.0.1: hub /s:menu con buscador de 63 comandos, /s:ping, /s:ayuda y /s:cmd, acceso a Navidad vía navidad:open_menu, panel OP con atajos a otros addons y reintento automático de formularios UI.

## Qué añade

- **Hub gráfico y comandos base:** `scripts/main.js` (1325 líneas); no incluye `ErrorReporter`, ítems, bloques, entidades propias ni Resource Pack. Usa `@minecraft/server` y `@minecraft/server-ui`.
- **Menú principal `/s:menu`:** interfaz `ActionFormData` con accesos a Movimiento y Viajes, Dinero y Economía, Comercio y Subastas, Terrenos y Protecciones, Clanes y Coliseo, Utilidades y Reglas, Buscador de Comandos, botón de Navidad (cuando `CHRISTMAS_EVENT_ENABLED` es verdadero) y Panel de Administración para operadores.
- **Ayuda por chat:** `/s:ayuda` y `/s:help` envían una guía extensa dividida en Viajes, Economía y Comercio, Protecciones, Clanes, Supervivencia/Utilidades y una sección final de Administración visible solo para operadores.
- **Comando de prueba y puente:** `/s:ping` responde únicamente `Pong`; `/s:cmd <texto>` despacha `ping`, `help`, `ayuda` y `navidad` con la misma lógica interna.
- **Buscador de comandos:** array `ALL_COMMANDS` con 63 entradas en 8 categorías (Viajes 8, Economía 13, Eventos 3, Comercio 5, Protecciones 9, Clanes 8, Utilidades 8 y Survival+ 9). Filtra por coincidencia de subcadena en nombre, descripción o categoría y permite ejecutar el comando o abrir un formulario local.
- **Acceso directo a Navidad:** botón del menú y comando interno `navidad` que abren el Hub Navideño mediante el contrato `scriptevent navidad:open_menu`.
- **Parche de formularios:** envuelve los métodos `.show()` de `ActionFormData`, `ModalFormData` y `MessageFormData` para reintentar automáticamente hasta 5 veces cuando Bedrock devuelve cancelación por `UserBusy`, con 5 ticks entre intentos.
- **Panel de administración:** botones que delegan en comandos de otros addons (`s:limpiar`, `s:removernpcs 15`, `s:iniciarhorda`, `s:iniciarfiebre`, `s:adminexpedicion`, `s:ban`, `s:blockaudit`, `s:blockhistory`) y formularios para sus parámetros.

## Mecánicas clave

### Menú principal y submenús

- **Apertura:** `/s:menu` se registra con `CommandPermissionLevel.Any`, exige `origin.sourceEntity` y ejecuta `openMainMenu(sender)` en `system.run`. No existe alias `/s:hub`.
- **Botones del menú principal:** Navidad (condicional), Movimiento y Viajes, Dinero y Economía, Comercio y Subastas, Terrenos y Protecciones, Clanes y Coliseo, Utilidades y Reglas, Buscar Comandos, Panel de Administración (solo si `isPlayerOp`), Cerrar. El arreglo `actions` se indexa en paralelo a los botones y el botón Cerrar queda fuera de `actions`, por lo que no ejecuta acción.
- **Movimiento y Viajes:** ejecuta `s:casa`, `s:guardarcasa`, `s:aparicion`, `s:rtp`, `s:destinos`, `s:tpaaceptar` y `s:tparechazar`; el botón de TPA abre un `ModalFormData` con los demás jugadores y ejecuta `s:tpa "<jugador>"`.
- **Dinero y Economía:** ejecuta `s:dinero`, `s:banco`, `s:potenciadores`, `s:tienda`, `s:recompensas`, `s:kitinicial`, `s:trabajos`, `s:misiones`, `s:titulos`, `s:rankup` y `s:casino`; el botón de pago abre un formulario y ejecuta `s:pay "<jugador>" <monto>`.
- **Comercio y Subastas:** ejecuta `s:subastas`, `s:aceptartrato` y `s:rechazartrato`; los formularios de venta e intercambio ejecutan `s:vender <precio>` y `s:trade "<jugador>"`.
- **Terrenos y Protecciones:** ejecuta `s:zonas`, `s:desproteger`, `s:pos1`, `s:pos2`; los formularios ejecutan `s:proteger "<nombre>"` y `s:zona trust|untrust "<jugador>"`.
- **Clanes y Coliseo:** ejecuta `s:clan help`, `s:c <mensaje>` mediante formulario, `s:coliseopvp "<jugador>"` mediante formulario, `s:dueloaceptar` y `s:duelorechazar`. Los duelos y el coliseo pertenecen a `protection_addon`; el menú solo actúa como lanzador.
- **Utilidades y Reglas:** ejecuta `s:tumba`, `s:camara`, `s:reglas`, `s:guias` y `s:tebex`.
- **Buscador:** `openSearchForm` usa un `ModalFormData` con un campo de texto; `showSearchResults` lista las coincidencias en un `ActionFormData` y, al seleccionar una entrada con `cmd`, llama a `runCommandSafe`; si la entrada tiene `form`, invoca esa función local.
- **Panel de Administración:** `openAdminMenu` vuelve a comprobar `isPlayerOp` y muestra botones para limpiar suelo, remover NPCs en radio 15, iniciar horda, iniciar fiebre, administrar expedición, moderar jugadores, auditar bloque e historial de bloques. El formulario de moderación se titula "TEMPBAN" y ejecuta `s:ban "<jugador>" "<duracion>" "<motivo>"`; el formulario de auditoría ejecuta `s:blockaudit <x> <y> <z>` y el de historial `s:blockhistory "<jugador>"`.

### Ejecución segura de comandos y permisos

- **`runCommandSafe`:** elimina saltos de línea, antepone `/` si falta e intenta `player.runCommand(cleanedCmd)`, luego `player.runCommand(sanitizedCmd)` y, como último recurso, ejecuta `execute as "<nombre>" run <comando>` desde la dimensión `overworld`. Los fallos solo se registran en consola; el menú no muestra un aviso de error al usuario cuando un comando delegado no existe o falla.
- **`isPlayerOp`:** considera operador a quien tenga `player.playerPermissionLevel === PlayerPermissionLevel.Operator`, los tags `op` o `admin`, o `isOp()`/`isOp === true`. No consulta roles de `fcx_limited_admin` ni tokens. Se usa para mostrar el botón de administración, la sección de administración de la ayuda y para proteger `openAdminMenu`.
- **Permisos efectivos:** las acciones del panel y de los menús se ejecutan como el jugador mediante `runCommand`, por lo que la autorización final la aplica el addon dueño de cada comando (por ejemplo `s:limpiar` de `lag_cleaner_addon` o `s:ban` de `fcx_limited_admin`).
- **Formularios:** `safeOpenForm` reintenta `UserBusy` hasta 5 veces con 10 ticks; además, `patchShow` parchea los prototipos de los tres formularios para reintentar `UserBusy` hasta 5 veces con 5 ticks. El parche se aplica a nivel de prototipo y puede afectar a cualquier formulario creado después con esas clases en el mismo entorno de scripts.

### Comandos internos, ayuda y Navidad

- **`handleCommand`:** normaliza el texto a minúsculas y recorta espacios. `ping` responde `§aPong`; `help` y `ayuda` llaman a `sendHelp`; `navidad` (solo si `CHRISTMAS_EVENT_ENABLED`) llama a `openChristmasMenu`; cualquier otro texto devuelve `CustomCommandStatus.Failure` con "Comando no reconocido.".
- **`sendHelp`:** envía decenas de mensajes de chat con bloques de comandos de todos los módulos; la sección 7 de Administración solo se envía si `isPlayerOp(sender)`. No usa formularios ni paginación.
- **Apertura de Navidad:** `openChristmasMenu` comprueba que el jugador sea válido y ejecuta `player.runCommand("scriptevent navidad:open_menu")`; si falla, usa `system.sendScriptEvent("navidad:open_menu", player.id || player.name)`. El addon navideño abre el hub usando `sourceEntity` o el mensaje con ID/nombre.
- **Registro de comandos:** `system.beforeEvents.startup` registra `/s:menu`, `/s:ping`, `/s:help`, `/s:ayuda` y `/s:cmd` con `customCommandRegistry`; todos son `CommandPermissionLevel.Any` y rechazan orígenes sin entidad de jugador.
- **`scriptevent`:** el listener de `cmd` solo acepta `sourceEntity` de tipo `minecraft:player`; si el mensaje es `menu` o `mainmenu` abre `openMainMenu`; en caso contrario ejecuta `handleCommand(sender, message)` (por lo que `ping`, `help`, `ayuda` y `navidad` también funcionan por este canal).

### Buscador de comandos (`ALL_COMMANDS`)

- **Catálogo:** 63 entradas con campos `name`, `desc`, `cat` y `cmd` o `form`. Categorías y conteos: Viajes 8, Economía 13, Eventos 3, Comercio 5, Protecciones 9, Clanes 8, Utilidades 8 y Survival+ 9.
- **Filtro:** convierte la consulta a minúsculas y compara `includes` contra `name`, `desc` y `cat`; no elimina acentos, no usa distancia de edición ni ordena por relevancia. La búsqueda vacía se ignora.
- **Ejecución:** las entradas con `cmd` pasan por `runCommandSafe`; las entradas con `form` abren un formulario local (TPA, pago, venta, intercambio, protección, trust/untrust, chat de clan, duelo o Navidad). La entrada `/s:clan crear <nombre>` tiene un formulario que ejecuta `s:clan ayuda` en vez de crear el clan.
- **Entradas mantenidas aunque su comando no exista:** el catálogo y la ayuda incluyen `/s:cajas` y `/s:crates`, pero `crates_addon` no registra ninguno de esos comandos.

### Persistencia y estado

- El addon incluye el bloque compartido SQLite V3 e invoca `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync` y `sqlite:sync_complete` para el handshake, pero no lee ni escribe claves de negocio propias ni usa `dynamicProperties`.
- Todo el estado del hub (acciones, formularios abiertos, búsquedas) es efímero y vive en memoria durante la ejecución del script.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Su uso es por comandos y menús:

1. **Abrir el hub:** ejecutar `/s:menu`; se muestra el menú principal con los servicios y el botón "Buscar Comandos".
2. **Navegar:** elegir una categoría y luego una acción. Cada acción ejecuta el comando del addon correspondiente como si el jugador lo hubiera escrito; por eso los requisitos de permiso, zonas, economía o estado de combate los aplica el addon destino.
3. **Buscar un comando:** pulsar "Buscar Comandos", escribir una palabra clave (por ejemplo `home`, `dinero` o `pvp`) y seleccionar un resultado para ejecutarlo o abrir su formulario.
4. **Consultar ayuda:** ejecutar `/s:ayuda` o `/s:help`; la ayuda se envía como mensajes de chat. `/s:ping` responde `Pong`.
5. **Usar el puente de comandos:** `/s:cmd ping`, `/s:cmd ayuda`, `/s:cmd help` o `/s:cmd navidad`; también se puede disparar `scriptevent cmd <mensaje>` desde un jugador.
6. **Abrir Navidad:** usar el botón "Navidad" del menú (si el flag está activo) o `/s:cmd navidad`; se ejecuta `scriptevent navidad:open_menu` para el jugador.
7. **Acciones de administración:** un jugador con `isPlayerOp` ve el botón de Administración y puede abrir sus formularios; la ejecución real depende de los comandos de los addons destino.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:menu` | `CommandPermissionLevel.Any`; solo jugadores | Abre el menú principal del hub |
| `/s:ping` | `CommandPermissionLevel.Any`; solo jugadores | Responde `Pong` sin medir latencia real |
| `/s:help`, `/s:ayuda` | `CommandPermissionLevel.Any`; solo jugadores | Envían la guía de comandos por chat; la sección de administración solo aparece a operadores |
| `/s:cmd <texto>` | `CommandPermissionLevel.Any`; solo jugadores | Despacha `ping`, `help`, `ayuda` o `navidad` mediante `handleCommand` |
| `scriptevent cmd` con mensaje `menu` o `mainmenu` | Solo si `sourceEntity` es `minecraft:player` | Abre el menú principal del hub |
| `scriptevent cmd` con mensaje `ping`, `help`, `ayuda`, `navidad` | Solo si `sourceEntity` es `minecraft:player` | Ejecuta `handleCommand` con ese mensaje |
| `scriptevent navidad:open_menu` (saliente) | Lo emite el addon para el jugador que abre Navidad | Contrato con `christmas_event_addon`; se envía con `player.runCommand` o `system.sendScriptEvent` |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Handshake del puente SQLite V3 compartido |

- `isPlayerOp` controla la visibilidad del panel de administración y de la sección de administración de la ayuda. No hay comandos administrativos propios registrados por este addon.
- El botón "Panel de Administración" solo se muestra a quien cumple `isPlayerOp`; las acciones internas se ejecutan con `runCommandSafe` y la autorización final recae en el addon que registra cada comando.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.1` (UUID `1cb55f74-69ff-4b7f-9b2a-5c9fa0a45e61`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`; importa `ActionFormData`, `ModalFormData` y `MessageFormData`. No incluye `ErrorReporter.js`.
- **Dependencias del catálogo:** `christmas-event`.
- **Interacciones verificadas:**
  - `christmas_event_addon`: `navidad:open_menu` abre el hub navideño; el botón de Navidad y el comando interno `navidad` están condicionados por `CHRISTMAS_EVENT_ENABLED = true`.
  - Resto de addons: el hub delega mediante `player.runCommand` en comandos de `home_spawn_addon`, `newbie_addon`, `currency_addon`, `shop_addon`, `auction_house_addon`, `trade_addon`, `protection_addon`, `clans_addon`, `rewards_addon`, `ranks_addon`, `jobs_addon`, `quests_addon`, `crates_addon`, `casino_addon`, `warps_addon`, `fcx_limited_admin`, `horde_event_addon`, `mining_fever_addon`, `block_audit_addon`, `lag_cleaner_addon` y `camera_follower_addon`. Si el comando destino no existe o el jugador no tiene permiso, `runCommandSafe` solo registra advertencias en consola.
  - `fcx_limited_admin`: su comando `/s:ban` es veto permanente con parámetros `jugador` y `motivo`; el formulario TEMPBAN del hub le pasa tres argumentos (`jugador`, `duracion`, `motivo`), por lo que no utiliza el comando temporal `/s:tempban` ni respeta la firma esperada de `/s:ban`.
  - `lag_cleaner_addon`: el botón "Limpiar Suelo" ejecuta `s:limpiar`, que solo limpia objetos en el suelo; no ejecuta el limitador de entidades.
- **Persistencia:** handshake SQLite V3 sin claves de negocio. El parche `patchShow` modifica prototipos de UI en memoria y no se persiste.
- **UI:** `safeOpenForm` reintenta `UserBusy` hasta 5 veces con 10 ticks y captura errores de formulario; el parche de prototipos añade reintentos de 5 ticks.

## Notas de versión

- Versión actual del manifiesto: `1.0.1`, min_engine `1.26.0`; descripción del manifiesto: "Comandos base del servidor para validar chat y scripting". No existen archivos de changelog por addon.
- **Discrepancias y observaciones detectadas en código:**
  - **Descripción del manifiesto obsoleta:** el manifiesto describe "comandos base para validar chat y scripting", pero el addon es un hub gráfico con buscador, ayuda categorizada, panel de administración y apertura de Navidad; no valida chat ni scripting.
  - **Alias y funciones atribuidas que no existen en este addon:** las guías mencionan `/s:hub` como alias de `/s:menu` y `/s:guias` como parte de `core_commands_addon`; el código no registra `/s:hub` ni `/s:guias` (esta última pertenece a `home_spawn_addon`). Tampoco hay comandos `s:ping` con medición de latencia: `/s:ping` solo devuelve `Pong`.
  - **Buscador no predictivo:** el filtro de `ALL_COMMANDS` es una coincidencia de subcadena en minúsculas sobre nombre, descripción y categoría, sin normalización de acentos ni ordenamiento por relevancia. El arreglo contiene 63 entradas fijas y varias están desactualizadas.
  - **Entradas y ayuda desactualizadas:** `/s:cajas` y `/s:crates` aparecen en la ayuda y en `ALL_COMMANDS`, pero `crates_addon` no registra esos comandos. La entrada `/s:clan crear <nombre>` del buscador abre `s:clan ayuda` en lugar de un formulario de creación. La ayuda dice que `/s:limpiar` limpia "ítems del suelo y entidades", mientras `lag_cleaner_addon` solo elimina ítems del suelo en la limpieza manual. `/s:clan mejorar` se describe como mejora de "capacidad" aunque el código de clanes no aplica límites de miembros, y `/s:duelo` se agrupa bajo Clanes aunque pertenece a `protection_addon`.
  - **Formulario TEMPBAN inconsistente:** el formulario se titula "MODERACIÓN: TEMPBAN" y llama a `s:ban "<objetivo>" "<duración>" "<razón>"`; en `fcx_limited_admin`, `/s:ban` es veto permanente con parámetros `jugador` y `motivo`, mientras el veto temporal es `/s:tempban`/`/s:vetartemporal` con `jugador`, `duracion` y `motivo`.
  - **`patchShow` global:** el parche reemplaza `.show()` en los prototipos de los tres formularios de `@minecraft/server-ui` sin aislar por addon; puede afectar a otros addons que compartan esas clases y suma reintentos a los de `safeOpenForm`. Solo reintenta el motivo `UserBusy`, no otros bloqueos de UI.
  - **`isPlayerOp` laxo:** el panel de administración se muestra a cualquier jugador con `PlayerPermissionLevel.Operator`, `isOp()` verdadero o los tags `op`/`admin`, sin consultar el sistema de roles de `fcx_limited_admin`. Las acciones sensibles dependen de los permisos de los comandos destino.
  - **`handleCommand` y `scriptevent`:** el `scriptevent cmd` ejecuta `handleCommand` pero no devuelve el error al emisor; `/s:cmd` devuelve el resultado de `handleCommand`. El comando `navidad` solo responde si `CHRISTMAS_EVENT_ENABLED` está activo.
  - **Sin persistencia propia:** el bloque SQLite V3 se incluye y sincroniza aunque el addon no guarda ninguna clave de negocio.
