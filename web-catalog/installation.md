# Instalación — FCX Bedrock Addons

Guía técnica de instalación de la suite **FCX Bedrock Addons** (`v1.22.0`): 34 Behavior Packs y 6 Resource Packs, con Script API `@minecraft/server` `2.11.0`, `@minecraft/server-ui` `2.3.0` y persistencia externa **SQLite V3** en servidores dedicados. El despliegue de producción está pensado para **Minecraft Bedrock Dedicated Server (BDS) 1.26.x**; en mundos locales y Realms los packs pueden cargarse, pero el puente SQLite no puede ejecutarse y la persistencia de negocio queda limitada.

## Requisitos

- **Servidor:** Minecraft Bedrock Dedicated Server `1.26.x`; el repositorio declara `server_version_tested: "1.26.60.0"` en `manifest_addons.json`. El manifiesto mayoritario es `min_engine_version: [1, 26, 0]` (31 de 34 Behavior Packs y 5 de 6 Resource Packs); los 3 módulos Survival+ y `survival_plus_rp` declaran `min_engine_version: [1, 21, 50]`, pero la suite se distribuye y prueba como conjunto en BDS `1.26.x`.
- **Node.js:** `>= 22.5.0` según `bridge/package.json`; el puente intenta primero `node:sqlite` nativo y, si no está disponible, usa `better-sqlite3` declarado como dependencia opcional. `start-server.sh` exige Node.js 22 o superior.
- **Sistema operativo:** Linux/VPS con Bash para `install.sh` y `start-server.sh`; en Windows se incluye `start-server.bat` para lanzar el demonio con `bedrock_server.exe`.
- **Script APIs:** los 34 Behavior Packs declaran `@minecraft/server` `2.11.0`; 29 de ellos declaran además `@minecraft/server-ui` `2.3.0`. Ningún manifiesto declara `@minecraft/server-net` ni `capabilities` experimentales, y no hay módulos de tipo `experimental` o `beta`.
- **Opciones experimentales:** no se requiere activar Beta APIs ni experimentos de Script API. Los manifiestos no declaran capacidades experimentales y la documentación del repositorio (`README.md`, `AGENTS.md`) especifica cero toggles experimentales. Si tu BDS restringe módulos en `config/default/permissions.json`, deben estar permitidos `@minecraft/server` y `@minecraft/server-ui` en `allowed_modules`; no se necesita `@minecraft/server-net`.
- **Opciones de `server.properties`:** `allow-cheats=true` (la suite lo recomienda y `install.sh` avisa si está desactivado porque algunos scripts y comandos lo requieren), `content-log-console-output-enabled=true` (obligatorio para que el demonio SQLite lea las líneas `[SQLITE_SAVE_V1]`, `[SQLITE_SAVE_CHUNK_V1]` y `[SQLITE_REQUEST_SYNC]` emitidas por consola) y se recomienda `content-log-file-enabled=true` para depurar. `level-name` define la carpeta del mundo donde `install.sh` copia las listas de activación.

## Estructura del repositorio y empaquetado

```text
pack-minecraft-survival-addons/
├── behavior_packs/          # 34 Behavior Packs (scripts ES Modules, datos, entidades e ítems)
├── resource_packs/          # 6 Resource Packs: christmas_event_rp, pyro_combat_rp, survival_plus_rp, java_combat_rp, quick_craft_rp, rgb_xp_bar_rp
├── bridge/                  # Demonio SQLite V3: sqlite-daemon.js, database.js, package.json, test-bridge.js
├── world_config/            # world_behavior_packs.json (34) y world_resource_packs.json (6)
├── manifest_addons.json     # Inventario maestro de UUIDs, versiones y release_version
├── tools/                   # sync-shared.js, build-mcpacks.js, build-release.py, generadores, tests y validadores
├── install.sh               # Instalador Linux/VPS
├── start-server.sh          # Lanzador supervisado Linux/VPS
├── start-server.bat         # Lanzador supervisado Windows
├── mcpacks/                 # Salida local de node tools/build-mcpacks.js (no versionada)
└── data/                    # Base SQLite local por defecto fuera del BDS; en BDS se usa <bds>/data/
```

