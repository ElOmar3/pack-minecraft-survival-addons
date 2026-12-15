---
slug: currency
name: Virtual Currency Addon
version: 1.0.1
category: Economía
status: estable
packs: [BP]
bpUuid: "c11e64f8-0b3c-4f8f-95f0-2f4f1f67b5e2"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/currency_addon"]
dependencies: ["auction-house", "clans", "protection", "survival-world"]
lastUpdated: 2026-12-15
---

# Virtual Currency Addon

> Virtual Currency v1.0.0: moneda money en scoreboard con banca (ahorros, préstamos, plazos fijos, bolsa, cheques, CBU, facturas y contratos), impuestos configurables, ranking de riqueza, SQLite V3 y API currency:*.

## Qué añade

- **Economía central del servidor en un Behavior Pack:** `scripts/main.js` (5991 líneas), `scripts/EconomyLogic.js` (337 líneas de lógica pura exportable y probada por `tools/test-economy-audit.js`) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades ni Resource Pack.
- **Moneda única basada en scoreboard:** objetivo `money` con símbolo `$`, mostrado en la lista de jugadores (pausa) en orden descendente y sincronizado con SQLite V3. Un jugador nuevo sin puntuación en `money` tiene saldo `$0`; el addon no concede saldo inicial ni bonificación de primera entrada.
- **Banca general completa:** cuenta de ahorros con interés diario y saldo mínimo, depósitos y retiros, préstamos con score crediticio, plazo fijo, tarjeta de débito, banca de clan, bolsa de valores de 4 sectores, cheques al portador, nómina, CBU/alias, facturación, tarjetas de regalo, contratos de contratistas, fondos destinados y panel administrativo para operadores.
- **Sistema fiscal y de transparencia:** IVA de tienda, arancel de venta, ITF de transferencias, impuesto diario a la riqueza y predial calculado con las zonas protegidas de `protection_addon`; la recaudación se reparte entre bóveda central y cuatro fondos públicos con libro de hacienda y portal de transparencia.
- **Ranking de riqueza unificado:** índice `wealth_index_v1` con efectivo, ahorros, plazo fijo, acciones y pagos offline pendientes; top 10 en `/s:baltop`, top 4 en sidebar y modo anónimo opcional.
- **API de integración por `scriptevent`:** consume `currency:sync_tx`, `currency:vault_tx` y `currency:wealth_ping` de otros addons (rechazando siempre eventos originados por jugadores) y atiende comandos de jugador por el canal `cmd`.
- **Persistencia SQLite V3:** todas las claves de negocio usan el puente `__sqlite_*` con protocolo `sqlite:*`; no se usan `setDynamicProperty`/`getDynamicProperty` para estado económico.

## Mecánicas clave

### Moneda, símbolo, saldos iniciales y topes

- **Objetivo de scoreboard:** `world.scoreboard.getObjective("money")` o se crea con nombre visible `§e$ Dinero`; se fija en `DisplaySlotId.List` con `ObjectiveSortOrder.Descending`. El símbolo mostrado en todos los mensajes y UI es `$`.
- **Lectura y escritura (`getScore` / `setScore`):** `getScore` sanea el valor a entero `0..2,147,483,647`; `setScore` rechaza valores no seguros, negativos o mayores que `MAX_SCOREBOARD_BALANCE = 2,147,483,647`, escribe con identidad de jugador o nombre como respaldo, relee para confirmar y programa la actualización del índice de riqueza y la sidebar. Si la escritura no coincide con lo leído, registra `[ECONOMY_TX] REJECT write_mismatch`.
- **Topes numéricos:** `MAX_TRANSACTION_AMOUNT = 1,000,000` (delta máximo por operación en `addScore` y precio máximo de cheques, facturas, gift cards, sueldos, nóminas y aportes), `MAX_OPERATIONAL_BALANCE = 100,000,000` (tope operativo de altas y depósitos) y `MAX_SCOREBOARD_BALANCE = 2,147,483,647` (límite duro del scoreboard).
- **`addScore(player, amount, reason)`:** exige entero seguro con valor absoluto hasta `1,000,000`; rechaza si un alta supera `MAX_OPERATIONAL_BALANCE`; si `setScore` falla devuelve `false`; registra `[ECONOMY_TX] COMMIT` con saldo anterior y posterior.
- **`setScore` vs `addScore`:** varias rutas de retiro o canje usan `setScore` y solo respetan el límite duro del scoreboard (por ejemplo retiros de ahorros, retiro de reservas de bóveda, canje de gift cards y algunas escrituras de terceros), mientras que las altas normales pasan por `addScore` o validaciones propias de `100,000,000`.
- **Saneamiento de montos (`EconomyLogic.validateStrictMoneyAmount`):** acepta enteros o cadenas con separadores de miles consistentes (`1,000`, `1.000` o `1 000`), rechaza decimales, `NaN`, booleanos y valores fuera de rango; `sanitizeStoredMoney` redondea hacia abajo a entero no negativo para valores almacenados.
- **Historial de cuenta:** cada cuenta del registro global conserva hasta 5 movimientos recientes (`timestamp`, `type`, `amount`, `details`); la UI `/s:banco` → "Mis Transacciones" muestra esos últimos 5.

### Transferencias entre jugadores y canales de pago

