---
slug: casino
name: Casino Addon
version: 1.0.0
category: Economía
status: estable
packs: [BP]
bpUuid: "841a4504-27f2-4be4-970a-a441725b303d"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/casino_addon"]
dependencies: ["currency"]
lastUpdated: 2026-12-15
---

# Casino Addon

> Casino v1.0.0: 4 juegos (Tragamonedas, Ruleta 0–14, Cara o Cruz y Blackjack 21), apuesta máxima 5% del saldo (tope $25,000), límite diario $100,000, emisión $50,000/día y pagos x2–x14 con SQLite V3.

## Qué añade

- **Casino completo con 4 juegos interactivos:** Tragamonedas (Slots), Ruleta Imperial, Cara o Cruz (Coin Flip) y Blackjack 21, implementados en `scripts/main.js` (1472 líneas) más `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias ni Resource Pack.
- **Menú visual y guía:** `/s:casino`, `/s:apostar` o `/s:slots` abren el menú principal con acceso a los cuatro juegos y una guía de reglas.
- **Límites económicos estrictos:** apuesta máxima por ronda = `min($25,000, 5% del saldo actual)`, límite diario de apuestas de `$100,000` por jugador (día UTC), tope operativo de saldo de `$100,000,000`, techo diario de emisión de `$50,000` por jugador y una sola partida activa por jugador.
- **Pagos y probabilidades:** multiplicadores de `x2` a `x14` según juego (con `x2.5` en Blackjack natural y multiplicadores intermedios en Slots); toda la aleatoriedad usa `Math.random()` en el servidor.
- **Persistencia SQLite V3:** cupo diario de apuestas por jugador (`casino_wager_limit_v1`), premios pendientes (`casino_pending_payouts_v1`) y migración del presupuesto de emisión legacy; el saldo se lee y escribe en el scoreboard `money` y el techo de emisión en `emission_day`/`emission_earned`.

## Mecánicas clave

### Límites globales, sesiones y validaciones de saldo

- **Apuesta máxima (`getMaximumBet(balance)`):** `max(0, min(25000, floor(max(0, balance) × 0.05)))`; `MAX_CASINO_BET = 25,000`, `MAX_CASINO_BALANCE_PERCENT = 0.05`. Cada juego muestra presets distintos y valida la apuesta con `reserveCasinoWager`.
- **Límite diario de apuestas (`DAILY_CASINO_WAGER_LIMIT = 100,000`):** por jugador y día UTC (`Math.floor(Date.now() / 86400000)`), guardado en SQLite por jugador `casino_wager_limit_v1` como JSON `{ day, wagered }`. Si el día cambia, el cupo se considera 0; si la lectura SQLite falla, el estado devuelve `wagered = 100000` y bloquea las apuestas (fail-closed).
- **Reserva de apuesta (`reserveCasinoWager(player, bet, maximumPayoutMultiplier)`):**
  1. Exige `bet <= saldo` y `bet <= getMaximumBet(saldo)`.
  2. Comprueba que `saldo - bet + bet × maximumPayoutMultiplier` sea entero seguro y no supere `MAX_OPERATIONAL_BALANCE = 100,000,000`.
  3. Comprueba `bet <= 100,000 - wagered` del día UTC.
  4. Debita la apuesta del scoreboard `money` con `addBalance(-bet)` y verifica la escritura por relectura.
  5. Suma `bet` a `wagered` y persiste el estado SQLite con verificación de relectura; si la persistencia falla, reembolsa la apuesta (`addBalance(bet, { allowOverOperationalLimit: true })`) y rechaza la ronda.
- **Una partida por jugador (`activeCasinoSessions`):** conjunto en memoria con `player.id`; `startCasinoSession` rechaza iniciar otra ronda mientras la anterior siga activa; se libera al terminar la ronda, al cancelar la UI de Blackjack o al salir el jugador (`playerLeave`). No existe un cooldown temporal fijo entre rondas: la concurrencia se controla por sesión activa y los límites diarios/emisión.
- **Saldos (`getBalance` / `addBalance`):** leen el objetivo `money` (sin crear tarjeta de débito ni tocar ahorros); las altas verifican relectura y, si tienen éxito, emiten `currency:wealth_ping` para el ranking de `currency_addon`; las altas normales están limitadas a `100,000,000` y las devoluciones de apuesta usan `allowOverOperationalLimit: true` para no fallar por el tope.
- **Techo diario de emisión (`ECONOMY_DAILY_EMISSION_LIMIT = 50,000`):** se guarda por jugador en los scoreboards `emission_day` y `emission_earned`; si `emission_day` no existe todavía, intenta migrar `economy_emission_budget_v1` de SQLite validando día UTC y rango `0..50000`. Solo cuenta la **ganancia neta** (`payout - bet` cuando es positiva): `settleCasinoPayout` reserva esa emisión antes de acreditar; si no hay presupuesto, reembolsa la apuesta y no paga premio. Si la acreditación falla, hace rollback de la emisión y reembolsa la apuesta. Los logs usan `[ECONOMY_TX] REJECT ... cause=emission_budget` y `[ECONOMY_TX] COMMIT ... emission_today=...`.
- **Premios pendientes (`casino_pending_payouts_v1`):** mapa mundial JSON por `playerId` con `{ bet, payout, game, result, ts }`. Se usa cuando un Cara o Cruz termina mientras el jugador ya no está disponible y había premio. Al `playerSpawn`, tras esperar a que SQLite esté listo (poll cada 10 ticks durante un máximo de 240 ticks, aproximadamente 12 segundos), se elimina la entrada y se llama a `settleCasinoPayout`; si el jugador sigue válido y el crédito es positivo, se le avisa.

### Tragamonedas (Slots)

- **Apuestas:** presets `$100`, `$500`, `$1,000` y `$5,000`, más "Apuesta Personalizada" con entero positivo (`parseStrictPositiveInteger`, cualquier número de dígitos; la validación de máximo se hace en `reserveCasinoWager`). La reserva usa multiplicador máximo `10`.
- **Símbolos y pesos (`SLOT_SYMBOLS`, peso total 100):** Cereza 35, Limón 30, Corona 15, Diamante 10, Calavera 10. Cada rodillo se sortea de forma independiente con `getRandomSymbol`.
- **Premios (`revealSlotsResult`, `payout = floor(bet × multiplicador)`):**

| Combinación de 3 rodillos | Multiplicador | Probabilidad teórica |
|---|---:|---:|
| 3 Diamantes | x10 | 0.1% |
| 3 Coronas | x5 | 3.375% |
| 3 Cerezas o 3 Limones | x3 | 4.2875% (cerezas) / 2.7% (limones) |
| 2 iguales que no sean calaveras | x1.35 | según símbolo |
| 2 calaveras | x0.5 | — |
| 3 calaveras | x0 | 0.1% |
| Sin coincidencias | x0 | — |

- **Animación y cierre:** reproduce 8 tonos `note.pling` con retrasos crecientes (`2 + floor(count² × 0.4)` ticks) y luego revela el resultado; guarda el pago con `settleCasinoPayout(bet, payout, "slots")`, libera la sesión y muestra un formulario con "Volver a Girar" (misma apuesta), "Volver a Apuestas" y "Salir".

### Ruleta Imperial

- **Apuestas:** presets `$100`, `$500`, `$1,000`, `$5,000` y "Apuesta Personalizada" con entero positivo; reserva con multiplicador máximo `14`.
- **Tablero simplificado de 15 números (`0..14`) equiprobables (`Math.floor(Math.random() * 15)`):**
  - `0` = Verde; premio `x14` si se apuesta a Verde.
  - `1..7` = Rojo; premio `x2` si se apuesta a Rojo.
  - `8..14` = Negro; premio `x2` si se apuesta a Negro.
- **Probabilidades reales:** Verde `1/15` (6.67%); Rojo `7/15` (46.67%); Negro `7/15` (46.67%). La guía muestra valores redondeados (47% y 6%) y no hay apuestas a número individual ni combinaciones.
- **Animación y cierre:** 12 sonidos `random.click` con retardo creciente (`1 + floor(count² × 0.25)` ticks); `payout = bet × multiplicador` (0 si falla); `settleCasinoPayout(..., "roulette")`; muestra resultado con número, color, elección, pago acreditado y nuevo saldo, con opciones de repetir el mismo color/apuesta, volver a apuestas o salir.

### Cara o Cruz (Coin Flip)

- **Apuestas:** presets `$100`, `$250`, `$500`, `$1,000`, `$2,500` y `$5,000`, filtrados por `b <= getMaximumBet(balance)`; no tiene apuesta personalizada. Si el saldo es bajo y ningún preset cabe, el menú solo muestra "Volver".
- **Mecánica:** el jugador elige Cara o Cruz; `Math.random() < 0.5` decide el resultado (50% cada lado, sin sesgo programado). Acierto paga `bet × 2`; fallo paga 0. La reserva usa multiplicador máximo `2`.
- **Tiempo y cierre:** resultado a los 30 ticks (1.5 s) con mensajes y sonidos (`random.orb` al lanzar, `random.levelup` o `note.bass` al revelar). Si el jugador dejó de ser válido en el momento del resultado y había premio, guarda el pago pendiente en `casino_pending_payouts_v1`; si pierde, no hay reembolso. Formulario final con "Jugar de nuevo" o "Volver al Casino".

### Blackjack 21

- **Apuestas:** presets `$100`, `$250`, `$500`, `$1,000`, `$2,500` y `$5,000` filtrados por `getMaximumBet(balance)`; sin apuesta personalizada. La reserva usa multiplicador máximo `2`.
- **Baraja:** infinita con reemplazo; cada carta sortea uno de los cuatro palos de la baraja inglesa (picas, corazones, diamantes y tréboles) y rango (`2..10`, `J`, `Q`, `K`, `A`) de forma uniforme entre 13 rangos; `A` vale 11 y se ajusta a 1 automáticamente mientras el total supere 21. El crupier solo muestra su primera carta hasta que el jugador se planta.
- **Reglas y pagos:**
  - Reparto inicial de 2 cartas para jugador y 2 para el crupier. Si el jugador tiene 21 con 2 cartas (Blackjack natural), cobra `floor(bet × 2.5)` y termina de inmediato sin turno del crupier.
  - Si el jugador se pasa de 21 tras un Hit, pierde la apuesta (`payout = 0`).
  - En cada turno el jugador elige "Pedir Carta (Hit)" o "Plantarse (Stand)".
  - Al plantarse, el crupier pide cartas mientras su total sea menor que 17. Gana el jugador si el crupier se pasa de 21 o si su total es mayor; empate (mismo total) devuelve la apuesta (`payout = bet`); si el crupier tiene más, el jugador pierde (`payout = 0`). Victoria normal paga `bet × 2`.
  - No hay split, doble apuesta, seguro ni reglas especiales de Blackjack del crupier.
- **Cancelación segura:** si el jugador cancela el formulario de turno (ESC/botón de cierre), `onCancel` reembolsa la apuesta (`settleCasinoPayout(bet, bet, "blackjack")`), revierte el cupo diario consumido (`refundCasinoWagerLimit`) y libera la sesión, mostrando que salió de la mesa sin jugar. Al finalizar una ronda se muestra el formulario de resultado con opciones de jugar otra ronda o volver al casino.

### Persistencia y sonidos

- **SQLite V3:** `casino_wager_limit_v1` por jugador (JSON `{day, wagered}`), `casino_pending_payouts_v1` en mundo (mapa por `playerId`) y lectura legacy/migración de `economy_emission_budget_v1` por jugador. El puente estándar `sqlite:*` rechaza eventos de jugadores y se solicita sincronización al arrancar.
- **Scoreboards compartidos:** `money` (saldo y pagos), `emission_day` y `emission_earned` (techo diario de emisión). No usa `bank_savings` ni tarjeta de débito.
- **Notificaciones:** `settleCasinoPayout` y `addBalance` envían `currency:wealth_ping` cuando una escritura de saldo se confirma, para que `currency_addon` refresque el ranking de riqueza. No emite `currency:sync_tx`.
- **Sonidos/animaciones:** `note.pling`, `random.click`, `random.orb`, `random.levelup`, `note.bass`, `mob.wither.spawn`, `random.classic_explode`, `mob.villager.no`, ejecutados con `playsound`/`playSound`; no hay partículas ni entidades personalizadas.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Todo el uso es por comandos y formularios:

1. Ejecutar `/s:casino`, `/s:apostar` o `/s:slots` para abrir el menú principal; muestra el saldo actual y botones para Tragamonedas, Ruleta Imperial, Cara o Cruz, Blackjack 21, Guía y Salir.
2. **Tragamonedas:** elegir apuesta predefinida o personalizada; se debita la apuesta, se reproduce la animación de 8 tonos y se muestra el resultado con opción de volver a girar con la misma apuesta.
3. **Ruleta:** elegir apuesta predefinida o personalizada, luego color Rojo/Negro/Verde; tras 12 clics de ruleta se muestra número, color y pago; se puede repetir el mismo color/apuesta o volver al menú.
4. **Cara o Cruz:** elegir apuesta de la lista filtrada por límite, luego Cara o Cruz; tras 30 ticks se muestra el resultado y se puede jugar de nuevo o volver.
5. **Blackjack:** elegir apuesta, jugar con Pedir Carta o Plantarse; al terminar se muestra el resultado y se puede jugar otra ronda o volver. Cerrar el formulario de turno cancela y reembolsa la apuesta.
6. En todos los juegos el jugador debe tener saldo suficiente, respetar la apuesta máxima del 5% (tope $25,000), no superar $100,000 apostados en el día UTC y no superar el techo diario de emisión de $50,000 de ganancia neta.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:casino` | `CommandPermissionLevel.Any`; solo jugadores (`sourceEntity`) | Abre el menú principal del casino |
| `/s:apostar` | `CommandPermissionLevel.Any`; solo jugadores | Alias del menú principal del casino |
| `/s:slots` | `CommandPermissionLevel.Any`; solo jugadores | Alias del menú principal del casino (no abre directamente Slots, abre el menú con los 4 juegos) |
| `scriptEventReceive` del puente SQLite (`sqlite:*`) | Solo se procesa si no viene de un jugador | Handshake de persistencia SQLite V3; no hay scriptevents de juego propios |

