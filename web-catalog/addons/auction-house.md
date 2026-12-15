---
slug: auction-house
name: Auction House Addon
version: 1.0.1
category: Economía
status: estable
packs: [BP]
bpUuid: "a51a4504-27f2-4be4-970a-a441725b303d"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/auction_house_addon"]
dependencies: ["currency"]
lastUpdated: 2026-12-15
---

# Auction House Addon

> Auction House v1.0.0: mercado de precio fijo por pila en mano con comisión 2% de publicación, 5% de venta, 24 h de duración, reclamación de vencidos, ganancias offline y validaciones anti-dupe en SQLite V3.

## Qué añade

- **Mercado de subastas de precio fijo entre jugadores:** `scripts/main.js` (4305 líneas, con tablas de traducción de nombres de objetos al español) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades ni Resource Pack.
- **Publicación de pilas completas:** `/s:vender <precio>` retira la pila sostenida en la mano principal del jugador y la publica como un lote cerrado con precio total y duración de 24 horas; no hay pujas ni ofertas, la compra es directa.
- **Comisiones y distribución:** comisión de publicación del `2%` con mínimo `$1` y comisión de venta del `5%` descontada al vendedor; las comisiones se envían a la hacienda pública de `currency_addon` mediante `depositAuctionTaxToBank` y eventos `currency:vault_tx`, además de `currency:wealth_ping`.
- **Gestión de vencidos y pagos offline:** las publicaciones caducadas pasan a estado `expired` y el vendedor las recupera desde el botón "Mis publicaciones vencidas"; las ganancias de vendedores desconectados se guardan en `auction_pending_proceeds_v1` y se entregan automáticamente al entrar.
- **Protecciones anti-dupe:** bloqueo de objetos concretos y de metadatos no soportados (contenedores, daño, `lockMode`, `keepOnDeath`, `canDestroy`/`canPlaceOn`), reconstrucción de pociones y flechas con datos, locks por jugador y por anuncio, verificación de inventario antes de cobrar/entregar y rollback de pagos e ítems ante fallos.
- **Nombres en español y ayuda integrada:** el menú muestra nombres de objetos en español (`VANILLA_ITEM_NAMES_ES_MX`, alias y tablas de respaldo), tiempos restantes y una guía de uso.

## Mecánicas clave

### Publicación de lotes y comisiones

- **Comando de venta:** `/s:vender <precio>` recibe un parámetro entero obligatorio; `handleVenderCommand` hace `parseInt` y exige `1 <= precio <= 100,000,000` (`MAX_AUCTION_PRICE = MAX_OPERATIONAL_BALANCE`), por lo que el precio es el total del lote y no el precio unitario.
- **Qué se publica:** se lee el objeto de `player.selectedSlotIndex` (mano principal). Se publica la **pila completa** (`amount = item.amount`) como un único lote; el addon no divide la pila ni permite indicar cantidad parcial. Si la ranura está vacía, el comando falla.
- **Objetos bloqueados (`isBlockedAuctionItem`):** solo hay cuatro tipos exactos vetados: `minecraft:command_block`, `minecraft:barrier`, `minecraft:bedrock` y `minecraft:structure_block`. El comentario del código indica que no existe una lista arbitraria adicional: cualquier objeto serializable y reconstruible se puede vender.
- **Metadatos no soportados (`hasUnsupportedAuctionMetadata`):** se rechaza el objeto si `keepOnDeath === true`, si `lockMode` no es `"none"`, si el componente `minecraft:durability` tiene daño distinto de `0`, si el objeto tiene componente `minecraft:inventory` con contenedor (cajas de shulker, bundles u otros contenedores), si `canDestroy` o `canPlaceOn` tienen entradas, o si la inspección lanza error (fail-closed). Los objetos con `nameTag`, `lore` y encantamientos sí se aceptan y se serializan en el anuncio, aunque el mensaje de error del código dice que "tiene encantamientos, nombre o metadata especial".
- **Pociones y flechas especiales:**
  - Las variantes de poción (`minecraft:potion`, `splash_potion`, `lingering_potion`, `tipped_arrow`) deben exponer `potion.effectId` y `potion.deliveryId`; se guardan en `potion` y se reconstruyen con `Potions.resolve` al entregar. Si no se puede leer el descriptor, no se publica ni se retira el objeto.
  - Cualquier `minecraft:arrow` debe tener datos legacy `0..63`; se detectan consultando la mano principal con `testfor @s[hasitem={item=arrow,location=slot.weapon.mainhand,data=N,quantity=1..}]` y se guardan en `legacyArrowData`; si no se detecta dato, se rechaza la publicación. Al entregar se usa `give @s minecraft:arrow <lote> <data>` en tandas de hasta 64.
