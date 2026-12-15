---
slug: server-boosters
name: Server Boosters and Perks Addon
version: 1.0.1
category: Utilidades
status: estable
packs: [BP]
bpUuid: "7e85984b-78c3-460c-81b0-abcd543543a7"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/server_boosters_addon"]
dependencies: ["currency", "fcx-limited-admin", "quests"]
lastUpdated: 2026-12-15
---

# Server Boosters and Perks Addon

> Server Boosters v1.0.0: 7 potenciadores globales de 24 h ($25,000–$75,000), 5 mejoras personales, preferencias por jugador, Fiebre de Trabajo con tope de $10,000, bloqueo/forzado admin y SQLite V3.

## Qué añade

- **Potenciadores globales, mejoras personales y preferencias:** `scripts/main.js` (1462 líneas); no incluye `ErrorReporter.js`, ítems, bloques, entidades propias ni Resource Pack. Usa `@minecraft/server` `2.11.0`, `@minecraft/server-ui` `2.3.0` y SQLite V3.
- **7 potenciadores globales temporales:** Doble Experiencia, Fiebre de Trabajo, Regeneración Grupal, Velocidad Grupal, Prisa Minera Global, Resistencia Colectiva y Visión Nocturna Global. Cuestan entre `$25,000` y `$75,000`, duran 24 horas y los activa cualquier jugador que pague el precio en el menú.
- **5 mejoras personales permanentes:** ranuras de casa extra (hasta 5, `$25,000` cada una), terrenos de protección extra (hasta 3, `$40,000` cada uno), Velocidad I permanente (`$150,000`), Prisa Minera I permanente (`$200,000`) y Visión Nocturna permanente (`$60,000`).
- **Preferencias y control administrativo:** cada jugador puede desactivar para sí mismo los 7 potenciadores globales; un administrador con rol FCX `OWNER` o `SECURITY_ADMIN` puede forzar o bloquear cada potenciador global por jugador mediante el mensaje de chat `s:gestionboosters <nombre>`.
- **Fiebre de Trabajo acotada:** el potenciador de trabajos paga dinero fijo por romper menas y piedra/pizarra y por matar entidades, con un tope acumulado de `$10,000` por jugador y activación, persistido por `endTime`.
- **Puente de scoreboards con otros addons:** mantiene `extra_zones_shared` (0..3) para `protection_addon`, `extra_homes_shared` (0..5) y los índices `xhome_<slot>_x/y/z/d/s` para `home_spawn_addon`; también gestiona su propio menú de casas extra.
- **Respaldo y restauración:** guarda el estado de los 7 potenciadores globales en SQLite (`server_boosters_addon`) y en el scoreboard `global_boosters_v1` como respaldo, y restaura el estado al arrancar.

## Mecánicas clave

### Catálogo de potenciadores globales

Todos los potenciadores globales usan `GLOBAL_BOOSTER_DURATION_MS = MAX_GLOBAL_BOOSTER_DURATION_MS = 24 * 60 * 60 * 1000` (24 horas) y se aplican solo a jugadores que cumplan `receivesBooster(player, key)`. La duración se anuncia en minutos (1440 min).

| Clave | Nombre en menú | Precio | Efecto real aplicado en código |
|---|---|---:|---|
| `xp` | Doble Experiencia | $50,000 | No multiplica XP: al romper un bloque cuyo `typeId` contenga `"ore"` otorga `player.addExperience(5)`; al morir una entidad cuyo `damageSource.damagingEntity` sea directamente un jugador, otorga `player.addExperience(10)` |
| `jobs` | Fiebre de Trabajo (tope $10.000) | $75,000 | Al romper mena (`typeId` contiene `"ore"`): `+$5`; al romper un bloque cuyo `typeId` contenga `"stone"` o `"deepslate"`: `+$1`; al matar una entidad con jugador como `damagingEntity`: `+$10`. Acumulado máximo de `$10,000` por jugador y activación; paga directo al scoreboard `money` |
| `regen` | Regeneración Colectiva | $30,000 | Aplica `regeneration` con amplificador 0 y duración 100 ticks a cada jugador elegible, cada 40 ticks (2 segundos) |
| `speed` | Súper Velocidad Grupal | $40,000 | Aplica `speed` con amplificador 0 y duración 100 ticks cada 40 ticks |
| `haste` | Prisa Minera Global | $55,000 | Aplica `haste` con amplificador 0 y duración 100 ticks cada 40 ticks |
| `resistance` | Resistencia Colectiva | $60,000 | Aplica `resistance` con amplificador 0 y duración 100 ticks cada 40 ticks |
| `nightvision` | Visión Nocturna Global | $25,000 | Aplica `night_vision` con amplificador 0 y duración 300 ticks cada 40 ticks |