- **Inventario maestro:** `manifest_addons.json` contiene `release_version: "1.22.0"`, `server_version_tested: "1.26.60.0"`, `script_api_module: "@minecraft/server 2.11.0"`, 34 Behavior Packs y 6 Resource Packs con UUID y versión.
- **Listas de activación:** `world_config/world_behavior_packs.json` contiene exactamente las 34 entradas de `manifest_addons.json` con sus versiones actuales; `world_config/world_resource_packs.json` contiene las 6 entradas de Resource Packs.
- **Resource Packs y su relación con los Behavior Packs:**

| Resource Pack | UUID | Versión | Behavior Packs que lo usan |
|---|---|---:|---|
| `christmas_event_rp` | `d4e4083d-a51a-4e31-944d-287d76d882c7` | 1.11.0 | `christmas_event_addon` |
| `pyro_combat_rp` | `b938f693-0823-4619-b21d-ff68f4fd0313` | 1.4.0 | `pyro_combat_addon` |
| `survival_plus_rp` | `f31d8843-a973-4ab8-9390-ee5736f114d2` | 1.3.0 | `survival_utility_addon`, `survival_world_addon` y `survival_rpg_addon` (RP unificado compartido) |
| `java_combat_rp` | `38b1f35a-9c87-4fd0-a48a-1cb49159f431` | 1.0.1 | `java_combat_addon` |
| `quick_craft_rp` | `263bb168-aff7-47c9-a100-9fc0fb396220` | 1.0.0 | `quick_craft_addon` |
| `rgb_xp_bar_rp` | `42c23c8b-8703-4adf-8b1d-502a154005dc` | 1.0.0 | `rgb_xp_bar_addon` |

- **Empaquetado local:** `node tools/build-mcpacks.js` genera un `.mcpack` por Behavior Pack y por Resource Pack en `mcpacks/` (34 + 6), con ZIP POSIX, verificación CRC y exclusión de secretos. El archivo `OwnerProvisioning.js` se excluye y, cuando un pack lo importa, el empaquetador inyecta una copia exacta de `OwnerProvisioning.example.js` (plantilla deshabilitada) como valor por defecto seguro. El flujo de GitHub Actions (`tools/build-release.py`) genera además el ZIP completo de BDS, el `.mcaddon` con todos los addons y el paquete navideño independiente con `SHA256SUMS.txt`.

## Instalación en Servidor Dedicado (BDS)

### Instalación automatizada en Linux o VPS

```bash
git clone https://github.com/ElOmar3/pack-minecraft-survival-addons.git
cd pack-minecraft-survival-addons
chmod +x install.sh start-server.sh
./install.sh /ruta/a/tu/servidor-bds
```

`install.sh` realiza las siguientes acciones verificadas en el script:

1. Detecta la carpeta del mundo leyendo `level-name=` de `server.properties` (por defecto `Bedrock level`).
2. Respalda `behavior_packs/fcx_limited_admin/scripts/config/OwnerProvisioning.js` si ya existe en el servidor; borra y recopía cada Behavior Pack desde el repositorio a la carpeta `behavior_packs/` del BDS; elimina cualquier `OwnerProvisioning.js` copiado desde el repo y restaura el respaldo del servidor o copia `OwnerProvisioning.example.js` a `OwnerProvisioning.js` si no había respaldo.
3. Borra y recopía los 6 Resource Packs en `resource_packs/` del BDS.
4. Copia `world_config/world_behavior_packs.json` y `world_config/world_resource_packs.json` dentro de `worlds/<level-name>/`.
5. Revisa `server.properties`: avisa y ofrece activar `allow-cheats=true` si está en `false`; avisa y ofrece activar `content-log-console-output-enabled=true` si falta o no es verdadero; informa si `content-log-file-enabled=true` no está activo.
6. Verifica `config/default/permissions.json` de forma no destructiva y avisa si `allowed_modules` no menciona `@minecraft/server-ui`; no sobrescribe la configuración sensible.
7. Copia `tools/` y `bridge/` al directorio del BDS y copia `start-server.sh` en la raíz del BDS con permisos de ejecución.