- **Comisión de publicación (`LISTING_FEE_RATE = 0.02`):** `listingFee = max(1, ceil(price × 0.02))`; se exige que el saldo actual alcance la comisión antes de reservar ID o modificar el objeto. La comisión se cobra solo tras guardar el anuncio como `pending`; si el guardado o el cobro fallan se revierte el alta.
- **Flujo atómico de publicación:**
  1. Comprueba sincronización SQLite (`isAuctionSyncComplete()`) o existencia previa de `subastas_db`; si no, pide intentar más tarde.
  2. Valida objeto, metadatos, descriptor de poción/flecha y toma `itemFingerprint = getPlainItemFingerprint(item)` (JSON de `typeId`, `amount` y `potion`; no incluye `nameTag`, `lore`, `enchants` ni `legacyArrowData`).
  3. Añade `auctionPlayerLocks` por `player.name.toLowerCase()` para impedir operaciones simultáneas del mismo jugador.
  4. Reserva un ID único con `allocateAuctionId()` usando la secuencia SQLite mundial `auction_id_sequence_v1` (`<timestamp>_<secuencia>`), con verificación de relectura.
  5. Crea el anuncio `{ id, seller, typeId, amount, price, nameTag, lore, enchants, potion, legacyArrowData, status: "pending", createdAt, expiresAt: createdAt + 24h, listingFee }`, lo guarda con `saveSubastas` y descuenta la comisión con `setBalance(originalBalance - listingFee)`; si cualquiera falla, elimina el anuncio pendiente y libera el lock.
  6. Envía la comisión a la hacienda pública (`depositAuctionTaxToBank`).
  7. Relee la ranura y compara `getPlainItemFingerprint` con el fingerprint previo; si cambió, restaura el saldo original (`setBalance(originalBalance)`), elimina el anuncio y avisa. Después borra el ítem de la ranura con `inventory.setItem(selectedSlot, undefined)`.
  8. Cambia el estado a `"active"` y guarda de nuevo; si falla la búsqueda del estado `pending` o el guardado, devuelve el objeto a la ranura, restituye el saldo original y elimina el anuncio. Si todo sale bien, libera el lock, informa al vendedor y anuncia la publicación en el chat global.
- **Persistencia del anuncio (`subastas_db`):** lista serializada a JSON string en `auction_house_addon/world/subastas_db` con `{ immediate: true, intentional: data.length === 0 }` y verificación por relectura. `loadSubastas` marca `subastasDataAvailable = false` si el JSON no es una lista o hay error, y `saveSubastas` rechaza escrituras mientras no haya datos disponibles para evitar sobrescribir el mercado vacío durante la hidratación.

### Expiración, reclamación y extensión anti-sniper

- **Duración:** cada anuncio tiene `expiresAt = createdAt + AUCTION_DURATION_MS` con `AUCTION_DURATION_MS = 24 * 60 * 60 * 1000` (24 horas). Para anuncios antiguos sin `expiresAt`, `getListingExpiresAt` usa `createdAt + 24h` o `now + 24h` como respaldo y `expireAuctionListings` escribe el campo calculado.
- **Caducidad perezosa:** `expireAuctionListings(db, now)` recorre los anuncios, completa `expiresAt` si falta y cambia `status` de `"active"` a `"expired"` con `expiredAt = now` cuando `now >= expiresAt`. Se invoca al abrir el menú principal, al abrir "Mis publicaciones vencidas" y al reclamar; no hay un intervalo periódico que caduque anuncios en segundo plano. Los anuncios vencidos permanecen en la base hasta que el vendedor los reclama.
- **Reclamo de vencidos (`claimExpiredAuction`):** el botón "Mis publicaciones vencidas" del menú lista los anuncios `expired` del jugador; al seleccionar uno:
  1. Toma `auctionLocks` por ID de anuncio y `auctionPlayerLocks` por jugador; si alguno está ocupado, rechaza.
  2. Recarga la base y ejecuta `expireAuctionListings`; busca el anuncio por ID con estado `expired` y vendedor igual al nombre del jugador.
  3. Comprueba `canFullyReceiveItem`: para flechas legacy exige que la suma de capacidad de ranuras vacías (`ranuras vacías × 64`) alcance la cantidad; para el resto crea una plantilla con `createAuctionItem`, aplica nombre/lore y calcula capacidad sumando ranuras vacías (`maxStack`) y pilas existentes del mismo tipo que sean apilables (`isStackableWith`) con espacio libre.
  4. Marca el anuncio como `"claiming"` y lo guarda antes de entregar. Si `giveItemSafely` falla, vuelve a `"expired"`, guarda y avisa.
  5. Si la entrega tiene éxito, elimina el anuncio y guarda. Si ese último guardado falla, reinserta el anuncio con estado `"claimed"` y `claimedAt`, lo guarda y registra un aviso crítico para impedir una segunda entrega; el anuncio `claimed` ya no se puede reclamar.
  6. El reclamo no cobra comisión adicional ni modifica el saldo.
