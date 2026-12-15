#!/usr/bin/env bash
# ==============================================================================
# Script de Instalación Automatizada de Addons para Minecraft Bedrock Dedicated Server (BDS)
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET_BDS="${1:-}"

echo "================================================================="
echo "   INSTALADOR DE ADDONS BDS - MINECRAFT BEDROCK (PACIFICO)      "
echo "================================================================="

# Detectar ruta del servidor BDS
if [[ -z "$TARGET_BDS" ]]; then
    if [[ -f "bedrock_server" && -f "server.properties" ]]; then
        TARGET_BDS="$(pwd)"
    elif [[ -f "../bedrock_server" && -f "../server.properties" ]]; then
        TARGET_BDS="$(cd .. && pwd)"
    else
        read -r -p "Introduce la ruta absoluta de tu servidor BDS (ej: /home/ubuntu/minecraft-server): " TARGET_BDS
    fi
fi

TARGET_BDS="$(cd "$TARGET_BDS" 2>/dev/null && pwd || echo "$TARGET_BDS")"

if [[ ! -d "$TARGET_BDS" ]]; then
    echo "ERROR: El directorio '$TARGET_BDS' no existe." >&2
    exit 1
fi

if [[ ! -f "$TARGET_BDS/server.properties" ]]; then
    echo "ADVERTENCIA: No se encontró 'server.properties' en $TARGET_BDS."
    echo "¿Estás seguro de que esta es la carpeta raíz de BDS?"
    read -r -p "Continuar de todos modos? (s/N): " CONFIRM
    if [[ "$CONFIRM" != "s" && "$CONFIRM" != "S" ]]; then
        echo "Cancelado."
        exit 1
    fi
fi

# Detectar nombre del mundo activo
LEVEL_NAME="Bedrock level"
if [[ -f "$TARGET_BDS/server.properties" ]]; then
    DETECTED_NAME=$(grep -E "^level-name=" "$TARGET_BDS/server.properties" | cut -d'=' -f2- | tr -d '\r' || true)
    if [[ -n "$DETECTED_NAME" ]]; then
        LEVEL_NAME="$DETECTED_NAME"
    fi
fi

WORLD_DIR="$TARGET_BDS/worlds/$LEVEL_NAME"
BP_TARGET_DIR="$TARGET_BDS/behavior_packs"
RP_TARGET_DIR="$TARGET_BDS/resource_packs"

BP_COUNT=0
if [[ -d "$SCRIPT_DIR/behavior_packs" ]]; then
    for BP_DIR in "$SCRIPT_DIR/behavior_packs/"*; do
        if [[ -d "$BP_DIR" ]]; then
            BP_COUNT=$((BP_COUNT + 1))
        fi
    done
fi

echo "-> Directorio BDS: $TARGET_BDS"
echo "-> Mundo activo detectado: $LEVEL_NAME ($WORLD_DIR)"
echo "-> Copiando $BP_COUNT Behavior Packs a: $BP_TARGET_DIR..."

mkdir -p "$BP_TARGET_DIR"
mkdir -p "$RP_TARGET_DIR"
mkdir -p "$WORLD_DIR"

# Preservar OwnerProvisioning.js existente en el servidor destino antes de limpiar packs
OWNER_PROV_DEST="$BP_TARGET_DIR/fcx_limited_admin/scripts/config/OwnerProvisioning.js"
OWNER_PROV_BACKUP=""
cleanup_tmp() {
    if [[ -n "$OWNER_PROV_BACKUP" && -f "$OWNER_PROV_BACKUP" ]]; then
        rm -f "$OWNER_PROV_BACKUP"
    fi
}
trap cleanup_tmp EXIT

if [[ -f "$OWNER_PROV_DEST" ]]; then
    OWNER_PROV_BACKUP="$(mktemp)"
    cp "$OWNER_PROV_DEST" "$OWNER_PROV_BACKUP"
    echo "-> Preservando OwnerProvisioning.js existente del servidor..."
fi

# Sincronizar cada behavior pack limpiando primero su carpeta destino (elimina archivos huérfanos)
if [[ -d "$SCRIPT_DIR/behavior_packs" ]]; then
    for BP_DIR in "$SCRIPT_DIR/behavior_packs/"*; do
        if [[ -d "$BP_DIR" ]]; then
            PACK_NAME="$(basename "$BP_DIR")"
            rm -rf "$BP_TARGET_DIR/$PACK_NAME"
            cp -r "$BP_DIR" "$BP_TARGET_DIR/$PACK_NAME"
        fi
    done
fi

# Excluir cualquier OwnerProvisioning.js copiado desde el repo; restaurar el del servidor o usar plantilla segura
find "$BP_TARGET_DIR" -type f -name "OwnerProvisioning.js" -delete
if [[ -n "$OWNER_PROV_BACKUP" && -f "$OWNER_PROV_BACKUP" ]]; then
    mkdir -p "$(dirname "$OWNER_PROV_DEST")"
    cp "$OWNER_PROV_BACKUP" "$OWNER_PROV_DEST"