- **Comando `/s:pay <jugador> <cantidad>` (alias `/s:pagar`):**
  - Solo jugador; busca objetivo online por nombre exacto o coincidencia parcial única; rechaza auto-transferencia; cantidad entera `1..1,000,000`.
  - `transferScore(source, target, amount, "player_pay")` usa lock en memoria `activeMoneyTransfers` por `player.id || player.name` para impedir operaciones simultáneas; comprueba saldo de origen, saldo disponible menos bloqueo de préstamo, que el destino no supere `100,000,000` y aplica el ITF vigente.
  - **ITF por defecto 2%:** `taxAmount = floor(amount * (tax_transfer_rate_v1 / 100))`; el destino recibe `amount - taxAmount`. El impuesto se envía a los fondos públicos con `depositTaxRevenue(taxAmount)` y se registra en el historial de origen y destino.
  - Debita primero al origen y acredita después al destino; si la acreditación falla intenta revertir el débito al saldo original (`rollback_failed` si tampoco puede). Los mensajes al remitente y destinatario muestran el monto bruto aunque el destinatario reciba el neto.
- **Bloqueo de dinero de préstamo (`getLoanTransferLock`):** si el jugador tiene deuda activa, la propiedad `bank_loan_transfer_lock_v1` reserva el capital prestado; `getAvailableTransferBalance = max(0, saldo - lock)`. Se aplica en `/s:pay`, transferencia por CBU/alias, emisión de cheques y pago de facturas. Se libera en forma proporcional con cada amortización automática o manual; al liquidar la deuda se borra la propiedad.
- **Transferencia por CBU o alias (UI del banco):**
  - **CBU:** número de 6 dígitos derivado de un hash de `player.name` (`bank_cbu_v1`); se persiste por jugador.
  - **Alias:** por defecto el nombre en minúsculas; el jugador puede cambiarlo a 3–16 caracteres `[a-z0-9._]`; se rechaza si otro registro ya lo usa (`bank_alias_v1`).
  - La transferencia rápida busca cuenta por nombre, CBU o alias en el registro global y entre jugadores online; valida monto `1..1,000,000`, saldo en mano, disponible sin préstamo, destino distinto y aplica el mismo ITF. Si el destinatario está online, acredita su scoreboard; si está offline, llama a `creditOfflineCashToRegistry` y suma el neto a `pendingCash` del registro global (sin clave por jugador).
- **Entrega de dinero offline (`applyPlayerSpawnBankSync`):** al entrar el jugador entrega `pendingCash` en fragmentos de hasta `1,000,000` con `addScore`; si el saldo operativo lo bloquea, detiene la entrega y conserva el remanente. El efectivo offline no vence; al liberar saldo puede entregarse en un siguiente spawn.
- **Pagos por otros subsistemas:** las facturas pagan al emisor online o dejan `pendingCash`; los contratos de contratistas pagan desde fondos públicos online o dejan `pendingCash`; la venta de subastas deja sus ganancias en la clave propia `auction_pending_proceeds_v1` (no en `pendingCash`); las transferencias de gremio, gift cards y cheques usan el scoreboard directamente.

### Impuestos, comisiones y distribución de recaudación

Los valores se leen con `getSharedValue(key, default)`, que prioriza el objetivo de scoreboard `bank_vault` (clave indicada) y usa SQLite `currency_addon/world/<key>` como respaldo. `setSharedValue` escribe ambos destinos (scoreboard acotado a 2,147,483,647 y SQLite con `immediate: true`).

| Concepto | Clave de tasa / umbral | Valor por defecto | Cálculo y momento de cobro |
|---|---|---:|---|
| IVA de compra en tienda | `tax_shop_buy_rate_v1` | 5% | Lo cobra `shop_addon` al comprar: `ceil(costo × tasa / 100)`; `currency` guarda la tasa y la configura desde el panel admin |
| Arancel de venta en tienda | `tax_shop_sell_rate_v1` | 5% | Lo retiene `shop_addon` al vender: `floor(ganancia × tasa / 100)` |
| ITF de transferencias | `tax_transfer_rate_v1` | 2% | `floor(monto × tasa / 100)` en `/s:pay` y transferencia por CBU/alias |
| Impuesto a la riqueza | `tax_wealth_threshold_v1` / `tax_wealth_rate_v1` | $100,000 / 0.1% diario | Cada 24 h por jugador, si `efectivo + ahorros > umbral`: `floor(total × tasa / 100)`, cobrado de efectivo y luego de ahorros |
| Impuesto predial | `tax_predial_rate_v1` | 0.05 por bloque diario | Cada 24 h: suma el área horizontal de zonas no admin cuyo `owner` coincide con el jugador en `protection_addon/world/protecciones_db` y cobra `floor(área × tasa)` de efectivo y luego ahorros |
| Comisión de préstamo | Constante `LOAN_INTEREST_RATE` | 5% | Se suma a la deuda al solicitar: `deuda = floor(principal × 1.05)` |
| Refinanciamiento | Cálculo fijo | 2% | `fee = floor(deuda × 0.02)`; la deuda refinanciada es `deuda + fee` |
| Apertura de plazo fijo, cheques, facturas, gift cards, transferencias internas de banco | No aplica | 0% | Sin comisión en el código; la rentabilidad del plazo fijo es el interés pactado |