- No existen comandos específicos para abrir directamente Ruleta, Cara o Cruz o Blackjack, ni comandos de administración de tasas, cupos o premios; todos los límites son constantes de código y el cupo diario se reinicia por día UTC.
- El bloque final del script se titula "INTERCEPTOR DE CHAT Y SCRIPT EVENTS", pero solo registra comandos custom en `system.beforeEvents.startup`; no hay listener de chat ni scriptevents de apertura de casino distintos del puente SQLite.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.0` (UUID `841a4504-27f2-4be4-970a-a441725b303d`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`; formularios tratados con `safeOpenForm` (reintentos de `UserBusy` hasta 5 veces cada 10 ticks, validez del jugador y manejo de cancelación).
- **Dependencia del catálogo:** `currency`.
- **Integración verificada con el ecosistema:**
  - `currency_addon`: lectura/escritura directa del scoreboard `money`, envío de `currency:wealth_ping` tras cambios confirmados de saldo, uso compartido de `emission_day`/`emission_earned` para el techo de emisión diaria de `$50,000` y lectura legacy de `economy_emission_budget_v1`.
  - No usa la tarjeta de débito, ahorros bancarios, clanes, protecciones ni anticheat; no comprueba zona, dimensión, combate ni distancia para apostar.
- **Persistencia SQLite V3:** el addon define el puente y solicita sincronización; las claves de negocio son `casino_wager_limit_v1` (jugador) y `casino_pending_payouts_v1` (mundo). Los premios pendientes solo se procesan en `playerSpawn`.
- **Registro de errores:** `ErrorReporter.js` deduplica errores en consola (ventana de 60 s, máximo 200 fingerprints); no hay telemetría externa.