- **Extensión anti-sniper en la compra:** si al confirmar una compra el anuncio encontrado tiene `remainingMs` entre `0` y `60000`, el código suma 60 segundos a `activeListing.expiresAt` (`Date.now() + 60000`) y avisa "Extensión Anti-Sniper activada (+60s)". La compra continúa inmediatamente en la misma transacción; la extensión solo se persiste si más adelante se guarda la base (por ejemplo en un fallo de entrega que restaura el anuncio activo), no cuando la compra tiene éxito porque el anuncio se elimina, ni en los retornos tempranos que no guardan.

### Compra, pagos y ganancias offline

- **Menú y compra:** `/s:subastas` o `/s:ah` construyen el menú con botones para "Guía" y "Mis publicaciones vencidas" y un botón por cada anuncio que pase `isPurchasableListing` (precio entero `1..100,000,000`, estado `active` o legado sin `status`, sin caducar, con descriptor de poción si es variante de poción). No hay paginación: todos los anuncios comprables se añaden como botones de un único `ActionFormData`. Al seleccionar uno se muestra la confirmación con objeto, precio, vendedor, tiempo restante y saldo; el botón "Comprar ahora" ejecuta la transacción.
- **Validaciones previas a la compra (`openConfirmBuy`):**
  - Locks `auctionLocks` por ID y `auctionPlayerLocks` por comprador.
  - Rechaza comprar la propia publicación (`seller` igual al comprador en minúsculas).
  - Exige `getBalance(player) >= listing.price` (scoreboard `money`; no usa ahorros ni tarjeta de débito).
  - Recarga la base y busca el anuncio por ID con `isPurchasableListing(l)`; si desapareció, avisa.
  - Aplica la extensión anti-sniper descrita si queda menos de 60 s.
  - Comprueba que `typeId`, `amount`, `price` y `seller` coincidan con el anuncio mostrado; si cambiaron, pide reabrir el mercado.
  - Comprueba espacio en el inventario del comprador con `canFullyReceiveItem`.
- **Cálculo del pago al vendedor:** `sellerProceeds = floor(price × (1 - SALE_FEE_RATE))` con `SALE_FEE_RATE = 0.05`; la comisión de venta es `price - sellerProceeds` (el redondeo favorece a la comisión en precios no múltiplos de 20). Si el vendedor está online, comprueba que `saldo + sellerProceeds <= 2,147,483,647` y `<= 100,000,000`; si excede, cancela la compra. Si está offline, no aplica el tope de 100M en ese momento (se valida al entregar en `playerSpawn`).
- **Fases de la transacción (`activeListing.transaction`):** guarda en memoria `buyer`, `reservedAt`, `phase` (`reserved`, `buyer_charged`, `seller_paid`, `delivered`), `price`, `sellerProceeds`, `buyerBalanceBefore`, `sellerBalanceBefore`, `buyerBalanceAfter` y `sellerBalanceAfter`; el anuncio pasa a `status: "reserved"`.
  1. **Cobro al comprador:** `setBalance(player, buyerBalance - price)` con verificación de relectura; si falla, restaura `active`, borra `transaction` y avisa.
  2. **Pago al vendedor (`creditAuctionSeller`):** si está online, `setBalance(sellerPlayer, sellerBalance + proceeds)` con verificación y evento de riqueza; si está offline, `queueAuctionProceeds(seller, proceeds)` escribe en `auction_pending_proceeds_v1` (clave `normalizedName` en minúsculas, valor `{ name, amount }`, verificación por relectura) y notifica `currency:wealth_ping`. Si falla el pago, devuelve el saldo al comprador, restaura `active` y borra `transaction`.
  3. **Entrega del objeto (`giveItemSafely`):** reconstruye el ítem (o lote de flechas legacy), aplica `nameTag`, `lore`, encantamientos con `EnchantmentTypes` y poción con `Potions.resolve`, y lo agrega con `addItem` respetando `maxAmount`; si `leftover` existe devuelve `false`. Si la entrega falla, restaura saldo del comprador, revierte el pago al vendedor (pendiente o scoreboard), restaura `active`, borra `transaction`, guarda la base y avisa.
  4. **Cierre:** calcula `saleFee = price - sellerProceeds`; si es mayor que 0 llama a `depositAuctionTaxToBank(saleFee, "Comisión Venta Subasta", ...)`; elimina el anuncio con `splice` y guarda la base. Si el guardado final falla, registra un aviso crítico indicando que el anuncio permanece reservado y no puede recomprarse. Avisa al comprador y, si está online, al vendedor con el importe neto recibido.