- **Panel de impuestos del operador:** permite editar IVA compra, arancel venta e ITF en rango `0..50` (se redondean a entero al guardar), umbral de riqueza entero `0..100,000,000`, tasa de riqueza `0..5%` y tasa predial `$0..10` por bloque. Las tasas de riqueza y predial se guardan además escaladas por 1000 en `tax_wealth_rate_v1_scaled` y `tax_predial_rate_v1_scaled` para la UI.
- **Distribución de impuestos internos (`depositTaxRevenue`):** de cada cobro de ITF, riqueza o predial reparte `40%` a la bóveda central (`bank_vault` / `bank_vault_funds`), `25%` a Obras y Construcción (`bank_fund_construction`), `15%` a Eventos y Recompensas (`bank_fund_events`), `10%` a Reserva Económica (`bank_fund_reserve`) y el remanente (aproximadamente `10%`) a Servicios y Bienestar (`bank_fund_social`). Registra una entrada "Recaudación Fiscal" en `bank_public_hacienda_ledger_v1` (máximo 30 entradas en este addon).
- **Impuestos de tienda:** el IVA de compra y el arancel de venta los aplica `shop_addon` leyendo directamente `currency_addon/world/tax_shop_buy_rate_v1` y `tax_shop_sell_rate_v1`; `shop_addon` notifica el ingreso o reembolso con `currency:vault_tx` y `currency_addon` aplica el delta en la bóveda central.

### Banco General: ahorros, intereses y niveles de cuenta

- **Depositar ahorros:** monto `1..100,000,000`; requiere efectivo suficiente; rechaza si `ahorros + monto > 100,000,000`; descuenta efectivo, actualiza ahorros en SQLite y scoreboard, suma el monto a la bóveda (`bank_vault_funds`), inicializa el cooldown de interés si no existía y actualiza `bank_min_savings_v1`.
- **Retirar ahorros:** monto `1..100,000,000`; exige liquidez en bóveda (`vaultFunds >= monto`), ahorros suficientes y que `efectivo + monto <= 2,147,483,647`; acredita efectivo, reduce ahorros y bóveda, y fija `bank_skip_repay_until = now + 3000 ms` para que la deducción automática de préstamo no consuma el retiro inmediato.
- **Doble representación de ahorros:** `bank_savings_v1` por jugador en SQLite y objetivo `bank_savings` en scoreboard. `readLiveSavings` prefiere el scoreboard si tiene un valor finito y usa SQLite como respaldo; `setPlayerBankDetails` escribe ambos, actualiza el registro global y sincroniza el índice de riqueza.
- **Interés diario:** un bucle cada 100 ticks (5 segundos) revisa a los jugadores online; si tienen ahorros y pasaron 24 h desde `bank_interest_cooldown_v1`, calcula el interés sobre `bank_min_savings_v1` (saldo mínimo mantenido en el período) usando `global_bank_interest_rate_v1` (por defecto `1.5%` diario). El pago es `min(vaultFunds, min(5000, floor(minSavings × tasa / 100)))`, se abona a ahorros y se descuenta de la bóveda; si la bóveda está en cero avisa que no pudo pagar intereses. Tras el pago reinicia el cooldown y fija `bank_min_savings_v1` al nuevo saldo.
- **Tasas de interés:** el operador puede cambiarlas entre `0%` y `10%` diario desde el panel del propietario; se guardan en `currency_addon/world/global_bank_interest_rate_v1` (SQLite, sin opción `immediate`).
- **Niveles de cuenta (`getAccountTier`, según ahorros en vivo):**

| Nivel | Umbral de ahorros | Límite base de préstamo | Bono de interés declarado | Descuento ITF declarado |
|---|---:|---:|---:|---:|
| Estándar | menos de $50,000 | $50,000 | 0.0% | 1.0 (sin descuento) |
| Preferencial | $50,000 a $199,999 | $150,000 | 0.5% | 0.75 |
| Empresarial / VIP | $200,000 o más | $500,000 | 1.0% | 0.5 |

- **Uso real de los niveles:** `getAccountTier` alimenta el límite base de préstamo (`maxLoan`) y la tasa mostrada en el menú del banco (`tasa + interestBonus`). El bono de interés no se suma en el cálculo real del interés diario y `itfDiscount` no se aplica en ninguna transferencia. El botón "Rangos y Beneficios de Cuenta" abre `openBankTierInfoDialog` (implementado en v1.20.1), que muestra el nivel actual y los tres niveles con sus umbrales, límites de préstamo, bonos de tasa y descuentos ITF configurados.
- **Estadísticas y salud económica:** `/s:banco` → "Estadísticas de la Economía" suma efectivo, ahorros, inversiones/pendientes, deuda y bóveda del índice de riqueza. "Salud Económica e Inflación" calcula masa monetaria (`efectivo + ahorros + inversiones + bóveda + fondos destinados`), riqueza promedio por cuenta, riesgo de inflación `min(100, floor(promedio / 200000 × 100))` y estado `ESTABLE` (<40%), `INFLACIÓN MODERADA` (40–74%) o `HIPER-INFLACIÓN` (75% o más) con una recomendación textual; no modifica tasas automáticamente.

### Préstamos, score crediticio y plazo fijo

