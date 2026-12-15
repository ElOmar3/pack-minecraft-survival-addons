---
slug: clans
name: Clans Addon
version: 1.0.2
category: RPG
status: estable
packs: [BP]
bpUuid: "c21e64f8-0b3c-4f8f-95f0-2f4f1f67b5e5"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/clans_addon"]
dependencies: ["currency", "ranks"]
lastUpdated: 2026-12-15
---

# Clans Addon

> Clans v1.0.1: clanes gratuitos con líder, banco compartido, chat privado, 5 niveles de mejora (hasta $300,000), 25 misiones cooperativas, fuego amigo bloqueado y acceso Solo Clan en Waystones, con SQLite V3.

## Qué añade

- **Clanes comunitarios por comandos:** `scripts/main.js` (2027 líneas) y `scripts/ErrorReporter.js`; no añade ítems, bloques, entidades propias ni Resource Pack. No usa formularios UI: toda la gestión es por comandos de chat, un `scriptevent cmd` y comandos administrativos por mensaje de chat.
- **Estructura de clan:** creación gratuita con nombre único, líder (`owner`), lista de miembros, color aleatorio entre 7 colores de Bedrock, banco compartido y una misión cooperativa rotativa.
- **Banco y 5 niveles:** cualquier miembro puede depositar en el banco; solo el líder puede retirar o pagar mejoras de nivel con fondos del banco. Los niveles 2 a 5 cuestan `$25,000`, `$75,000`, `$150,000` y `$300,000` respectivamente, con etiquetas y beneficios descriptivos en texto.
- **25 misiones cooperativas:** objetivos de minería, tala y combate compartidos por todos los miembros; al completarse depositan una recompensa en el banco del clan y asignan una nueva misión aleatoria.
- **Chat privado y fuego amigo bloqueado:** `/s:c <mensaje>` o `/s:clan chat <mensaje>` envían un mensaje solo a miembros online; el fuego amigo entre jugadores del mismo clan está bloqueado permanentemente con un listener de `entityHurt`.
- **Identidad visible:** el addon escribe los tags `clan:<nombre>` y `clan_color:<color>`, actualiza el `nameTag` con el prefijo del clan y una barra de salud, y reconcilia en `playerSpawn` a los jugadores expulsados o cuyos clanes fueron disueltos mientras estaban desconectados.
- **Integraciones de ecosistema:** `survival_world_addon` usa `clans_db`, `clan_key` y los tags para permitir Waystones con acceso "Solo Clan"; `pyro_combat_addon` consulta el clan para evitar daño aliado en efectos exóticos, torretas y drones; `ranks_addon` lee los tags de clan para el prefijo del chat global.

## Mecánicas clave

### Creación, nombres y datos del clan

- **Comando de creación:** `/s:clan crear <nombre>` (alias `create`). La creación es **gratuita**: no descuenta dinero, no exige horas jugadas ni nivel previo. El jugador no debe pertenecer ya a otro clan.
- **Validación del nombre:** debe cumplir `^[A-Za-z0-9 _.-áéíóúÁÉÍÓÚñÑ]{2,20}$` (2 a 20 caracteres). La clave interna es `name.toLowerCase().replace(/\s+/g, "_")`; se rechaza si ya existe `db[key]`.
- **Nombres prohibidos:** se normaliza el nombre quitando acentos y caracteres no alfanuméricos y se comprueba que no contenga como subcadena ninguna palabra de `RESERVED_CLAN_WORDS` (admin, administrador, staff, mod, soporte, owner, creador, developer, root, system, vip, mvp, elite, oficial, servidor, fcx, sheriff, guardia, policia, seguridad, helper, minecraft, mojang, microsoft, discord, tebex, entre otras) ni de `PROFANITY_CLAN_WORDS` (puta, puto, mierda, joder, culiao, marico, pendejo, gonorrea, chingar, cabron, ass, fuck, shit, bitch, bastard, entre otras). Al arrancar, `dissolveForbiddenClans` disuelve clanes ya existentes con nombres prohibidos y limpia a los miembros online.
- **Datos iniciales:** al crear se guarda `{ name, color, owner: player.name, members: [player.name], pvpDisabled: true, balance: 0, quest }` en el mapa mundial `clans_db`; el color se elige aleatoriamente entre `red`, `gold`, `yellow`, `green`, `aqua`, `blue` y `light_purple`. El campo `level` no se asigna al crear y `getClanLevel` lo interpreta como 1.
- **Misión inicial:** `assignRandomClanQuest` elige uniformemente una de las 25 plantillas y guarda `quest = { id, description, progress: 0, target, reward, active: true }`. Si un clan antiguo no tiene `quest`, se asigna al ejecutar cualquier comando de clan.
- **Persistencia del jugador:** `clan_key` guarda la clave del clan del jugador; `clan_invite` guarda la invitación pendiente (una sola por jugador). Al crear, unirse o reconciliar se actualizan los tags `clan:<nombre>` y `clan_color:<color>` y se aplica el nametag.

