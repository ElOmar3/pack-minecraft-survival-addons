---
slug: trade
name: Trade UI Addon
version: 1.0.0
category: Economía
status: estable
packs: [BP]
bpUuid: "e86f7881-8b9a-4c9f-8dfa-3f9cfb9f9e30"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/trade_addon"]
dependencies: ["currency"]
lastUpdated: 2026-12-15
---

# Trade UI Addon

> Trade UI v1.0.0: intercambio seguro de ítems y dinero (hasta $1,000,000 por oferta) con invitación de 60 s, oferta combinada, doble confirmación, cuenta atrás de 3 s y rollback ante fallos.

## Qué añade

- **Intercambio directo entre dos jugadores online:** `scripts/main.js` (1351 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades ni Resource Pack. Toda la interacción es por comandos, `scriptevent` y formularios `@minecraft/server-ui`.
- **Cuatro tipos de oferta por jugador:** objeto en la mano principal con cantidad seleccionable, dinero en efectivo, oferta combinada de objeto + dinero o "Nada" (regalo).
- **Doble confirmación y cuenta atrás:** ambos jugadores deben confirmar el trato; al hacerlo se inicia una cuenta atrás de seguridad de 3 segundos antes de ejecutar el intercambio.
- **Validación final y rollback:** antes de mover nada se revalidan objetos, cantidades, huellas de ítems, saldos, espacio en inventario y límites de saldo; si algo falla después de retirar objetos o aplicar saldos, se intenta restaurar el estado anterior.
- **Sin comisiones ni impuestos:** el dinero ofrecido se transfiere íntegro entre los jugadores mediante el scoreboard `money`; el addon no cobra tasas ni persiste ofertas (todo el estado vive en memoria).
- **Integración mínima con `currency_addon`:** lee y escribe el scoreboard `money` y emite `currency:wealth_ping` tras confirmar cambios de saldo; no usa ahorros, tarjeta de débito ni bóveda.

## Mecánicas clave

### Solicitud, aceptación, rechazo y timeouts

- **Invitación (`/s:comerciar <jugador>`, `/s:trato <jugador>`, `/s:intercambiar <jugador>`, `/s:trade <jugador>`):** busca al objetivo online por nombre exacto o coincidencia parcial única (no usa el resultado si hay varias coincidencias); rechaza auto-invitación; rechaza si cualquiera de los dos ya está en un intercambio activo (`isPlayerTrading`); registra la solicitud en `tradeRequests` indexada por `target.name.toLowerCase()` con `{ senderName, timestamp }`.
- **Solicitud única por destino:** un nuevo requerimiento hacia el mismo objetivo sobrescribe la solicitud pendiente anterior; no hay cola, cooldown de envío ni límite de solicitudes por emisor. El mensaje al objetivo indica que use `/s:aceptartrato` o el menú y que "Expira en 60 segundos" (`TRADE_TIMEOUT_MS = 60000`).
- **Aceptación (`/s:aceptartrato`, `/s:aceptarintercambio`, `/s:tradeaccept`):** verifica que exista solicitud para el jugador y que `now - timestamp <= 60000`; si expiró la elimina; comprueba que el solicitante siga online y que ninguno esté ya intercambiando; elimina la solicitud de `tradeRequests` y crea un ID de intercambio único (`getTradeId`: nombres ordenados + timestamp + aleatorio).
- **Estado activo (`activeTrades`):** cada intercambio guarda `{ playerAName, playerBName, offerA: null, offerB: null, confirmedA: false, confirmedB: false, status: "offering", version: 1, createdAt }`. `playerAName` es el solicitante y `playerBName` quien acepta. Ambos reciben "Intercambio iniciado" y se abre `openOfferMenu` para los dos.
- **Rechazo (`/s:rechazartrato`, `/s:rechazarintercambio`, `/s:tradedeny`):** el callback registrado comprueba si el jugador emisor tiene una solicitud pendiente en `tradeRequests` (es decir, si es el destinatario); si existe la borra y avisa "Has rechazado la solicitud"; si no, indica que no hay solicitudes pendientes. No notifica al solicitante.
- **Desconexión:** `world.afterEvents.playerLeave` recorre `activeTrades` y llama a `cancelTrade(tradeId, "<nombre> se desconectó.")` si el jugador que sale es A o B; los dos reciben el mensaje de cancelación si siguen válidos. Las solicitudes pendientes en `tradeRequests` no se limpian al salir.
- **Expiración de intercambios activos:** un intervalo cada 200 ticks (10 segundos) recorre `activeTrades` y cancela los que cumplan `now - createdAt > 2 * TRADE_TIMEOUT_MS` (120,000 ms, 2 minutos). El cálculo usa `createdAt`, que no se actualiza al ofrecer o confirmar, por lo que el límite es de 2 minutos desde la creación del intercambio y no de inactividad real; el mensaje de cancelación dice "El intercambio expiró por inactividad.".

### Oferta de objetos, dinero y oferta combinada

- **Formulario de oferta (`openOfferMenu`):** muestra "Negociando con:" seguido del nombre del otro jugador y botones "Ofrecer objeto en mi mano", "Ofrecer dinero ($)", "Ofrecer objeto + dinero (Combinado)", "No ofrecer nada (Regalo)" y "Cancelar intercambio". Cerrar el formulario con ESC o cancelar ejecuta `onCancel` y llama a `cancelTrade`, cancelando todo el intercambio.
- **Ofrecer objeto:** lee `inventory.getItem(player.selectedSlotIndex)` (mano principal); si no hay objeto, avisa y reabre el menú. Muestra un slider `1..item.amount` para elegir cuántas unidades de esa pila ofrecer. Al confirmar, vuelve a leer la misma ranura y exige que el objeto actual siga coincidiendo con el original (`itemsMatchForTrade` + fingerprint) y que `1 <= qty <= currentItem.amount`; si cambió, cancela el intercambio completo. Guarda en la oferta `type: "item"`, `itemTypeId`, `amount: qty`, `displayName` (nombre o ID sin prefijo), `itemFingerprint` del objeto original, `itemSnapshot: item.clone()` con `amount = qty` y `offeredSlot`.
- **Ofrecer dinero:** calcula `maxBal = min(getBalance(player), MAX_TRADE_MONEY)` con `MAX_TRADE_MONEY = 1,000,000`. Si `maxBal <= 0` avisa que no hay saldo y reabre el menú. Muestra slider `1..maxBal`; al confirmar revalida `0 < moneyAmt <= 1,000,000` y `moneyAmt <= getBalance(player)`; guarda oferta `{ type: "money", amount: moneyAmt, displayName: "Dinero ($<monto>)" }`.
- **Oferta combinada:** exige objeto en mano; muestra slider de cantidad de objeto `1..item.amount` y slider de dinero `0..max(1, maxBal)` (con `maxBal = min(saldo, 1,000,000)`). Revalida que el objeto de la ranura siga igual, que la cantidad sea válida y que el dinero no supere saldo ni `1,000,000`; guarda oferta `{ type: "mixed", itemTypeId, amount, moneyAmount, displayName, itemFingerprint, itemSnapshot, offeredSlot }`. El dinero combinado puede ser 0.
- **Ofrecer nada:** guarda `{ type: "none", amount: 0, displayName: "Nada" }`; sirve para regalar el objeto o dinero de la otra parte.
- **Sin reserva durante la oferta:** ni los objetos ni el dinero se bloquean o descuentan al definir la oferta; el jugador puede mover el objeto, gastar el dinero o cambiar la pila mientras el otro jugador decide. La validación definitiva ocurre en `executeTrade` y un cambio invalida el intercambio con cancelación segura antes de transferir nada.
- **Huella de objeto (`getItemFingerprint`):** genera JSON con `typeId`, `amount`, `nameTag`, `lore`, `enchantments` (pares tipo:nivel ordenados), `keepOnDeath`, `lockMode`, daño del componente `minecraft:durability` si existe, contenido recursivo del componente `minecraft:inventory` hasta profundidad 3 (para contenedores como shulker o bundles), `loreProps`, `canDestroy` ordenado y `canPlaceOn` ordenado. `itemsMatchForTrade` compara la huella actual con la esperada y, si existe `currentItem.isStackableWith`, exige también compatibilidad nativa con el snapshot. Esto permite ofrecer objetos con nombre, lore, encantamientos, contenedores o bloqueos, pero detecta cambios de identidad, contenido, cantidad o metadatos al confirmar/ejecutar.
- **Paso a confirmación (`setOffer`):** cuando `offerA` y `offerB` ya no son `null`, `status` pasa a `"confirming"`, `version` se incrementa, se resetean `confirmedA`/`confirmedB` y se abre `openConfirmationMenu` a ambos jugadores online; si alguno ya no está online, se cancela el intercambio.
- **Confirmación (`openConfirmationMenu` / `confirmPlayer`):** cada jugador ve "Tú ofreces" y lo que ofrece el otro jugador con sus cantidades; botones "Confirmar e Intercambiar" y "Cancelar Intercambio". Cancelar/cerrar/ESC llama a `cancelTrade`. Confirmar exige que el intercambio siga en `"confirming"` y con la misma `expectedVersion`, que el jugador sea A o B y que no haya confirmado ya; marca su booleano. Cuando ambos confirman, llama a `startTradeCountdown`.
- **Cuenta atrás (`startTradeCountdown`):** cambia `status` a `"countdown"`; muestra durante 3 segundos actionbar `Completando intercambio en <s>s... Revisa el inventario` y reproduce `random.orb` con tono creciente cada 20 ticks; si algún jugador se desconecta durante la cuenta atrás, cancela; al terminar vuelve a poner `status: "confirming"` y llama a `executeTrade`.

### Validación final, ejecución y rollback

- **Precondiciones de ejecución (`executeTrade`):** exige `status === "confirming"`, `confirmedA` y `confirmedB`; pasa a `"executing"`; busca a ambos jugadores online y cancela si falta alguno.
- **Revalidación de ofertas congeladas:**
  - Para oferta `item` o `mixed` de A/B: lee la ranura `offeredSlot` guardada, exige que exista, que `currentItem.amount >= offer.amount` y que `itemsMatchForTrade(currentItem, itemSnapshot, itemFingerprint)` sea verdadero; para `mixed` exige además `saldo >= moneyAmount`.
  - Para oferta `money`: exige `saldo >= amount`.
  - No se puede cambiar la oferta tras entrar en confirmación; si el objeto se movió de ranura, cambió de cantidad/metadatos o el dinero ya no alcanza, el intercambio se cancela con un mensaje específico antes de tocar inventarios o saldos.
- **Espacio en destino:** antes de retirar nada, `canFullyReceiveItem` comprueba para cada oferta de objeto/mixta que el receptor tenga capacidad suficiente: calcula la huella sin cantidad (`getItemFingerprint(itemStack, false)`), suma `maxAmount` por cada ranura vacía y el espacio libre de pilas existentes con la misma huella; exige capacidad `>= amount`. Si no cabe, cancela.
- **Cálculo de saldos finales:** `moneyFromA` es `offerA.amount` si es `"money"` o `offerA.moneyAmount` si es `"mixed"` (0 en otro caso); `moneyFromB` se calcula igual. `finalA = balanceA - moneyFromA + moneyFromB`; `finalB = balanceB - moneyFromB + moneyFromA`. Rechaza si alguno es negativo, supera `MAX_MONEY = 2,147,483,647`, o si supera `MAX_OPERATIONAL_BALANCE = 100,000,000` y además es mayor que el saldo inicial de ese jugador (no se puede hacer crecer una cuenta por encima de 100M con el intercambio).
- **Secuencia de intercambio:**
  1. Retira de la ranura de A el objeto ofrecido con `removeHandItem(pA, itemTypeId, amount, fingerprint, offeredSlot, snapshot)`; si falla, cancela. Si A no ofrece objeto, no hace nada.
  2. Retira de B con la misma función; si falla, restaura lo retirado de A (`restoreRemovedItems`) y cancela.
  3. Escribe `setBalance(pA, finalBalanceA)` y `setBalance(pB, finalBalanceB)` en el scoreboard `money`; si cualquiera falla, ejecuta `rollback()` y cancela.
  4. Entrega el objeto de B a A con `giveItem(pA, clone(snapshot B))` y el objeto de A a B con `giveItem(pB, clone(snapshot A))`; si alguna entrega falla, `rollback()` y cancela.
  5. Si todo tuvo éxito, envía "¡Intercambio realizado con éxito!" a ambos, registra en consola `[TRADE_AUDIT] <ISO> | SUCCESS | <A> [ofertaA] <-> <B> [ofertaB]` y elimina el intercambio de `activeTrades`.
- **`giveItem` y rollback:** `giveItem` agrega el `ItemStack` al contenedor con `container.addItem`; si sobran unidades y `dropLeftover` es falso (entrega normal), elimina las unidades insertadas parcialmente y devuelve `false`; si `dropLeftover` es verdadero (restauración de rollback), suelta el sobrante en la dimensión del jugador y devuelve `true`. El `rollback()` intenta quitar de cada receptor el objeto recibido (`removeExactItemAnywhere` por huella sin cantidad), restaura los saldos originales con `setBalance` y devuelve los objetos retirados con `giveItem(..., dropLeftover: true)`; si alguna restauración falla, registra `[ECONOMY_CRITICAL] trade_item_restore_failed`, `trade_delivery_rollback_failed` o `trade_balance_rollback_failed` según el caso.
- **`setBalance`:** valida entero seguro `0..2,147,483,647`, escribe con identidad de jugador o nombre, relee para confirmar y, si confirma, envía `currency:wealth_ping` al nombre del jugador. No usa límite operativo de 100M en la escritura directa; ese límite solo se aplica en la validación final del intercambio.
- **Cancelación (`cancelTrade`):** busca el intercambio, avisa a A y B válidos con el motivo y lo elimina de `activeTrades`; se usa en rechazo de confirmación, cierre de formularios, desconexión, expiración, cambios de objeto y cualquier fallo de validación/entrega.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack; todo el flujo es por comandos, formularios y `scriptevent`:

1. **Invitar:** un jugador ejecuta `/s:comerciar <jugador>` (o `/s:trato`, `/s:intercambiar`, `/s:trade`) apuntando a otro jugador online. El objetivo recibe la invitación válida durante 60 segundos.
2. **Aceptar o rechazar:** el objetivo usa `/s:aceptartrato` (o `/s:aceptarintercambio`, `/s:tradeaccept`) para iniciar el intercambio, o `/s:rechazartrato` (o `/s:rechazarintercambio`, `/s:tradedeny`) para descartar la solicitud. La aceptación abre el menú de oferta a ambos jugadores.
3. **Definir oferta:** cada jugador elige ofrecer el objeto de su mano principal (eligiendo cantidad con slider), dinero (hasta `$1,000,000` y sin superar su saldo), ambos combinados o nada. Debe sostener el objeto en la mano principal al definir la oferta y conservarlo en la misma ranura, cantidad y metadatos hasta la ejecución.
4. **Confirmar:** cuando ambos definieron oferta, se abre la pantalla de confirmación con el resumen de ambas partes; ambos deben pulsar "Confirmar e Intercambiar". Cualquier cancelación o cierre de formulario cancela el intercambio completo.
5. **Cuenta atrás y ejecución:** tras la confirmación doble se muestran los 3 segundos de cuenta atrás con avisos y sonidos; al terminar se revalidan objetos, espacio, saldos y límites, se retiran los objetos, se ajustan los saldos y se entregan los objetos. Si algún paso falla, se intenta restaurar el estado y se avisa a ambos.
6. **Límites de tiempo:** la invitación dura 60 s; un intercambio activo se cancela automáticamente a los 2 minutos desde su creación (`createdAt`), aunque los jugadores sigan interactuando. Al salir un jugador durante un intercambio activo, se cancela.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:comerciar <jugador>`, `/s:trato <jugador>`, `/s:intercambiar <jugador>`, `/s:trade <jugador>` | `CommandPermissionLevel.Any`; solo jugadores (`sourceEntity`) | Envían una invitación de intercambio al jugador online indicado; expira en 60 s |
| `/s:aceptartrato`, `/s:aceptarintercambio`, `/s:tradeaccept` | `CommandPermissionLevel.Any`; solo jugadores | Aceptan la solicitud pendiente y abren el menú de oferta a ambos jugadores |
| `/s:rechazartrato`, `/s:rechazarintercambio`, `/s:tradedeny` | `CommandPermissionLevel.Any`; solo jugadores | Eliminan la solicitud pendiente del emisor y avisan que fue rechazada |
| `scriptevent pacific:trade <comando> [args]` | Solo si `sourceEntity` es `minecraft:player` | Ejecuta `handleCommand` con `comerciar`/`trato`/`intercambiar`/`trade`, `aceptartrato`/`aceptarintercambio`/`tradeaccept` o `trade`; incluye alias de rechazo en la lista pero `handleCommand` no tiene rama para `tradedeny`, por lo que el rechazo por este canal no ejecuta acción |
| `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen no jugador | Handshake del puente SQLite V3 incluido; el addon no lee ni escribe claves de negocio en SQLite |

- No hay comandos administrativos, de moderación ni de configuración de límites; no hay comando para cancelar un intercambio activo fuera del botón "Cancelar Intercambio" o el cierre del formulario. Todos los comandos se registran en `system.beforeEvents.startup`.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.0` (UUID `e86f7881-8b9a-4c9f-8dfa-3f9cfb9f9e30`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`; `safeOpenForm` comprueba validez del jugador, reintenta `UserBusy` hasta 5 veces cada 10 ticks, ejecuta `onCancel` ante cancelación/validez inválida y captura errores de formulario.
- **Dependencia del catálogo:** `currency`.
- **Integración verificada con `currency_addon`:** lectura/escritura del scoreboard `money`, validación de `MAX_OPERATIONAL_BALANCE = 100,000,000` y `MAX_MONEY = 2,147,483,647`, y emisión de `currency:wealth_ping` tras cada `setBalance` confirmado. No consulta ahorros (`bank_savings`), tarjeta de débito (`bank_debit_card_enabled_v1`), bóveda (`bank_vault`), techo de emisión (`emission_day`/`emission_earned`) ni eventos `currency:sync_tx`/`currency:vault_tx`.
- **Estado y persistencia:** `tradeRequests` y `activeTrades` son mapas en memoria; no se persisten ofertas, invitaciones, confirmaciones, historial ni transacciones. El puente SQLite V3 está incluido y solicita sincronización del addon `trade_addon` al arrancar, pero no se usa para estado de negocio; un `/reload` o reinicio pierde los intercambios y solicitudes en curso. Los fallos y el éxito se registran en consola (`[TRADE_AUDIT]`, `[ECONOMY_CRITICAL]`); `ErrorReporter` deduplica errores localmente.
- **Inventario y mundo:** usa `ItemStack.clone`, contenedor `minecraft:inventory`, `player.selectedSlotIndex`, `container.addItem`, `dimension.spawnItem` solo para sobrantes de rollback y `getComponent("minecraft:inventory")` recursivo en la huella de objetos. No consulta `protection_addon`, `anticheat_addon`, `home_spawn_addon`, clanes, zonas, Spawn ni estado de combate.

## Notas de versión

- Versión actual del manifiesto: `1.0.0`, min_engine `1.26.0`; descripción del manifiesto: "Intercambio seguro de objetos y dinero entre jugadores".
- No existen archivos de changelog por addon; el comportamiento descrito corresponde al `main.js` y manifiesto vigentes.
- **Discrepancias y observaciones detectadas en código:**
  - **Sin restricciones de ubicación ni protección:** no hay distancia máxima, comprobación de dimensión, zona protegida, Spawn, PvP/combate, clan ni modo de juego; dos jugadores online pueden intercambiar desde cualquier lugar y dimensión. Tampoco hay comisión, impuesto ni límite de valor total aparte de `1,000,000` por oferta monetaria y los topes de saldo.
  - **Sin lista de ítems bloqueados:** se pueden ofrecer contenedores, shulker boxes, bundles con contenido, objetos encantados, con nombre/lore, bloqueados (`lockMode`), `keepOnDeath` o con durabilidad dañada; la huella recursiva y la revalidación final protegen la identidad y el contenido hasta profundidad 3, pero no hay veto de tipos.
  - **Timeout de "inactividad" fijo:** el intervalo de 200 ticks compara contra `trade.createdAt` sin actualizarlo, así que cancela a los 2 minutos desde la creación, no tras 2 minutos sin actividad; el mensaje dice "expiró por inactividad".
  - **Solicitudes huérfanas:** `playerLeave` limpia intercambios activos, pero no las entradas de `tradeRequests`; una invitación de un jugador que salió puede seguir en el mapa hasta que expire o se sobrescriba, y si el solicitante vuelve a estar online dentro de los 60 s el destinatario aún podría aceptarla.
  - **Rechazo sin aviso y `scriptevent` incompleto:** el comando directo de rechazo no avisa al solicitante; el `scriptevent pacific:trade` incluye alias de rechazo en `targetCommands` pero `handleCommand` no implementa rama para `tradedeny`, por lo que esos mensajes no hacen nada.
  - **Cuenta atrás real:** el intervalo de 20 ticks ejecuta la cuenta atrás con los valores 3, 2 y 1 y un cuarto pulso para ejecutar (`seconds = 0`), por lo que el tiempo real hasta el intercambio es de aproximadamente 4 segundos desde que ambos confirman, aunque el texto y la constante se presentan como 3 segundos.
  - **Sin reserva previa:** objetos y dinero no quedan bloqueados al ofrecer ni al confirmar; la protección depende de la revalidación al ejecutar. Si el jugador mueve el objeto, cambia la cantidad de la pila o gasta el dinero durante la confirmación/cuenta atrás, el intercambio falla y se cancela, pero no se impide el movimiento.
  - **Rollback no persistente y límites:** los locks de operación son el propio estado `activeTrades` y la ejecución es síncrona en un tick; no hay recuperación tras caída a mitad de `executeTrade`. En el rollback, `removeExactItemAnywhere` busca por huella sin cantidad en cualquier ranura, por lo que con objetos idénticos apilados puede retirar unidades indistinguibles; si el inventario está lleno, los objetos restaurados pueden caer al suelo.
  - **Puente SQLite sin uso de negocio:** el addon incluye el handshake SQLite V3 y claves globales de sincronización, pero no guarda ofertas, auditoría ni solicitudes; todo se pierde al recargar.
