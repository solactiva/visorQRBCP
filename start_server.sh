#!/bin/bash

# Cargar NVM para el usuario administrador
export HOME="/home/administrador"
export NVM_DIR="/home/administrador/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

# Variables
NODE_PATH="/home/administrador/.nvm/versions/node/v22.19.0/bin/node"
NPM_PATH="/home/administrador/.nvm/versions/node/v22.19.0/bin/npm"
APP_DIR="/opt/visorQRBCP"

# Verificar que node existe
if [ ! -f "$NODE_PATH" ]; then
    echo "$(date): Node no encontrado en $NODE_PATH" >> /var/log/servidor_visorqrbcp.log
    exit 1
fi

# Matar proceso existente
pkill -f "node.*server.js" -u "administrador" 2>/dev/null
sleep 2

# Cambiar directorio e iniciar
cd $APP_DIR
$NODE_PATH src/server.js > outputVisorQR.log 2>&1 &

sleep 3
if pgrep -f "node.*server.js" -u "administrador" > /dev/null; then
    echo "$(date): Servidor iniciado correctamente" >> /var/log/servidor_visorqrbcp.log
else
    echo "$(date): Error al iniciar servidor" >> /var/log/servidor_visorqrbcp.log
fi

