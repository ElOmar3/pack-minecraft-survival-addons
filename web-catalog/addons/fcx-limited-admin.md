---
slug: fcx-limited-admin
name: FCX Limited Admin
version: 1.0.1
category: Seguridad
status: estable
packs: [BP]
bpUuid: "2ae00a1d-aec0-445e-b286-248150e1ba31"
rpUuid: ""
minEngineVersion: "1.26.0"
sourcePaths: ["behavior_packs/fcx_limited_admin"]
dependencies: []
lastUpdated: 2026-12-15
---

# FCX Limited Admin

> FCX Limited Admin v1.0.0: privilegio mínimo con tokens criptográficos vinculados, 7 roles, 18 capacidades, confirmación revalidada, límites de tasa, anomalías, auditoría SHA-256 encadenada, lockdown y moderación.

## Qué añade

- **Sistema de administración y moderación con privilegio mínimo:** 32 módulos JavaScript (sin contar el archivo local sensible `OwnerProvisioning.js`), organizados en `authorization/`, `bootstrap/`, `commands/`, `config/`, `identity/`, `moderation/`, `audit/`, `security/`, `roles/`, `presentation/`, `persistence/`, `ui/` y `shared/`.
- **Identidad administrativa por token criptográfico:** cada administrador recibe un token HMAC-SHA256 de 64 caracteres hexadecimales y un binding vinculado, persistidos por jugador en SQLite V3; ser OP o tener tags vanilla no otorga autoridad administrativa dentro del addon.
- **7 roles jerárquicos y 18 capacidades:** `OWNER`, `SECURITY_ADMIN`, `MODERATOR`, `SHERIFF`, `SUPPORT`, `ESTELAR` y `AUDITOR`, con límites de duración de sanciones por rol y protección de objetivos.
- **Flujo de confirmación y doble revalidación:** las acciones sensibles pasan por un formulario `ActionFormData` de confirmación con ID de un solo uso, TTL de 30 segundos, relectura de identidad, reautorización, revalidación de objetivo, rate limit e idempotencia antes de mutar.
- **Moderación:** advertencia (`warn`), silencio (`mute`), expulsión (`kick`), ban temporal (`tempban`), ban permanente (`ban`), desbaneo (`desban`) y congelamiento (`freeze`); los bans y desbaneos se delegan al relay externo mediante pedidos en consola.
- **Observación y consultas:** inspección de jugador, teletransporte propio al objetivo, espectador con restauración de modo/posición, panel por roles, auditoría reciente, consulta de roles y reportes (actualmente sin almacenamiento).
- **Seguridad y trazabilidad:** límites de tasa persistentes con suspensión automática, detector de anomalías, journal de auditoría segmentado con hashes encadenados SHA-256, lockdown global, invalidación de confirmaciones y rol visual sincronizado para integración con Anticheat V2.
- **Persistencia SQLite V3:** todas las claves de negocio se leen y escriben mediante el puente SQLite bajo el addon `fcx_limited_admin`; la clase `DynamicPropertyStore` es un adaptador con ese nombre, pero no usa `world.setDynamicProperty` ni `player.setDynamicProperty`.

## Mecánicas clave

### Identidad criptográfica y enrolamiento del OWNER

- **Sin administradores hardcodeados:** `ADMIN_CONFIG.administrators` es un arreglo vacío, `ownerConfigured` es `false` por defecto y `ownerConfigured()` en el registro solo devuelve verdadero cuando existe `ownerPrincipalId` o la bandera de configuración. El primer propietario se enrola con un nonce de un solo uso.
- **Archivo de aprovisionamiento local:** `AdminBootstrap` y `OwnerEnrollmentService` importan `OWNER_PROVISIONING` desde `config/OwnerProvisioning.js`, un archivo local sensible excluido del repositorio, de `.gitignore`, de `tools/build-mcpacks.js` y de `install.sh`; el repositorio solo incluye `config/OwnerProvisioning.example.js` con valores de ejemplo. Este documento no lee ni reproduce el archivo real.
- **Validación del aprovisionamiento (`provisioningValid`):** `tokenDerivationKeyHex` debe ser hexadecimal de 64 caracteres. Si el owner aún no está configurado, además exige `provisioning.enabled === true`, `nonceHash` hexadecimal de 64 caracteres y `expiresAt > Date.now()`.
- **Enrolamiento (`/s:admin enroll-owner <nonce>`):** se ejecuta con un actor provisional `PROVISIONING:<sha256(player.id) truncado>` y sin token todavía; comprueba en orden que el owner no esté ya configurado, que el aprovisionamiento esté habilitado, que el nonce no haya expirado, que el jugador tenga nivel de operador externo (`player.playerPermissionLevel === PlayerPermissionLevel.Operator` o valor `2`/`"Operator"`), que `fcx_admin:owner_nonce_used_v1` no esté marcado y que `sha256(nonce)` coincida en tiempo constante con `provisioning.nonceHash`.
- **Generación al enrolar:** el token se deriva con `HMAC-SHA256(tokenDerivationKeyHex, "fcx-admin-token-v1|<timestamp>|<counter>|<entityId>|<name>")`; el `principalId` es `sha256(token)`. El binding se calcula con `HMAC-SHA256(tokenDerivationKeyHex, "fcx-admin-binding-v1|<token>|<counter>")`; se guardan el token en `fcx_admin:principal_token_v1` y el binding en `fcx_admin:principal_binding_v1` por jugador con verificación de relectura, y el registro guarda `bindingHash = sha256(binding)`. El registro añade al `OWNER` con estado `ACTIVE`, método `ONE_TIME_NONCE`, marca el nonce como usado y mantiene `adminSystemLocked = true`.
- **Auditoría del enrolamiento:** cada intento permitido o denegado se registra como INTENT/RESULT; una denegación por `CAPABILITY_DENIED` emite alerta crítica `OWNER_ENROLLMENT_DENIED`. Si falla la persistencia del resultado se fuerza `registry.setLockdown(true)` y alerta `OWNER_RESULT_AUDIT_FAILED`; si falla la escritura del registro se revoca el token provisional.
- **Resolución de identidad (`AdminIdentityResolver.resolve`):**
  - Lee `fcx_admin:principal_token_v1` del jugador (debe cumplir `^[0-9a-f]{64}$`); si no existe devuelve `IDENTITY_UNAVAILABLE`.
  - Calcula `sha256(token)` como `principalId` y busca un registro activo en el registro; si el principal fue revocado devuelve `TOKEN_REVOKED`; si no existe devuelve `ACTOR_NOT_REGISTERED`.
  - Verifica que el binding del jugador cumpla 64 hex y que `sha256(binding) === record.bindingHash` en tiempo constante; si falla devuelve `IDENTITY_UNAVAILABLE`.
  - Mantiene `livePrincipals` (`principalId -> entityId`) para impedir que dos entidades vivas usen el mismo token (`DUPLICATE_TOKEN`); `playerLeave` libera la entidad con `releaseEntity`.
