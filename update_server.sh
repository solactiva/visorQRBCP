#!/bin/bash

# Cargar NVM para el usuario administrador
export HOME="/home/administrador"
export NVM_DIR="/home/administrador/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

# Variables
APP_DIR="/opt/visorQRBCP"
LOG_FILE="/var/log/actualizacion_visorqrbcp.log"

# Función de log
log_message() {
    echo "$(date): $1" >> $LOG_FILE
}

# Iniciar proceso de actualización
log_message "Iniciando actualización del servidor..."

# Cambiar al directorio del proyecto
cd $APP_DIR

# Verificar que estamos en el directorio correcto
if [ ! -d ".git" ]; then
    log_message "ERROR: No se encuentra el repositorio git en $APP_DIR"
    exit 1
fi

# Actualizar desde repositorio
log_message "Haciendo fetch del repositorio..."
git fetch origin

if [ $? -ne 0 ]; then
    log_message "ERROR: Falló el fetch del repositorio"
    exit 1
fi

# Resetear a la versión del repositorio
log_message "Reseteando a la versión del repositorio..."
git reset --hard origin/master

if [ $? -ne 0 ]; then
    log_message "ERROR: Falló el reset del repositorio"
    exit 1
fi

# Limpiar archivos no trackeados (opcional)
log_message "Limpiando archivos no trackeados..."
git clean -fd

# Actualizar dependencias si hay package.json
if [ -f "package.json" ]; then
    log_message "Actualizando dependencias..."
    /home/administrador/.nvm/versions/node/v22.19.0/bin/npm install --production
fi

# Reiniciar servidor usando el script existente
log_message "Reiniciando servidor..."
./start_server.sh

# Verificar que el servidor inició correctamente
sleep 5
if pgrep -f "node.*server.js" -u "administrador" > /dev/null; then
    log_message "Servidor iniciado correctamente"
    log_message "Actualización completada exitosamente"
else
    log_message "ERROR: El servidor no pudo iniciarse"
    exit 1
fi

log_message "Proceso de actualización finalizado"