- **Entrega de ganancias offline (`deliverPendingAuctionProceeds`):** se ejecuta en `world.afterEvents.playerSpawn` solo cuando `event.initialSpawn` es verdadero; si el puente SQLite no está listo, reintenta hasta 24 veces cada 10 ticks. Busca la entrada por nombre normalizado del jugador; si `saldo + amount` supera `2,147,483,647` o `100,000,000`, avisa "libera saldo para recibirlas" y deja el pendiente; si no, acredita con `setBalance`, elimina la entrada y guarda; si falla el guardado de la lista, revierte el saldo al valor anterior (la entrada sigue persistida). No existe comando manual de retiro de ganancias pendientes.
- **Depósito de comisiones (`depositAuctionTaxToBank`):** reparte el importe en `40%` bóveda central, `25%` `bank_fund_construction`, `15%` `bank_fund_events`, `10%` `bank_fund_reserve` y el remanente para `bank_fund_social`. Escribe directamente las cuatro claves de fondos `bank_fund_*` en SQLite de `currency_addon` con `immediate: true`, pero ya no modifica `bank_vault_funds` ni el scoreboard `bank_vault`: envía `currency:vault_tx` con `delta = centralVault` (solo el 40% de la bóveda) para que `currency_addon` aplique el ingreso una única vez, y registra el importe completo en `bank_public_hacienda_ledger_v1` y en la clave legacy `bank_public_ledger_v1` (máximo 50 entradas).

### Protecciones anti-dupe y reglas de inventario

- **Locks en memoria:** `auctionLocks` por ID de anuncio y `auctionPlayerLocks` por nombre en minúsculas evitan compras/reclamos duplicados simultáneos; la publicación solo usa el lock de jugador. Se liberan en `finally` o en cada retorno controlado. Al ser memoria de sesión, no protegen entre recargas.
- **Verificación de saldo:** `setBalance` escribe en `money` usando la identidad de scoreboard del jugador o nombre, valida entero `0..2,147,483,647`, relee el valor para confirmar y emite `currency:wealth_ping`; si no puede resolver la identidad del participante devuelve `false` (no crea cuentas nuevas).
- **Objetos y duplicados:** además de bloquear contenedores, daño, `lockMode`, `keepOnDeath`, `canDestroy`/`canPlaceOn` y los cuatro tipos exactos, la publicación usa un estado intermedio `pending` y un ID único persistido; el reclamo usa estados `claiming`/`claimed` para evitar doble entrega si falla el guardado final.
- **Reconstrucción fiel:** las pociones se reconstruyen por `effectId` + `deliveryId` con `Potions.resolve` y las flechas legacy por `data` con `/give`; si no se puede reconstruir la variante, el anuncio no se considera comprable o no se publica. Los anuncios antiguos sin estado pasan una validación extra: se crea una plantilla de 1 unidad y se rechaza si es bloqueada, tiene componente de durabilidad o contenedor.
- **Límites:** no hay límite de anuncios activos por jugador ni límite global de anuncios; solo el precio máximo de `$100,000,000`, una operación concurrente por jugador y la duración fija de 24 horas. Los anuncios caducados no se purgan automáticamente hasta que su dueño los reclama.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Su uso es mediante comandos, menús y un `scriptevent` de apertura:

1. **Publicar:** sostener en la mano principal la pila que se quiere vender y ejecutar `/s:vender <precio>`. El precio es el total del lote completo; se cobra la comisión del `2%` (mínimo `$1`) y la pila desaparece del inventario para listarse durante 24 horas. No se pueden publicar bloques de comandos, barreras, bedrock, bloques de estructura, objetos con contenedor, daño, bloqueo o metadatos de aventura, ni pociones/flechas sin descriptor reconstruible.
2. **Explorar y comprar:** abrir `/s:subastas` o `/s:ah` (o `scriptevent subastas:open`, `cmd:subastas`, `cmd:ah`); revisar la guía o "Mis publicaciones vencidas"; seleccionar un anuncio y confirmar "Comprar ahora". El comprador paga el precio completo desde `money` y recibe el objeto si tiene espacio; el vendedor recibe el `95%` (comisión del `5%`) online o como ganancia pendiente si está desconectado.
3. **Recuperar vencidos:** si pasan las 24 horas sin venderse, el anuncio aparece en "Mis publicaciones vencidas" del vendedor; seleccionarlo devuelve el objeto al inventario si hay capacidad. No existe el comando `/s:reclamarsubastas` que menciona un comentario interno.
4. **Cobrar ganancias offline:** al entrar al servidor (`initialSpawn`), el addon intenta acreditar automáticamente las ganancias guardadas en `auction_pending_proceeds_v1`; si el saldo supera el tope operativo de `$100,000,000`, avisa y deja el dinero pendiente para un próximo ingreso.
5. **Consultar nombres y detalles:** el menú usa nombres en español y muestra precio total, vendedor, cantidad y tiempo restante; la guía explica venta, compra y cobro de comisiones.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:subastas` y `/s:ah` | `CommandPermissionLevel.Any`; solo jugadores (`sourceEntity`) | Abren el menú principal de subastas con los anuncios comprables, guía y publicaciones vencidas |
| `/s:vender <precio>` | `CommandPermissionLevel.Any`; solo jugadores | Publica la pila de la mano principal como lote por el precio total indicado (`1..100,000,000`); cobra comisión del 2% con mínimo $1 |
| `scriptevent subastas:open`, `cmd:subastas`, `cmd:ah` | Comprueba que `event.sourceEntity` exista, pero no valida que sea de tipo `minecraft:player` | Ejecuta `openSubastasMenu` sobre `sourceEntity` en el siguiente tick |
| `globalThis.openSubastasMenu` | Interfaz global de script | Función expuesta para que otros addons abran el menú de subastas |
| `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen no jugador (el puente rechaza `minecraft:player`) | Handshake y rehidratación SQLite V3 |

- No hay comandos administrativos de subastas, ni comando para reclamar vencidos, ni comando para modificar comisiones, duración, límites o precios. Toda la configuración son constantes de código (`LISTING_FEE_RATE`, `SALE_FEE_RATE`, `AUCTION_DURATION_MS`, `MAX_AUCTION_PRICE`).

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.1` (UUID `a51a4504-27f2-4be4-970a-a441725b303d`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`; formularios con `safeOpenForm` (validez, reintentos de `UserBusy` hasta 5 veces cada 10 ticks, captura de `Player quit before responding`/`FormRejectError`).
- **Dependencia del catálogo:** `currency`.
- **Integración verificada con `currency_addon`:**
  - Scoreboard `money` para saldos y compras; desde v1.20.1 el addon no lee ni escribe `bank_vault` ni `bank_vault_funds`, la bóveda se actualiza únicamente mediante `currency:vault_tx`.
  - Claves SQLite de `currency_addon` escritas directamente: `bank_fund_construction`, `bank_fund_events`, `bank_fund_reserve`, `bank_fund_social`, `bank_public_hacienda_ledger_v1` y `bank_public_ledger_v1` (ya no escribe `bank_vault_funds`). `currency_addon` lee `auction_house_addon/world/auction_pending_proceeds_v1` para incluir las ganancias pendientes de subastas en el ranking de riqueza.
  - Eventos emitidos: `currency:wealth_ping` tras cambios de saldo y encolado de ganancias; `currency:vault_tx` con `delta = centralVault` (40% de la comisión) por cada depósito de comisión, aplicado una sola vez por `currency_addon`.
- **Persistencia SQLite V3 propia (`auction_house_addon`):** mundo `subastas_db` (JSON string de anuncios, `immediate: true`, `intentional` si queda vacío), `auction_id_sequence_v1` (secuencia monótona de IDs) y `auction_pending_proceeds_v1` (mapa JSON de ganancias offline). El puente estándar `sqlite:*` rechaza eventos de jugadores y se solicita sincronización al arrancar; `deliverPendingAuctionProceeds` espera hasta 24 reintentos de 10 ticks a que el puente esté listo.
- **Inventario y vanilla:** usa `ItemStack`, `Potions.resolve`, `EnchantmentTypes`, contenedor `minecraft:inventory`, comando `/give` para flechas legacy y `player.selectedSlotIndex`; no consulta `protection_addon`, `anticheat_addon`, clanes, zonas ni estado de combate.

