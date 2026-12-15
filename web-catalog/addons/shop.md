---
slug: shop
name: Shop UI Addon
version: 1.0.1
category: Economía
status: estable
packs: [BP]
bpUuid: "d86f7881-8b9a-4c9f-8dfa-3f9cfb9f9e2f"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/shop_addon"]
dependencies: ["currency"]
lastUpdated: 2026-12-15
---

# Shop UI Addon

> Shop UI v1.0.0: 29 categorías y ~1,517 entradas de compra, 28 libros encantados, búsqueda con alias, IVA 5% con tarjeta de débito, venta con cupo de $20,000/hora, arancel 5% y demanda dinámica.

## Qué añade

- **Tienda interactiva completa en un Behavior Pack:** `scripts/main.js` (2879 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques ni Resource Pack propios. Usa `@minecraft/server-ui` para todos los menús.
- **Catálogo extenso por categorías:** 29 categorías construidas en código (28 con listas de objetos y una categoría especial de encantamientos con 28 libros); en la evaluación del catálogo fuente se generan 1,517 entradas de compra de objetos más 28 opciones de libros encantados (la validación con `new ItemStack` puede omitir IDs no disponibles en la build concreta de BDS).
- **Compra con IVA y tarjeta de débito:** precio unitario por objeto, cantidad `1..9999`, IVA configurable (por defecto 5%) y pago con efectivo o, si el efectivo no alcanza, con la tarjeta de débito bancaria (`bank_debit_card_enabled_v1`) usando ahorros.
- **Venta con cupo global por hora y precios dinámicos:** recompra únicamente objetos vanilla simples autorizados (sin nombre, lore, encantamientos ni daño), con tope de `$20,000` por hora UTC por jugador, arancel de venta (5% por defecto) y multiplicador de demanda que puede bajar el precio de venta hasta el 60% del precio base.
- **Búsqueda con alias y tolerancia a errores:** búsqueda normalizada sin acentos, alias en español, variantes de plural y coincidencia aproximada solo cuando no hay resultados directos; paginación de 45 objetos por página.
- **Máquina de Comida (NPC):** comando administrativo para invocar un NPC `minecraft:npc` que abre directamente la categoría de Comida al interactuar.
- **Integración con `currency_addon`:** lee y escribe el scoreboard `money`, consulta y descuenta ahorros con `bank_debit_card_enabled_v1`/`bank_savings`, envía `currency:sync_tx`, `currency:wealth_ping` y `currency:vault_tx`, y persiste cupo/demanda en SQLite V3.

## Mecánicas clave

### Categorías reales del catálogo

Los conteos siguientes provienen de ejecutar la construcción del catálogo fuente sin la validación nativa de `ItemStack`; algunos IDs de la lista de supervivencia pueden no existir en una build concreta y ser omitidos en tiempo de ejecución.

| Categoría | Entradas de compra | Precio de compra (mín.–máx.) | Entradas con reventa (`sellPrice` > 0) |
|---|---:|---:|---:|
| Materiales | 27 | $4 – $2,800 | 27 |
| Bloques Especiales | 44 | $5 – $28,000 | 44 |
| Cajas de Shulker | 18 | $700 – $1,800 | 18 |
| Comida | 27 | $2 – $45 | 27 |
| Utilidades | 24 | $3 – $34,000 | 24 |
| Redstone y Automatización | 19 | $4 – $250 | 19 |
| Pociones y Alquimia | 12 | $8 – $450 | 12 |
| Tesoros de Supervivencia | 9 | $1,500 – $145,000 | 4 |
| Movilidad y Exploración | 16 | $6 – $1,150 | 16 |
| Materiales de Construcción | 194 | $2 – $40 | 192 |
| Madera y Derivados | 74 | $2 – $16 | 63 |
| Granja y Supervivencia | 42 | $2 – $21,000 | 41 |
| Armas y Herramientas | 13 | $2 – $4,200 | 13 |
| Armaduras | 16 | $100 – $6,500 | 16 |
| Menas y Minerales | 12 | $15 – $220 | 12 |
| Tintes y Flores | 19 | $4 – $150 | 19 |
| Discos de Música | 15 | $1,500 – $6,000 | 15 |
| Diseños de Armadura (Trims) | 12 | $5,000 – $38,000 | 12 |
| Libros Encantados | 28 opciones de encantamiento | $2,000 – $12,000 | No aplica (categoría especial) |
| Herramientas completas | 33 | $18 – $18,000 | 0 |
| Construcción ampliada | 128 | $8 | 0 |
| Decoración y naturaleza | 111 | $12 | 0 |
| Equipo de Supervivencia | 17 | $45 | 0 |
| Granja, fauna y botín | 28 | $15 | 0 |
| Redstone ampliada | 25 | $25 | 0 |
| Catálogo Supervivencia | 466 | $90 – $1,200 | 0 |
| Navidad | 58 | $15 – $12,500 | 0 |
| Pirotecnia Clandestina | 50 | $180 – $42,000 | 0 |
| Utilidades Survival+ | 8 | $250 – $4,500 | 0 |

- **Categorías iniciales destacadas:** Materiales, Bloques Especiales, Cajas de Shulker, Comida, Utilidades, Redstone y Automatización, Pociones y Alquimia, Tesoros de Supervivencia, Movilidad y Exploración, Materiales de Construcción, Madera y Derivados, Granja y Supervivencia, Armas y Herramientas, Armaduras, Menas y Minerales, Tintes y Flores, Discos de Música, Diseños de Armadura y Libros Encantados. Las categorías adicionales se añaden mediante `COMPLETE_TOOL_CATALOG` (herramientas de madera, piedra, cobre, hierro, oro, diamante y netherita con multiplicadores por tipo), `SURVIVAL_CATALOG_EXPANSION` (5 secciones), `SURVIVAL_CATALOG_REMAINDER`, el bloque navideño bajo `CHRISTMAS_EVENT_ENABLED` (constante actualmente `true`), Pirotecnia Clandestina y Utilidades Survival+.
- **Rango de precios:** el objeto más caro del catálogo es el Huevo de Dragón (`$145,000`); también destacan Élitros/Batería Armagedón (`$42,000`), plantilla de silencio (`$38,000`), mejora de inframundita (`$34,000`) y bloque de netherita (`$28,000`). Los precios de compra son fijos en el catálogo; no se multiplican por demanda.
- **Libros Encantados (28 opciones):** Remiendo I (`$12,000`), Afilado V (`$9,500`) y III (`$2,500`), Protección IV (`$8,500`) y II (`$2,000`), Irrompibilidad III (`$5,000`), Eficiencia V (`$7,500`) y III (`$2,000`), Fortuna III (`$6,500`), Saqueo III (`$7,000`), Toque de Seda I (`$5,500`), Poder V (`$8,000`), Infinito I (`$9,000`), Caída de Pluma IV (`$6,000`), Aspecto Ígneo II (`$5,000`), Llama I (`$4,500`), Conductividad I (`$4,500`), Lealtad III (`$5,000`), Propulsión Acuática III (`$6,500`), Disparo Múltiple I (`$5,000`), Perforación IV (`$4,000`), Paso Helado II (`$4,500`), Respiración III (`$4,000`), Agilidad Acuática I (`$3,500`), Velocidad de Alma III (`$6,000`), Sigilo Rápido III (`$7,500`), Atracción III (`$3,500`) y Suerte del Mar III (`$4,000`). Cada compra crea un `minecraft:enchanted_book` con el encantamiento y nivel indicados.
- **Reglas de reventa:** `SELL_RULES` se llena con los objetos del catálogo que tengan `sellPrice > 0` (561 reglas en la evaluación fuente, incluidas `minecraft:book` a `$3` y `minecraft:enchanted_book` a `$500`). Los objetos de las categorías ampliadas, Navidad, Pirotecnia Clandestina y Survival+ tienen `sellPrice: 0` y no son revendibles salvo la regla especial de libros encantados.

### Compra: flujo, precios, IVA y entrega

- **Apertura y navegación:** `/s:tienda` o `/s:shop` abre el menú principal con saldo actual, guía, búsqueda, botón por categoría, botón "Vender Materiales y Objetos" y salida. Un bloqueo en memoria `activeShopMenuPlayers` con ventana de 10 ticks evita abrir dos menús simultáneos del mismo jugador. Cada categoría pagina de 45 en 45 objetos (`SHOP_ITEMS_PER_PAGE = 45`).
- **Búsqueda:** `normalizeShopSearch` quita acentos/diacríticos, pasa a minúsculas y colapsa signos; `SHOP_SEARCH_ALIASES` traduce términos comunes (madera, pico, cofre, encantamiento, etc.), se prueban variantes de plural y, si no hay coincidencias directas, se usa distancia de edición (Levenshtein) de 1 o 2 caracteres según longitud de la consulta. Los resultados también se paginan de 45 en 45.
- **Cantidad y costo:** al seleccionar un objeto se abre un `ModalFormData` que pide la cantidad exacta; el texto debe cumplir `^[1-9]\d{0,3}$` (entero `1..9999`). `costo = floor(buyPrice) × cantidad`; el IVA se lee directamente de SQLite `currency_addon/world/tax_shop_buy_rate_v1` (si no es entero `0..100`, usa 5): `IVA = ceil(costo × tasa / 100)`; `costoFinal = costo + IVA`. Se rechaza si algún importe no es entero seguro, si `costoFinal > 2,147,483,647` o si el saldo disponible no alcanza.
- **Pago con efectivo o tarjeta de débito (`changeBalance`):**
  - Lee el scoreboard `money` (`readBalanceScore`). Si el saldo alcanza para el costo total, escribe el nuevo saldo en `money` con verificación de relectura y envía `currency:wealth_ping`.
  - Si el efectivo no alcanza, consulta `currency_addon` por jugador `bank_debit_card_enabled_v1` (verdadero si no existe). Si está activa y los ahorros (`bank_savings` del scoreboard o `bank_savings_v1` en SQLite como respaldo) son mayores o iguales al costo **completo**, descuenta los ahorros, escribe el nuevo valor en ambos soportes y emite `currency:sync_tx` con `action: "debit_adjust"`, `delta: -costo`, `after: nuevosAhorros`, `txType: "Tienda Débito"` y detalle. No divide el pago entre efectivo y ahorros: exige que una de las dos fuentes cubra todo el costo.
  - Si ninguna fuente cubre el costo, la compra se cancela.
- **Entrega y rollback:** tras cobrar, `giveItem` ejecuta `/give @s <tipo> <cantidad> [dataValue]` (con `dataValue` para camas y valores especiales de pociones; acepta prefijo `fcx:` cuando `CHRISTMAS_EVENT_ENABLED` y `minecraft:` en todos los casos, cantidad `1..9999`). Si el comando devuelve `successCount` 0 o falla, `refundShopPayment` devuelve el importe por la misma vía usada (efectivo con `changeBalance` o ahorros con evento `debit_adjust` de reembolso) y se revierte el ingreso a bóveda; si el reembolso falla se registra `[ECONOMY_CRITICAL]`. No se comprueba espacio libre antes de cobrar; el éxito de `/give` se considera entrega válida.
- **Lock de operación:** `beginEconomyOperation(player)` usa `player.id || player.name` en `activeEconomyOperations` para impedir compras/ventas simultáneas del mismo jugador; se libera en `finally`.
- **Libros encantados (`tryGiveEnchantedBook`):** aplica la misma tasa de IVA y el mismo lock; crea `minecraft:enchanted_book` con `EnchantmentTypes` y nivel, lo agrega al contenedor y, si sobra, lo suelta en la ubicación del jugador. Si el componente `minecraft:enchantable` no existe o falla la creación, reembolsa el importe. Registra la compra con `recordMarketSupply("minecraft:enchanted_book", -1)` y `logShopTransaction`.
- **Ingreso a bóveda:** tanto `openPurchaseQuantity` como `tryGiveEnchantedBook` llaman a `notifyCurrencyVaultDelta(costoFinal, "Venta Tienda", ...)`; esa función únicamente emite `currency:vault_tx` con `delta = costoFinal` (precio completo más IVA, no solo el impuesto), `logType`, `actor` y `details`. No escribe `bank_vault_funds` en SQLite ni `bank_vault` en scoreboard: `currency_addon` es el único que aplica el delta en la bóveda. En caso de rollback envía el delta negativo correspondiente.

### Venta: cupo horario, demanda dinámica, arancel y validaciones

- **Qué se puede vender:** `isPlainSellableItemStack` acepta un objeto si pertenece a `SELL_RULES` y no está en `BLOCKED_SELL_TYPE_IDS` (`minecraft:book`, `written_book`, `writable_book`, `tripwire_hook`, `dragon_egg`, `netherite_block`, `netherite_upgrade_smithing_template`, `elytra`, `trident`). `isCustomProtectedItem` rechaza objetos con `nameTag` no vacío, lore no vacío, lista `canDestroy`/`canPlaceOn`, encantamientos o daño de durabilidad distinto de 0; sin embargo, devuelve `false` de inmediato para `minecraft:enchanted_book`, por lo que cualquier libro encantado (incluso renombrado, con lore o dañado) es vendible a su precio base de `$500`. Cualquier error de inspección también protege el objeto. La **Semilla Sagrada** es la excepción especial: `minecraft:wheat_seeds` con nombre exacto `§6§lSemilla Sagrada` y lore exacto de dos líneas; se vende con clave propia `semilla_sagrada` a precio base `$300` y las semillas normales nunca consumen Semillas Sagradas.
- **Cupo global por hora UTC:** `SELL_HOURLY_PAYOUT_LIMIT = 20,000`. El estado por jugador se guarda en SQLite `shop_sell_quota_v5_hourly_global` como `{ hour: "YYYY-MM-DDTHH", payout }`; el reloj es UTC (`toISOString().slice(0,13)`). Si cambia la hora, el cupo se reinicia a 0 para el cálculo; cada venta exitosa suma el **total bruto** (`precio unitario × cantidad`) al cupo. Cada 400 ticks (20 s) se avisa a quienes tenían el cupo agotado en la hora anterior y ya pueden vender.
- **Precio base y demanda (`getItemBasePrice`, `getMarketDemandMultiplier`):** el precio base de venta es `semilla_sagrada = 300`, `minecraft:enchanted_book = 500` o `SELL_RULES.get(typeId).price`. El multiplicador se calcula con las unidades vendidas de ese ítem en la hora UTC actual almacenadas en `shop_addon/world/market_supply_hourly_v1`: `factor = min(1.0, max(0.60, 1.0 - (unidades / 2500) × 0.10))`; el precio final es `max(1, floor(base × factor))`. Cada venta registra `+cantidad` para la clave del objeto; cada compra registra `-cantidad` (las compras pueden compensar ventas y hacer subir el factor, pero nunca por encima de `1.0`, por lo que el precio de venta no supera el base). El catálogo de compra no usa este multiplicador.
- **Cantidad a vender:** el menú de venta agrega los objetos vendibles del inventario por tipo/clave (la Semilla Sagrada tiene clave separada) y muestra cantidad total, precio unitario vigente y unidades disponibles esta hora. El modal de cantidad tiene campo de texto (por defecto la cantidad permitida), slider `1..allowedNow` y toggle "vender todo"; si el texto cambia se valida con `^[1-9]\d{0,4}$` y se limita a la allowance recalculada. La allowance se calcula con `floor(cupoRestante / rule.price)` usando el precio base de la regla (no el precio dinámico), por lo que con multiplicador menor a 1 puede permitir una cantidad cuyo bruto supere el cupo restante.
- **Cobro y atomicidad:** antes de retirar objetos se comprueba que `efectivo + totalBruto <= MAX_OPERATIONAL_BALANCE (100,000,000)`. `takeItems` retira las unidades objetivo y verifica la lectura posterior de cada slot; si la cantidad retirada no coincide, restaura lo retirado con `restoreTakenItems` y cancela. Después guarda el cupo actualizado con verificación de relectura; si falla, restaura objetos. Calcula `arancel = floor(totalBruto × tasaVenta / 100)` leyendo `currency_addon/world/tax_shop_sell_rate_v1` (entero `0..100`, respaldo 5) y `neto = totalBruto - arancel`; acredita el neto con `changeBalance` (solo efectivo; no usa tarjeta de débito para cobrar ventas). Si la acreditación falla, revierte cupo y objetos. Finalmente, si hay arancel, envía el delta a la bóveda (`notifyCurrencyVaultDelta(arancel, "Retención Venta Tienda", ...)`), registra `recordMarketSupply(clave, cantidad)`, loguea la venta con `logShopTransaction` y `[ECONOMY_LOG] [SELL]`.
- **Mensaje de venta:** confirma cantidad, ítem, total neto y retención; el cupo se muestra en el menú de venta con el tiempo restante hasta el próximo cambio de hora UTC (`formatSaleQuotaTimeRemaining`).

### Búsqueda, NPC de comida y persistencia

- **Normalización y búsqueda:** `normalizeShopSearch` aplica NFD, elimina diacríticos, minúsculas y reemplaza no alfanuméricos por espacio; `shopSearchVariants` agrega formas sin plural `-s`/`-es` y alias de `SHOP_SEARCH_ALIASES`; `matchesShopSearch` exige todos los tokens de la consulta y `isShopTypoMatch` solo se usa como respaldo cuando la búsqueda directa no devuelve nada.
- **Máquina de Comida:** `/s:maquinacomida` (permiso `CommandPermissionLevel.Admin`) invoca un `minecraft:npc` en la posición del jugador, con `nameTag` "§e§lMáquina de Comida" y tag `npc_maquinacomida`. `world.afterEvents.playerInteractWithEntity` detecta ese tag y abre `openBuyCategory(player, 3)` (categoría Comida) 5 ticks después; no hay límite de NPCS ni comprobación de dueño.
- **SQLite V3 y claves:** `market_supply_hourly_v1` (mundo, JSON por hora UTC con conteo por ítem; solo conserva la hora actual, elimina horas anteriores al registrar), `shop_sell_quota_v5_hourly_global` (jugador, JSON `{hour, payout}`) y `shop_sell_quota_last_notice_v1` (jugador). El addon incluye el puente SQLite V3 y solicita sincronización al arrancar; también lee/escribe `currency_addon` (`bank_savings_v1`, `bank_debit_card_enabled_v1`, `tax_shop_buy_rate_v1`, `tax_shop_sell_rate_v1`) y los scoreboards `money` y `bank_savings`; no escribe `bank_vault_funds` ni `bank_vault` (solo notifica `currency:vault_tx`).
- **Legacy de dinero:** `getBalance` intenta borrar la propiedad SQLite `shop_addon/world/shop_money_tenths_<nombre>` (resto de una economía antigua); el efectivo depende exclusivamente de `money`.
- **Logs:** `[ECONOMY_LOG] [BUY]` y `[ECONOMY_LOG] [SELL]` por operación; errores con `ErrorReporter` local; `[ECONOMY_CRITICAL]` si falla un reembolso o reversión de bóveda.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack; la única entidad es el NPC vanilla de comida que se invoca por comando.

1. **Abrir la tienda:** ejecutar `/s:tienda` o `/s:shop`; también responde a los mensajes de chat `s:tienda`, `s:shop`, `!tienda`, `!shop` (y sus variantes con `/s:`) si la señal `world.beforeEvents.chatSend` está disponible, y a los `scriptevent` `s:shop`, `s:tienda`, `cmd:shop`, `cmd:tienda`, `cmd` con mensaje `tienda`/`shop`, o `!` con mensaje `tienda`/`shop`. Todos requieren jugador como `sourceEntity`.
2. **Comprar:** en el menú principal elegir una categoría (o buscar por nombre); seleccionar el objeto y escribir la cantidad `1..9999`; el sistema calcula costo + IVA, cobra con efectivo o tarjeta de débito y entrega los objetos con `/give`. Para libros encantados, abrir la categoría "Libros Encantados" y elegir la opción; se crea el libro encantado y se cobra precio + IVA.
3. **Vender:** pulsar "Vender Materiales y Objetos"; revisar cupo disponible de la hora UTC; elegir un objeto vendible del inventario, indicar cantidad o activar "vender todo"; se retiran los objetos, se retiene el arancel y se acredita el neto en efectivo.
4. **Invocar la Máquina de Comida:** un operador ejecuta `/s:maquinacomida`; al interactuar con el NPC se abre la categoría Comida para comprar.
5. **Configurar impuestos:** las tasas de IVA y arancel se cambian desde el panel del propietario de `currency_addon` (`/s:banco` con operador), que actualiza las claves SQLite que lee la tienda. El catálogo y los precios son constantes del script; no hay comando de administración de la tienda ni edición de precios en tiempo de ejecución.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:tienda` y `/s:shop` | `CommandPermissionLevel.Any`; solo jugadores (`sourceEntity`) | Abre el menú principal de la tienda tras 5 ticks |
| `/s:maquinacomida` | `CommandPermissionLevel.Admin`; solo jugadores | Invoca un NPC `minecraft:npc` con tag `npc_maquinacomida` en la ubicación del jugador; al interactuar abre la categoría Comida |
| Mensajes de chat `s:tienda`, `s:shop`, `!tienda`, `!shop`, `/s:tienda...`, `/s:shop...` | Cualquier jugador, solo si `world.beforeEvents.chatSend` existe y se puede suscribir | Cancela el mensaje y abre la tienda tras 5 ticks |
| `scriptevent s:shop`, `s:tienda`, `cmd:shop`, `cmd:tienda` | Requiere `sourceEntity` de tipo `minecraft:player` | Abre la tienda para el jugador emisor |
| `scriptevent cmd` con mensaje `tienda`/`shop`, o `scriptevent !` con mensaje `tienda`/`shop` | Requiere `sourceEntity` de tipo `minecraft:player` | Abre la tienda para el jugador emisor |
| `playerInteractWithEntity` sobre NPC con tag `npc_maquinacomida` | Cualquier jugador | Abre la categoría Comida |

- No hay comandos de compra/venta directos por chat; toda la operación comercial se realiza por formularios UI. No hay comando para fijar precios, cupos, tasas ni catálogo; las tasas se administran en `currency_addon`.
- Los comandos custom se registran en `system.beforeEvents.startup` con `customCommandRegistry`; si el registro falla se captura el error y se registra en consola.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.1` (UUID `d86f7881-8b9a-4c9f-8dfa-3f9cfb9f9e2f`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`. `safeOpenForm` valida validez del jugador, reintenta `UserBusy` hasta 5 veces cada 10 ticks y captura cancelaciones; además se parchean los prototipos de `.show()` de los tres formularios para reintentar `UserBusy` hasta 5 veces cada 5 ticks.
- **Dependencia del catálogo:** `currency`.
- **Contratos verificados con `currency_addon` y otros packs:**
  - Scoreboards `money` (efectivo) y `bank_savings` (ahorros); propiedades SQLite `currency_addon` por jugador `bank_debit_card_enabled_v1` y `bank_savings_v1`, y claves de mundo `tax_shop_buy_rate_v1` y `tax_shop_sell_rate_v1`. Desde v1.20.1 no lee ni escribe `bank_vault_funds`/`bank_vault`.
  - Emite `currency:sync_tx` (`debit_adjust` al pagar/reembolsar con tarjeta y `tx_log` para registrar compras/ventas), `currency:wealth_ping` tras cambios de saldo y `currency:vault_tx` por ingresos/retenciones/reembolsos de bóveda; este último es solo una notificación y `currency_addon` aplica el delta una vez.
  - Comparte el patrón de tarjeta de débito usado por `survival_world_addon`, `survival_rpg_addon` y `survival_utility_addon` (propiedad `bank_debit_card_enabled_v1` y lectura/escritura de `bank_savings` + `bank_savings_v1`).
- **Persistencia:** SQLite V3 bajo `shop_addon` (`market_supply_hourly_v1` mundo; `shop_sell_quota_v5_hourly_global` y `shop_sell_quota_last_notice_v1` jugador) con handshake `sqlite:*` y rechazo de eventos de jugador. No hay estado de negocio en `setDynamicProperty`.
- **Inventario y vanilla:** la compra normal se entrega con el comando `/give @s` y la venta retira del contenedor `minecraft:inventory`; los libros encantados se crean con `ItemStack` y `EnchantmentTypes`; no se consultan zonas de `protection_addon` ni el estado de combate/anticheat para abrir la tienda o comerciar.

## Notas de versión

- Versión actual del manifiesto: `1.0.1`, min_engine `1.26.0`; descripción del manifiesto: "Tienda interactiva con Interfaz Gráfica (UI)".
- No existen archivos de changelog por addon; los datos de catálogo, precios y flujos corresponden al `main.js` y manifiesto vigentes.
- **Hotfix v1.20.1 (2026-12-15):** `notifyCurrencyVaultDelta` deja de escribir directamente `bank_vault_funds`/`bank_vault` y solo emite `currency:vault_tx`; `currency_addon` aplica el delta una única vez, eliminando el doble crédito en bóveda.
- **Discrepancias y observaciones detectadas en código:**
  - La guía de la tienda habla de "cuotas diarias" de venta, pero el código aplica un cupo global de `$20,000` por **hora UTC**; además sugiere encantar herramientas sostenidas en la mano, pero la categoría de encantamientos solo vende libros encantados para aplicar con yunque.
  - `openShopMainMenu` llama a `cleanupOldDailyLogs()` dentro de un `try/catch`; esa función no está definida en el archivo, por lo que el error se captura silenciosamente en cada apertura.
  - `SELL_RULES.set("minecraft:book", { price: 3 })` queda inutilizable porque `BLOCKED_SELL_TYPE_IDS` contiene `minecraft:book` y `isSellableTypeId` lo rechaza antes de consultar la regla.
  - La allowance de venta usa `rule.price` base en `floor(cupoRestante / rule.price)`, mientras el pago se calcula con el precio dinámico reducido por demanda; con multiplicador menor que 1, la cantidad permitida puede producir un bruto que supere el cupo restante de `$20,000`.
  - En la compra con tarjeta de débito se exige que los ahorros cubran el costo completo; no se combina efectivo y ahorros aunque `getEffectivePurchaseBalanceForShop` calcula `maxSinglePayment = max(efectivo, ahorros)` y la UI sugiere un disponible conjunto.
  - La compra no verifica espacio libre en inventario antes de cobrar; si `/give` reporta éxito, se considera entregado (puede soltar sobrantes según el comportamiento de BDS), y el reembolso solo ocurre cuando el comando falla o el libro encantado no se puede crear.
  - El ingreso a bóveda por compra envía el importe total (`precio + IVA`), no solo el impuesto, como `delta` de `currency:vault_tx`; desde v1.20.1 no hay escritura directa de la bóveda y `currency_addon` aplica el delta una sola vez, pero el monto completo de la venta se contabiliza en la bóveda. El arancel de venta usa el mismo contrato de evento único.
  - La guía menciona ítems "sin metadata" y "sellPrice" de catálogo, pero la lista `SELL_RULES` incluye objetos con `sellPrice` 0 que nunca se añaden y bloquea nombres/lore/encantamientos/duración dañada; los objetos `fcx:*` no son revendibles.
  - El listener de chat usa `world.beforeEvents.chatSend` de forma opcional; si la build no lo expone, los atajos de chat `s:tienda`/`!tienda` no funcionan, aunque los comandos custom y los scriptevents sí.
  - El catálogo se valida con `new ItemStack` al construir supervivencia, por lo que la cifra de 1,517 entradas es la del catálogo fuente en entorno sin restricciones y puede ser menor en una build concreta de BDS.