### Niveles y banco del clan

| Nivel | Etiqueta | Costo desde el banco | Miembros máximos en configuración | Beneficio declarado (texto) |
|---:|---|---:|---:|---|
| 1 | `§7Nivel 1 (Incipiente)` | $0 | 8 | Capacidad máxima: 8 miembros |
| 2 | `§aNivel 2 (Establecido)` | $25,000 | 12 | Capacidad máxima: 12 miembros |
| 3 | `§bNivel 3 (Poderoso)` | $75,000 | 16 | Capacidad: 16 miembros + Aura de velocidad entre aliados |
| 4 | `§dNivel 4 (Legendario)` | $150,000 | 20 | Capacidad: 20 miembros + Bono de experiencia |
| 5 | `§6§lNivel 5 (IMPERIAL)` | $300,000 | 25 | Capacidad: 25 miembros + Distintivo dorado imperial |

- **Requisitos de mejora:** `/s:clan mejorar` (alias `upgrade`) solo lo puede ejecutar el líder (`clan.owner` comparado con `player.name`, usando `clan.leader` como respaldo legacy). El nivel actual debe ser menor que 5 y `clan.balance >= config.cost`; si se cumple, se resta el costo del banco, se guarda `level = nextLevel` en `clans_db`, se anuncia globalmente el nuevo nivel con su texto de beneficio y se reproduce `random.levelup`.
- **Consulta:** `/s:clan nivel` (alias `level`) muestra nivel actual, texto de beneficio, fondos del banco, siguiente nivel y costo de mejora. `/s:clan info [nombre]` muestra nombre, líder, banco, miembros y "Convivencia: Pacífica", pero no muestra el nivel ni la misión.
- **Aplicación real de los niveles:** `getClanLevel(clan)` alimenta `CLAN_LEVEL_CONFIG[level].maxMembers`, que se valida tanto al invitar como al aceptar con `unirse` (8, 12, 16, 20 y 25 miembros para niveles 1 a 5). Si el clan está lleno, la invitación o el ingreso se rechazan con un aviso que sugiere `/s:clan mejorar`. Los beneficios declarativos de velocidad (nivel 3), experiencia (nivel 4) y distintivo dorado (nivel 5) siguen siendo solo texto sin implementación en el addon.
- **Depósitos (`/s:clan depositar <cantidad>`, alias `deposit`):** cualquier miembro del clan puede depositar. Se interpreta la cantidad con `Math.floor(Number(arg) || 0)`, debe ser mayor que 0, y se comprueba el saldo actual en el scoreboard `money`. Si `addBalance(player, -amount)` tiene éxito, se suma el monto a `clan.balance`, se guarda `clans_db` y se avisa a los miembros online. El resultado de `saveClansData` no se comprueba tras el depósito; si fallara el guardado, el dinero ya fue descontado y el cambio queda en la caché en memoria.
- **Retiros (`/s:clan retirar <cantidad>`, alias `withdraw`):** solo el líder. La cantidad debe ser positiva y no superar `clan.balance`. Se resta del banco y se guarda; si el guardado falla, se restaura el saldo y se rechaza. Luego `addBalance(player, amount)` acredita el efectivo; si falla (por ejemplo, superar `$100,000,000`), se revierte el saldo del clan y se guarda de nuevo. La retirada no reserva emisión diaria porque es una transferencia desde el banco del clan.
- **Función económica común:** `addBalance` del addon lee/escribe el scoreboard `money` (por jugador o nombre), valida entero seguro, impide saldos negativos y altas superiores a `MAX_OPERATIONAL_BALANCE = 100,000,000`, confirma por relectura y emite `currency:wealth_ping`. No crea una cuenta de clan en scoreboard: `clan.balance` es un número dentro del JSON de `clans_db`. No hay intereses, historial de movimientos, límite de saldo de clan ni reembolso al disolver.