- **Diagnóstico:** al `playerSpawn` inicial, 20 ticks después, se registra `[FCX_ADMIN_IDENTITY_DIAGNOSTIC]` con nombre, `entityId`, diagnóstico de `persistentId` (disponible/no disponible, enmascarado y nota `UNAPPROVED_BY_STABILITY_TEST` si existe), `tokenPresent` y prefijo de 16 caracteres del hash del principal. No imprime el token ni el binding completos.
- **Separación de vanilla:** los tags `op`, `admin` u `owner` y el nivel de operador no sustituyen la identidad por token; el único flujo que exige nivel de operador externo es el enrolamiento inicial del owner.
- **Protección del propietario:** el registro impide fijar otro owner, revocar al owner, cambiar su rol o suspenderlo; la política de objetivos también bloquea cualquier acción contra un objetivo con rol `OWNER`.

### Configuración estática, roles y capacidades

- **Configuración (`ADMIN_CONFIG`):** objeto congelado con `schemaVersion: 1`, `enabled: true`, `auditOnlyMode: false`, `enforcementEnabled: true`, `commandAuthorityEnabled: true`, `adminSystemLocked: true`, `allowPermanentBans: false`, `requireAuditPersistence: true`, `discordAlertsEnabled: true`, `anomalyDetectionEnabled: true`, `automaticAdminSuspensionEnabled: true`, `auditorReadDuringLockdown: true`, `legacyModerationMode: "SHADOWED"`, `administrators: []`, `ownerConfigured: false`, definiciones de rol por defecto, límites de castigo, límites de tasa, configuración de anomalías y journal, `confirmationTtlMs: 30_000` y `maximumReasonLength: 240`.
- **Validación (`validateAdminConfig`):** comprueba booleanos obligatorios, modo legacy permitido (`ENABLED`/`SHADOWED`/`DISABLED`), arreglo de administradores vacío, todos los roles presentes, capacidades conocidas sin comodines `*`, capacidades prohibidas por rol, auditor sin capacidades mutantes, límites de journal (segmento máximo 24 KiB, segmentos 2..256, evento menor que el segmento), todos los límites de tasa requeridos y las reglas de autoridad: `commandAuthorityEnabled` con `legacyModerationMode: "ENABLED"` se rechaza (`dual_moderation_authority_denied`) y un owner no configurado exige `adminSystemLocked: true`.
- **Roles y rangos (`ROLE_RANK`):**

| Rol | Rango | Capacidades por defecto |
|---|---|---|
| `OWNER` | 500 | Las 18 capacidades: panel, warn, mute, kick, tempban, permaban, unban, freeze, inspect, spectate, teleport self, reports view/resolve, audit view, roles view/assign/revoke y lockdown |
| `SECURITY_ADMIN` | 400 | Panel, warn, mute, kick, tempban, permaban nominal, unban, freeze, inspect, spectate, reports view y audit view; sin teleport self, reports resolve, roles ni lockdown |
| `MODERATOR` | 300 | Panel, warn, mute, kick, tempban, unban, freeze, inspect, spectate, teleport self, reports view y reports resolve; sin permaban, audit, roles ni lockdown |
| `SHERIFF` | 250 | Solo tempban y freeze |
| `SUPPORT` | 200 | Panel, warn, inspect y reports view |
| `ESTELAR` | 150 | Ninguna capacidad |
| `AUDITOR` | 100 | Panel, inspect, reports view, audit view y roles view (sin capacidades mutantes) |

- **Permaban:** `SECURITY_ADMIN` tiene `PLAYER_PERMABAN` en la definición nominal, pero `AuthorizationService.authorize()` deniega `PLAYER_PERMABAN` a cualquier rol distinto de `OWNER` mientras `allowPermanentBans` sea `false` (valor por defecto en `ADMIN_CONFIG`). En la configuración actual solo `OWNER` puede aplicar `/s:ban` permanente.
- **Capacidades mutantes (`MUTATING_CAPABILITIES`):** mute, kick, tempban, permaban, unban, freeze, spectate, teleport self, reports resolve, roles assign/revoke y lockdown. `warn`, `inspect`, panel, reports view, audit view, roles view y demás consultas no están en ese conjunto; el bloqueo de lockdown solo afecta a capacidades mutantes.
- **Evaluación de autorización (`AuthorizationService.authorize`):**
  - Rechaza con `ADMIN_DISABLED` si `config.enabled` es falso; exige actor con `principalId` y rol conocido; exige registro activo cuyo `role` coincida con el rol resuelto y que no esté suspendido (`ADMIN_SESSION_REVOKED`).
  - Si el registro está bloqueado (`isLocked()`) y el actor no es `OWNER` y la capacidad es mutante, devuelve `ADMIN_LOCKDOWN_ACTIVE`.
  - Exige que las capacidades del rol incluyan la capacidad solicitada (`CAPABILITY_DENIED`); aplica la restricción de permaban no-owner; si hay objetivo aplica `TargetProtectionPolicy`.
