# Visor QR BCP

Sistema de visualización de códigos QR en tiempo real para agencias.

## Características

- Visualización de códigos QR en tiempo real
- Panel general y visores específicos por caja
- Actualizaciones automáticas via WebSocket
- API REST para consumo externo
- Soporte CORS para integraciones

## Instalación

```bash
npm install
```

## Iniciar Servidor

### Desarrollo
```bash
npm start
```

### Producción
```bash
./start_server.sh
```

El servidor iniciará en `http://localhost:3100`

## Rutas Disponibles

- `/` - Visor general
- `/visor/general` - Visor general
- `/visor/caja/:cajaId` - Visor específico de caja
- `/api/qr` - API endpoint

## API Usage

### Enviar datos QR

**POST** `/api/qr`

```json
{
  "qr": "iVBORw0KGgoAAAANSUhEUgAAAUAAAAFFCAYAAACdXTQZ...",
  "agencia": "Agencia Central",
  "caja": "Caja-01",
  "monto": 80
}
```

**Respuesta:**
```json
{
  "success": true,
  "message": "QR recibido y procesado",
  "data": {
    "qr": "...",
    "agencia": "Agencia Central",
    "caja": "Caja-01",
    "monto": 80,
    "timestamp": "2024-01-01T12:00:00.000Z"
  }
}
```

### Obtener último QR

**GET** `/api/qr/latest`

**GET** `/api/qr/latest?caja=Caja-01`

### Obtener Feed de Actividad

**GET** `/api/qr/feed`

**Nota**: El endpoint de feed está disponible en el backend pero actualmente no tiene visualización en el frontend. Retorna un array con los últimos 50 QRs recibidos, útil para auditoría o integraciones externas.

**Respuesta:**
```json
{
  "ok": true,
  "data": [
    {
      "qr": "...",
      "agencia": "Agencia Central",
      "caja": "Caja-01",
      "monto": 80,
      "timestamp": "2024-01-01T12:00:00.000Z"
    }
  ]
}
```

### Marcar QR como usado

**POST** `/api/qr/clear`

Marcar un QR como procesado/usado y limpiarlo de la vista.

**Limpiar QR específico de una caja:**
```json
{
  "caja": "Caja-01"
}
```

**Limpiar todos los QR de una agencia:**
```json
{
  "agencia": "Agencia Central"
}
```

**Limpiar todos los QR (general):**
```json
{}
```

**Respuesta:**
```json
{
  "ok": true,
  "message": "QR de la caja Caja-01 marcado como usado y eliminado.",
  "clearedCajas": ["Caja-01"]
}
```

## Ejemplos de Uso

### JavaScript (Fetch)
```javascript
const qrData = {
  qr: "iVBORw0KGgoAAAANSUhEUgAAAUAAAAFFCAYAAACdXTQZ...",
  agencia: "Agencia Central",
  caja: "Caja-01",
  monto: 80
};

fetch('http://localhost:3100/api/qr', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify(qrData)
})
.then(response => response.json())
.then(data => console.log(data));
```

### cURL
```bash
curl -X POST http://localhost:3100/api/qr \
  -H "Content-Type: application/json" \
  -d '{
    "qr": "iVBORw0KGgoAAAANSUhEUgAAAUAAAAFFCAYAAACdXTQZ...",
    "agencia": "Agencia Central",
    "caja": "Caja-01",
    "monto": 80
  }'
```

### Marcar QR como usado (cURL)
```bash
# Limpiar QR específico
curl -X POST http://localhost:3100/api/qr/clear \
  -H "Content-Type: application/json" \
  -d '{"caja": "Caja-01"}'

# Limpiar por agencia
curl -X POST http://localhost:3100/api/qr/clear \
  -H "Content-Type: application/json" \
  -d '{"agencia": "Agencia Central"}'

# Limpiar todos
curl -X POST http://localhost:3100/api/qr/clear \
  -H "Content-Type: application/json" \
  -d '{}'
```

### HTTP File (VS Code)
```http
@hostname = localhost
@port = 3100
@host = {{hostname}}:{{port}}

POST http://{{host}}/api/qr
content-type: application/json

{
  "qr": "iVBORw0KGgoAAAANSUhEUgAAAUAAAAFFCAYAAACdXTQZ...",
  "agencia": "Agencia Central",
  "caja": "Caja-01",
  "monto": 80
}

### Marcar QR como usado
POST http://{{host}}/api/qr/clear
content-type: application/json

{
  "caja": "Caja-01"
}
```

## Formato de Datos

- **qr**: Base64 de imagen PNG o texto para generar QR
- **agencia**: Nombre de la agencia (string)
- **caja**: Identificador de caja (string)
- **monto**: Monto en Bolivianos (number)

## WebSocket Events

El servidor emite eventos en tiempo real:

- `qr:init` - Datos iniciales al conectar (incluye feed)
- `qr:update` - Actualizaciones de QR específicas de caja
- `qr:feed` - Nuevos QR recibidos (backend only, sin visualización)
- `qr:cleared` - QR marcado como usado (limpia vista)

**Nota sobre el feed**: El evento `qr:feed` se emite para cada nuevo QR pero actualmente no tiene componente visual en el frontend. Está disponible para integraciones externas o auditoría.

**Evento qr:cleared:**
```javascript
socket.on('qr:cleared', ({ caja, agencia }) => {
  console.log(`QR de ${caja} (${agencia}) marcado como usado`);
  // La vista se limpia automáticamente
});
```

## Configuración CORS

El servidor acepta peticiones desde:
- `http://localhost`
- `http://localhost:3000`
- `http://localhost:8080`
- `http://192.168.1.102:3100`

## Logs

- Server logs: `outputVisorQR.log`
- System logs: `/var/log/servidor_visorqrbcp.log`