- **Score crediticio (`getPlayerCreditData`):** base 500; suma `min(150, floor(ahorros / 2000))`; suma `min(150, préstamos_cancelados × 25)`; resta 100 si hay deuda vencida (`préstamo > 0`, `dueDate > 0`, `now > dueDate`); se acota a `300..850`. Clasificación: 750 o más `EXCELENTE (VIP)`, 650 o más `BUENO`, 550 o más `REGULAR`, el resto `DEFICIENTE`. `maxLimit = floor(tier.maxLoan × score / 500)`.
- **Solicitud de préstamo:** solo si no hay préstamo activo; el monto debe ser entero `1..100,000` (el validador usa `MAX_LOAN_AMOUNT × 2`, con `MAX_LOAN_AMOUNT = 50,000`), no superar `maxLimit` y existir liquidez en bóveda (`vaultFunds >= monto`). Se acredita el principal en efectivo, se registra la deuda `floor(principal × 1.05)`, vencimiento a 7 días (`bank_loan_due_date_v1`), bloqueo de transferencia por el principal (`bank_loan_transfer_lock_v1`), pausa de deducción automática de 3 segundos y se descuenta el principal de la bóveda.
- **Deducción automática:** cada 100 ticks compara el efectivo actual con el último saldo observado (`playerLastMoneyMap`); si hay deuda, el efectivo aumentó y pasó `bank_skip_repay_until`, cobra `min(deuda, floor(ganancia × 0.20))` del efectivo, reduce deuda y bloqueo, suma el pago a la bóveda y registra "Deducción Préstamo (Auto)". El control es por variación de saldo en mano detectada cada 5 segundos, no por una nómina diaria.
- **Amortización manual:** monto `1..100,000,000`, exige efectivo suficiente para el monto escrito y paga `min(deuda, monto)`; reduce deuda y bloqueo, suma a la bóveda y, si la deuda llega a 0, incrementa `bank_loans_repaid_count_v1`, borra vencimiento y avisa. No cobra comisión adicional.
- **Refinanciamiento:** exige escribir `ACEPTAR`; aplica comisión del `2%` sobre la deuda actual, suma la comisión a la deuda y fija un nuevo vencimiento a 7 días desde ahora (reemplaza el anterior).
- **Deuda vencida:** el código solo penaliza el score crediticio y muestra el estado "DEUDA VENCIDA"; no ejecuta embargo, cargo automático punitivo ni bloqueo de cuenta por mora.
- **Plazo fijo (`bank_cd_data_v1`, uno activo por jugador):**

| Plazo | Rendimiento diario | Ganancia total | Retorno al vencimiento |
|---|---:|---:|---:|
| 3 días | 3.0% | `floor(monto × 0.03 × 3)` | monto + ganancia |
| 7 días | 4.0% | `floor(monto × 0.04 × 7)` | monto + ganancia |
| 14 días | 5.0% | `floor(monto × 0.05 × 14)` | monto + ganancia |

- El monto del plazo fijo es `1..100,000,000` y no puede superar el efectivo en mano; se descuenta del efectivo. Al vencer se cobra con `addScore(amount + ganancia)`. La cancelación anticipada devuelve solo el capital, sin intereses. El índice de riqueza valora el plazo fijo por su capital (`computeFixedDepositValue`), no por intereses devengados.
- **Gestión administrativa de deudas:** el panel del propietario lista deudores del registro global, permite condonar la deuda (pone préstamo en 0 y limpia bloqueo/vencimiento del jugador online; en offline actualiza el registro y recalcula riqueza) y fijar la deuda manualmente (`0..100,000,000`).

### Bolsa de Valores, cheques y otros servicios

- **Bolsa de Valores (`bank_stocks_market_v1` y `bank_player_stocks_v1`):** cuatro sectores con precio base, mínimo y máximo: Minería y Gemas (`105`, `60..180`), Agricultura y Granja (`98`, `55..165`), Construcción y Bienes (`112`, `65..195`) y Comercio y Logística (`102`, `60..175`). El precio se actualiza cada 5 minutos si corresponde (`STOCK_MARKET_UPDATE_INTERVAL_MS = 300000`; el intervalo de comprobación es de 1200 ticks), con oscilación aleatoria de `-3%..+3%`, reversión a la media del `1.25%` de la brecha con el precio base, variación total acotada a `-4%..+4%` y límites por sector; se persiste en SQLite y se inicializa tras la hidratación.
- **Operativa de acciones:** comprar acepta cantidades con sufijos `k`, `m`, `b` (`1k = 1,000`), calcula costo `cantidad × precio` con relectura de cotización, paga primero con efectivo y el remanente con ahorros (sin comisión), rechaza si supera `100,000,000` o el disponible total, y suma acciones al portafolio. Vender exige acciones suficientes, calcula ganancias con el precio vigente, rechaza si efectivo + ganancias supera `100,000,000` o el límite seguro, descuenta acciones y acredita efectivo; revierte el portafolio si falla la acreditación. El valor del portafolio se calcula como `acciones × precio` por sector para el ranking.
- **Cheques al portador:** se emiten desde el banco como `minecraft:paper` apilable con nombre `Cheque al Portador ($monto)`, lore de emisor, sello `Válido para cobro en el Banco General.` e ID único `CHK-...`; monto `1..1,000,000`, requiere efectivo y disponible sin préstamo, y al menos 1 slot libre en inventario. El emisor pierde el monto del scoreboard y el cheque puede cobrarlo cualquier portador en el banco.
- **Cobro de cheques:** valida `typeId`, nombre, sello de lore y ID; si el ID existe en `bank_redeemed_checks_v1` rechaza el duplicado. Los cheques legados sin ID se aceptan solo si tienen exactamente 2 líneas de lore esperadas, sello y `amount === 1`. El registro de cheques cobrados guarda el ID con timestamp, poda a 90 días y máximo 2000 entradas; si no puede persistir el registro antes de acreditar, cancela el cobro. Descuenta 1 unidad del inventario, acredita con `addScore` y revierte el ítem/marca si falla la acreditación.
- **Nómina de sueldos (`bank_payrolls_v1`):** el menú permite registrar un contrato diario `{id, employer, employee, amount, lastPaid}` eligiendo un empleado online y monto `1..1,000,000`, y cancelar contratos propios como empleador. No existe en el código un bucle que pague las nóminas; el registro se guarda pero no se ejecuta automáticamente.
- **Tarjeta de débito (`bank_debit_card_enabled_v1`):** activada por defecto si la propiedad no existe; el botón del banco la alterna y guarda el booleano por jugador. `shop_addon`, `survival_world_addon`, `survival_rpg_addon` y `survival_utility_addon` leen esta propiedad para permitir pagos desde ahorros cuando el efectivo no alcanza.
- **Banca de clan (`bank_clan_accounts_v1`):** `getClanBankContext` consulta el sistema real de clanes: lee `clans_addon/world/clans_db` y `clans_addon` jugador `clan_key`, resuelve el clan por clave o por nombre y considera líder únicamente a quien coincide con `clan.owner` (con respaldo legacy `clan.leader`). Si no hay datos de clanes disponibles, usa un respaldo seguro basado en los tags `clan:<nombre>`/`clan_<nombre>` y `clan_leader`/`clan_lider`, sin nombres propios hardcodeados; sin clan usa `"General"`. Cualquier miembro puede depositar desde su efectivo; solo el líder puede retirar, y ambos flujos revalidan el contexto de clan al confirmar el modal. Guarda saldo e historial de hasta 5 movimientos por clan.