### Misiones cooperativas (25 plantillas)

- **Funcionamiento:** cada clan tiene una misión activa con progreso compartido; cualquier miembro puede avanzar la misión mediante `playerBreakBlock` (minería, tala, obsidiana, piedra luminosa) o `entityDie` (combate cuerpo a cuerpo directo de jugador). Los hitos de 25%, 50%, 75%, 90% y los últimos 5 objetivos se anuncian a los miembros online.
- **Recompensa:** al alcanzar `target`, `completeClanQuest` reserva emisión diaria del jugador que completó la misión (`reserveEmission(triggeringPlayer, reward, "clan_quest")` contra `emission_day` y `emission_earned`, techo `$50,000`) y suma el monto a `clan.balance`. Si no hay cupo de emisión, la misión se completa igualmente con `$0` y se asigna otra; no queda recompensa pendiente. Si el guardado de `clans_db` falla, intenta revertir la reserva de emisión. La recompensa nunca se acredita al jugador individual, solo al banco del clan. La nueva misión se elige al azar entre las 25 y puede repetir la anterior.
- **Plantillas verificadas:**

| ID | Objetivo | Cantidad | Recompensa al banco |
|---|---|---:|---:|
| `mine_iron` | Minar menas de Hierro (`iron_ore`, `deepslate_iron_ore`) | 200 | $5,000 |
| `mine_coal` | Minar menas de Carbón (`coal_ore`, `deepslate_coal_ore`) | 500 | $3,000 |
| `mine_diamond` | Minar menas de Diamante (`diamond_ore`, `deepslate_diamond_ore`) | 30 | $8,000 |
| `mine_gold` | Minar menas de Oro (`gold_ore`, `deepslate_gold_ore`, `nether_gold_ore`) | 100 | $4,500 |
| `mine_redstone` | Minar menas de Redstone (`redstone_ore`, `deepslate_redstone_ore` y variantes `lit_`) | 150 | $3,500 |
| `mine_copper` | Minar menas de Cobre (`copper_ore`, `deepslate_copper_ore`) | 300 | $3,500 |
| `mine_lapis` | Minar menas de Lapislázuli (`lapis_ore`, `deepslate_lapis_ore`) | 150 | $4,000 |
| `mine_quartz` | Minar Cuarzo del Nether (`quartz_ore`, `nether_quartz_ore`) | 400 | $4,500 |
| `mine_debris` | Minar escombros ancestrales (`ancient_debris`) | 10 | $12,000 |
| `mine_emerald` | Minar menas de Esmeralda (`emerald_ore`, `deepslate_emerald_ore`) | 25 | $7,000 |
| `chop_wood` | Talar troncos (`*_log`, `*_wood`, `minecraft:log`, `minecraft:log2`) | 400 | $3,000 |
| `mine_obsidian` | Picar Obsidiana (`obsidian`, `crying_obsidian`) | 80 | $5,000 |
| `mine_glowstone` | Picar Piedra Luminosa (`glowstone`) | 100 | $3,500 |
| `kill_zombies` | Eliminar Zombis, Husks o Drowned | 150 | $4,000 |
| `kill_skeletons` | Eliminar Esqueletos o Strays | 150 | $4,000 |
| `kill_creepers` | Eliminar Creepers | 80 | $5,000 |
| `kill_endermen` | Eliminar Endermans | 30 | $6,000 |
| `kill_spiders` | Eliminar Arañas o Arañas de Cueva | 120 | $3,500 |
| `kill_witches` | Eliminar Brujas | 20 | $6,000 |
| `kill_blazes` | Eliminar Blazes | 50 | $5,500 |
| `kill_ghasts` | Eliminar Ghasts | 10 | $7,000 |
| `kill_slimes` | Eliminar Slimes (`minecraft:slime`) | 60 | $4,500 |
| `kill_phantoms` | Eliminar Phantoms | 30 | $5,500 |
| `kill_piglins` | Eliminar Piglins, Piglins Brutales o Piglins Zombificados | 100 | $5,000 |
| `kill_magmacubes` | Eliminar Cubos de Magma | 50 | $4,000 |