- **Protección de objetivos (`TargetProtectionPolicy`):** deniega acciones contra uno mismo (`SELF_ACTION_DENIED`), contra un objetivo con rol `OWNER` (`TARGET_PROTECTED`), contra un rol de rango mayor o igual (`TARGET_ROLE_TOO_HIGH`, salvo `allowEqualRank`, que no se usa en los flujos actuales) y contra acciones `owner.transfer`/`owner.revoke`. Un objetivo sin rol registrado (jugador normal) no queda protegido por rango.
- **Asignación de roles (`canAssignRole`):** exige `ADMIN_ROLES_ASSIGN`, rechaza rol desconocido o `OWNER` (`ROLE_ESCALATION_DENIED`) y exige que todas las capacidades del rol deseado estén incluidas en las del actor; con la configuración por defecto solo `OWNER` puede asignar o revocar roles.
- **Registro (`AdminRegistry`):** persiste `fcx_admin:registry_v1` como JSON string verificado en tiempo constante; cada mutación clona el estado, incrementa `policyVersion` y escribe con verificación de relectura. Guarda `ownerPrincipalId`, `administrators`, `revokedPrincipalIds` (últimos 512), `tokenCounter`, `adminSystemLocked` y `suspendedUntil`. `load()` respeta el valor booleano persistido de `adminSystemLocked` y solo aplica `ADMIN_CONFIG.adminSystemLocked` como default si el registro no contiene un booleano previo. `setRole` y `revoke` rechazan al owner; `suspend` devuelve falso para el owner; `revoke` elimina la suspensión y marca el registro `REVOKED`.

### Flujo de ejecución, confirmación y límites

- **Preparación (`AdminActionExecutor.prepare`):** usada por el panel de confirmación (`AdminPanelController.confirm`) para acciones de moderación, observación y roles, y también por `/s:lockdown`. Resuelve identidad, autoriza, ejecuta validación previa si existe, registra INTENT/RESULT con resultado `confirmation_prepared` y devuelve error si falta identidad, permiso o validación. No aplica todavía rate limit ni idempotencia.
- **Confirmación (`AdminPanelController.confirm`):** crea un ID de confirmación con `AdminSessionInvalidator.create()` (SHA-256 de principal, acción, objetivo, timestamp y contador; TTL 30 s), muestra un `ActionFormData` con objetivo enmascarado, resumen y botones `CONFIRMAR`/`Cancelar`. `safeShowForm` reintenta hasta 8 veces con 4 ticks si el motivo es `UserBusy` y comprueba `player?.isValid`. Al confirmar se resuelve de nuevo la identidad, se consume el ID de un solo uso (`consume`: TTL, principal del actor, `entityIdSnapshot` del objetivo y registro activo) y se llama a la función de ejecución.
- **Ejecución (`AdminActionExecutor.execute`):** resuelve actor, autoriza, valida, aplica rate limit si `rateAction` existe, calcula clave de idempotencia (por defecto SHA-256 de actor, acción, `target.principalId`, parámetros, razón y `floor(Date.now()/10_000)`, es decir ventana de 10 s) y persiste INTENT con esa clave. Si el journal detecta clave duplicada, registra un evento duplicado y devuelve `{ ok: true, value: { duplicate: true } }` sin mutar. Antes de mutar vuelve a resolver identidad, reautoriza, comprueba `targetStillValid` (jugador online con mismo `entityId` y nombre) y, si `auditOnlyMode` o `!enforcementEnabled`, devuelve `{ auditOnly: true }` sin mutar; si la auditoría es obligatoria y falla, devuelve `AUDIT_PERSISTENCE_FAILED`. Finalmente llama a `mutate`, persiste RESULT y devuelve `{ ok: true, value, correlationId }`; cualquier excepción registra RESULT fallido y alerta `ADMIN_ACTION_FAILED`.
- **Rechazos:** los rechazos de autorización/validación/rate limit generan eventos DENIED/REJECTED en auditoría y, si el actor no es el fallback `PLAYER`, alimentan el detector de anomalías (tipo `SELF_ESCALATION` si el código es `ROLE_ESCALATION_DENIED`, o `DENIED` en otros casos).
- **Razón (`sanitizeReason`):** elimina caracteres de control, `§` y backticks, colapsa espacios y limita a 240 caracteres; es válida si tiene 3 o más caracteres o si coincide con `^r\d{1,3}$` (códigos breves de reglamento). Se exige en todas las sanciones salvo `desban`, que usa el motivo fijo `manual_unban`.
- **Duración (`parseDuration`):** formato `^(\d{1,7})(m|h|d)$` (minutos, horas o días), entero positivo y no mayor al máximo del rol; errores `INVALID_DURATION` o `DURATION_LIMIT_EXCEEDED`.

| Rol | `mute` máximo | `tempban` máximo | `freeze` máximo |
|---|---:|---:|---:|
| `OWNER` | 90 días | 90 días | 2 horas |
| `SECURITY_ADMIN` | 30 días | 30 días | 60 minutos |
| `MODERATOR` | 24 horas | 7 días | 30 minutos |
| `SHERIFF` | 0 (no permitido) | 3 días | 30 minutos |
| `SUPPORT` | 0 | 0 | 0 |
| `ESTELAR` | 0 | 0 | 0 |
| `AUDITOR` | 0 | 0 | 0 |

- **Límites de tasa (`rateLimits` en `AdminConfig`):** buckets persistentes `fcx_admin:rate_limits_v1` por `principalId:action` con ventana deslizante; se guardan timestamps y se limpian buckets sin actividad en 24 horas.

| Acción | Límite por ventana | Umbral crítico | Ventana |
|---|---:|---:|---:|
| `warn` | 10 | 20 | 10 minutos |
| `mute` | 5 | 10 | 10 minutos |
| `kick` | 5 | 10 | 10 minutos |
| `tempban` | 3 | 6 | 60 minutos |
| `permaban` | 5 | 10 | 60 minutos |
| `unban` | 5 | 10 | 10 minutos |
| `freeze` | 5 | 10 | 10 minutos |
| `teleport` | 10 | 20 | 10 minutos |
| `roleChange` | 2 | 4 | 60 minutos |