### Facturación, tarjetas de regalo, CBU/alias y contratos públicos

- **Facturación (`bank_invoices_registry_v1`):** un jugador emite una factura a otro jugador online por monto `1..1,000,000` y concepto libre. El registro tiene TTL de 30 días para pendientes (pasan a `expired`) y 30 días para historial resuelto, límite de 1000 entradas (descarta primero las terminales más viejas) y purga cada 12000 ticks y al emitir. El receptor paga (sin comisión ni impuesto, requiere efectivo y disponible sin préstamo, revalidando estado y saldo) o rechaza; al pagar, el emisor online recibe el monto o se acumula en `pendingCash`; se registra historial en ambas partes.
- **Tarjetas de regalo (`bank_gift_cards_registry_v1`):** crear una tarjeta consume del efectivo un monto `1..1,000,000` y genera un código `GIFT-XXXX-XXXX`; el canje busca el código en mayúsculas, rechaza códigos inexistentes o ya canjeados (`redeemedBy`), acredita el monto con `setScore` y marca `redeemedBy`/`redeemedAt`. Sin caducidad, sin comisión y sin límite operativo de 100,000,000 en el canje.
- **Fondos Destinados:** cuatro fondos públicos (`construction`, `events`, `reserve`, `social`) con claves `bank_fund_*`; cualquier jugador puede aportar `1..1,000,000` desde su efectivo; los operadores pueden transferir de bóveda a fondo, desembolsar a un jugador online, ajustar el saldo manualmente (`0..100,000,000`) y crear/gestionar contratos.
- **Contratos de contratistas (`bank_contractor_contracts_v1`):** el operador elige contratista (nombre online o registrado), fondo de origen, monto por cuota `1..1,000,000`, frecuencia (5, 15, 30, 60, 120 o 1440 minutos), total de cuotas `1..1000`, garantía/escrow final (activada por defecto) y título. `processScheduledContractorPayments` se ejecuta en el mantenimiento cada 200 ticks y paga una cuota por contrato activo cuando vence el intervalo; cada pago descuenta del fondo y acredita al contratista online o a `pendingCash`. La primera cuota se intenta pagar al crear el contrato. Si la cuota final tiene escrow activo y no está aprobada, el contrato pasa a `escrow_pending` hasta que un operador libere la garantía; se puede forzar cuota, pausar, reanudar, cancelar o eliminar el registro.
- **Portal de Transparencia:** muestra bóveda central, los cuatro fondos, patrimonio público total y las últimas 10 entradas del libro `bank_public_hacienda_ledger_v1`; incluye acceso a las leyes de impuestos.

### Ranking de riqueza, top y sidebar

- **Índice de riqueza (`wealth_index_v1`):** cada entrada guarda `key`, `lastName`, `playerId`, `cash`, `savings`, `fixedDeposit`, `stocksValue`, `offlinePending`, `loan`, `hidden`, `updatedAt` y `totalWealth = cash + savings + fixedDeposit + stocksValue + offlinePending` (el préstamo no se resta del patrimonio total; se muestra aparte como deuda). El índice se normaliza y deduplica por clave y `playerId`; `getLiveRankedWealthRows` fusiona el registro global, los pendientes offline y los jugadores online en vivo.
- **Pendientes offline considerados en el ranking:** además de `pendingCash` del registro de cuentas, lee `survival_world_addon/world/offline_payouts_db` (campo `totalAmount`) y `auction_house_addon/world/auction_pending_proceeds_v1` (campo `amount`).
- **Orden del ranking:** `totalWealth` descendente, luego `savings` descendente y luego nombre ascendente. `buildRankedWealthList` permite límite y excluir ceros; el ranking incluye cuentas con riqueza cero por defecto.
- **Comandos y UI:** `/s:baltop`, `/s:ricos` y `/s:topdinero` abren el Top 10 con desglose de efectivo, banco, inversiones/pendientes y deuda, y muestran la posición propia; el botón de privacidad alterna `hidden` para mostrarse como `[Anónimo]` sin salir del ranking (`bank_hide_from_leaderboard_v1`, registro global e índice). `/s:banco` abre el menú general.
- **Sidebar (`money_top`):** `refreshTopMoneySidebar` muestra top 4 de riqueza (anónimos como `Anónimo`) más la fila de bóveda, título `BANCA | N ON`; si `CHRISTMAS_EVENT_ENABLED` es verdadero (constante actual en `true`), rota cada 240 ticks (12 segundos) entre `BANCA` y `BASTONES`, donde `BASTONES` muestra top 5 con puntaje positivo de `fcx_bastones_top`. La actualización usa firma para evitar reescribir si no cambió, se ejecuta en el mantenimiento cada 200 ticks, al salir un jugador y tras cambios de saldo/riqueza. El objetivo `money` se muestra además en la lista de pausa.