- **Anti-farm de progreso:** `playerPlaceBlock` registra en un `Map` en memoria (`placedBlockTracker`, límite 4096 claves) la posición `dimensionId:x:y:z` de cualquier bloque colocado por un jugador. En `playerBreakBlock`, si la posición existe, se consume y no progresa la misión. El registro no se persiste: tras un reinicio o al superar 4096 posiciones, los bloques colocados anteriormente pueden volver a contar. Los bloques movidos por pistones no se registran.
- **Guardado diferido:** los avances que no completan la misión llaman a `saveClansData(db, { defer: true })`, que actualiza `clansCache` y marca `clansDirty`; un intervalo cada 160 ticks (8 segundos) vuelca `clans_db` a SQLite. Las misiones completadas guardan de inmediato. Si el servidor se reinicia antes del volcado, se puede perder el progreso parcial no completado.
- **Combate directo:** `entityDie` solo cuenta si `damageSource.damagingEntity` es un jugador; no resuelve proyectiles, mascotas ni explosiones. No hay verificación de protección dentro del listener de misión: depende de que `protection_addon` cancele antes la ruptura para que no se emita el `afterEvents.playerBreakBlock`, y las muertes en zonas protegidas no se filtran por el addon.

### Invitaciones, membresía, roles y administración

- **Invitación (`/s:clan invitar <jugador>`, alias `invite`):** solo el líder. Antes de invitar comprueba `clan.members.length < CLAN_LEVEL_CONFIG[getClanLevel(clan)].maxMembers`; si el clan alcanzó su cupo, rechaza con un aviso para mejorar el clan. Después busca al objetivo online por nombre exacto sin distinguir mayúsculas; rechaza auto-invitación y objetivos que ya tengan `clan_key`, y guarda en SQLite del objetivo `clan_invite = playerClanKey` (sobrescribe cualquier invitación anterior; no hay caducidad, cola ni límite de invitaciones) avisando a ambos.
- **Unirse (`/s:clan unirse <nombre>`, alias `join`):** exige una invitación pendiente `clan_invite` que apunte a un clan existente y que el nombre normalizado (`normalizeClanName`: minúsculas, sin acentos, solo alfanuméricos) coincida con el nombre del clan. Rechaza si el jugador ya pertenece a un clan y vuelve a validar `maxMembers` según el nivel actual del clan antes de agregar a `player.name` a `members`; si está lleno, rechaza y conserva la invitación. Si hay cupo, guarda, asigna `clan_key`, limpia la invitación y actualiza tags/nametag.
- **Salir (`/s:clan salir`, alias `leave`):** un miembro que no sea líder puede salir; se elimina de `members`, se guarda, se limpia `clan_key` y tags. El líder no puede salir: debe promover a otro miembro o disolver el clan.
- **Expulsar (`/s:clan expulsar <jugador>`, alias `kick`):** solo el líder; el objetivo debe estar en `members` (comparación sin mayúsculas) y no ser el propio líder. Se elimina del arreglo, se guarda y, si está online, se limpia su `clan_key`, tags y nametag con aviso; se anuncia al clan/mundo.
- **Promover (`/s:clan promover <jugador>`, alias `promote`):** solo el líder; el objetivo debe ser miembro y distinto del líder. Cambia `clan.owner` al nombre resuelto del miembro y guarda; el líder anterior permanece como miembro normal. Es una transferencia de liderazgo, no crea roles intermedios.
- **Disolver (`/s:clan disolver`, alias `disband`):** solo el líder. Limpia `clan_key`, tags y nametag a los miembros online, elimina la entrada del clan de `clans_db`, guarda y anuncia globalmente. El saldo del banco no se reparte ni se reembolsa. Los miembros offline se reconcilian al entrar (`reconcilePlayer` detecta que el clan ya no existe y limpia su estado).
- **Información y lista:** `/s:clan info [nombre]` muestra el clan propio o uno buscado por nombre exacto sin distinguir mayúsculas (sin paginación); `/s:clan lista` (alias `list`) recorre todos los clanes y muestra nombre y número de miembros, también sin paginación ni límite.
- **Roles internos:** solo existen dos niveles de permiso: líder (`clan.owner`) y miembro. El líder puede invitar, expulsar, promover, disolver, retirar y mejorar; cualquier miembro puede depositar, salir, consultar, usar el chat de clan y aportar progreso a la misión. No hay co-líder, oficiales, permisos granulares ni interfaz para asignar roles.
- **Administración por chat:** comandos `s:adminclanes` (lista los primeros 100 clanes ordenados por nombre), `s:adminclandisolver "<nombre>"` (selecciona clan por clave o nombre y muestra datos) y `s:adminclanconfirmar` (confirma la disolución en los 30 segundos siguientes). Requieren `isPlayerOp` (nivel de permiso `Operator` o `isOp()`), se escriben sin `/` y se interceptan en `world.beforeEvents.chatSend` (con respaldo `world.beforeEvents.chat`); no están registrados en `customCommandRegistry`.

