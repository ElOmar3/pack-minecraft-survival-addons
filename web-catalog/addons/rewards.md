---
slug: rewards
name: Rewards & Kits Addon
version: 1.0.1
category: RPG
status: estable
packs: [BP]
bpUuid: "c41a4504-27f2-4be4-970a-a441725b303d"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/rewards_addon"]
dependencies: ["currency"]
lastUpdated: 2026-12-15
---

# Rewards & Kits Addon

> Rewards & Kits v1.0.1: kit diario cada 24 h con racha de 30 días y bonos en días 7, 14, 21 y 30, kit inicial único de $1,500 con equipo, $250 por cada 30 min jugados, emisión diaria de $50,000 y SQLite V3.

## Qué añade

- **Recompensas de fidelidad y bienvenida:** `scripts/main.js` (1083 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias ni Resource Pack. Usa comandos custom, formularios `@minecraft/server-ui`, scoreboards y SQLite V3.
- **Kit diario con racha de 30 días:** un kit base reclamable cada 24 horas, con bonos especiales deterministas en los días 7, 14, 21 y 30 de una racha que se conserva si el siguiente cobro ocurre dentro de las 48 horas posteriores al anterior.
- **Kit inicial único:** entrega una sola vez `$1,500`, herramientas y equipo de hierro, comida, antorchas, troncos, escudo y manzanas doradas.
- **Recompensa pasiva por tiempo de juego:** `$250` automáticos por cada 30 minutos (1800 segundos) de conexión, con reintento cada 60 segundos si el pago falla por el techo diario de emisión o el límite de saldo.
- **Llave de crate:** el kit diario entrega una `Llave de Crate Imperial` física implementada como `minecraft:tripwire_hook` con nombre y lore de tres líneas, incluido un ID único compatible con `crates_addon`.
- **Fuente única de tiempo jugado:** escribe `playtime_state_v1` por jugador; `ranks_addon` lee ese dato para calcular horas de juego y ascensos.

## Mecánicas clave

### Kit diario y racha de 30 días

- **Cooldown de 24 horas:** se guarda `last_daily_claim` como timestamp en milisegundos. El menú muestra el tiempo restante con horas y minutos; al reclamar se vuelve a comprobar `Date.now() - lastDailyClaim >= 86,400,000` antes de reservar el nuevo timestamp. No hay hora fija del día ni reinicio por calendario UTC: el siguiente cobro está disponible 24 horas después del anterior.
- **Reserva contra replays:** el timestamp de `last_daily_claim` se escribe antes de entregar objetos y dinero; un lock en memoria por nombre en minúsculas (`rewardClaimLocks`) impide dos reclamos simultáneos del mismo jugador. Si ocurre una excepción después de reservar, no se revierte el timestamp ni el estado de la racha.
- **Cálculo de la racha:** `daily_streak` empieza en 0. Si el cobro se acepta y `currentDiff <= 48 h`, la racha pasa a `(streak % 30) + 1`; si pasaron más de 48 horas desde el cobro anterior, la racha se reinicia a 1. El día 30 vuelve a 1 en el siguiente ciclo. Como el mínimo entre cobros es de 24 horas, una ventana real de 24 a 48 horas conserva la racha.
- **Contenido base de cada cobro (todos los días):**

| Objeto | Cantidad |
|---|---:|
| `minecraft:golden_apple` | 2 |
| `minecraft:bread` | 16 |
| `minecraft:cooked_beef` | 8 |
| `minecraft:iron_pickaxe` | 1 |
| `minecraft:iron_axe` | 1 |
| `Llave de Crate Imperial` (`minecraft:tripwire_hook` con nombre y ID) | 1 |

- **Bonos por hito de racha:**

| Día de racha | Dinero extra | Objetos extra | Llaves Imperial del día (base + extra) | Anuncio global |
|---|---:|---|---:|---|
| 7 | `$5,000` | 2 Llaves de Crate Imperial extra | 3 | No |
| 14 | `$10,000` | 1 `minecraft:enchanted_golden_apple` | 1 | No |
| 21 | `$20,000` | 3 Llaves de Crate Imperial extra | 4 | No |
| 30 | `$50,000` | 1 `minecraft:netherite_ingot` y 5 Llaves de Crate Imperial extra | 6 | Sí, mensaje global en el chat |

- **Entrega y fallos:** los objetos se entregan con `giveItemSafely` y la llave con `giveCrateKey` (si el inventario está lleno, el sobrante cae al suelo como entidad de objeto). Los bonos de dinero usan `addPlayerMoney` y luego `addBalance`, que reserva emisión diaria; si el pago falla por techo de emisión o límite de saldo, el resultado no se comprueba ni se compensa: el jugador recibe el mensaje de racha, la racha avanza y el dinero del hito no se paga ni queda pendiente.
- **Llave Imperial:** `createCrateKey` crea un `ItemStack("minecraft:tripwire_hook", 1)` con nameTag `§e§lLlave de Crate Imperial`, lore `§7Úsala en el cofre del Spawn`, `§7para obtener recompensas legendarias.` y tercera línea `§8ID:<keyId>`; el ID es `k` + timestamp en base 36 + 10 caracteres aleatorios base 36. Es la misma estructura que valida `crates_addon`.

### Kit inicial único

- **Comando y acceso:** `/s:kitinicial` o el botón "Kit Inicial" del menú `/s:recompensas`; el botón indica si ya fue reclamado. Solo puede obtenerse una vez por jugador.
- **Reserva atómica:** `starter_kit_claimed` se marca `true` antes de pagar; si falla el pago de `$1,500` se revierte a `false` y el reclamo no se consume. Si el pago tiene éxito, la marca permanece `true` aunque falle total o parcialmente la entrega de objetos; en ese caso se registra `[ECONOMY_CRITICAL] starter_kit_partial_delivery` o `starter_kit_delivery_error` y se avisa al jugador que contacte a un administrador, sin reembolso automático.
- **Contenido:** `$1,500` acreditados con `addBalance(..., "starter_kit")` y las siguientes 10 pilas de objetos:

| Objeto | Cantidad |
|---|---:|
| `minecraft:iron_sword` | 1 |
| `minecraft:iron_pickaxe` | 1 |
| `minecraft:iron_axe` | 1 |
| `minecraft:iron_shovel` | 1 |
| `minecraft:shield` | 1 |
| `minecraft:bread` | 24 |
| `minecraft:cooked_beef` | 16 |
| `minecraft:torch` | 32 |
| `minecraft:oak_log` | 32 |
| `minecraft:golden_apple` | 2 |

- **Entrega de objetos (`giveItemSafely`):** crea `ItemStack` por lotes según `maxAmount` y los agrega con `container.addItem`; si sobra una parte, la suelta en la ubicación del jugador con `dimension.spawnItem`. Si ocurre una excepción, intenta un fallback con `/give @s <typeId> <restante>`. En el uso normal, un objeto que cae al suelo por inventario lleno se considera entregado y `giveItemSafely` devuelve `true`.

### Recompensa pasiva por tiempo de juego

- **Frecuencia y monto:** `PLAYTIME_REWARD_SECONDS = 1800` y `PLAYTIME_REWARD_AMOUNT = 250`; cada 30 minutos acumulados en `rewardSeconds` se intenta pagar `$250` con `addBalance(player, 250, "playtime_30m")`. Si el pago falla (por ejemplo, techo diario de emisión), se reintenta cada 60 segundos sin descontar los 30 minutos acumulados.
- **Contabilidad:** cada jugador tiene un estado en RAM (`playtimeCache` por `player.id`) con `rewardSeconds`, `totalSeconds`, `lastUpdateTick`, `dirty` y `rewardRunId`. El tiempo se calcula con la diferencia de `system.currentTick / 20`; un temporizador programado con `system.runTimeout` comprueba el saldo de tiempo y vuelve a programarse. El intervalo de 60 segundos (1200 ticks) recorre a todos los jugadores conectados, acumula y persiste el estado sucio.
- **Persistencia y salida:** cada minuto se guarda `playtime_state_v1` como JSON `{ rewardSeconds, totalSeconds, updatedAt }`, además de las claves legacy `playtime_seconds` y `playtime_total_seconds`. Al salir (`playerLeave`), se acumula el tiempo pendiente, se guarda una instantánea en el mapa mundial `rewards_pending_playtime` (máximo 500 entradas, se descartan las más antiguas por `updatedAt`) y se limpia la caché y el temporizador. Al entrar (`playerSpawn`), se intenta cargar el estado; si el puente SQLite no está listo, consulta cada 10 ticks hasta 240 ticks. `getCachedPlaytimeState` fusiona la entrada pendiente si su `totalSeconds` es mayor o igual al persistido.
- **Lectura y alcance:** `ranks_addon` lee `totalSeconds` de `playtime_state_v1` para calcular horas jugadas. `SERVICE_ACCOUNT_NAMES` es un conjunto vacío, por lo que todos los jugadores conectados son elegibles. No hay detección de AFK, movimiento, actividad de juego ni límite diario específico de tiempo: el tiempo corre mientras el jugador está conectado y el objeto de jugador sigue válido. El único límite al pago es el techo diario de emisión y el saldo operativo.

### Economía, emisión y reglas anti-abuso

- **Scoreboard `money`:** se crea si no existe. `getBalance` intenta leer por identidad de jugador y luego por nombre. `addBalance` valida entero seguro, rechaza saldo negativo o superior a `MAX_OPERATIONAL_BALANCE = 100,000,000`, reserva emisión, escribe el nuevo valor, confirma por relectura, registra `[ECONOMY_TX] COMMIT` o `REJECT` y emite `currency:wealth_ping` con el nombre del jugador.
- **Techo diario de emisión:** `ECONOMY_DAILY_EMISSION_LIMIT = 50,000` por jugador y día UTC (`Math.floor(Date.now() / 86400000)`), guardado en los scoreboards `emission_day` y `emission_earned`. Si `emission_day` no existe, intenta migrar el dato legacy `economy_emission_budget_v1` desde SQLite `rewards_addon` del jugador, validando que el día coincida y que el valor esté entre 0 y 50,000. Todas las recompensas monetarias del addon (kit inicial, hitos de racha y tiempo jugado) pasan por `reserveEmission`; si la escritura del saldo falla, se revierte la reserva.
- **Locks y validaciones:** `rewardClaimLocks` usa `player.name.toLowerCase()` para impedir reclamos concurrentes de kit diario o inicial. `isRewardEligiblePlayer` exige nombre y que no esté en `SERVICE_ACCOUNT_NAMES` (vacío actualmente). `safeOpenForm` reintenta `UserBusy` hasta 5 veces con 10 ticks de espera y captura errores de formulario.
- **Persistencia SQLite V3 (`rewards_addon`):** por jugador `last_daily_claim`, `daily_streak`, `starter_kit_claimed`, `playtime_state_v1`, `playtime_seconds`, `playtime_total_seconds` y la clave legacy de lectura `economy_emission_budget_v1`; en mundo `rewards_pending_playtime`. No usa `dynamicProperties` ni guarda objetos en SQLite.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. La llave de crate es un objeto vanilla `tripwire_hook` generado por código con nombre, lore e ID; no se fabrica con mesa de crafteo.

1. **Abrir recompensas:** ejecutar `/s:recompensas` o `/s:recompensa`. El menú muestra tiempo jugado acumulado, racha actual sobre 30 días y los botones "Kit Diario" (disponible o con cuenta atrás), "Kit Inicial" (una sola vez) y "Guía".
2. **Reclamar kit diario:** pulsar "Kit Diario" cuando esté disponible. Se valida el cooldown de 24 horas, se actualiza la racha, se entregan los objetos base y la llave Imperial, se aplica el bono si la racha es 7, 14, 21 o 30 y se muestra un mensaje con la racha resultante.
3. **Reclamar kit inicial:** pulsar "Kit Inicial" en el menú o ejecutar `/s:kitinicial`; se acredita `$1,500` y se entregan las 10 pilas de equipo y suministros una sola vez por jugador.
4. **Tiempo de juego:** no requiere botón ni comando; cada 30 minutos conectados se acredita automáticamente `$250` y se avisa por chat. Si no se puede pagar por emisión, el sistema reintenta cada minuto.
5. **Guía:** la pantalla de ayuda describe los tres sistemas y menciona `/s:misiones`, `/s:tienda` y un límite de minería/caza de `$5,000` por hora; esos sistemas no se implementan dentro de `rewards_addon`.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:recompensas`, `/s:recompensa` | `CommandPermissionLevel.Any`; solo jugadores (`sourceEntity`) | Abren el menú de recompensas con kit diario, kit inicial y guía |
| `/s:kitinicial` | `CommandPermissionLevel.Any`; solo jugadores | Ejecuta la entrega del kit inicial una sola vez por jugador |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Rehidratación y handshake del puente SQLite V3 |
| `playerSpawn` / `playerLeave` | Automáticos | Inicializan o guardan el estado de tiempo jugado y su entrada pendiente |
| Bucle de 60 segundos (1200 ticks) | Automático | Acumula y persiste el tiempo de juego de todos los jugadores conectados |

- No hay comandos de administración, no hay comandos de chat alternativos y no hay scriptevents propios de apertura. El único evento saliente verificado es `currency:wealth_ping` tras cambios confirmados de saldo.
- Los comandos se registran en `system.beforeEvents.startup` con `customCommandRegistry`.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.1` (UUID `c41a4504-27f2-4be4-970a-a441725b303d`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`. `ErrorReporter.js` deduplica errores en consola.
- **Dependencias del catálogo:** `currency`.
- **Interacciones verificadas:**
  - `currency_addon`: lectura/escritura del scoreboard `money` y de los scoreboards compartidos `emission_day` y `emission_earned`; emisión de `currency:wealth_ping`. No usa ahorros, tarjeta de débito, bóveda ni eventos `currency:sync_tx`.
  - `ranks_addon`: comparte la clave de jugador `playtime_state_v1`; `rewards_addon` la escribe cada minuto y `ranks_addon` solo la lee para calcular horas de juego.
  - `crates_addon`: la llave Imperial generada coincide con el `typeId`, nameTag, lore e ID que valida `crates_addon` (`minecraft:tripwire_hook`, prefijo de lore `§8ID:` y ID `^k[a-z0-9]{12,40}$`).
- **Persistencia:** SQLite V3 con el bloque estándar `sqlite:*`, rechazo de eventos originados por jugadores y solicitud de sincronización al arrancar. El estado de tiempo de juego en RAM se inicializa tras el spawn y se respalda en `rewards_pending_playtime` al salir.
- **Otros addons:** no consulta `protection_addon`, `anticheat_addon`, clanes, zonas, modo de juego ni el estado de combate; no verifica que el jugador esté dentro de una zona segura o protegida para reclamar.

## Notas de versión

- Versión actual del manifiesto: `1.0.1`, min_engine `1.26.0`; descripción del manifiesto: "Sistema de Kits Diarios y Recompensas por Tiempo de Juego". No existen archivos de changelog por addon.
- **Discrepancias y observaciones detectadas en código:**
  - **Hitos de racha distintos a las guías:** las guías del repositorio indican día 7 con `$5,000 + 1 Llave Común`, día 14 con `$15,000 + 2 Llaves Raras`, día 21 con `$30,000 + 3 Llaves Épicas` y día 30 con `$50,000 + 1 Lingote de Netherite + 5 Llaves Legendarias`. El código entrega: día 7 `$5,000 + 2 llaves extra` (3 Imperial en total ese día); día 14 `$10,000 + 1 manzana dorada encantada` (sin llaves extra); día 21 `$20,000 + 3 llaves extra` (4 Imperial en total); día 30 `$50,000 + 1 lingote de Netherite + 5 llaves extra` (6 Imperial en total). `rewards_addon` solo genera la Llave de Crate Imperial; no existen llaves común, rara, épica ni legendaria.
  - **Alias inexistentes en docs:** las guías mencionan `/s:rewards` y `/s:kitstarter`; el código solo registra `/s:recompensas`, `/s:recompensa` y `/s:kitinicial`.
  - **Reclamo manual, no automático por conexión:** las guías describen una recompensa de "inicio de sesión" que se reclama al entrar; el código exige abrir el menú y pulsar el botón cada 24 horas. La ventana de 48 horas se mide desde el último **cobro**, no desde la última conexión: si un jugador se conecta pero no reclama durante más de 48 horas, la racha se reinicia en el siguiente cobro.
  - **Bonos de dinero sin compensación:** si `addPlayerMoney` falla en los hitos 7, 14, 21 o 30 por el techo diario de emisión o por el límite de `$100,000,000`, el dinero extra no se paga, no queda pendiente y la racha avanza igualmente; el mensaje de bonificación se muestra de todos modos.
  - **Reserva antes de entregar:** `last_daily_claim` y `daily_streak` se persisten antes de entregar objetos y bonos. Una excepción posterior no revierte el timestamp ni la racha, por lo que el jugador queda en cooldown de 24 horas aunque la entrega haya fallado parcialmente.
  - **Inventario lleno y entrega parcial:** `giveItemSafely` suelta los sobrantes al suelo y los considera entregados; en el kit diario no se comprueba el resultado de cada `giveItemSafely` y en el kit inicial un fallo de objetos deja el dinero acreditado y el reclamo consumido. El aviso al jugador indica contactar a un administrador y se registra `[ECONOMY_CRITICAL]`.
  - **Guía con sistemas ajenos:** la guía menciona `/s:misiones`, `/s:tienda` y un límite de minería/caza de `$5,000/hora`; esos controles no existen en `rewards_addon`.
  - **Dependencia de `playerSpawn`:** el estado de tiempo jugado se carga en cada `playerSpawn`; si el puente SQLite tarda más de 240 ticks (unos 12 segundos) en estar listo, el estado puede arrancar desde cero o desde los valores legacy disponibles, y las escrituras locales posteriores compiten con la hidratación según el guard de versión del puente.