- **Suspensión por tasa:** al superar el límite (`recent.length > limit`) se deniega con `RATE_LIMIT_EXCEEDED` y se emite alerta `RATE_LIMIT_EXCEEDED` con severidad `WARNING` o `CRITICAL`; al alcanzar el umbral crítico y si `automaticAdminSuspensionEnabled` está activo se llama a `registry.suspend(principalId, now + 30 minutos)`. El owner no puede ser suspendido por el registro.
- **Anomalías (`AdminAnomalyDetector`):** persiste `fcx_admin:anomaly_v1`; por actor guarda los últimos 128 eventos de 10 minutos con tipo y `targetId`. Marca sospechoso si `DENIED >= 8`, `SELF_ESCALATION >= 2` o objetivos distintos `>= 8`; emite alerta crítica `ADMIN_ANOMALY_DETECTED`, suspende 30 minutos si `automaticAdminSuspensionEnabled` y activa lockdown global solo si `anomalyDetection.activateGlobalLockdown` (valor por defecto `false`).

### Auditoría encadenada, exportación y lockdown

- **Journal segmentado (`SegmentedAuditJournal`):** persiste `fcx_admin:audit_meta_v1` y segmentos `fcx_admin:audit_segment_v1:<secuencia>` con JSON canónico (claves ordenadas) y SHA-256 propio del addon. Cada segmento incluye `schemaVersion`, `segmentSeq`, `previousHash`, `firstEventSeq`, `lastEventSeq`, `events`, `checksum = sha256(canonicalJson(body))` y `chainHash = sha256("previousHash|checksum|segmentSeq")`; la metadata incluye checksum sobre el cuerpo sin `checksum`, `currentSegmentSeq`, `oldestSegmentSeq`, `nextEventSeq`, `lastChainHash`, `retentionRootHash` e índice de claves de idempotencia.
- **Límites del journal:** `maxSerializedSegmentBytes = 24 * 1024`, `maxSegments = 64`, `maxEventBytes = 6 * 1024`, `recentIdempotencyKeys = 256`. Al superar el tamaño de segmento se abre uno nuevo con el siguiente `segmentSeq`; al superar 64 segmentos se eliminan los más antiguos y se conserva su `chainHash` como `retentionRootHash`.
- **Verificación al arrancar:** si no existe metadata crea el segmento génesis con `previousHash = sha256("FCX_ADMIN_AUDIT_V1_GENESIS")`; si existe, valida checksum de metadata, todos los segmentos retenidos, secuencias de eventos, enlaces `previousHash`/`chainHash` y la coincidencia con `lastChainHash` y `nextEventSeq`. Si falla, el journal queda no listo (`auditReady: false`) y la escritura de auditoría obligatoria bloquea mutaciones.
- **Inserción (`append`):** valida que el evento no supere 6 KiB, verifica el segmento vivo antes de añadir, crea el candidato o rota, escribe con verificación de relectura en tiempo constante y actualiza la metadata. Si detecta `audit_live_chain_mismatch`, intenta reinicializar el journal una vez y reintentar; otros errores marcan el journal no listo y registran `[FCX_ADMIN_AUDIT_APPEND_FAILED]`.
- **Eventos auditados (`AdminAuditService`):** `auditId` y `correlationId` de 32 hex derivados de SHA-256, timestamp, `actorId`, `actorNameSnapshot`, `actorRoleSnapshot`, `action`, `requestedParameters` saneados (profundidad máxima 3, hasta 20 elementos por arreglo, hasta 30 claves por objeto, strings de 256 caracteres; claves que coincidan con `token`, `secret`, `webhook`, `nonce` o `authorization` se sustituyen por `[REDACTED]`), `sanitizedReason`, `permissionDecision` (`ALLOWED`/`DENIED`), `decisionReason`, `result`, `errorCode`, `source` (`COMMAND`, `UI`, `SYSTEM` o `DISCORD`), `targetId`, `targetNameSnapshot`, `dimension` y `location` redondeada a dos decimales.
- **Exportación a consola:** cada INTENT/RESULT exitoso emite `[FCX_ADMIN_AUDIT_V1] <json canónico>`; las alertas emiten `[FCX_ADMIN_ALERT_V1] <json canónico>` con `discordEligible = config.discordAlertsEnabled`. Ambas exportaciones se omiten si el JSON canónico supera 8192 bytes. El addon no realiza llamadas HTTP ni webhooks; la integración con Discord o un relay queda del lado de quien consuma esos logs.
- **Consultas de auditoría:** `AdminQueryService.audit` lee los últimos 25 eventos del journal (`journal.readRecent(25)`); el panel muestra los últimos 10 con secuencia, acción, resultado y prefijo de correlación. La vista de roles y la consulta de auditoría también pasan por `executor.execute` con su capacidad correspondiente y quedan auditadas.
- **Lockdown (`AdminLockdownService`):** `/s:lockdown on|off` (alias `/s:bloqueototal`) exige capacidad `LOCKDOWN_MANAGE` y validación adicional `actor.role === OWNER`, pasa por confirmación y en la mutación llama a `registry.setLockdown(Boolean(locked))`, invalida todas las confirmaciones pendientes (`sessions.invalidateAll()`) y emite alerta crítica `LOCKDOWN_ENABLED` o `LOCKDOWN_DISABLED`. Mientras está activo, las capacidades mutantes de roles no `OWNER` se rechazan con `ADMIN_LOCKDOWN_ACTIVE`; el owner sigue pudiendo operar y las consultas no mutantes autorizadas no se bloquean.
- **Persistencia del lockdown:** `AdminRegistry.load()` conserva `parsed.adminSystemLocked` cuando es un booleano persistido; únicamente si falta o no es booleano aplica `Boolean(this.config.adminSystemLocked)` (true en `ADMIN_CONFIG` por defecto). Por tanto, desactivar el lockdown con `/s:lockdown off` permanece tras `/reload` o reinicio, y un registro nuevo arranca bloqueado por defecto.

### Moderación, observación y presentación de roles