### Fuego amigo, chat, nametags y relaciones externas

- **Fuego amigo (`entityHurt`):** la constante `CLAN_FRIENDLY_FIRE_ALLOWED` es `false`. Si víctima y atacante son jugadores y ambos comparten una misma clave `clan_key` no vacía, `event.cancel = true`. `getDamageSourcePlayer` reconoce como atacante a un jugador directo o al propietario de un proyectil (`minecraft:projectile.owner`); si no, usa `damagingEntity`. Los subcomandos `pvp`, `enable`, `disable`, `activar` y `desactivar` solo responden que el fuego amigo no puede activarse. El campo `pvpDisabled` guardado al crear el clan no se consulta en ninguna otra parte.
- **Chat de clan:** `/s:c <mensaje>` y `/s:clan chat <mensaje>` envían el mensaje solo a jugadores online cuyo nombre esté en `clan.members` (comparación exacta), con formato `§x[Clan <nombre>] §f<remitente>: <mensaje>`. No hay cooldown, silencio ni historial; funciona entre dimensiones. El chat global no lo formatea `clans_addon`: solo escribe los tags para que `ranks_addon` los use.
- **Nametag:** `applyClanNametag` arma rol administrativo, etiqueta especial, insignia, prefijo de clan, nombre y una barra de salud con corazón y valores redondeados; se llama al asignar/limpiar clan y al reconciliar en `playerSpawn`. El bucle cada 40 ticks (2 segundos) recalcula el nametag de todos los jugadores leyendo `equipped_title` y `ranks:special_label_v1` desde el namespace `ranks_addon` (no `clans_addon`), incluye el prefijo `badge:`/`badge_color:` mediante `getBadgePrefix(player)` igual que `applyClanNametag`, añade el prefijo de clan, el rol administrativo (tag `fcx_admin:badge_role:` como respaldo) y la barra de salud, y solo actualiza si cambió (`lastRenderedNameTags`, limpiado en `playerLeave`).
- **Relación con `survival_world_addon` (Waystones):** `survival_world_addon` lee `clans_addon`/mundo/`clans_db` y `clans_addon`/jugador/`clan_key` (con respaldo en el tag `clan:`) para resolver si dos jugadores comparten clan; un Waystone con acceso `Solo Clan` autoriza al dueño y a jugadores del mismo clan. `clans_addon` no llama a `survival_world_addon`, solo expone los datos.
- **Relación con `pyro_combat_addon`:** `pyro_combat_addon` implementa su propio `areSameClan` leyendo `clans_addon` `clan_key` y el tag `clan:` para excluir aliados en efectos exóticos, torretas y drones. `clans_addon` no tiene código de pirotecnia.
- **Relación con `protection_addon`:** `protection_addon` emite `scriptevent clans:sync_coliseums <json>` cada 200 ticks para sincronizar coliseos; el listener de `clans_addon` solo procesa `event.id === "cmd"` y descarta cualquier otro ID, por lo que ignora `clans:sync_coliseums`. No hay lógica de coliseos, duelos, guerras ni alianzas dentro de `clans_addon`. La protección de terrenos tampoco se consulta al crear, invitar o chatear.

### Persistencia SQLite V3