### Persistencia SQLite V3 y contratos `scriptevent`

- **Puente SQLite V3:** el addon registra el listener `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync` y `sqlite:sync_complete`, rechazando eventos con `sourceEntity.typeId === "minecraft:player"`. Solicita sincronización del addon `currency_addon` al arrancar con reintentos a los 20, 120 y 400 ticks y modo degradado tras ~200 ticks (10 s) sin demonio. `applyPlayerSpawnBankSync` reintenta hasta 24 veces cada 10 ticks si el almacenamiento no está listo.
- **Claves de mundo en `currency_addon`:** `bank_accounts_registry_v2` (registro normalizado de cuentas con `displayName`, `playerId`, `savings`, `loan`, `pendingCash`, `cashMigratedV2`, `cbu`, `alias`, `hidden`, `lastUpdate`, `history`), `wealth_index_v1`, `bank_vault_funds`, `bank_fund_construction`, `bank_fund_events`, `bank_fund_reserve`, `bank_fund_social`, `tax_shop_buy_rate_v1`, `tax_shop_sell_rate_v1`, `tax_transfer_rate_v1`, `tax_wealth_threshold_v1`, `tax_wealth_rate_v1`, `tax_wealth_rate_v1_scaled`, `tax_predial_rate_v1`, `tax_predial_rate_v1_scaled`, `global_bank_interest_rate_v1`, `bank_stocks_market_v1`, `bank_clan_accounts_v1`, `bank_redeemed_checks_v1`, `bank_payrolls_v1`, `bank_invoices_registry_v1`, `bank_gift_cards_registry_v1`, `bank_contractor_contracts_v1` y `bank_public_hacienda_ledger_v1`. La clave `economy_remediation_clean_export` pertenece a remediaciones históricas del servidor original; en la exportación limpia el mapa de deducciones está vacío y no aplica cargos.
- **Claves por jugador en `currency_addon`:** `bank_savings_v1`, `bank_loan_v1`, `bank_loan_transfer_lock_v1`, `bank_loan_due_date_v1`, `bank_loans_repaid_count_v1`, `bank_skip_repay_until`, `bank_min_savings_v1`, `bank_interest_cooldown_v1`, `bank_wealth_tax_cooldown_v1`, `bank_predial_tax_cooldown_v1`, `bank_cd_data_v1`, `bank_debit_card_enabled_v1`, `bank_player_stocks_v1`, `bank_cbu_v1`, `bank_alias_v1` y `bank_hide_from_leaderboard_v1`.
- **Scoreboards compartidos:** `money` (saldo), `bank_savings` (ahorros), `bank_vault` (bóveda y tasas/fondos compartidos), `money_top` (sidebar), lectura de `fcx_bastones_top`. `emission_day` y `emission_earned` son contratos usados por otros addons de recompensas (por ejemplo `casino_addon`), pero `currency_addon` no los lee ni los escribe.
- **Claves de otros addons leídas por `currency_addon`:** `survival_world_addon/world/offline_payouts_db`, `auction_house_addon/world/auction_pending_proceeds_v1` y `protection_addon/world/protecciones_db` (predial). Escribe claves de `currency_addon` que otros packs consumen (`bank_vault_funds`, fondos y tasas).

| `scriptevent` | Origen permitido | Payload / uso | Efecto en `currency_addon` |
|---|---|---|---|
| `currency:sync_tx` | Solo servidor u otro addon (se rechaza `minecraft:player`) | JSON con `action: "debit_adjust"` o `"tx_log"`, `playerName`, `delta`, `after` opcional, `txType`, `details`, `amount` | `debit_adjust`: ajusta ahorros al valor `after` o suma `delta` (acotado `0..100,000,000`) y actualiza jugador online/registro; `tx_log`: registra movimiento y sincroniza riqueza |
| `currency:vault_tx` | Solo servidor u otro addon | JSON con `delta`, `logType`, `actor`, `details` | Único punto que modifica `bank_vault_funds` y el scoreboard `bank_vault`: suma `delta` (acotado `0..2,147,483,647`), registra movimiento en el libro público si hay `logType` y refresca sidebar; los emisores externos no deben escribir la bóveda directamente |
| `currency:wealth_ping` | Solo servidor u otro addon | Nombre de jugador o JSON `{ "playerName": "..." }` | Si el jugador está online, sincroniza su snapshot de riqueza; refresca sidebar |
| `cmd` | Solo `sourceEntity` jugador | Texto `"comando args..."` con comandos de `targetCommands`: `dinero`, `bal`, `money`, `pay`, `moneyadd`, `moneyremove`, `banco`, `bank`, `baltop`, `ricos`, `topdinero` | Ejecuta `handleCommand` como el jugador; `moneyadd`/`moneyremove` vuelven a comprobar `isPlayerOp` |

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack; su uso es por comandos, menús y API entre addons.