- **Advertencia (`/s:warn`, `/s:advertir <jugador> <motivo>`):** requiere `PLAYER_WARN` y razón válida; envía al objetivo `[FCX Moderación] Advertencia de <actor>: <razón>`. No modifica estado persistente del objetivo; sí pasa por confirmación, rate limit `warn` y auditoría.
- **Silencio (`/s:mute`, `/s:silenciar <jugador> <duracion> <motivo>`):** requiere `PLAYER_MUTE`, duración válida dentro del máximo del rol y razón; escribe por jugador `fcx_admin:mute_v1` (JSON `{ schemaVersion, expiresAt, reason, actorId, createdAt }`) con verificación de relectura y avisa al objetivo hasta la fecha de expiración. La aplicación del silencio se registra en `registerEnforcement` suscribiéndose a `world.beforeEvents?.chatSend` solo si la señal existe: si el registro está activo cancela el chat y avisa del motivo; si expiró lo borra. No hay gancho alternativo para comandos ni chat si `chatSend` no está disponible.
- **Expulsión (`/s:kick`, `/s:expulsar <jugador> <motivo>`):** requiere `PLAYER_KICK` y razón; el objetivo debe estar online; ejecuta `targetPlayer.dimension.runCommand('kick "<nombre>" "<motivo>"')` escapando comillas y barras.
- **Bans y desbaneo (`/s:tempban`, `/s:vetartemporal`, `/s:ban`, `/s:vetar`, `/s:desban`, `/s:desvetar`):**
  - `tempban` requiere capacidad `PLAYER_TEMPBAN`, duración válida y razón; `ban` requiere `PLAYER_PERMABAN` y razón (sin duración, es permanente); `desban` requiere `PLAYER_UNBAN` y no recibe motivo.
  - Los objetivos offline están permitidos solo para `tempban`, `ban` y `desban`; el objetivo offline se construye con `OFFLINE_NAME:<sha256(nombreLower) truncado>` salvo que exista un registro activo de administrador con el mismo `nameSnapshot`, en cuyo caso se conserva su `principalId` y rol para la política de objetivos. Las acciones normales contra objetivos offline no dependen de `targetStillValid` (siempre verdadero).
  - La mutación de `tempban`, `ban` y `desban` **no escribe un registro local de ban**: emite por consola `[FCX_RELAY_BAN_REQUEST_V1] <json>` con `schemaVersion`, `correlationId`, `action` (`tempban`/`permaban`/`unban`), `targetName`, `duration` (normalizada, `permanent` o `none`), `reason` y `actorName`. El comentario del código declara al relay como única autoridad persistente de bans.
  - `registerEnforcement` conserva compatibilidad de lectura con `fcx_admin:ban_v1`: en `playerSpawn` inicial, 20 ticks después, si existe un registro de ban con `expiresAt === 0` o futuro ejecuta `/kick` con `"FCX ban: <reason>"`; si expiró lo elimina. Ninguna función del addon escribe ese registro.
- **Congelamiento (`/s:freeze`, `/s:congelar <jugador> <duracion> <motivo>`):** requiere `PLAYER_FREEZE`, duración y razón. Guarda por jugador `fcx_admin:freeze_v1` con `{ schemaVersion, expiresAt, reason, actorId, anchor: {x,y,z}, dimension }`, añade el tag `fcx_frozen`, aplica `slowness` y `weakness` con amplificador 255 durante 12000 ticks, muestra título/subtítulo y mensaje, y arranca un `runInterval` cada 2 ticks que teletransporta al jugador a `anchor` mientras `Date.now() < expiresAt`. Mientras el registro está activo se cancelan `playerBreakBlock`, `playerInteractWithBlock` e `itemUse`. Al expirar mientras el jugador sigue siendo válido borra `fcx_admin:freeze_v1`, elimina el tag, elimina todos los efectos del jugador (o ejecuta `effect @s clear` como respaldo) y avisa; si la entidad deja de ser válida, solo detiene el timer. Al entrar con un registro activo se reactiva el congelamiento; al salir se limpia el timer en memoria. No hay comando de desbloqueo anticipado.
- **Observación (`/s:admin`):**
  - `player`/`inspect` (alias `inspeccionar`, `jugador`): requiere `PLAYER_INSPECT`, busca jugador online por nombre exacto o parcial único y muestra nombre, principal enmascarado, rol, dimensión y ubicación redondeada.
  - `teleport` (alias `teletransportar`) con `<jugador> <motivo>`: requiere `PLAYER_TELEPORT_SELF` y razón válida; teletransporta al actor a la ubicación y dimensión del objetivo. Pasa por confirmación y rate limit `teleport`.
  - `spectate` (alias `espectar`, `observar`) con `<jugador> <motivo>`: requiere `PLAYER_SPECTATE` y razón; guarda en memoria el modo de juego original, ubicación y dimensión del actor, cambia a `spectator` con `setGameMode("spectator")` (respaldo `runCommand("gamemode spectator @s")`) y teletransporta al objetivo. Consume rate limit `teleport` y pasa por confirmación.
  - `stopspectate` (alias `dejardeespectar`, `dejarobservar`): ejecuta directamente `ObservationService.stop()` bajo `executor.execute` con capacidad `PLAYER_SPECTATE`, restaura el modo original si está entre `survival`, `creative`, `adventure`, `spectator` (si no, `survival`) y teletransporta a la ubicación/dimensión guardadas; si no hay sesión en memoria devuelve `ACTION_FAILED`. Las sesiones de espectador viven solo en memoria y no se persisten.