- **Mundo (`clans_addon`):** `clans_db` contiene el mapa completo de clanes serializado en JSON. Las claves `fcx_admin:visual_role_v1` y `fcx_admin:visual_role_lease_v1` se leen para el prefijo de rol, pero el addon no las escribe; el lease real lo escribe `fcx_limited_admin` en su propio namespace, por lo que normalmente se usa el tag de rol.
- **Jugador (`clans_addon`):** `clan_key` y `clan_invite`; se leen también `equipped_title` y `ranks:special_label_v1` desde el namespace `ranks_addon` (namespace correcto), y `fcx_admin:visual_role_v1` desde `clans_addon` como respaldo del prefijo de rol (el lease real lo escribe `fcx_limited_admin` en su propio namespace, por lo que suele usarse el tag `fcx_admin:badge_role:`). `economy_emission_budget_v1` se lee como migración legacy del techo de emisión en misiones de clan; la emisión vigente se guarda en los scoreboards `emission_day` y `emission_earned`.
- **Caché y volcado:** `clansCache` evita releer/parsear `clans_db` mientras esté sucio; `dynamicJsonCache` cachea el JSON crudo de claves mundiales; `flushClansData` se ejecuta cada 160 ticks (8 segundos). No usa `dynamicProperties`.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques, entidades ni Resource Pack. Todo el uso es por comandos y chat:

1. **Crear un clan:** `/s:clan crear <nombre>`; el nombre debe tener entre 2 y 20 caracteres válidos, no estar prohibido y no existir. El clan se crea gratis, con el creador como líder, color aleatorio, banco en `$0` y una misión cooperativa aleatoria.
2. **Invitar y unirse:** el líder ejecuta `/s:clan invitar <jugador>` con el jugador online; el invitado acepta con `/s:clan unirse <nombre>` usando el nombre del clan. No hay caducidad de invitación, pero ambos pasos respetan el límite `maxMembers` del nivel actual del clan.
3. **Consultar y chatear:** `/s:clan info`, `/s:clan lista`, `/s:clan mision` y `/s:clan nivel` para consultar; `/s:clan chat <mensaje>` o `/s:c <mensaje>` para hablar solo con miembros online. Los alias en inglés (`help`, `create`, `invite`, `join`, `leave`, `kick`, `list`, `promote`, `disband`, `deposit`, `withdraw`, `quest`, `level`, `upgrade`) se aceptan en el subcomando.
4. **Banco y mejoras:** cualquier miembro aporta con `/s:clan depositar <cantidad>`; el líder retira con `/s:clan retirar <cantidad>` y sube de nivel con `/s:clan mejorar` si el banco cubre el costo del siguiente nivel.
5. **Misiones:** picar menas/troncos/obsidiana/glowstone o eliminar mobs mientras se tiene una misión activa avanza el contador compartido; al completarla se deposita la recompensa en el banco (sujeta al cupo de emisión del jugador que completó) y se asigna otra misión.
6. **Salir, expulsar, promover o disolver:** `/s:clan salir`, `/s:clan expulsar <jugador>`, `/s:clan promover <jugador>` y `/s:clan disolver`. El líder debe promover o disolver para dejar el clan; disolver borra el banco sin reembolso.
7. **Administración:** un operador con chat disponible escribe `s:adminclanes`, `s:adminclandisolver "<nombre>"` y `s:adminclanconfirmar` (sin `/`) en los 30 segundos siguientes.

## Comandos y permisos