Configura o confirma en `server.properties`:

```properties
allow-cheats=true
content-log-file-enabled=true
content-log-console-output-enabled=true
```

Inicia el servidor con el supervisor SQLite (no ejecutes `bedrock_server` directamente si quieres persistencia WAL, respaldos y captura de guardados):

```bash
cd /ruta/a/tu/servidor-bds
./start-server.sh
```

El script `start-server.sh` ejecuta `node bridge/sqlite-daemon.js --bds-path /ruta/a/tu/servidor-bds --auto-restart`; puede ejecutarse dentro de `screen` o `tmux` para sesiones 24/7.

### Instalación manual en BDS

1. Copia los 34 directorios de `behavior_packs/` a `behavior_packs/` en la raíz del BDS.
2. Copia los 6 directorios de `resource_packs/` a `resource_packs/` en la raíz del BDS.
3. Copia `world_config/world_behavior_packs.json` y `world_config/world_resource_packs.json` a `worlds/<level-name>/` (sustituyendo las listas existentes; las versiones deben coincidir con los `manifest.json` copiados).
4. Copia `bridge/` y `tools/` a la raíz del BDS. En Windows, coloca `start-server.bat` junto a `bridge/` o ejecuta `node bridge/sqlite-daemon.js --bds-path "C:\ruta\bds" --auto-restart`.
5. Arranca con `./start-server.sh` en Linux o `start-server.bat` en Windows.

## Instalación en Mundo Local y Realms

- **Paquetes para cliente:** usa el `.mcaddon` completo de la release (34 Behavior Packs + 6 Resource Packs) o importa los `.mcpack` generados con `node tools/build-mcpacks.js` desde la pantalla de recursos de Minecraft Bedrock. Activa los 34 Behavior Packs y los 6 Resource Packs en la configuración del mundo; `survival_plus_rp` se activa una sola vez para los 3 módulos Survival+.
- **Colocación manual en un mundo local:** copia los 34 directorios de `behavior_packs/` a la carpeta `behavior_packs/` del mundo, los 6 de `resource_packs/` a `resource_packs/` del mundo y los dos JSON de `world_config/` a la raíz del mundo. Las entradas de las listas deben conservar `pack_id` y `version` exactos de los manifiestos copiados.
- **Realms:** sube un mundo creado localmente con los 34 Behavior Packs y 6 Resource Packs activados; no es posible subir el demonio Node.js `bridge/` a Realms.
- **Limitación de persistencia en local y Realms:** el puente SQLite V3 solo se ejecuta como proceso externo en BDS. Sin demonio, los addons entran en modo degradado tras unos 200 ticks (10 segundos): la RAM es la fuente de verdad, las escrituras se emiten marcadas `unhydrated=true` pero no hay base SQLite en disco. Los scoreboards y datos vanilla del mundo (por ejemplo `money`, efectos, bloques, cofres o tags) pueden sobrevivir según el guardado normal del mundo, pero los datos de negocio que viven en SQLite (claims y zonas, warps, clanes, tiendas, waystones, mochilas, mascotas, subastas, banco, expediciones, entre otros) no persisten tras reiniciar o recargar. Para producción 24/7 usa BDS con el supervisor.
- **OwnerProvisioning en paquetes distribuidos:** los `.mcpack` y `.mcaddon` generados inyectan la plantilla deshabilitada `OwnerProvisioning.example.js`; no contienen secretos. El enrolamiento del `OWNER` de `fcx_limited_admin` requiere generar un token en la copia del servidor con `node tools/generate_admin_token.js`, que crea el `OwnerProvisioning.js` local real.

## Persistencia SQLite V3 y configuración del puente

### Qué hace `bridge/`