- **Reportes y panel:** `/s:reports` y `/s:reportes` requieren `REPORTS_VIEW`; `AdminQueryService.reports` devuelve siempre un arreglo vacío (`mutate: () => []`), por lo que el panel y el comando informan "No hay reportes registrados". No hay almacenamiento, creación ni resolución de reportes en este addon; la capacidad `REPORTS_RESOLVE` existe en la definición y en `MUTATING_CAPABILITIES`, pero ningún flujo la invoca.
- **Panel (`/s:admin`):** `AdminQueryService.panel` exige `ADMIN_PANEL_VIEW` y audita; `AdminPanelController.open` muestra rol, estado de lockdown, principal enmascarado y botones condicionados por capacidad: Reportes, Auditoría, Roles, Estado de emergencia (solo informa que se use `/s:lockdown on|off`) y Comandos permitidos con la lista de comandos de moderación.
- **Roles (`/s:roles [action] [jugador] [rol]`):** `view` (por defecto) requiere `ADMIN_ROLES_VIEW` y lista registros con `principalId` enmascarado, rol, estado y nombre; `assign` requiere `ADMIN_ROLES_ASSIGN` y confirmación con objetivo online; si el objetivo ya tiene token, actualiza su rol en el registro e invalida confirmaciones pendientes; si no tiene token, genera uno nuevo con `identity.provisionToken` y crea el registro (nunca `OWNER`, nunca si el principal ya existe o fue revocado). Cualquier acción distinta de `view` y `assign` se trata como `revoke`: exige `ADMIN_ROLES_REVOKE`, que el objetivo online tenga identidad registrada, marca el registro como `REVOKED`, revoca token/binding del jugador, invalida confirmaciones pendientes y devuelve error si se intenta con el owner.
- **Rol visual (`AdminRoleBadgeService`):** mantiene por jugador el tag `fcx_admin:badge_role:<ROL>` y la propiedad SQLite `fcx_admin:visual_role_v1`; elimina los demás tags de rol, escribe el tag/valor esperado, lo verifica con relectura y alerta `ADMIN_ROLE_BADGE_SYNC_FAILED` si falla. Se sincroniza al entrar (`playerSpawn` inicial, 1 tick después), al asignar/revocar rol y en un barrido cada 20 ticks (`syncAll`) que además escribe y verifica el lease global `fcx_admin:visual_role_lease_v1`. Anticheat V2 lee esta propiedad/tag como reconocimiento de staff. Las cadenas decorativas `ADMIN_ROLE_BADGES` existen como constantes, pero el servicio no las aplica a `nameTag`, chat ni título.

### Arranque, registro de comandos y bloqueo de seguridad

- `main.js` ejecuta el handshake SQLite V3 del addon `fcx_limited_admin` y llama a `bootstrap.registerCommands()` antes de inicializar; los comandos se registran en `system.beforeEvents.startup` mediante `customCommandRegistry`.
- `AdminCommandRouter.registerAll` registra siempre `/s:admin`; si `config.commandAuthorityEnabled` es verdadero (valor por defecto), registra además moderación y consultas con alias en español. Cualquier colisión de nombre se captura, se registra en `this.errors` y emite `[FCX_ADMIN_COMMAND_COLLISION]`.
- `initializeAfterSqliteSync()` espera a que `globalThis.__sqlite_sync_complete_v2__` contenga `fcx_limited_admin`, reintentando hasta 10 veces cada 20 ticks (~10 segundos); si vence, registra `[FCX_ADMIN] SQLite sync timeout reached (...) Procediendo con inicialización de respaldo.` y llama igualmente a `bootstrap.initialize()`.
- `AdminBootstrap.initialize()` inicializa journal y registro, calcula `ownerConfigured` y `identityProviderReady` (validando el aprovisionamiento), registra enforcement de moderación e insignias si la configuración y el registro son válidos, y calcula `ready = configValid && identityProviderReady && auditReady && authorizationReady && ownerConfigured && router.errors.length === 0`. Registra `[FCX_ADMIN_READINESS] <json>`, `[FCX_ADMIN_READY] <json>` si está listo y `[FCX_ADMIN_LOCKDOWN] <json>` si no; además audita el arranque (`admin.system.startup`) cuando el journal está listo. Un error no capturado del bootstrap registra `[FCX_ADMIN_LOCKDOWN]` con `reason: "unhandled_bootstrap_error"`.
- Aunque `ready` sea falso, los comandos registrados siguen existiendo y rechazan a actores sin identidad/autorización; el propietario solo puede crearse mediante el flujo de enrolamiento con aprovisionamiento válido y operador externo.

## Crafteos/Uso

El addon no añade recetas, ítems, bloques ni Resource Pack. Su uso es administrativo:

1. **Preparar el aprovisionamiento local:** crear `behavior_packs/fcx_limited_admin/scripts/config/OwnerProvisioning.js` a partir de `OwnerProvisioning.example.js` con una clave de derivación de 64 hex, un `nonceHash` SHA-256 de un nonce corto, fecha de expiración futura y `enabled: true`. El archivo real es secreto local y no debe incluirse en Git, `.mcpack` ni despliegues públicos; el repositorio solo contiene el ejemplo.
2. **Arrancar y revisar readiness:** tras desplegar el BP e iniciar el servidor, comprobar en consola `[FCX_ADMIN_READINESS]`; el addon espera el sync SQLite V3 hasta ~10 segundos y luego inicializa. Sin owner configurado el sistema queda en lockdown y registra `[FCX_ADMIN_LOCKDOWN]`.
3. **Enrolar al OWNER:** un operador con nivel `Operator` ejecuta `/s:admin enroll-owner <nonce>` usando el nonce cuyo hash coincide con el aprovisionamiento y antes de `expiresAt`. El nonce es de un solo uso; al completarse se crea el registro `OWNER` con token/binding persistidos y el lockdown permanece activo.
4. **Operar con lockdown:** el `OWNER` puede usar sus comandos aunque el lockdown esté activo; para permitir que otros roles apliquen acciones mutantes debe desactivarlo con `/s:lockdown off` y confirmar el formulario. El estado se persiste en `fcx_admin:registry_v1` (`adminSystemLocked`) y se respeta tras reinicio o recarga; `ADMIN_CONFIG.adminSystemLocked: true` solo se usa como valor inicial si el registro no tiene un booleano persistido.
5. **Gestionar roles y moderación:** el `OWNER` (o un rol con las capacidades correspondientes) asigna roles con `/s:roles assign <jugador> <rol>` a jugadores online que no sean `OWNER`; `revoke` retira el acceso y borra el token/binding; `view` lista registros. Los comandos de moderación abren primero la confirmación y luego aplican o emiten la solicitud al relay.
6. **Observar y consultar:** `/s:admin` abre el panel; `/s:admin player <nombre>` inspecciona; `/s:admin teleport <nombre> <motivo>` y `/s:admin spectate <nombre> <motivo>` piden confirmación; `/s:admin stopspectate` restaura; `/s:audit` y `/s:roles view` consultan el journal y el registro; `/s:reports` devuelve una lista vacía en el estado actual.
7. **Consumir la salida externa:** el relay/colector del servidor debe procesar `[FCX_RELAY_BAN_REQUEST_V1]` para materializar bans/desbaneos y puede consumir `[FCX_ADMIN_AUDIT_V1]` / `[FCX_ADMIN_ALERT_V1]` para trazabilidad o alertas externas. El addon no incluye transporte HTTP ni almacenamiento de bans fuera del pedido en consola.