| Comando / Trigger | Permisos | Descripción |
|---|---|---|
| `/s:c <mensaje>` | `CommandPermissionLevel.Any`; jugador con clan | Envía un mensaje privado a los miembros online del clan |
| `/s:clan` (subcomandos abajo) | `CommandPermissionLevel.Any`; solo jugadores | Despacha la gestión de clanes |
| `/s:clan ayuda`, `/s:clan help` | Cualquier jugador | Muestra la lista de subcomandos y la política de fuego amigo desactivado |
| `/s:clan crear <nombre>`, `/s:clan create <nombre>` | Cualquier jugador sin clan | Crea un clan gratuito con nombre validado |
| `/s:clan invitar <jugador>`, `/s:clan invite <jugador>` | Solo líder del clan | Envía una invitación a un jugador online sin clan |
| `/s:clan unirse <nombre>`, `/s:clan join <nombre>` | Jugador invitado sin clan | Acepta la invitación si el nombre normalizado coincide |
| `/s:clan salir`, `/s:clan leave` | Miembro que no sea líder | Abandona el clan y limpia tags/nametag |
| `/s:clan expulsar <jugador>`, `/s:clan kick <jugador>` | Solo líder | Expulsa a un miembro y limpia su estado si está online |
| `/s:clan info [nombre]` | Cualquier jugador | Muestra información del clan propio o de un clan por nombre |
| `/s:clan lista`, `/s:clan list` | Cualquier jugador | Lista todos los clanes con su número de miembros |
| `/s:clan promover <jugador>`, `/s:clan promote <jugador>` | Solo líder | Transfiere el liderazgo a otro miembro |
| `/s:clan disolver`, `/s:clan disband` | Solo líder | Disuelve el clan y pierde el saldo del banco |
| `/s:clan chat <mensaje>` | Miembro del clan | Envía mensaje al chat privado del clan |
| `/s:clan depositar <cantidad>`, `/s:clan deposit <cantidad>` | Cualquier miembro | Deposita dinero del scoreboard `money` al banco del clan |
| `/s:clan retirar <cantidad>`, `/s:clan withdraw <cantidad>` | Solo líder | Retira dinero del banco del clan al scoreboard `money` |
| `/s:clan mision`, `/s:clan quest` | Cualquier miembro | Muestra la misión cooperativa activa, progreso y recompensa |
| `/s:clan nivel`, `/s:clan level` | Cualquier miembro | Muestra nivel, beneficio declarado, banco y costo del siguiente nivel |
| `/s:clan mejorar`, `/s:clan upgrade` | Solo líder | Paga la mejora de nivel con fondos del banco del clan |
| `/s:clan pvp`, `/s:clan enable`, `/s:clan disable`, `/s:clan activar`, `/s:clan desactivar` | Cualquier jugador | Solo responde que el fuego amigo no puede activarse |
| Mensaje de chat `s:adminclanes` | Operador (`PlayerPermissionLevel.Operator` o `isOp()`); requiere `beforeEvents.chatSend` o `beforeEvents.chat` | Lista hasta 100 clanes con líder y número de miembros |
| Mensaje de chat `s:adminclandisolver "<nombre>"` | Operador; requiere `beforeEvents.chatSend` o `beforeEvents.chat` | Selecciona un clan por clave o nombre y pide confirmación en 30 s |
| Mensaje de chat `s:adminclanconfirmar` | Operador; requiere `beforeEvents.chatSend` o `beforeEvents.chat` | Confirma la disolución administrativa pendiente dentro de 30 s |
| `scriptevent cmd` con mensaje `clan ...` o `c ...` | Solo si `sourceEntity` es jugador | Ejecuta `handleClanCommand` con los argumentos separados por espacios |
| `scriptevent` `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync`, `sqlite:sync_complete` | Solo origen que no sea jugador | Rehidratación y handshake del puente SQLite V3 |