- **Demonio supervisor (`bridge/sqlite-daemon.js`):** envuelve al ejecutable `bedrock_server` o `bedrock_server.exe`, reenvía la entrada estándar de consola a BDS, lee `stdout` y `stderr` y procesa las líneas de protocolo emitidas por los scripts:
  - `[SQLITE_SAVE_V1]`: escritura de una clave `addon/owner/key` con valor, borrado, marcas `unhydrated`, `intentional` e `immediate`.
  - `[SQLITE_SAVE_CHUNK_V1]`: reensamblado de guardados grandes emitidos por los addons en fragmentos de 1200 caracteres.
  - `[SQLITE_REQUEST_SYNC]`: petición de rehidratación de un addon; el demonio responde con `scriptevent sqlite:sync` para valores de hasta 600 caracteres o `scriptevent sqlite:load_chunk` en fragmentos de 600 caracteres, y cierra con `scriptevent sqlite:sync_complete`.
  - `[FCX_RELAY_BAN_REQUEST_V1]`: relay de moderación que reenvía la solicitud como `scriptevent server:moderation` a BDS.
- **Base de datos (`bridge/database.js`):** usa `node:sqlite` nativo de Node.js o `better-sqlite3` como respaldo; abre `<bds>/data/pacifico_server.db` (o la ruta indicada con `--db-path` o `SQLITE_DB_PATH`) con `PRAGMA journal_mode = WAL`, `synchronous = FULL`, `busy_timeout = 5000`, `temp_store = MEMORY` y caché de 64 MB. Crea las tablas `addon_storage` (clave primaria `addon, owner, key`, con `is_deleted` y `updated_at`) y `bridge_meta`.
- **Batching y guardias:** agrupa escrituras cada 50 ms o al alcanzar 100 operaciones; las claves críticas y las marcadas `immediate` se vuelcan de forma síncrona. Dispone de guardias anti-wipe que bloquean escrituras vacías no hidratadas, colecciones críticas vaciadas sin `intentional` y escrituras críticas durante los primeros 30 segundos de arranque.
- **Respaldos y apagado:** genera un respaldo en caliente cada 60 minutos en `<bds>/backups/sqlite/pacifico_backup_<timestamp>.db` y rota los últimos 24. Ante `SIGINT` o `SIGTERM`, envía `stop` a BDS, drena `stdout`/`stderr`, ejecuta `flushSync()` y `PRAGMA wal_checkpoint(TRUNCATE)` y cierra la base limpiamente. Con `--auto-restart` reinicia BDS 5 segundos después de un cierre inesperado. El modo `--pipe` o `BDS_PIPE_MODE=1` permite usar el demonio como filtro de tuberías.
- **Protocolo dentro de los addons:** cada Behavior Pack incluye el bloque compartido de handshake SQLite V3 (`tools/sync-shared.js` permite verificar la paridad con `node tools/sync-shared.js --check`). Los addons solicitan sincronización al arrancar y en los ticks 20, 120 y 400, rechazan cualquier evento `sqlite:load`, `sqlite:load_chunk`, `sqlite:sync` o `sqlite:sync_complete` originado por un jugador, y tras unos 10 segundos sin confirmación pasan a modo degradado.
- **Instalación de dependencias opcionales:** con Node.js 22.5 o superior que incluya `node:sqlite` no se necesita `npm install`. Si tu binario de Node no expone `node:sqlite` y el puente falla indicando que no encontró `node:sqlite` ni `better-sqlite3`, ejecuta `cd bridge && npm install` (instala la dependencia opcional `better-sqlite3`) o actualiza Node.js a una versión 22/24 con SQLite nativo.

### Arranque y verificación del puente

```bash
# Linux / VPS: dentro de screen o tmux
./start-server.sh /ruta/a/tu/servidor-bds

# Alternativa manual con el demonio directamente
node bridge/sqlite-daemon.js --bds-path /ruta/a/tu/servidor-bds --auto-restart

# Windows: coloca start-server.bat en la raíz del BDS o ejecuta
node bridge/sqlite-daemon.js --bds-path "C:\ruta\bds" --auto-restart
```