else
    for EXAMPLE_FILE in "$BP_TARGET_DIR"/*/scripts/config/OwnerProvisioning.example.js; do
        if [[ -f "$EXAMPLE_FILE" ]]; then
            cp "$EXAMPLE_FILE" "$(dirname "$EXAMPLE_FILE")/OwnerProvisioning.js"
        fi
    done
fi

# Sincronizar cada resource pack limpiando primero su carpeta destino (elimina texturas/assets viejos)
RP_COUNT=0
if [[ -d "$SCRIPT_DIR/resource_packs" ]]; then
    for RP_DIR in "$SCRIPT_DIR/resource_packs/"*; do
        if [[ -d "$RP_DIR" ]]; then
            PACK_NAME="$(basename "$RP_DIR")"
            rm -rf "$RP_TARGET_DIR/$PACK_NAME"
            cp -r "$RP_DIR" "$RP_TARGET_DIR/$PACK_NAME"
            RP_COUNT=$((RP_COUNT + 1))
        fi
    done
    echo "-> Copiados $RP_COUNT Resource Packs (limpieza previa aplicada) a: $RP_TARGET_DIR."
fi

# Copiar configuración del mundo
echo "-> Instalando lista de activación de packs en el mundo..."
cp "$SCRIPT_DIR/world_config/world_behavior_packs.json" "$WORLD_DIR/world_behavior_packs.json"
cp "$SCRIPT_DIR/world_config/world_resource_packs.json" "$WORLD_DIR/world_resource_packs.json"

# Comprobar configuraciones recomendadas en server.properties
if [[ -f "$TARGET_BDS/server.properties" ]]; then
    echo "-> Verificando opciones en server.properties..."
    
    # allow-cheats
    if grep -qE "^allow-cheats=false" "$TARGET_BDS/server.properties"; then
        echo "   [AVISO] 'allow-cheats=false' está desactivado. Algunos scripts y comandos requieren 'allow-cheats=true'."
        read -r -p "   ¿Deseas activar allow-cheats=true automáticamente? (S/n): " FIX_CHEATS
        if [[ "$FIX_CHEATS" != "n" && "$FIX_CHEATS" != "N" ]]; then
            sed -i 's/^allow-cheats=false/allow-cheats=true/' "$TARGET_BDS/server.properties"
            echo "   [OK] allow-cheats=true configurado."
        fi
    fi

    # content-log
    if ! grep -qE "^content-log-console-output-enabled=true" "$TARGET_BDS/server.properties"; then
        echo "   [AVISO] 'content-log-console-output-enabled=true' es REQUERIDO para que el puente SQLite V3 reciba los guardados por consola."
        read -r -p "   ¿Deseas activar content-log-console-output-enabled=true automáticamente? (S/n): " FIX_CONTENT_LOG
        if [[ "$FIX_CONTENT_LOG" != "n" && "$FIX_CONTENT_LOG" != "N" ]]; then
            if grep -qE "^content-log-console-output-enabled=" "$TARGET_BDS/server.properties"; then
                sed -i 's/^content-log-console-output-enabled=.*/content-log-console-output-enabled=true/' "$TARGET_BDS/server.properties"
            else
                echo "content-log-console-output-enabled=true" >> "$TARGET_BDS/server.properties"
            fi
            echo "   [OK] content-log-console-output-enabled=true configurado."
        fi
    fi

    if ! grep -qE "^content-log-file-enabled=true" "$TARGET_BDS/server.properties"; then
        echo "   [INFO] Se recomienda activar logs de contenido para depurar addons."
    fi
fi

# Verificación no destructiva de permisos Script API (sin sobrescribir configuración sensible del servidor)
PERMISSIONS_FILE="$TARGET_BDS/config/default/permissions.json"
if [[ -f "$PERMISSIONS_FILE" ]]; then
    echo "-> Verificando $PERMISSIONS_FILE..."
    if ! grep -q '"@minecraft/server-ui"' "$PERMISSIONS_FILE" && grep -q 'allowed_modules' "$PERMISSIONS_FILE"; then
        echo "   [AVISO] Asegúrate de que 'allowed_modules' en $PERMISSIONS_FILE incluya \"@minecraft/server\" y \"@minecraft/server-ui\" (y \"@minecraft/server-net\" si habilitas módulos de red)."
    else
        echo "   [OK] permissions.json detectado (la suite actual usa IPC consola/scriptevent, no @minecraft/server-net)."
    fi
else
    echo "   [INFO] No se encontró $PERMISSIONS_FILE; usando permisos por defecto de BDS (ningún pack requiere @minecraft/server-net)."
fi

# Copiar herramientas si existe carpeta tools
if [[ -d "$SCRIPT_DIR/tools" ]]; then
    mkdir -p "$TARGET_BDS/tools"
    cp -r "$SCRIPT_DIR/tools/"* "$TARGET_BDS/tools/"
fi

# Copiar demonio y puente SQLite
if [[ -d "$SCRIPT_DIR/bridge" ]]; then
    echo "-> Instalando sistema de persistencia SQLite V3..."
    mkdir -p "$TARGET_BDS/bridge"
    cp -r "$SCRIPT_DIR/bridge/"* "$TARGET_BDS/bridge/"
fi

# Copiar scripts de arranque con persistencia
if [[ -f "$SCRIPT_DIR/start-server.sh" ]]; then
    cp "$SCRIPT_DIR/start-server.sh" "$TARGET_BDS/start-server.sh"
    chmod +x "$TARGET_BDS/start-server.sh" 2>/dev/null || true
fi

# Ajustar permisos
chmod -R 755 "$BP_TARGET_DIR" 2>/dev/null || true
chmod -R 755 "$RP_TARGET_DIR" 2>/dev/null || true

echo ""
echo "================================================================="
echo "   ¡INSTALACIÓN COMPLETADA CON ÉXITO!                            "
echo "================================================================="
echo "Total de addons instalados: $BP_COUNT behavior packs, $RP_COUNT resource packs."
echo "Persistencia activa: Puente SQLite V3 (Modo WAL anti-corrupción)."
echo ""
echo "Para iniciar el servidor con protección SQLite y cero pérdida de datos:"
echo "  ./start-server.sh"
echo ""
echo "Para verificar el estado de la base de datos:"
echo "  node bridge/test-bridge.js"
echo "================================================================="