- No existe `scriptevent s:clan` ni comandos custom administrativos `/s:adminclanes`; los comandos administrativos solo funcionan por mensaje de chat sin barra. `clans:sync_coliseums` no está manejado. El addon emite `currency:wealth_ping` tras modificar `money`.
- Los comandos `/s:clan` y `/s:c` se registran en `system.beforeEvents.startup` con `customCommandRegistry`; `/s:clan` acepta hasta 4 parámetros de texto opcionales después de `clan`.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.2` (UUID `c21e64f8-0b3c-4f8f-95f0-2f4f1f67b5e5`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** manifiesto declara `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`, pero `scripts/main.js` solo importa `@minecraft/server`; no usa formularios UI. `ErrorReporter.js` deduplica errores en consola.
- **Dependencias del catálogo:** `currency` y `ranks`.
- **Interacciones verificadas:**
  - `currency_addon`: lectura/escritura directa del scoreboard `money`, uso compartido de `emission_day` y `emission_earned` solo para recompensas de misiones de clan y emisión de `currency:wealth_ping`. No usa ahorros, tarjeta, bóveda ni API de banco.
  - `survival_world_addon`: `Waystones` con acceso `Solo Clan` resuelven el clan del dueño consultando `clans_db` y `clan_key`/tag `clan:`; no hay llamada inversa desde `clans_addon`.
  - `pyro_combat_addon`: resuelve clanes por `clan_key` o tag `clan:` para evitar daño a aliados en torretas, drones y efectos exóticos; `clans_addon` no depende de pirotecnia.
  - `protection_addon`: no hay integración efectiva de coliseos; `protection_addon` emite `clans:sync_coliseums` cada 200 ticks y `clans_addon` lo ignora al filtrar solo `event.id === "cmd"`. Los duelos y coliseos pertenecen a `protection_addon`, no a este addon.
  - `ranks_addon`: lee los tags `clan:` y `clan_color:` para el prefijo del chat global; `clans_addon` no formatea el chat global.
- **Persistencia:** SQLite V3 con handshake `sqlite:*`, rechazo de jugadores en eventos de rehidratación y escritura de `clans_db` en mundo; `clansCache`/`dynamicJsonCache` en RAM. No hay `dynamicProperties`.
- **Dependencia de chat:** los comandos administrativos usan `world.beforeEvents.chatSend` (con respaldo `world.beforeEvents.chat`), que puede no estar disponible en 2.11.0; el resto de comandos custom, `scriptevent cmd` y listeners de juego funcionan sin ese hook.

## Notas de versión

- Versión actual del manifiesto: `1.0.2`, min_engine `1.26.0`; descripción del manifiesto: "Sistema nativo de Clanes y prefijos en chat/nametags". No existen archivos de changelog por addon.
- **Hotfix v1.20.1 (2026-12-15):** valida `maxMembers` según el nivel del clan al invitar y al unirse/aceptar; corrige la lectura de `equipped_title` y `ranks:special_label_v1` en el bucle de nametags usando `ranks_addon`; y conserva el prefijo `badge:`/`badge_color:` en el nametag periódico.
- **Discrepancias y observaciones detectadas en código:**
  - **Costos y capacidades de nivel distintos a las guías:** las guías indican niveles 2 a 5 con costos `$10,000`, `$25,000`, `$50,000` y `$100,000` y capacidades máximas de 12, 16, 20 y 24 miembros; el código define `$25,000`, `$75,000`, `$150,000` y `$300,000` y `maxMembers` de 12, 16, 20 y 25 (nivel 1 con 8). El README también habla de "hasta 24 miembros" en nivel 5.
  - **Beneficios de nivel solo declarativos:** "Aura de velocidad entre aliados" (nivel 3), "Bono de experiencia" (nivel 4) y "Distintivo dorado imperial" (nivel 5) existen únicamente como cadenas en `perk`; no hay código que aplique efectos, XP, tags o nametag especial por nivel.
  - **Contrato de coliseos ignorado:** `protection_addon` sigue emitiendo `clans:sync_coliseums` cada 200 ticks, pero el listener de `clans_addon` descarta todo lo que no sea `event.id === "cmd"`; no hay gestión de coliseos, guerras ni alianzas en este addon.
  - **Comandos administrativos mal documentados:** las guías anuncian `/s:adminclanes` como comando con barra; no está registrado en `customCommandRegistry`. El código solo intercepta los mensajes de chat `s:adminclanes`, `s:adminclandisolver "<nombre>"` y `s:adminclanconfirmar` sin barra, y depende de `world.beforeEvents.chatSend`. Además, `ranks_addon` también se suscribe al chat y puede formatear/reenviar mensajes antes o después de esta intercepción.
  - **Emisión y recompensas de clan:** al completar una misión, la emisión diaria de `$50,000` se descuenta del jugador que completó la misión (`emission_day`/`emission_earned`), aunque la recompensa se deposite en `clan.balance`; si el jugador agotó su cupo, la misión se completa con `$0` y rota sin compensación posterior. Si no hay `triggeringPlayer`, el código acredita la recompensa sin reservar emisión.
  - **Fallos de guardado en banco/mejoras:** el depósito descuenta el dinero antes de actualizar el banco y no comprueba el retorno de `saveClansData`; la mejora de nivel tampoco comprueba el retorno del guardado antes de anunciar el nuevo nivel. Solo el retiro revierte el saldo del clan si falla el guardado o la acreditación al jugador.
  - **Invitaciones sin caducidad:** `clan_invite` se guarda en SQLite del jugador y no se limpia al salir, caducar ni disolverse el clan; una invitación antigua puede seguir presente y, si el clan vuelve a existir con la misma clave y nombre normalizado, podría aceptarse.
  - **Anti-farm volátil:** `placedBlockTracker` vive en RAM con límite de 4096 posiciones y no distingue si el bloque colocado fue por otro jugador; los bloques colocados antes de un reinicio o expulsados del Map pueden contar para las misiones de clan.
  - **Disolver sin devolución:** al disolver un clan se elimina `clans_db[key]` incluido su `balance`, sin repartir ni reembolsar el dinero a los miembros; los miembros offline no reciben aviso hasta su próximo `playerSpawn`.
  - **Dependencia UI innecesaria:** el manifiesto declara `@minecraft/server-ui` `2.3.0` aunque el script no importa ni usa formularios de ese módulo.