- El demonio crea `<bds>/data/pacifico_server.db` y `<bds>/backups/sqlite/` si no existen. La ruta por defecto cuando se pasa `--bds-path` es `<bds>/data/pacifico_server.db`; si ejecutas el demonio sin `--bds-path`, usa la carpeta padre de `bridge/` como BDS por defecto.
- Verifica el estado del motor con `node bridge/test-bridge.js`; la suite crea un sandbox temporal, prueba WAL, 500 escrituras, borrados, objetos grandes, respaldos y rehidratación.
- Verifica la paridad del bloque SQLite V3 de los 34 packs con `node tools/sync-shared.js --check`.

### Respaldo y restauración

1. Detén el servidor con `Ctrl+C` sobre el supervisor o el comando `stop` en consola para que el demonio haga checkpoint y cierre.
2. Localiza el respaldo deseado en `<bds>/backups/sqlite/`.
3. Cópialo sobre `<bds>/data/pacifico_server.db`.
4. Si existen `pacifico_server.db-wal` o `pacifico_server.db-shm`, elimínalos antes de arrancar.
5. Inicia de nuevo con `./start-server.sh` o `start-server.bat`; los addons se rehidratarán desde SQLite.

### Funcionamiento sin puente

Si el BDS se arranca directamente con `bedrock_server` sin el supervisor, o si `content-log-console-output-enabled` está desactivado, el demonio no recibe los guardados ni las peticiones de sincronización. Los addons siguen funcionando con estado en RAM y pasan a modo degradado tras unos 10 segundos, pero no hay persistencia SQLite en disco: claims, warps, hogares, clanes, tiendas, banca y demás datos de negocio se pierden al reiniciar o recargar. Las escrituras realizadas en modo degradado se marcan `unhydrated=true` para que un demonio que se conecte tarde no vacíe datos ya guardados en la base.

## Orden de carga y dependencias clave

El orden oficial de `world_config/world_behavior_packs.json` (el mismo de `manifest_addons.json`) es:

```text
1. core_commands_addon          17. clans_addon
2. currency_addon               18. protection_addon
3. warps_addon                  19. jobs_addon
4. shop_addon                   20. blood_moon_addon
5. ranks_addon                  21. newbie_addon
6. quests_addon                 22. anticheat_addon
7. rewards_addon                23. antidupe_addon
8. camera_follower_addon        24. fcx_limited_admin
9. casino_addon                 25. block_audit_addon
10. auction_house_addon         26. server_boosters_addon
11. crates_addon                27. christmas_event_addon
12. horde_event_addon           28. pyro_combat_addon
13. lag_cleaner_addon           29. survival_utility_addon
14. mining_fever_addon          30. survival_world_addon
15. trade_addon                 31. survival_rpg_addon
16. home_spawn_addon            32. java_combat_addon
                                33. quick_craft_addon
                                34. rgb_xp_bar_addon
```

Los Resource Packs se activan en el orden `christmas_event_rp`, `pyro_combat_rp`, `survival_plus_rp`, `java_combat_rp`, `quick_craft_rp`, `rgb_xp_bar_rp` (`world_config/world_resource_packs.json`).