- **Compra y activación:** desde el menú "Potenciadores Globales", cualquier jugador con saldo suficiente puede comprar un potenciador inactivo. El flujo comprueba que `globalBoosters[key].active` sea falso; si ya está activo avisa y no permite extenderlo ni comprarlo de nuevo. Comprueba `getPlayerMoney(player) >= price`; descuenta con `addPlayerMoney(player, -price)`; si el descuento falla, no activa nada. Al tener éxito guarda `{ active: true, endTime: Date.now() + 24h, buyer: player.name }`, llama a `saveBooster(key)`, anuncia la activación por chat y título/subtítulo/actionbar/sonido a todos los jugadores y reabre el menú.
- **Sin confirmación ni permiso especial:** la compra se ejecuta con un clic en el botón del menú; no hay formulario de confirmación, no requiere ser operador y no hay límite de compras diarias ni cooldown aparte de que el potenciador esté inactivo. El gasto es un débito del scoreboard `money`.
- **Expiración:** el bucle principal cada 40 ticks (2 segundos) recorre las 7 claves; si `active` y `Date.now() >= endTime`, marca `active = false`, guarda el estado (con `buyer` vacío) y envía al mundo un mensaje indicando que el potenciador global correspondiente ha terminado.
- **Aplicación de efectos:** en el mismo bucle de 40 ticks, para cada jugador online y cada potenciador activo que `receivesBooster` acepte, aplica el efecto vanilla correspondiente con `player.addEffect(...)`; los errores se capturan con `try/catch` silencioso. Los efectos se renuevan cada 2 segundos y duran 5 segundos (100 ticks) o 15 segundos para visión nocturna (300 ticks).
- **Restauración al arrancar (`initBoosters`):** se ejecuta con `system.run(initBoosters)`. Para cada clave lee de SQLite mundo `booster_<key>_active`, `booster_<key>_endTime` y `booster_<key>_buyer`; si `active` y `endTime` futuro (con tope `now + 24h`), restaura `{ active: true, endTime, buyer }`; si no, intenta restaurar desde el scoreboard `global_boosters_v1` (participante `server`: `server_<key>_active`, `_high = floor(endTime / 1e9)` y `_low = endTime % 1e9`); si tampoco hay respaldo válido, deja el potenciador inactivo. Después llama a `saveBooster(key)` para reescribir SQLite y el respaldo; el `buyer` no se conserva en el respaldo del scoreboard y queda vacío si se restaura desde ahí.

### Fiebre de Trabajo (`jobs`)