## Comandos y permisos

Todos los comandos se registran con `CommandPermissionLevel.Any`, exigen `origin.sourceEntity` (solo jugadores) y se ejecutan dentro de `system.run`; la autoridad real proviene de la identidad por token, el rol, la capacidad y, en acciones sensibles, la confirmación con revalidación. El `OWNER` no es un tag de Minecraft: es el rol del registro vinculado a su token.

| Comando | Permisos / capacidad | Descripción |
|---|---|---|
| `/s:admin [action] [arg1] [arg2] [arg3]` | Identidad por token para panel y acciones; `enroll-owner` es la excepción y exige operador externo + aprovisionamiento válido | Sin acción abre el panel. Acciones: `panel`, `player`/`inspect`/`inspeccionar`/`jugador <nombre>`, `teleport`/`teletransportar <jugador> <motivo>`, `spectate`/`espectar`/`observar <jugador> <motivo>`, `stopspectate`/`dejardeespectar`/`dejarobservar`, `enroll-owner <nonce>` |
| `/s:warn <jugador> <motivo>` y `/s:advertir <jugador> <motivo>` | `PLAYER_WARN`, identidad y confirmación | Envía una advertencia al jugador online; rate limit `warn` |
| `/s:mute <jugador> <duracion> <motivo>` y `/s:silenciar <jugador> <duracion> <motivo>` | `PLAYER_MUTE`, identidad, confirmación, duración dentro del máximo del rol | Escribe el registro de silencio del jugador y lo aplica si el gancho de chat está disponible |
| `/s:kick <jugador> <motivo>` y `/s:expulsar <jugador> <motivo>` | `PLAYER_KICK`, identidad y confirmación | Expulsa al jugador online con `kick` |
| `/s:tempban <jugador> <duracion> <motivo>` y `/s:vetartemporal <jugador> <duracion> <motivo>` | `PLAYER_TEMPBAN`, identidad, confirmación, duración dentro del máximo del rol | Emite pedido de ban temporal al relay externo (`[FCX_RELAY_BAN_REQUEST_V1]`); admite objetivo offline |
| `/s:ban <jugador> <motivo>` y `/s:vetar <jugador> <motivo>` | `PLAYER_PERMABAN`; por `allowPermanentBans: false` solo `OWNER`; identidad y confirmación | Emite pedido de ban permanente al relay externo; admite objetivo offline |
| `/s:desban <jugador>` y `/s:desvetar <jugador>` | `PLAYER_UNBAN`, identidad y confirmación | Emite pedido de desbaneo al relay externo; admite objetivo offline |
| `/s:freeze <jugador> <duracion> <motivo>` y `/s:congelar <jugador> <duracion> <motivo>` | `PLAYER_FREEZE`, identidad, confirmación, duración dentro del máximo del rol | Congela al jugador con anclaje, efectos, tag `fcx_frozen` y bloqueo de acciones hasta expirar |
| `/s:reports` y `/s:reportes` | `REPORTS_VIEW`, identidad | Consulta reportes; en el código actual devuelve siempre lista vacía |
| `/s:audit` y `/s:auditoria` | `AUDIT_VIEW`, identidad | Muestra los últimos 25 eventos del journal (10 en el panel) |
| `/s:roles [action] [jugador] [rol]` | `ADMIN_ROLES_VIEW` para `view`; `ADMIN_ROLES_ASSIGN`/`ADMIN_ROLES_REVOKE` para asignar/revocar; objetivo online | `view` (por defecto) lista registros; `assign` crea o actualiza rol no `OWNER`; cualquier otra acción distinta de `view`/`assign` ejecuta `revoke` |
| `/s:lockdown` y `/s:bloqueototal` con estado `on` u `off` | `LOCKDOWN_MANAGE` y validación adicional `actor.role === OWNER`; confirmación | Activa o desactiva el lockdown global e invalida confirmaciones pendientes |

- Los alias en español se registran como comandos independientes con el mismo callback y capacidad; el arreglo `FCX_COMMAND_NAMES` del código lista 12 nombres canónicos, mientras el total de nombres registrados en el registro custom es 22.
- `enroll-owner` no pasa por confirmación ni por el ejecutor de capacidades: es el único flujo diseñado para un jugador aún sin token y depende de la comprobación de operador externo y del nonce de aprovisionamiento.
- No hay comandos independientes `/s:teleport`, `/s:spectate`, `/s:inspect`, `/s:stopspectate` ni `/s:report`; esas acciones se invocan como subcomandos de `/s:admin` o alias de `/s:reports`.
- `AdminCommandRouter.registerModeration` y `registerQueries` solo se registran si `commandAuthorityEnabled` es verdadero; con la configuración actual está activo.

## Compatibilidad/Dependencias

- **Versión:** Behavior Pack `1.0.1` (UUID `2ae00a1d-aec0-445e-b286-248150e1ba31`), `min_engine_version` `1.26.0`, sin Resource Pack.
- **Script APIs:** `@minecraft/server` `2.11.0` y `@minecraft/server-ui` `2.3.0`; formularios de confirmación y panel con `safeShowForm` (comprobación de validez y reintentos de `UserBusy`).
- **Dependencias del catálogo:** ninguna (`[]`). No referencia otros addons; su integración con Anticheat V2 es pasiva a través de las propiedades SQLite `fcx_admin:visual_role_v1` y el tag `fcx_admin:badge_role:<ROL>`.
- **Persistencia SQLite V3 (`fcx_limited_admin`):** el addon usa el puente global `__sqlite_get_prop_v2__` y `__sqlite_set_prop_v2__` con protocolo `sqlite:*` (rechaza eventos de jugadores) y modo degradado tras ~200 ticks si no hay demonio. Aunque la clase se llame `DynamicPropertyStore`, no hay llamadas a `setDynamicProperty`/`getDynamicProperty` en el addon.
  - Mundo: `fcx_admin:registry_v1`, `fcx_admin:owner_nonce_used_v1`, `fcx_admin:audit_meta_v1`, `fcx_admin:audit_segment_v1:<secuencia>`, `fcx_admin:rate_limits_v1`, `fcx_admin:anomaly_v1` y `fcx_admin:visual_role_lease_v1`.
  - Jugador: `fcx_admin:principal_token_v1`, `fcx_admin:principal_binding_v1`, `fcx_admin:mute_v1`, `fcx_admin:freeze_v1` y `fcx_admin:visual_role_v1`; `fcx_admin:ban_v1` solo se lee y se limpia, nunca se escribe en este addon.