- **Núcleo y hub:** `core_commands_addon` aporta `/s:menu`, `/s:ayuda`, `/s:ping` y el buscador de comandos; delega en comandos de los demás addons mediante `player.runCommand`. Los comandos `/s:*` de cada pack se registran de forma independiente, pero el hub unificado requiere `core_commands_addon`.
- **Economía central:** `currency_addon` administra la moneda `money`, la banca y el techo diario anti-inflación (`emission_day` / `emission_earned`). Varios addons (`shop_addon`, `ranks_addon`, `quests_addon`, `rewards_addon`, `casino_addon`, `auction_house_addon`, `trade_addon`, `jobs_addon`, `crates_addon`, `clans_addon`, `horde_event_addon`, `mining_fever_addon`, `blood_moon_addon`, `server_boosters_addon`, `home_spawn_addon`, `christmas_event_addon`) comparten esos scoreboards o emiten `currency:wealth_ping`; si falta `currency_addon`, las funciones que dependen de su API o de sus objetivos pueden fallar o quedar limitadas.
- **Protección, Spawn y combate:** `protection_addon` mantiene `protecciones_db` (claims, safezones, zonas comunitarias y coliseos) y es consultado por `pyro_combat_addon`, los tres módulos Survival+ y otros sistemas de combate. `home_spawn_addon` guarda spawn, hogares y tumbas; `horde_event_addon` lee sus claves `spawn_*` como ubicación de respaldo. `newbie_addon` y `clans_addon` aportan inmunidad PvP y agrupación de clanes usadas por `pyro_combat_addon`.
- **Administración y secreto local:** `fcx_limited_admin` requiere `behavior_packs/fcx_limited_admin/scripts/config/OwnerProvisioning.js` para el enrolamiento del `OWNER`. Ese archivo está en `.gitignore`, excluido de `tools/build-mcpacks.js` y excluido de los artefactos de release; solo se distribuye la plantilla `OwnerProvisioning.example.js` con `enabled: false`. En el servidor, genera un token con `node tools/generate_admin_token.js`, inicia BDS, dale OP temporal a tu cuenta desde consola y ejecuta en el juego `/s:admin enroll-owner <token>`; después desactiva el bloqueo inicial con `/s:lockdown off` (consulta `docs/GUIA_ADMINISTRACION_Y_ROLES.md`). `install.sh` preserva el `OwnerProvisioning.js` existente del servidor al actualizar; nunca compartas ni subas el archivo real con secretos.
- **Módulo navideño reversible:** `christmas_event_addon` y `christmas_event_rp` funcionan como capa estacional sobre `candy_canes`, aislada de `money`. Al terminar la temporada se pueden apagar los hooks `CHRISTMAS_EVENT_ENABLED` en `core_commands_addon`, `home_spawn_addon`, `crates_addon`, `lag_cleaner_addon` y `shop_addon`, y retirar las entradas de `christmas_event_addon` y `christmas_event_rp` de las listas de activación sin afectar al resto de la suite.
- **Pirotecnia destructiva:** `pyro_combat_addon` requiere su Resource Pack `pyro_combat_rp` para modelos, partículas y audio. Sus sistemas de seguridad y arena consultan `protection_addon`, `home_spawn_addon`, `clans_addon`, `newbie_addon` y la emisión de `currency_addon`; mantén esos addons activos si usas su modo completo.
- **Survival+ y RP compartido:** `survival_plus_rp` es un único Resource Pack para `survival_utility_addon`, `survival_world_addon` y `survival_rpg_addon`; se activa una sola vez. La entidad compartida `fcx:survival_prop` está definida en `survival_world_addon` y `survival_rpg_addon` la usa para la Mesa Arcana (`variant 4`), por lo que no debe desactivarse `survival_world_addon` si se usa `survival_rpg_addon`. Los tres Behavior Packs comparten catálogo de ítems y contratos SQLite (`bp_inv_v1`, `pets_db_v1`, `player_shops_db`, `waystones_db`, `offline_payouts_db`, `kitchen_stations_db`, `rpg_skills_db`, `arcane_tables_db`) y están protegidos en `lag_cleaner_addon`, `shop_addon` y `bridge/database.js`.

## Verificación rápida tras arrancar

1. **Logs de consola del puente:** deberías ver el banner `PACÍFICO BDS - SERVICIO PUENTE SQLITE HOST V3`, la línea `[SQLite Bridge] Iniciando BDS desde: ...`, `[SQLite Bridge] Base de datos conectada en modo WAL: .../data/pacifico_server.db`, mensajes `[SQLite Bridge] Sincronizando '<addon>': N registros encontrados.` y la confirmación de sincronización exitosa con el conteo de registros. También aparecen los avisos de inicio de los addons; por ejemplo `Warps Addon iniciado.`, `Mining Fever Addon iniciado.`, `Horde Event Addon iniciado.` y `Blood Moon Addon auditado e iniciado.`.
2. **Archivos creados:** comprueba que existe `<bds>/data/pacifico_server.db`; tras la primera hora de ejecución debe existir un archivo en `<bds>/backups/sqlite/`. Verifica que `<bds>/worlds/<level-name>/world_behavior_packs.json` tiene 34 entradas y `world_resource_packs.json` tiene 6.
3. **Comandos en juego:** escribe `/s:menu` para abrir el hub gráfico, `/s:ayuda` para la ayuda de comandos y `/s:ping` (responde `Pong`). Prueba `/s:destinos` para el menú de warps, `/s:dinero` para la economía y, tras enrolar al `OWNER`, `/s:admin` para el panel de administración. Si `fcx_limited_admin` inicia en lockdown, completa `/s:admin enroll-owner <token>` y `/s:lockdown off`.
4. **Revisiones del repositorio:** `node tools/sync-shared.js --check` debe reportar paridad de los 34 packs; `node bridge/test-bridge.js` valida WAL, batching, chunking, respaldo y rehidratación. Si modificas documentación del catálogo web, ejecuta `node scripts/export-web-catalog.mjs`.