## Notas de versión

- Versión actual del manifiesto: `1.0.0`, min_engine `1.26.0`; descripción del manifiesto: "Juegos de azar (Tragamonedas y Ruleta) para el servidor".
- No existen archivos de changelog por addon; el código vigente incluye cuatro juegos aunque la descripción del manifiesto solo mencione Tragamonedas y Ruleta.
- **Discrepancias y observaciones detectadas en código:**
  - **Blackjack natural y reserva:** la reserva de Blackjack comprueba el cierre máximo con multiplicador `2`, pero el Blackjack natural paga `2.5x`; el chequeo de límite operativo puede quedar corto en `0.5 × apuesta`. Además no existen split, doble apuesta ni seguro, y un Blackjack del crupier no tiene tratamiento especial frente a 21 del jugador.
  - **Desconexión a mitad de ronda:** `playerLeave` solo elimina la sesión activa; no liquida ni reembolsa apuestas en curso de Slots o Ruleta si el jugador se invalida durante la animación (el código de animación libera la sesión y retorna sin pagar ni devolver), y en Blackjack el camino de excepción por salida del jugador (`Player quit before responding`) no ejecuta `onCancel`, por lo que no reembolsa la apuesta en ese caso. Cara o Cruz guarda premio pendiente si había ganancia, pero no reembolsa una apuesta perdedora (esperado) y no guarda devolución de cupo.
  - **Cupo diario no revertido en fallo de emisión:** si `settleCasinoPayout` no puede reservar emisión y reembolsa la apuesta, el wager diario consumido no se devuelve (solo la cancelación explícita de Blackjack llama a `refundCasinoWagerLimit`).
  - **Premios pendientes sin reintento:** al procesar `casino_pending_payouts_v1` en `playerSpawn` se borra la entrada antes de llamar a `settleCasinoPayout`; si falla el techo de emisión o el crédito, el premio pendiente se pierde (solo se reembolsa la apuesta si falla la reserva).
  - **Presets de Slots/Ruleta no filtrados:** los menús de Slots y Ruleta muestran siempre `$100`, `$500`, `$1,000` y `$5,000` aunque el saldo actual haga que la apuesta máxima sea menor; al pulsar se rechaza con el mensaje de `reserveCasinoWager`. Cara o Cruz y Blackjack sí filtran presets por `getMaximumBet`.
  - **Porcentajes de la guía:** la guía muestra 47% para Rojo/Negro y 6% para Verde, mientras el sorteo uniforme de 15 números da `7/15 ≈ 46.67%` y `1/15 ≈ 6.67%`; la guía también contiene erratas de texto ("gagas").
  - **Sin scriptevents/chat de apertura:** el comentario de sección menciona un interceptor de chat y script events, pero solo se registran comandos custom y el listener SQLite; `/s:slots` abre el menú general, no Slots directamente.