1. **Consultar saldo y pagar:** usar `/s:dinero`, `/s:bal` o `/s:money`; transferir con `/s:pay <jugador> <cantidad>` o `/s:pagar`. El objetivo `money` aparece en la lista de pausa con el saldo de todos los jugadores.
2. **Abrir el banco:** `/s:banco` o `/s:bank` abre el menú general con: Depositar Ahorros, Retirar Ahorros, Plazos Fijos, Bolsa de Valores, Cheques al Portador, Nómina, Ranking de Riqueza, Tarjeta de Débito, Banco de Clan, Fondos Destinados, Facturación, Alias/CBU, Tarjetas de Regalo, Salud Económica, Pedir Préstamo, Pagar Préstamo Manual, Estadísticas, Leyes de Impuestos, Mis Transacciones y Transparencia de Hacienda. Los operadores ven además el Panel del Propietario.
3. **Ahorrar y pedir préstamo:** depositar desde efectivo; mantener el saldo para calcular el interés diario basado en el mínimo de 24 h; solicitar un préstamo según score y nivel (máximo entrada de $100,000), pagar manualmente o dejar la deducción automática del 20% de las ganancias detectadas en efectivo; refinanciar escribiendo `ACEPTAR` si se necesita nuevo plazo.
4. **Invertir:** crear un plazo fijo de 3, 7 o 14 días; comprar o vender acciones de los cuatro sectores con cantidades simples o sufijos `k`, `m`, `b`; emitir cheques con el sello del banco y cobrarlos desde el inventario.
5. **Cobrar y facturar:** crear facturas a jugadores online; el receptor las paga o rechaza desde el banco; crear gift cards desde efectivo y canjear códigos `GIFT-XXXX-XXXX`; compartir CBU o alias para transferencias directas, incluso a jugadores desconectados (el dinero queda pendiente hasta su próximo spawn).
6. **Fondos y contratos:** cualquier jugador puede aportar a los cuatro fondos públicos; un operador puede administrar presupuestos, desembolsar pagos, crear contratos programados y liberar garantías desde el panel del propietario.
7. **Ranking y privacidad:** `/s:baltop`, `/s:ricos` o `/s:topdinero` abren el Top 10; el botón de privacidad oculta el nombre en el ranking y sidebar.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:dinero`, `/s:bal`, `/s:money` | `CommandPermissionLevel.Any`; solo jugadores | Muestra el saldo actual en efectivo (`money`) |
| `/s:pay <jugador> <cantidad>`, `/s:pagar <jugador> <cantidad>` | `Any`; solo jugadores | Transfiere efectivo a otro jugador online con ITF y bloqueo de préstamo |
| `/s:moneyadd <jugador> <cantidad>`, `/s:dineroagregar <jugador> <cantidad>` | `ADMIN_PERMISSION` (`GameDirectors` con respaldo `Admin`/`Host`/`Owner`/`Any`) y `isPlayerOp` interno; solo jugadores | Añade efectivo a un jugador online; monto entero `1..1,000,000`, respeta tope operativo y confirma escritura |
| `/s:moneyremove <jugador> <cantidad>`, `/s:dineroremover <jugador> <cantidad>` | `ADMIN_PERMISSION` + `isPlayerOp`; solo jugadores | Retira hasta el saldo disponible del jugador online, con monto máximo `1,000,000` |
| `/s:banco`, `/s:bank` | `Any`; solo jugadores | Abre el menú del Banco General |
| `/s:baltop`, `/s:ricos`, `/s:topdinero` | `Any`; solo jugadores | Abre el ranking de riqueza Top 10 con posición propia y privacidad |
| `scriptevent cmd <comando>` | Solo si `sourceEntity` es jugador | Ejecuta comandos de `targetCommands` (`dinero`, `bal`, `money`, `pay`, `moneyadd`, `moneyremove`, `banco`, `bank`, `baltop`, `ricos`, `topdinero`); los comandos admin revalidan `isPlayerOp` |
| `scriptevent currency:sync_tx` | Solo origen no jugador | Sincroniza ajustes de ahorro o registros de transacción desde otros addons |
| `scriptevent currency:vault_tx` | Solo origen no jugador | Ajusta la bóveda central y registra movimiento de hacienda |
| `scriptevent currency:wealth_ping` | Solo origen no jugador | Fuerza actualización del snapshot de riqueza de un jugador online |

- `isPlayerOp(player)` en este addon devuelve verdadero únicamente si `player.playerPermissionLevel === PlayerPermissionLevel.Operator`; no acepta tags, nombres ni modo creativo. Los comandos `moneyadd` y `moneyremove` tienen doble control: permiso de registro `ADMIN_PERMISSION` y comprobación interna de operador. Los subtítulos de UI mencionan "ElOmar3 / OPs" y "Operador/Propietario", pero el acceso efectivo al panel es por nivel Operator.
- Los comandos `/s:pay`, `/s:dineroagregar` y `/s:dineroremover` no están en `targetCommands` del canal `scriptevent cmd`; sí lo están sus formas canónicas `pay`, `moneyadd` y `moneyremove`.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.1` (UUID `c11e64f8-0b3c-4f8f-95f0-2f4f1f67b5e2`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`; parchea los prototipos `ActionFormData.show`, `ModalFormData.show` y `MessageFormData.show` para validar validez del jugador y reintentar `UserBusy` hasta 5 veces cada 5 ticks, además de usar `safeOpenForm` con reintentos cada 10 ticks en varios flujos.
- **Dependencias del catálogo:** `auction-house`, `clans`, `protection` y `survival-world`.
- **Integraciones verificadas en código:**
  - **`shop_addon`:** lee/escribe `money`, lee `tax_shop_buy_rate_v1` y `tax_shop_sell_rate_v1` desde `currency_addon`; puede debitar ahorros con `bank_debit_card_enabled_v1` / `bank_savings` / `bank_savings_v1`, escribe ambos y envía `currency:sync_tx` (`debit_adjust`/`tx_log`), `currency:wealth_ping` y `currency:vault_tx`; desde v1.20.1 no escribe directamente `bank_vault_funds` ni `bank_vault`.
  - **`casino_addon`:** usa `money`, envía `currency:wealth_ping` y usa `emission_day`/`emission_earned` como techo de emisión diario de 50,000; no lee ahorros.
  - **`trade_addon`:** usa `money` y envía `currency:wealth_ping`.
  - **`auction_house_addon`:** usa `money`, envía `currency:wealth_ping` y `currency:vault_tx` (sin escribir directamente `bank_vault_funds`/`bank_vault` desde v1.20.1); escribe `auction_house_addon/world/auction_pending_proceeds_v1` y claves de fondos `bank_fund_*` de `currency_addon`; `currency_addon` incluye ese pendiente en el ranking.
  - **`protection_addon`:** escribe zona/claims en `protection_addon/world/protecciones_db` (base del impuesto predial), usa `money` y emite `currency:vault_tx`/`currency:wealth_ping`; desde v1.20.1 ya no escribe `bank_vault_funds` ni `bank_vault` directamente.
  - **`survival_world_addon`, `survival_rpg_addon`, `survival_utility_addon`:** leen/escriben `bank_savings`/`bank_savings_v1` y `bank_debit_card_enabled_v1`; envían `currency:sync_tx` y `currency:wealth_ping`; `survival_world_addon` alimenta `offline_payouts_db`, incluido en el ranking de riqueza.
  - **`pyro_combat_addon`:** envía `currency:sync_tx` con `action: "tx_log"` y `currency:wealth_ping` para premios.
  - **Otros emisores de `currency:wealth_ping`:** `blood_moon`, `christmas-event`, `clans`, `crates`, `home-spawn`, `horde-event`, `jobs`, `mining-fever`, `quests`, `ranks`, `rewards` y `server-boosters` notifican cambios de saldo para refrescar el ranking.
- **Persistencia y estabilidad:** el store SQLite V3 se hidrata antes de operar; los escritores usan `{ immediate: true }` en claves críticas (registro de cuentas, cheques cobrados, pending proceeds, plazos fijos, etc.) y verificación por relectura en varias operaciones. Los errores se registran con `ErrorReporter` en consola (deduplicación local de 60 s, sin colector externo).

## Notas de versión

- Versión actual del manifiesto: `1.0.1`, min_engine `1.26.0`; descripción del manifiesto: "Sistema de Moneda Virtual integrado con Scoreboards".
- No existen archivos de changelog por addon; las mecánicas descritas corresponden a `main.js`, `EconomyLogic.js` y al manifiesto vigentes.
- **Hotfix v1.20.1 (2026-12-15):** `currency_addon` queda como único escritor de `bank_vault_funds`/`bank_vault` al recibir `currency:vault_tx`; la banca de clan lee el liderazgo real de `clans_addon` y admite respaldo por tags sin nombres hardcodeados; se implementa `openBankTierInfoDialog` con los niveles reales.
- **Discrepancias y observaciones detectadas en código:**
  - **Nivel de cuenta incompleto:** `interestBonus` solo se muestra en el menú, nunca se suma al pago real de intereses; `itfDiscount` no se usa en transferencias. El botón de información de rangos (`sel === 20`) ya abre `openBankTierInfoDialog`, que muestra la tabla informativa de los tres niveles.
  - **Tope de préstamo limitado por entrada:** el límite calculado por score y nivel puede llegar a cientos de miles (por ejemplo VIP con score alto), pero la solicitud valida primero el monto contra `MAX_LOAN_AMOUNT * 2 = 100,000`, por lo que nunca se puede pedir más de `$100,000` aunque la UI muestre un límite mayor.
  - **Plazo fijo grande:** el cobro al vencimiento usa `addScore(totalPayout)`, que rechaza deltas mayores a `1,000,000`; si un plazo fijo genera un pago mayor, el código borra el registro antes de acreditar y no revierte, pudiendo perderse el capital/interés.
  - **Nómina sin procesador:** `bank_payrolls_v1` guarda contratos de sueldo diarios, pero no existe ningún bucle o evento que los ejecute; solo se crean y cancelan desde el menú.
  - **Transferencia CBU y gift cards sin tope operativo:** la transferencia CBU acredita al destinatario online con `setScore(getScore + neto)` sin comprobar `MAX_OPERATIONAL_BALANCE`; el canje de gift card también acredita con `setScore` directo y sin comprobar el tope operativo de 100,000,000 (solo el límite duro del scoreboard).
  - **Mensajes de `/s:pay`:** el destinatario recibe un mensaje que indica el monto bruto transferido, aunque su saldo se acredita neto tras el ITF.
  - **`currency:vault_tx` sin doble crédito, pero delta de tienda amplio:** desde v1.20.1 los emisores (`shop_addon`, `protection_addon`, `auction_house_addon`) ya no escriben `bank_vault_funds` ni `bank_vault`; solo emiten `currency:vault_tx` y `currency_addon` aplica el delta una única vez. `shop_addon` sigue enviando como delta el importe total de la compra (precio + IVA), no solo el impuesto, por lo que la bóveda recibe el monto completo de cada venta.
  - **`currency:sync_tx` offline:** en `debit_adjust` para un jugador desconectado se actualiza `savings` del registro global, pero al volver a entrar `applyPlayerSpawnBankSync` solo migra `registry.savings` si `bank_savings_v1` nunca existió; si el jugador ya tenía la propiedad SQLite, el cambio offline del registro puede no reflejarse en su cuenta online.
  - **`emission_day`/`emission_earned`:** el addon no implementa ni lee el techo de emisión diaria; esos scoreboards son responsabilidad de los addons que pagan recompensas (como `casino_addon`).
  - El diagnóstico de arranque `[DP_AUDIT_WORLD_V1]` recorre un arreglo vacío literal (`[]`) y siempre reporta `total_chars=0`; no afecta la operación.