## Solución de problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| El demonio termina con "No se encontró 'node:sqlite' nativo ni 'better-sqlite3'" | Node.js anterior a 22.5 o binario sin SQLite nativo | Instala Node.js 22 o superior con `node:sqlite`; si tu binario no lo incluye, ejecuta `cd bridge && npm install` para instalar `better-sqlite3` |
| Los datos de negocio se pierden tras reiniciar o recargar | BDS arrancado directamente con `bedrock_server` sin `start-server.sh`, `content-log-console-output-enabled=false` o `--bds-path` incorrecto | Arranca siempre con `./start-server.sh` o `start-server.bat`; activa `content-log-console-output-enabled=true`; revisa la ruta de `--bds-path` y la creación de `data/pacifico_server.db` |
| No aparecen los comandos `/s:*` o los scripts no cargan | Packs no activados, versiones de `world_behavior_packs.json` distintas a los manifiestos, `allow-cheats=false`, versión de BDS anterior a `1.26.x` o módulos bloqueados en `permissions.json` | Verifica 34 UUID y versiones en `world_behavior_packs.json` y 6 en `world_resource_packs.json`; activa `allow-cheats=true`; permite `@minecraft/server` y `@minecraft/server-ui` en `allowed_modules`; actualiza BDS |
| No se ven texturas, modelos 3D o sonidos custom | Resource Packs no activados o con versión incorrecta | Activa los 6 Resource Packs en `world_resource_packs.json` con las versiones del manifiesto; recuerda que `survival_plus_rp` sirve a los 3 módulos Survival+ y los packs dedicados (`java_combat_rp`, `quick_craft_rp`, `rgb_xp_bar_rp`) a su respectivo addon |
| `fcx_limited_admin` bloquea acciones o no reconoce al dueño | Lockdown inicial activo o `OwnerProvisioning.js` es la plantilla deshabilitada | Ejecuta `node tools/generate_admin_token.js` en el servidor, enrola con `/s:admin enroll-owner <token>` y desactiva con `/s:lockdown off`; en actualizaciones deja que `install.sh` preserve el archivo real |
| El puente no captura guardados aunque esté iniciado | `content-log-console-output-enabled` desactivado o BDS iniciado fuera del supervisor | Añade `content-log-console-output-enabled=true` y `content-log-file-enabled=true` en `server.properties`; reinicia con `start-server.sh` |
| Un jugador en local o Realms pierde claims, warps o clanes al reiniciar | En local y Realms no se ejecuta el demonio SQLite; los addons operan en modo degradado sin persistencia de negocio | Usa BDS con `bridge/` para persistencia real; en local/Realms asume el modo degradado solo para pruebas |
| El servidor no arranca con `start-server.sh` | Ruta de BDS incorrecta o falta de permisos de ejecución | Pasa la ruta explícita `./start-server.sh /ruta/bds`; ejecuta `chmod +x start-server.sh install.sh`; verifica que exista `bedrock_server` en esa carpeta |
| Se necesita revertir la base SQLite | Error administrativo o corrupción lógica | Detén el servidor, sustituye `data/pacifico_server.db` por un respaldo de `backups/sqlite/`, elimina `-wal` y `-shm` si existen y vuelve a iniciar con el supervisor |
