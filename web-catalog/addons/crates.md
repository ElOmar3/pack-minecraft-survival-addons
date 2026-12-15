---
slug: crates
name: Crates Addon
version: 1.0.0
category: RPG
status: estable
packs: [BP]
bpUuid: "5d324a61-15d6-4fb8-b075-4dcd440bec0e"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/crates_addon"]
dependencies: ["currency"]
lastUpdated: 2026-12-15
---

# Crates Addon

> Crates v1.0.0: cajas registrables con llaves Imperial y Navideña de ID único anti-dupe, premios ponderados (12 imperiales y 9 navideños), apertura animada de 8 pulsos y limpieza de canjes a 90 días en SQLite V3.

## Qué añade

- **Cajas físicas sobre bloques existentes:** `scripts/main.js` (1164 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias ni Resource Pack. Un administrador registra cualquier bloque del mundo mirándolo con `/s:fijarcaja` y ese bloque pasa a comportarse como caja de botín.
- **Dos tipos de llave, dos tablas de premios:** Llave de Crate Imperial (siempre activa) y Llave de Crate Navideña (activa mientras `CHRISTMAS_EVENT_ENABLED` sea `true`, valor actual `true`). El bloque registrado no tiene tipo propio: la llave sostenida en la mano principal decide qué tabla de premios se usa.
- **Llaves anti-duplicación:** cada llave es un `minecraft:tripwire_hook` con nameTag, lore exacto y un ID único aleatorio; el ID se marca como canjeado en SQLite antes de consumir la llave y no puede volver a usarse, incluso si se copia el objeto.
- **Premios ponderados:** 12 recompensas en la tabla Imperial (4 montos de dinero y 8 objetos) y 9 recompensas en la tabla Navideña, con pesos que suman 100 en cada tabla.
- **Apertura con efectos y bloqueo por jugador:** al interactuar con una caja registrada se cancela la interacción normal del bloque, se consume la llave, se ejecutan 8 pulsos de sonido y partículas durante 32 ticks (unos 1.6 segundos), se entrega el premio y se muestra un formulario con el resultado. Un lock en memoria impide que el mismo jugador abra dos cajas a la vez.
- **Persistencia y mantenimiento:** ubicaciones de cajas, registro de llaves canjeadas e índice de canjes en SQLite V3; los registros de canje se purgan cada 12000 ticks (10 minutos) tras 90 días o cuando el índice supera 20,000 entradas.

## Mecánicas clave

### Tipos de llave y validación

| Tipo de llave | Objeto base | NameTag exacto | Lore exacto (antes de la línea de ID) | Tabla de premios |
|---|---|---|---|---|
| Imperial | `minecraft:tripwire_hook` | `§e§lLlave de Crate Imperial` | `§7Úsala en el cofre del Spawn` y `§7para obtener recompensas legendarias.` | `REWARDS` (12 premios) |
| Navideña | `minecraft:tripwire_hook` | `§c§lLlave de Crate Navideño` | `§7Úsala en el cofre del Spawn` y `§7para obtener recompensas navideñas.` | `NAVIDAD_REWARDS` (9 premios) |

- **Estructura de la llave:** ambas tienen una tercera línea de lore `§8ID:<keyId>`. El ID generado por `createCrateKey` es `k` + `Date.now().toString(36)` + 10 caracteres aleatorios base 36; `getValidKeyInfo` exige que el objeto sea `minecraft:tripwire_hook`, que el nameTag coincida exactamente, que el lore tenga 3 líneas con las dos primeras idénticas a las constantes y que el ID extraído de la tercera línea cumpla `^k[a-z0-9]{12,40}$`.
- **Tipo determinado por la llave:** de vuelta de `getValidKeyInfo` se obtiene `{ keyId, crateType }`, con `crateType` `"imperial"` o `"navidad"`. La llave Navideña solo se acepta si `CHRISTMAS_EVENT_ENABLED` es verdadero; con el flag en `false` se rechaza y no se muestra en la ayuda de apertura.
- **Cómo se obtienen:** las llaves Imperiales las entrega el comando administrativo `/s:darllave` (1 a 64 por ejecución, solo Imperial) o el kit diario de `rewards_addon`; las llaves Navideñas solo se crean mediante el `scriptevent` `crates:give_navidad_key` invocado desde servidor. El addon no añade recetas de crafteo de llaves.
- **Canje único:** `isKeyRedeemed(keyId)` consulta la clave de mundo `crates_used_key_<keyId>`. Cualquier valor distinto de `undefined`, `null` o `false` se considera canjeado; los registros legacy con valor `true` se migran a timestamp y se añaden al índice. Si ocurre una excepción al leer, devuelve `true` (fail-closed).
- **Marca antes de consumir:** al abrir se comprueba que la ranura seleccionada (`selectedSlotIndex`) contenga exactamente la misma llave que la mano principal y se ejecuta `setKeyRedeemed(keyId, true)` antes de modificar la pila. Si falla la escritura de la ranura, se revierte la marca con `setKeyRedeemed(keyId, false)` y no se consume; si la escritura tiene éxito, la pila baja en 1 unidad o se vacía la ranura si era la última.

### Tabla de premios Imperial (`REWARDS`)

Los pesos suman 100, por lo que el peso equivale al porcentaje de probabilidad por apertura. La selección usa `Math.random() * totalWeight` y recorre la tabla restando pesos.

| Premio | Tipo y cantidad | Peso | Probabilidad |
|---|---|---:|---:|
| `$1,000 en Efectivo` | Dinero: `$1,000` | 20 | 20% |
| `$2,500 en Efectivo` | Dinero: `$2,500` | 15 | 15% |
| `$5,000 en Efectivo` | Dinero: `$5,000` | 8 | 8% |
| `$10,000 en Efectivo` | Dinero: `$10,000` | 3 | 3% |
| `1x Lingote de Netherite` | `minecraft:netherite_ingot` x1 | 10 | 10% |
| `2x Manzana Dorada Encantada` | `minecraft:enchanted_golden_apple` x2 | 8 | 8% |
| `1x Tótem de Inmortalidad` | `minecraft:totem_of_undying` x1 | 10 | 10% |
| `1x Élitros (Elytra)` | `minecraft:elytra` x1 | 3 | 3% |
| `1x Pechera de Diamante (Protección IV)` | `minecraft:diamond_chestplate` x1 con `protection` nivel 4 | 5 | 5% |
| `1x Espada de Diamante (Afilado V)` | `minecraft:diamond_sword` x1 con `sharpness` nivel 5 | 5 | 5% |
| `1x Pico de Diamante (Fortuna III + Eficiencia V)` | `minecraft:diamond_pickaxe` x1 con `efficiency` nivel 5 y `fortune` nivel 3 | 5 | 5% |
| `1x Caja de Shulker` | `minecraft:shulker_box` x1 | 8 | 8% |

### Tabla de premios Navideña (`NAVIDAD_REWARDS`)

Los pesos también suman 100 y solo se usan cuando la llave es Navideña y el flag estacional está activo.

| Premio | Tipo y cantidad | Peso | Probabilidad |
|---|---|---:|---:|
| `1x Gorro de Santa 3D` | `fcx:santa_hat` x1 | 12 | 12% |
| `1x Caja de Regalo Sorpresa` | `fcx:christmas_gift_item` x1 | 16 | 16% |
| `6x Bastones de Caramelo` | `fcx:candy_cane` x6 | 16 | 16% |
| `6x Galletas Navideñas` | `fcx:christmas_cookie` x6 | 16 | 16% |
| `5x Diamantes` | `minecraft:diamond` x5 | 12 | 12% |
| `10x Esmeraldas` | `minecraft:emerald` x10 | 10 | 10% |
| `3x Manzana Dorada` | `minecraft:golden_apple` x3 | 8 | 8% |
| `1x Tótem de Inmortalidad` | `minecraft:totem_of_undying` x1 | 5 | 5% |
| `1x Fragmento de Netherite` | `minecraft:netherite_scrap` x1 | 5 | 5% |

### Apertura, entrega de premios y economía

- **Interacción con la caja:** `getCrateAt` comprueba primero la lista `crates_locations` en caché y un índice de coordenadas O(1) con clave `dimensionId:x:y:z`. Si coincide una caja registrada, `world.beforeEvents.playerInteractWithBlock` asigna `event.cancel = true` para impedir que se abra el cofre o contenedor vanilla y programa el procesamiento en `system.run`.
- **Lock y mano:** el lock `activeCrateOpenings` usa `String(player.id || player.name).toLowerCase()`. Si ya estaba activo, avisa y no consume llave. Lee el componente `minecraft:equippable`, obtiene `EquipmentSlot.Mainhand` y valida la llave; si no hay llave válida muestra el aviso correspondiente y reproduce `note.bass`.
- **Consumo y apertura:** valida la ranura seleccionada, marca el ID como canjeado, descuenta la llave y llama a `triggerCrateOpening`. La animación consta de 8 pulsos cada 4 ticks (32 ticks en total): en cada pulso ejecuta `playsound random.click @s` en las coordenadas de la caja y genera una partícula `minecraft:basic_portal_particle` con desplazamiento aleatorio alrededor del bloque. Al terminar elige el premio, lo entrega, reproduce `random.levelup`, abre un `ActionFormData` con el nombre del premio y una nota sobre si cayó al suelo, y libera el lock en `finally`.
- **Premios de dinero (`addMoney`):** exige que el objetivo `money` ya exista (no lo crea; si falta, devuelve `false`), lee el saldo por jugador o por nombre, suma el monto, rechaza si supera `MAX_OPERATIONAL_BALANCE = 100,000,000`, reserva emisión diaria de `$50,000` con `reserveEmission` en los scoreboards `emission_day` y `emission_earned` (con migración legacy de `economy_emission_budget_v1` en `crates_addon` del jugador), escribe el score, verifica por relectura, registra `[ECONOMY_TX] COMMIT` y emite `currency:wealth_ping`. Si falla la escritura o la reserva, devuelve `false` y revierte la emisión cuando corresponde.
- **Premios de objeto (`deliverReward`):** crea el `ItemStack`; si es equipo encantado, intenta aplicar los encantamientos con `EnchantmentTypes` y captura cualquier error (el objeto puede entregarse sin el encantamiento si falla la API). Añade siempre a su lore la línea `§8Recompensa de crate - no vendible al NPC`. Intenta agregarlo al contenedor `minecraft:inventory`; si sobra una parte o no hay inventario, la suelta con `dimension.spawnItem` en la ubicación del jugador y devuelve `{ ok: true, droppedOnGround: true }`.
- **Fallo de entrega:** si `deliverReward` devuelve `false` (dinero rechazado por emisión o saldo) o lanza un error (por ejemplo, un objeto `fcx:*` navideño no disponible), la animación lanza `No se pudo confirmar la entrega de la recompensa`, muestra "No se pudo entregar el premio. Contacta a un administrador." y libera el lock. La llave ya fue consumida y marcada como canjeada; no se reembolsa ni se guarda un premio pendiente.
- **Persistencia SQLite V3 (`crates_addon`):** mundo `crates_locations` (arreglo JSON de `{x, y, z, dimension}`), `crates_used_keys_index_v1` (mapa JSON `keyId -> timestamp`) y una clave individual `crates_used_key_<keyId>` con el timestamp de canje. `purgeRedeemedKeys` se ejecuta cada 12000 ticks (10 minutos), elimina canjes con antigüedad mayor o igual a 90 días y, si el índice supera 20,000 entradas, elimina primero los más antiguos. No usa `dynamicProperties`.

### Administración de cajas

- **Registrar caja (`setcrate`):** obtiene el bloque señalado por la vista (`player.getBlockFromViewDirection()?.block`); si no hay bloque, avisa. Si ya existe una entrada con las mismas coordenadas y dimensión, rechaza; si no, añade `{x, y, z, dimension: block.dimension.id}` a `crates_locations`, guarda y avisa al administrador con las coordenadas. No valida el tipo de bloque, no exige que sea un cofre y no comprueba protecciones ni Spawn.
- **Retirar caja (`delcrate`):** filtra la posición y dimensión del bloque señalado; si no existía, avisa; si existía, guarda la lista y avisa. No restaura ni rompe el bloque del mundo; solo elimina el registro lógico.
- **Entregar llaves Imperiales (`givekey`):** acepta jugador destino (`@s` o nombre exacto en minúsculas comparado con los jugadores online) y cantidad entera opcional entre 1 y 64 (por defecto 1). Por cada llave llama a `createCrateKey`, intenta añadirla al inventario y, si sobra, la suelta en la ubicación del jugador. No entrega llaves Navideñas ni acepta un parámetro de tipo.
- **Caché:** `getCratesList` guarda la lista cruda y el índice de coordenadas en memoria; si el valor crudo de SQLite no cambia, evita deserializar en cada clic. `saveCratesList` actualiza la caché y el índice.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Las llaves y las cajas son objetos y bloques vanilla reutilizados; el registro de cajas es lógico.

1. **Registrar una caja:** un administrador mira el bloque que quiere convertir en caja y ejecuta `/s:fijarcaja` (o `/s:establecercofre`, `/s:setcrate`). Puede ser cualquier bloque, en cualquier dimensión. Para retirar el registro, mira el bloque y ejecuta `/s:borrarcaja` (o `/s:eliminarcaja`, `/s:eliminarcofre`, `/s:delcrate`).
2. **Conseguir llaves Imperiales:** un administrador ejecuta `/s:darllave <jugador> [cantidad]` con cantidad `1..64`, o el jugador las obtiene del kit diario de `rewards_addon`. Las llaves Navideñas se entregan desde servidor con `scriptevent crates:give_navidad_key <id_o_nombre>`.
3. **Abrir la caja:** sostener la llave válida en la mano principal (no basta con tenerla en el inventario), apuntar al bloque registrado e interactuar. La interacción vanilla se cancela, la llave se consume, se ejecutan los 8 pulsos de partículas y sonido y, tras 32 ticks, aparece el formulario con el premio obtenido.
4. **Resultado:** si el inventario está lleno, el objeto o su sobrante cae al suelo junto al jugador y el formulario lo indica. Los premios de dinero se acreditan en `money` y están sujetos al techo diario de emisión de `$50,000`; si el pago o la creación del premio fallan, la llave no se devuelve.
5. **No existe un menú de jugador para ver cajas:** no hay comando `/s:cajas` ni `/s:crates`; toda la administración es por los comandos administrativos y la apertura es directa sobre el bloque.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:fijarcaja`, `/s:establecercofre`, `/s:setcrate` | `CommandPermissionLevel.GameDirectors` (respaldo `Admin`, `Host`, `Owner` o `Any`); solo jugadores (`sourceEntity`) | Registran el bloque que el jugador está mirando como caja de botín |
| `/s:borrarcaja`, `/s:eliminarcaja`, `/s:eliminarcofre`, `/s:delcrate` | `CommandPermissionLevel.GameDirectors` (mismo respaldo); solo jugadores | Eliminan el registro de caja del bloque que el jugador está mirando |
| `/s:darllave <jugador> [cantidad]`, `/s:givekey <jugador> [cantidad]` | `CommandPermissionLevel.GameDirectors` (mismo respaldo); solo jugadores | Entregan 1 a 64 Llaves de Crate Imperiales a un jugador online (`@s` o nombre exacto) |
| `scriptevent crates:give_navidad_key <id_o_nombre>` | Solo servidor: si `event.sourceEntity` es `minecraft:player`, se rechaza; requiere `CHRISTMAS_EVENT_ENABLED` y mensaje no vacío | Entrega 1 Llave de Crate Navideña al jugador online válido cuyo `id` o `name` coincida |
| `world.beforeEvents.playerInteractWithBlock` sobre caja registrada | Cualquier jugador | Cancela la interacción normal, valida y consume la llave, ejecuta la apertura animada |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Rehidratación y handshake del puente SQLite V3 |

- Los comandos custom se registran en `system.beforeEvents.startup` mediante `customCommandRegistry`; `ADMIN_PERMISSION` usa la primera constante disponible de `GameDirectors`, `Admin`, `Host`, `Owner` o `Any`. Todos los comandos exigen `origin.sourceEntity`, por lo que no se ejecutan desde consola.
- No existen comandos `/s:cajas`, `/s:crates`, `/s:abrir` ni un `scriptevent` para abrir cajas; el único `scriptevent` entrante de juego es `crates:give_navidad_key`. El addon emite `currency:wealth_ping` tras acreditar dinero.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.0` (UUID `5d324a61-15d6-4fb8-b075-4dcd440bec0e`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`. `safeOpenForm` reintenta `UserBusy` hasta 5 veces con 10 ticks de espera y captura errores de formulario. `ErrorReporter.js` deduplica errores en consola.
- **Dependencias del catálogo:** `currency`.
- **Interacciones verificadas:**
  - `currency_addon`: lectura/escritura del scoreboard `money` (solo si el objetivo ya existe), uso compartido de `emission_day` y `emission_earned` con techo diario de `$50,000` y emisión de `currency:wealth_ping`. No usa ahorros, tarjeta de débito, bóveda ni `currency:sync_tx`.
  - `rewards_addon`: genera llaves Imperiales con el mismo `typeId`, nameTag, lore e ID que valida `crates_addon`; el kit diario entrega una llave Imperial.
  - `christmas_event_addon` y `christmas_event_rp`: el `scriptevent` `crates:give_navidad_key` es el contrato de entrega de llaves Navideñas y la tabla `NAVIDAD_REWARDS` usa objetos `fcx:santa_hat`, `fcx:christmas_gift_item`, `fcx:candy_cane` y `fcx:christmas_cookie`. Si esos packs no están activos, la creación de esos objetos puede fallar y consumir la llave sin premio.
- **Persistencia:** SQLite V3 con handshake `sqlite:*`; `crates_locations`, `crates_used_key_<keyId>` y `crates_used_keys_index_v1`. La lista de cajas se sirve desde una caché en RAM; los locks de apertura viven solo en memoria.
- **Protecciones y mundo:** no consulta `protection_addon`, `home_spawn_addon`, clanes, anticheat ni modo de juego. Cualquier bloque registrado puede abrirse en cualquier dimensión y zona, y el registro no impide que el bloque sea roto o reemplazado por otro; si el bloque desaparece, la interacción simplemente no ocurre.

## Notas de versión

- Versión actual del manifiesto: `1.0.0`, min_engine `1.26.0`; descripción del manifiesto: "Sistema de Cajas de Botín y Llaves". No existen archivos de changelog por addon.
- **Discrepancias y observaciones detectadas en código:**
  - **Comandos de jugador inexistentes:** las guías del repositorio y el menú de `core_commands_addon` anuncian `/s:cajas` y `/s:crates` como interfaz informativa de cajas; `crates_addon` no registra ninguno de esos comandos. Solo existen `/s:fijarcaja`, `/s:borrarcaja` y `/s:darllave` con sus alias.
  - **Tipo de llave inexistente en comando:** la guía indica `/s:darllave <jugador> <tipo>`; el código no acepta parámetro de tipo, solo jugador y cantidad opcional, y siempre crea llaves Imperiales. Las llaves Navideñas solo entran por `crates:give_navidad_key`.
  - **Cajas no limitadas al Spawn:** las guías describen cajas fijadas en el Spawn; el código registra cualquier bloque señalado en cualquier dimensión, sin validar tipo de bloque, protección, Spawn ni distancia. Tampoco existe un tipo de caja por bloque: la misma caja acepta Imperial y Navideña y la llave en mano decide el premio.
  - **Pérdida de llave ante fallo de entrega:** si el premio es dinero y `money` no existe, el saldo supera `$100,000,000`, se alcanzó el techo diario de emisión o falla la escritura, o si un objeto no se puede crear (por ejemplo un `fcx:*` navideño sin el pack activo), la llave ya fue consumida y marcada como canjeada; no hay reembolso, reintento ni cola de premios pendientes.
  - **Dependencia de `money` preexistente:** a diferencia de otros addons de economía, `crates_addon` no crea el objetivo `money` si falta; en un mundo nuevo sin ese scoreboard los premios monetarios fallan siempre y consumen la llave.
  - **TTL de canjes:** los registros de llaves canjeadas se eliminan a los 90 días y el índice se recorta a 20,000 entradas; el comentario del código asume que la llave física ya fue consumida. Si una copia física de una llave antigua sobrevive más de 90 días, su ID purgado podría volver a canjearse. La escritura de la marca de canje no verifica relectura.
  - **Encantamientos silenciosos:** en la tabla Imperial, los errores al aplicar `protection`, `sharpness`, `efficiency` o `fortune` se capturan dentro de `getItem` y el objeto se entrega igualmente sin el encantamiento, aunque la etiqueta del premio lo anuncie.
  - **Sin protección de zona:** la apertura no consulta `protection_addon` ni clanes; una caja registrada en un terreno protegido puede ser abierta por cualquier jugador que la mire y tenga llave. Los administradores pueden eliminar el registro, pero no recuperar una llave consumida en una entrega fallida.
  - **Desconexión durante la animación:** el lock se libera en el `finally` de la animación; si el jugador sale antes de los 32 ticks, la entrega puede fallar y la llave ya consumida no se reembolsa.