- **Pagos por evento:** `world.afterEvents.playerBreakBlock` y `world.afterEvents.entityDie` comprueban si `globalBoosters.jobs.active` y si el jugador recibe el potenciador. En ruptura de bloque: si el `typeId` contiene `"ore"` paga `$5`; si no es mena pero contiene `"stone"` o `"deepslate"` paga `$1`; el resto no paga. En muerte de entidad: si `damageSource.damagingEntity` es directamente un jugador, paga `$10` al atacante. No hay filtro de tipo de bloque colocado, anti-farm, propietario de proyectil ni comprobación de que la entidad muerta sea hostil.
- **Tope por jugador y activación:** `JOB_BOOSTER_PLAYER_CAP = 10,000`. La clave SQLite de jugador es `jobs_booster_earnings_v1:<floor(endTime)>` en `server_boosters_addon`; `getJobBoosterEarnings` lee el acumulado y, si falla la lectura, devuelve el tope (`10,000`, fail-closed). `awardJobBoosterMoney` calcula `paid = min(solicitado, max(0, 10000 - acumulado))`. Si `paid` es 0, muestra el aviso de tope; si no, paga con `addPlayerMoney(player, paid)`, guarda el nuevo acumulado con verificación de relectura (`saveJobBoosterEarnings`) y, si el guardado falla, intenta revertir el pago con `addPlayerMoney(player, -paid)` y devuelve 0.
- **Avisos:** `showJobBoosterNotice` muestra en actionbar `+$<paid> Fiebre de Trabajo · $<acumulado>/$10,000`, limitado a un aviso cada `JOB_BOOSTER_NOTICE_INTERVAL_MS = 4,000` ms por nombre de jugador en minúsculas (`jobBoosterNoticeAt`, mapa en RAM).
- **Economía:** los pagos de Fiebre de Trabajo usan `addPlayerMoney`, que lee el scoreboard `money` (valor limitado a `0..100,000,000`), escribe el nuevo saldo, verifica por relectura y emite `currency:wealth_ping`. No llama a `reserveEmission`, no consulta `emission_day` ni `emission_earned`, no usa banca/ahorros y no registra `[ECONOMY_TX]`.
- **Sincronización en caliente (`boosters:activate_jobs`):** el listener `system.afterEvents.scriptEventReceive` atiende `boosters:activate_jobs` solo si el origen no es un jugador (`sourceEntity?.typeId === "minecraft:player"` se rechaza), y el bucle de 40 ticks relee de forma segura `booster_jobs_active`, `booster_jobs_endTime` y `booster_jobs_buyer` (`applyExternalJobsBooster("periodic")`). Si hay una activación externa vigente, actualiza `globalBoosters.jobs` y llama a `saveBooster("jobs")` sin anunciar de nuevo; así la meta comunitaria de `quests_addon` activa Fiebre de Trabajo en la sesión en curso sin recargar ni reiniciar.
- **Sin integración con `jobs_addon`:** `jobs_addon` no lee `booster_jobs_*` ni las claves de Fiebre de Trabajo; los encargos de trabajos no reciben ningún multiplicador ni bono por este potenciador.

### Preferencias de potenciadores globales y control administrativo

- **Claves de preferencia:** por jugador, `boosters:global_preference:<key>` (booleano; `ownPreference` considera activo salvo que el valor sea exactamente `false`) y `boosters:global_admin_mode:<key>` (cadena `SELF`, `DISABLED` o `ENABLED`; cualquier otro valor se interpreta como `SELF`).
- **`receivesBooster(player, key)`:** si el modo admin es `ENABLED`, devuelve verdadero; si es `DISABLED`, falso; si es `SELF`, devuelve `ownPreference`. Se usa tanto para los efectos de estado (regeneración, velocidad, prisa, resistencia, visión nocturna) como para los eventos de XP y Fiebre de Trabajo. No afecta a las mejoras personales permanentes (`perm_speed`, `perm_haste`, `perm_nightvision`), que se aplican siempre que estén compradas.
- **Menú de preferencias:** `openPlayerBoosterPreferences` muestra los 7 potenciadores con la etiqueta `preferenceLabel`: `Activo para mí`, `Desactivado para mí`, `Bloqueado por administración` o `Forzado por administración`. Al pulsar uno, si el modo admin no es `SELF` avisa que lo controla la administración; si es `SELF`, invierte el booleano de preferencia con `setBoosterProp(..., preferenceKey)` y reabre el menú. Los cambios no tienen cooldown.
- **Menú administrativo:** se abre únicamente mediante el mensaje de chat `s:gestionboosters <nombre>` (con espacio y sin barra inicial) desde un administrador autorizado. `isBoosterAdmin` lee `fcx_limited_admin` del jugador, clave `fcx_admin:visual_role_v1`, y solo acepta `OWNER` o `SECURITY_ADMIN`; no acepta `PlayerPermissionLevel.Operator`, tags ni otros roles. El objetivo debe estar conectado y coincidir exactamente por nombre en minúsculas. El menú muestra 7 botones y cada pulsación cicla el modo `SELF -> DISABLED -> ENABLED -> SELF`, guarda el valor con verificación de relectura, avisa al objetivo y al administrador y reabre el menú.

