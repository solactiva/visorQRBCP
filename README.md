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
```

## Formato de Datos

- **qr**: Base64 de imagen PNG o texto para generar QR
- **agencia**: Nombre de la agencia (string)
- **caja**: Identificador de caja (string)
- **monto**: Monto en Bolivianos (number)

## WebSocket Events

El servidor emite eventos en tiempo real:

- `qr:init` - Datos iniciales al conectar
- `qr:update` - Actualizaciones de QR
- `qr:feed` - Feed de actividad

## Configuración CORS

El servidor acepta peticiones desde:
- `http://localhost`
- `http://localhost:3000`
- `http://localhost:8080`
- `http://192.168.1.102:3100`

## Logs

- Server logs: `outputVisorQR.log`
- System logs: `/var/log/servidor_visorqrbcp.log`