## Notas de versión

- Versión actual del manifiesto: `1.0.1`, min_engine `1.26.0`; descripción del manifiesto: "Sistema de Subastas y Mercado entre jugadores".
- No existen archivos de changelog por addon; el comportamiento descrito corresponde al `main.js` y manifiesto vigentes.
- **Hotfix v1.20.1 (2026-12-15):** `depositAuctionTaxToBank` deja de escribir `bank_vault_funds`/`bank_vault` y solo emite `currency:vault_tx` con el `40%` central; `currency_addon` aplica el delta una vez y se elimina el doble crédito en bóveda.
- **Discrepancias y observaciones detectadas en código:**
  - **No es una subasta con pujas:** es un mercado de precio fijo por pila completa; no hay ofertas, incrementos, compra parcial ni precio unitario.
  - **Sin límite de publicaciones ni paginación:** no existe tope de anuncios activos por jugador ni global; el menú principal añade un botón por cada anuncio comprable en un solo formulario, lo que puede volverse pesado con muchos anuncios.
  - **Mensaje de metadatos engañoso:** el aviso de `hasUnsupportedAuctionMetadata` dice que el objeto "tiene encantamientos, nombre o metadata especial", pero la función no rechaza `nameTag`, `lore` ni encantamientos; sí rechaza daño, contenedores, `keepOnDeath`, `lockMode`, `canDestroy`/`canPlaceOn` y errores de inspección. El fingerprint de la ranura solo compara `typeId`, `amount` y `potion`, no nombre/lore/encantamientos/arrowData.
  - **Anti-sniper:** la extensión de +60 s no impide la compra en curso y, en éxito, el anuncio se elimina; en los retornos tempranos de la compra no se guarda la nueva fecha, por lo que la extensión rara vez persiste y no cumple una función anti-sniper efectiva.
  - **Fase `reserved` no persistida:** `activeListing.status = "reserved"` y las fases `buyer_charged`/`seller_paid`/`delivered` viven en memoria y no se guardan hasta el `saveSubastas` final o en un fallo de entrega. Si el servidor se cae a mitad de la compra, en disco el anuncio puede seguir `active` aunque el comprador ya haya sido debitado o el vendedor pagado. Si falla el guardado final tras entregar, el log dice que el anuncio "permanece reservado", pero el estado `reserved` nunca se persistió.
  - **Rollback de comisión incompleto:** si el objeto cambia durante la publicación o falla la activación/guardado, se restituye el saldo completo al vendedor pero no se revierte la comisión ya enviada a `depositAuctionTaxToBank` (salvo que el fallo haya ocurrido antes del depósito), pudiendo crear fondos públicos sin cargo efectivo al jugador.
  - **Fondos solo en SQLite y contrato de bóveda:** `depositAuctionTaxToBank` reparte los fondos `bank_fund_*` solo en SQLite de `currency_addon` (no en las claves del scoreboard `bank_vault`, por lo que `getSharedValue` podría priorizar un valor antiguo del scoreboard si esas claves ya existían). Desde v1.20.1 ya no escribe `bank_vault_funds` ni `bank_vault`; solo emite `currency:vault_tx` por `centralVault`, que `currency_addon` aplica una única vez.
  - **Ganancias offline limitadas:** `queueAuctionProceeds` solo valida el límite duro `2,147,483,647`, no el operativo `100,000,000`; la entrega al entrar sí aplica 100M y puede quedar bloqueada hasta que el jugador reduzca su saldo. `deliverPendingAuctionProceeds` solo se ejecuta en `initialSpawn`, no en cada reaparición.
  - **Comentario de comando inexistente:** el comentario de `expireAuctionListings` menciona `/s:reclamarsubastas`, pero solo están registrados `/s:subastas`, `/s:ah` y `/s:vender <precio>`; el reclamo es únicamente por botón del menú.
  - **`scriptevent` sin validación de tipo:** el listener de `subastas:open`/`cmd:subastas`/`cmd:ah` acepta cualquier `sourceEntity` verdadero y llama a `openSubastasMenu` sin comprobar que sea un jugador; no requiere permisos especiales porque solo abre el menú.
  - El diagnóstico de arranque `[DP_AUDIT_AUCTION_V1]` recorre un arreglo vacío literal (`[]`) y siempre reporta `total_chars=0`; no afecta la operación.