### Mejoras personales permanentes

| Mejora | Precio | Límite | Clave SQLite de jugador | Efecto real |
|---|---:|---:|---|---|
| Ranura de Casa Extra | $25,000 | Hasta 5 (`extra_homes`) | `extra_homes` (número); también scoreboard `extra_homes_shared` | Aumenta las casas extra disponibles; el menú "Casas Adicionales Compradas" permite guardar y teletransportar ubicaciones por jugador |
| Terreno Protegible Extra | $40,000 | Hasta 3 (`extra_zones`) | `extra_zones` y `extra_zones_v1` (número); registro mundial `extra_zones_registry_v1`; scoreboard `extra_zones_shared` | Aumenta en 1 el cupo de terrenos protegidos; el mensaje indica que permite proteger hasta `1 + extras` bases |
| Velocidad I Permanente | $150,000 | Una vez | `perm_speed` (booleano) | Aplica `speed` amplificador 0 durante 100 ticks cada 40 ticks, sin importar preferencias globales |
| Prisa Minera I Permanente | $200,000 | Una vez | `perm_haste` (booleano) | Aplica `haste` amplificador 0 durante 100 ticks cada 40 ticks |
| Visión Nocturna Permanente | $60,000 | Una vez | `perm_nightvision` (booleano) | Aplica `night_vision` amplificador 0 durante 300 ticks cada 40 ticks |

- **Compra general:** `openPersonalPerksMenu` lee el saldo con `getPlayerMoney` y las mejoras vivas con `getBoosterProp` y los scoreboards compartidos (`getSharedExtraHomes`, `getSharedExtraZones`, `getRegisteredExtraZones`). Cada botón ejecuta la compra sin confirmación adicional; tras el intento vuelve a abrir el menú.
- **Casa extra:** en el caso 0 comprueba `liveExtraHomes >= 5`, saldo `>= $25,000`, debita con `addPlayerMoney(player, -25000)`, guarda `extra_homes = liveExtraHomes + 1` con verificación de relectura y escribe `extra_homes_shared` con `setSharedExtraHomes`; si falla el guardado de la propiedad o el scoreboard, revierte la propiedad y reembolsa `$25,000` con `addPlayerMoney(+25000)`.
- **Terreno extra:** en el caso 1 comprueba `liveExtraZones >= 3`, saldo `>= $40,000`, debita `$40,000` y llama a `persistExtraZones(player, liveExtraZones + 1)`. La función toma una instantánea de `extra_zones`, `extra_zones_v1`, `extra_zones_registry_v1` y `extra_zones_shared`, normaliza el valor a `0..3`, escribe `extra_zones` y `extra_zones_v1` en SQLite del jugador, actualiza el registro mundial `extra_zones_registry_v1` con una copia del mapa, llama a `setSharedExtraZones` (scoreboard `extra_zones_shared` limitado a `0..3`) y verifica la propiedad del jugador y el registro. Si falla cualquier escritura o la verificación, revierte las escrituras previas (incluido el scoreboard si se modificó) antes de devolver falso; el menú solo entonces reembolsa `$40,000`.
- **Mejoras de efecto:** los casos 2, 3 y 4 comprueban que la mejora no esté ya comprada y el saldo correspondiente; debitan primero con `addPlayerMoney(player, -cost)` y, solo si el débito devuelve verdadero, guardan el booleano con `setBoosterProp(player, key, true)`. Si el débito falla se informa y no se reembolsa nada; si el débito tuvo éxito y falla el guardado, se llama una sola vez a `addPlayerMoney(player, cost)` y se avisa del reembolso.
- **Menú de casas extra:** `openExtraHomesMenu` lee `maxExtra = getBoosterProp(player, "extra_homes") ?? 0` (no usa el máximo con `extra_homes_shared` para listar) y crea botones para las casas 1..`maxExtra`; `openManageSingleExtraHome` lee `home_x_<i>`, `home_y_<i>`, `home_z_<i>` y `home_dim_<i>` del namespace `server_boosters_addon`, guarda la ubicación actual con `setBoosterProp` y sincroniza los scoreboards `xhome_<i>_x/y/z/d/s = 1` mediante `setSharedExtraHomeLocation`; el botón de teletransporte llama directamente a `player.teleport({x, y, z}, {dimension: world.getDimension(dim)})` sin warmup, cooldown, comprobación de combate ni de protección.
- **Sincronización periódica de mejoras:** el bucle de 40 ticks recalcula `ownedExtraZones` como el máximo entre `extra_zones` SQLite, `getRegisteredExtraZones` y `getSharedExtraZones`; si es mayor que el scoreboard compartido, llama a `setSharedExtraZones`. Hace lo mismo con `extra_homes` y `extra_homes_shared`; además, para cada slot `1..ownedExtraHomes` que tenga las cuatro claves `home_*` en SQLite de `server_boosters_addon`, reescribe los scoreboards `xhome_*` con `setSharedExtraHomeLocation`.
- **Recuperación legacy sin nombres fijos:** `LEGACY_EXTRA_ZONE_RECOVERIES` es un objeto vacío (`{}`); `reconcileLegacyExtraZoneRecovery` no concede terrenos por nombre y las compras se reconstruyen únicamente desde la persistencia del jugador, el registro mundial y el scoreboard compartido.