- **Eventos y ciclo de vida:** `system.beforeEvents.startup` para registrar comandos; `world.afterEvents.playerSpawn` para diagnóstico de identidad (initialSpawn, 20 ticks), sincronización de insignia (initialSpawn, 1 tick), enforcement de freeze/ban (initialSpawn, 20 ticks) y sincronización periódica de insignias cada 20 ticks; `world.afterEvents.playerLeave` para liberar `livePrincipals` y timers de freeze; `world.beforeEvents.playerBreakBlock`, `playerInteractWithBlock`, `itemUse` para bloquear acciones de jugadores congelados; `world.beforeEvents?.chatSend` opcional para silenciados.
- **Salidas de consola esperadas por infraestructura externa:** `[FCX_ADMIN_READINESS]`, `[FCX_ADMIN_READY]`, `[FCX_ADMIN_LOCKDOWN]`, `[FCX_ADMIN_COMMAND_COLLISION]`, `[FCX_ADMIN_IDENTITY_DIAGNOSTIC]`, `[FCX_ADMIN_AUDIT_V1]`, `[FCX_ADMIN_ALERT_V1]`, `[FCX_ADMIN_AUDIT_APPEND_FAILED]`, `[FCX_ADMIN_OWNER_ENROLL_DEBUG]` y `[FCX_RELAY_BAN_REQUEST_V1]`. El addon no contiene cliente HTTP, webhook ni envío a Discord; `discordAlertsEnabled: true` solo marca `discordEligible` en las alertas exportadas.
- **Archivo sensible:** `scripts/config/OwnerProvisioning.js` es local y está excluido del control de versiones, del empaquetado `.mcpack` y de `install.sh`; solo `OwnerProvisioning.example.js` se distribuye en el repositorio. Cualquier despliegue debe generar su propio archivo con una clave y un nonce propios.
- **Dependencia operativa de relay:** los comandos `/s:tempban`, `/s:ban` y `/s:desban` requieren un consumidor externo de `[FCX_RELAY_BAN_REQUEST_V1]` para aplicar y persistir el estado de bans; el addon no expone un almacén local de bans escribible.

## Notas de versión

- Versión actual del manifiesto: `1.0.1`, min_engine `1.26.0`; descripción del manifiesto: "Administracion de privilegio minimo, auditada y denegada por defecto.".
- No existen archivos de changelog por addon; el comportamiento descrito corresponde a los 32 módulos JavaScript vigentes (sin contar el archivo local de aprovisionamiento), al manifiesto y a las claves SQLite referenciadas.
- **Hotfix v1.20.1 (2026-12-15):** `AdminRegistry.load()` respeta `adminSystemLocked` persistido en `fcx_admin:registry_v1` y usa `ADMIN_CONFIG.adminSystemLocked` solo como default cuando no existe un booleano previo.
- **Discrepancias y observaciones detectadas en código:**
  - `ADMIN_CONFIG` es un objeto estático congelado: no hay cargador de configuración persistente ni comandos para editar modos, límites, capacidades o flags (`auditOnlyMode`, `enforcementEnabled`, `commandAuthorityEnabled`, `allowPermanentBans`, `discordAlertsEnabled`, etc.); cambiarlos requiere editar código y recargar.
  - Los comandos de ban y desbaneo solo emiten pedidos `[FCX_RELAY_BAN_REQUEST_V1]` por consola; no escriben `fcx_admin:ban_v1` ni aplican el ban por sí mismos. La lectura de `fcx_admin:ban_v1` en `playerSpawn` es un mecanismo de compatibilidad sin escritor dentro del addon.
  - El silencio depende de que la build exponga `world.beforeEvents.chatSend`; en el repositorio la guía de compatibilidad 2.11.0 prohíbe usar `world.beforeEvents.chatSend` como mecanismo general, por lo que si el evento no existe el registro `fcx_admin:mute_v1` se guarda pero no se intercepta el chat ni se avisa al jugador silenciado.
  - `/s:reports` siempre devuelve lista vacía: no existe almacenamiento de reportes ni flujo que use la capacidad `REPORTS_RESOLVE`, aunque la capacidad esté definida y forme parte de `MUTATING_CAPABILITIES`.
  - `discordAlertsEnabled` solo añade el booleano `discordEligible` al JSON de alerta exportado a consola; no hay envío HTTP, webhook ni integración de Discord dentro del addon.
  - `legacyModerationMode: "SHADOWED"` solo participa en la validación y en el estado de readiness; no hay lógica de moderación legacy en los módulos. `auditorReadDuringLockdown` se declara y valida, pero la autorización no lo consulta porque el lockdown solo bloquea capacidades mutantes.
  - Las cadenas de insignias `ADMIN_ROLE_BADGES` se usan solo para comprobar si un rol tiene insignia; el servicio de presentación sincroniza tags y propiedad SQLite, pero no modifica `nameTag`, chat ni títulos de jugador.
  - El panel y el comando de roles muestran identificadores parciales (`maskIdentifier` o primeros/últimos caracteres), mientras que los eventos de auditoría guardan `actorId`/`targetId` completos y snapshots de nombre/rol; esto es intencional para trazabilidad, pero implica que el journal no debe publicarse sin control de acceso.
  - `safeShowForm` en el panel comprueba `player?.isValid` antes de cada intento, pero no vuelve a comprobar `Boolean(player?.isValid)` después de resolver la promesa; las operaciones posteriores suelen revalidar identidad/objetivo en el ejecutor.