### Persistencia y respaldo

- **SQLite mundo (`server_boosters_addon`):** para cada clave de potenciador `booster_<key>_active`, `booster_<key>_endTime` y `booster_<key>_buyer`; además `extra_zones_registry_v1` (mapa JSON `nombre_minúsculas -> cantidad`).
- **SQLite jugador (`server_boosters_addon`):** `boosters:global_preference:<key>`, `boosters:global_admin_mode:<key>`, `extra_homes`, `extra_zones`, `extra_zones_v1`, `perm_speed`, `perm_haste`, `perm_nightvision`, `home_x_<1..5>`, `home_y_<1..5>`, `home_z_<1..5>`, `home_dim_<1..5>` y `jobs_booster_earnings_v1:<endTime>`.
- **SQLite de lectura (`fcx_limited_admin`):** `fcx_admin:visual_role_v1` del jugador para `isBoosterAdmin`.
- **Scoreboards:** `money` (saldo y pagos), `global_boosters_v1` (respaldo de estado con participante `server`), `extra_zones_shared` (0..3), `extra_homes_shared` (0..5) y `xhome_<slot>_x/y/z/d/s` (coordenadas, dimensión `0/1/2` y marcador `s`). No usa `dynamicProperties`.
- **Puente:** handshake SQLite V3 estándar con rechazo de eventos de jugador; `setBoosterProp`, `saveJobBoosterEarnings`, `persistExtraZones` y `setPlayerBoosterValue` verifican relectura; `saveBooster` no verifica relectura de SQLite.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Todo el uso es por comandos, chat, formularios y scriptevents:

1. **Abrir el menú:** ejecutar `/s:potenciadores`, `/s:mejoras` o `/s:boosters` (también se abre con mensajes de chat equivalentes, con prefijo `/s:` o con los `scriptevent` `s:boosters`, `s:potenciadores`, `s:mejoras` y `cmd:boosters`). El menú principal ofrece Potenciadores Globales, Mejoras Personales, Preferencias Globales, Casas Adicionales Compradas y Cerrar.
2. **Comprar un potenciador global:** entrar en "Potenciadores Globales (Servidor)", elegir uno de los 7 botones con precio y confirmar con el clic. Si está inactivo y hay saldo, se debita el precio, se activa por 24 horas, se anuncia a todo el servidor y se guarda en SQLite y scoreboard de respaldo.
3. **Comprar una mejora personal:** entrar en "Mejoras Personales (Permanentes)" y pulsar la mejora deseada; el precio se descuenta del scoreboard `money` y la mejora queda guardada en SQLite. Las mejoras de efecto se aplican automáticamente cada 2 segundos.
4. **Configurar preferencias:** entrar en "Mis preferencias globales" y pulsar cada potenciador para activarlo o desactivarlo para el propio jugador; si un administrador fijó el modo `DISABLED` o `ENABLED`, el jugador no puede cambiarlo y el menú lo indica.
5. **Gestionar casas extra:** comprar ranuras en Mejoras Personales y abrir "Casas Adicionales Compradas" para guardar la ubicación actual en una ranura o teletransportarse a ella; el teletransporte del menú es directo, sin warmup.
6. **Administrar preferencias de otro jugador:** un jugador con rol FCX `OWNER` o `SECURITY_ADMIN` escribe en el chat `s:gestionboosters <nombre_exacto>` (sin `/`). El menú cicla cada potenciador entre decisión del jugador, bloqueado y forzado.
7. **Fiebre de Trabajo:** si está activa, romper menas o bloques con `"stone"`/`"deepslate"` en su ID y matar entidades con ataque directo de jugador acredita dinero automáticamente hasta `$10,000` por jugador y activación.
8. **Respaldo:** si se reinicia el mundo, `initBoosters` restaura los potenciadores activos desde SQLite o, si faltan, desde el scoreboard `global_boosters_v1`.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:potenciadores`, `/s:mejoras`, `/s:boosters` | `CommandPermissionLevel.Any`; solo jugadores (`sourceEntity`) | Abren el menú principal de potenciadores, mejoras personales, preferencias y casas extra |
| Mensaje de chat `s:gestionboosters <nombre>` | Requiere `beforeEvents.chatSend` o `beforeEvents.chat`; comprueba `isBoosterAdmin` con rol FCX `OWNER` o `SECURITY_ADMIN` | Abre el menú administrativo para el jugador online con nombre exacto |
| Mensajes de chat `s:potenciadores`, `s:mejoras`, `s:boosters` o que empiecen por `/s:potenciadores`, `/s:mejoras`, `/s:boosters` | Requiere `beforeEvents.chatSend` o `beforeEvents.chat`; cualquier jugador | Cancelan el mensaje y abren el menú principal de potenciadores |
| `scriptevent s:boosters`, `s:potenciadores`, `s:mejoras`, `cmd:boosters` | `sourceEntity` debe existir y ser válido; el código no comprueba que sea de tipo jugador | Abren el menú principal para la entidad emisora |
| `scriptevent boosters:activate_jobs` | Solo servidor u otro addon (rechaza `sourceEntity?.typeId === "minecraft:player"`) | Sincroniza en caliente `booster_jobs_*` y actualiza `globalBoosters.jobs` sin reiniciar |
| `globalThis.openBoostersMenu(player)` / export `openBoostersMenu` | Interfaz de script | Permite a otros addons (por ejemplo `home_spawn_addon`) abrir el menú directamente |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Handshake y rehidratación del puente SQLite V3 |
| `world.afterEvents.playerBreakBlock` y `entityDie` | Automático | Aplican pagos y XP de Doble Experiencia y Fiebre de Trabajo cuando el potenciador está activo y el jugador lo recibe |

- No hay comando custom administrativo para `gestionboosters`; solo funciona por mensaje de chat sin barra y con un espacio después del nombre del subcomando. No hay comando para regalar, extender, cancelar o reiniciar potenciadores, ni para editar precios, duración o topes.
- Los comandos custom se registran en `system.beforeEvents.startup` con `customCommandRegistry`; los scriptevents de apertura (`s:boosters`, `s:potenciadores`, `s:mejoras`, `cmd:boosters`) solo comprueban `isValid`, mientras que `boosters:activate_jobs` rechaza explícitamente `sourceEntity?.typeId === "minecraft:player"` y solo acepta activaciones del servidor u otro addon.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.0` (UUID `7e85984b-78c3-460c-81b0-abcd543543a7`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`; importa `ActionFormData` y `ModalFormData`, usa `.show()` directo con `.catch` y no incluye `safeOpenForm` ni `ErrorReporter`.
- **Dependencias del catálogo:** `currency`, `fcx-limited-admin` y `quests`.
- **Interacciones verificadas:**
  - **`currency_addon`:** lee/escribe directamente el scoreboard `money` mediante `getPlayerMoney` y `addPlayerMoney`; limita el saldo a `0..100,000,000`, confirma relectura, emite `currency:wealth_ping` y no usa `reserveEmission`, `emission_day`, `emission_earned`, banco, ahorros ni tarjeta de débito. Los pagos de Fiebre de Trabajo son ingresos directos sin techo diario de emisión.
  - **`fcx_limited_admin`:** `isBoosterAdmin` lee `fcx_limited_admin` del jugador, clave `fcx_admin:visual_role_v1`, y solo acepta `OWNER` y `SECURITY_ADMIN`; no hay respaldo por `PlayerPermissionLevel.Operator` ni tags.
  - **`protection_addon`:** escribe el scoreboard `extra_zones_shared` (0..3) y el registro mundial `extra_zones_registry_v1`; `protection_addon` lee `extra_zones_shared` y su propio registro/namespace para calcular el cupo de terrenos. No hay llamada directa entre scripts.
  - **`home_spawn_addon`:** comparte `extra_homes_shared` y los scoreboards `xhome_<slot>_x/y/z/d/s`; home-spawn lee esos valores para `/s:casa 2..5`, llama a `openBoostersFromMenu` que usa `globalThis.openBoostersMenu` o `scriptevent cmd:boosters`, y `server_boosters_addon` mantiene su propio menú de casas extra con claves SQLite `home_x_<slot>` en su namespace. Ambos addons pueden escribir los mismos scoreboards `xhome_*` desde estados SQLite distintos; el bucle de boosters reescribe los índices cada 2 segundos si tiene claves propias.
  - **`quests_addon`:** la meta comunitaria de 30 misiones escribe en SQLite mundo `server_boosters_addon` las claves `booster_jobs_active = 1`, `booster_jobs_endTime = Date.now() + 30 min` y `booster_jobs_buyer = "Comunidad"`, y emite `scriptevent boosters:activate_jobs` con `{ endTime, buyer, durationMs }`. `server_boosters_addon` aplica la activación en caliente mediante ese listener y la relectura periódica de `booster_jobs_*` en el bucle de 40 ticks; el efecto real es Fiebre de Trabajo (pagos fijos y tope de `$10,000`), no un multiplicador del 50% de empleos ni una integración con `jobs_addon`.
  - **`jobs_addon`:** no hay integración; `jobs_addon` no lee ninguna clave de `server_boosters_addon` ni aplica bonos de este addon a los pagos de encargos.
- **Persistencia:** SQLite V3 con handshake `sqlite:*`; el estado global se respalda también en el scoreboard `global_boosters_v1`. `globalBoosters` vive en memoria, se inicializa al arrancar con `initBoosters` y se sincroniza en caliente con `booster_jobs_*` mediante `boosters:activate_jobs` y la relectura periódica.
- **Mundo y jugadores:** usa `addEffect`, `addExperience`, `teleport`, `world.getDimension`, scoreboards y `addPlayerMoney`; no crea entidades, bloques ni ítems.

## Notas de versión

- Versión actual del manifiesto: `1.0.1`, min_engine `1.26.0`; descripción del manifiesto: "Sistema de potenciadores globales y mejoras personales permanentes". No existen archivos de changelog por addon.
- **Hotfix v1.20.1 (2026-12-15):** corrige el reembolso de `perm_speed`, `perm_haste` y `perm_nightvision` para no acreditar dinero cuando el débito falla; añade rollback a `persistExtraZones`; elimina la recuperación hardcodeada de `adz866`; y sincroniza en caliente activaciones externas de `booster_jobs_*` mediante `boosters:activate_jobs` y relectura periódica.
- **Discrepancias y observaciones detectadas en código:**
  - **No son multiplicadores generales:** las guías y el README describen potenciadores que "multiplican recompensas" y un Booster Global de Trabajos `+50%`; el código no implementa multiplicadores. `Doble Experiencia` suma `+5` XP por bloque con `"ore"` y `+10` XP por muerte con jugador atacante directo, sin duplicar la XP base ni otras fuentes. `Fiebre de Trabajo` paga `+$5`/`+$1`/`+$10` fijos y no es leído por `jobs_addon`; no existe ningún `+50%` para empleos. Los otros cinco potenciadores aplican efectos vanilla de amplificador 0 repetidos cada 2 segundos. Los costos (`$25,000` a `$75,000`), la duración de 24 horas y los topes no aparecen en las guías.
  - **Fiebre de Trabajo fuera del techo de emisión:** los pagos de `jobs` usan `addPlayerMoney` directo sobre el scoreboard `money`; no pasan por `reserveEmission` ni por `emission_day`/`emission_earned`, por lo que pueden emitir hasta `$10,000` por jugador y activación sin contabilizar el techo diario de `$50,000`. Tampoco hay anti-farm de bloques colocados: cualquier bloque cuyo `typeId` contenga `"ore"` paga `$5`, y cualquiera que contenga `"stone"` o `"deepslate"` (incluidos adoquín, ladrillos de piedra o blackstone) paga `$1`.
  - **Desajuste de casas extra con home-spawn:** `server_boosters_addon` vende hasta 5 casas extra (índices 1..5) y su menú las lista y teletransporta directamente, pero `home_spawn_addon` solo permite `/s:casa 2..5` (4 extras) y lee los mismos scoreboards `xhome_*`; la casa extra índice 5 solo es accesible desde el menú de boosters. Además, home-spawn guarda sus casas extra en el namespace `home_spawn_addon` y boosters en `server_boosters_addon`; el bucle de boosters reescribe los scoreboards cada 2 segundos con sus claves si existen, pudiendo pisar ubicaciones guardadas desde home-spawn o reactivar el marcador de una casa borrada. El menú de boosters no tiene warmup, comprobación de combate ni de protección al teletransportar.
  - **Arranque con hidratación lenta:** `initBoosters` se ejecuta con `system.run` sin esperar `sqlite:sync_complete`; en arranques con sincronización lenta podría leer valores aún no rehidratados y guardar estado inactivo por defecto para los potenciadores distintos de `jobs`, que sí se sincroniza por relectura periódica.
  - **Respaldo incompleto y sin verificación:** `saveBooster` no verifica la relectura de SQLite; `getBoosterBackup` restaura `buyer` como cadena vacía y limita `endTime` a `now + 24h`. El respaldo del scoreboard `global_boosters_v1` solo guarda `active`, `high` y `low`, no el comprador.
  - **Control administrativo limitado:** el menú `s:gestionboosters` no es un comando custom, solo funciona si `beforeEvents.chatSend`/`chat` está disponible, exige el rol FCX `OWNER` o `SECURITY_ADMIN` sin alternativa para operadores BDS, y solo afecta a potenciadores globales, no a las mejoras permanentes. Los scriptevents de apertura aceptan cualquier `sourceEntity` válido sin comprobar que sea jugador; `boosters:activate_jobs` sí rechaza jugadores.
  - **Menús sin envoltorio seguro:** los formularios usan `.show()` directo con `.catch(() => {})` y no implementan reintentos propios de `UserBusy`; dependen de que el parche `patchShow` de `core_commands_addon` esté cargado para reintentar. Las compras no tienen confirmación adicional.
  - **SQLite/estado:** el scoreboard `extra_zones_shared` se limita a `0..3` y `extra_homes_shared` a `0..5`; aunque `protection_addon` puede aceptar allowances mayores desde sus propias claves legacy, el puente de `server_boosters_addon` solo propaga hasta 3 y 5. El mapa `jobBoosterNoticeAt` de avisos no se limpia al salir el jugador.
