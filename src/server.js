const path = require('path');
const express = require('express');
const http = require('http');
const { randomUUID } = require('crypto');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

app.use(
  express.json({
    limit: '2mb',
    type: ['application/json', 'application/*+json'],
  }),
);

app.use(cors({
  origin: [
    // Orígenes locales
    'http://localhost',
    'http://localhost:3000',
    'http://localhost:8080',
    'http://localhost:4200',
    'http://localhost:5500',
    'http://127.0.0.1',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:8080',
    'http://127.0.0.1:4200',
    'http://127.0.0.1:5500',
    
    // Servidores específicos conocidos
    'http://192.168.1.102:3100',
    'http://192.168.1.102',
    'http://192.168.2.108:3100',
    'http://192.168.2.108',
    'http://192.168.1.108',
    'https://192.168.1.108',
    
    // Patrones para todas las redes privadas (cubrirá todas tus agencias)
    /^http:\/\/10\.\d+\.\d+\.\d+(:\d+)?$/,      // 10.0.0.0/8 - Red clase A
    /^http:\/\/172\.(1[6-9]|2[0-9]|3[0-1])\.\d+\.\d+(:\d+)?$/, // 172.16.0.0/12 - Red clase B
    /^http:\/\/192\.168\.\d+\.\d+(:\d+)?$/,     // 192.168.0.0/16 - Red clase C (la más común)
    /^http:\/\/169\.254\.\d+\.\d+(:\d+)?$/,     // APIPA (auto-configuración)
    /^http:\/\/192\.0\.0\.\d+(:\d+)?$/,        // IANA-Net
    /^http:\/\/198\.18\.\d+\.\d+(:\d+)?$/,     // Benchmarking
    /^http:\/\/198\.51\.100\.\d+(:\d+)?$/,      // Documentación
    /^http:\/\/203\.0\.113\.\d+(:\d+)?$/,       // Documentación
    /^http:\/\/224\.\d+\.\d+\.\d+(:\d+)?$/,     // Multicast
    /^http:\/\/240\.\d+\.\d+\.\d+(:\d+)?$/      // Reservado
  ],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
  optionsSuccessStatus: 200 
}));

app.use(express.static(PUBLIC_DIR));

const sendFile = (res, fileName) => res.sendFile(path.join(PUBLIC_DIR, fileName));

app.get('/', (req, res) => sendFile(res, 'index.html'));
app.get('/visor/general', (req, res) => sendFile(res, 'index.html'));
app.get('/visor/caja/:cajaId', (req, res) => sendFile(res, 'caja.html'));

let latestPayload = null;
const latestByCaja = {};
const feed = [];
const FEED_LIMIT = 50;

const DATA_URI_REGEX = /^data:image\/[a-zA-Z0-9+.\-]+;base64,/i;

const sanitizeBase64 = (input) => input.replace(/[\r\n\s]/g, '');
const extractBase64Payload = (input) => (DATA_URI_REGEX.test(input) ? input.split(',')[1] : input);

const validateBase64 = (input) => {
  try {
    const buffer = Buffer.from(input, 'base64');
    return buffer.length > 0;
  } catch (err) {
    return false;
  }
};

const normalizeCaja = (value) => value?.trim().toLowerCase();

const buildPayload = ({ qrDataUrl, agencia, caja, monto }) => ({
  id: randomUUID(),
  qrDataUrl,
  agencia,
  caja,
  monto,
  cajaKey: normalizeCaja(caja),
  receivedAt: new Date().toISOString(),
});

const buildDataUrl = async (qr) => {
  const possibleBase64 = extractBase64Payload(qr);
  if (validateBase64(possibleBase64)) {
    let cleaned = sanitizeBase64(possibleBase64);
    const remainder = cleaned.length % 4;
    if (remainder) {
      cleaned = `${cleaned}${'='.repeat(4 - remainder)}`;
    }
    const normalized = Buffer.from(cleaned, 'base64').toString('base64');
    return `data:image/png;base64,${normalized}`;
  }

  // Interpretar la cadena como contenido del QR y generarlo al vuelo
  return QRCode.toDataURL(qr, {
    errorCorrectionLevel: 'M',
    margin: 1,
    scale: 8,
  });
};

app.post('/api/qr', async (req, res) => {
  const { qr, agencia, caja, monto } = req.body || {};
  if (
    typeof qr !== 'string' ||
    typeof agencia !== 'string' ||
    typeof caja !== 'string' ||
    (typeof monto !== 'number' && typeof monto !== 'string')
  ) {
    return res
      .status(400)
      .json({ ok: false, message: 'qr, agencia, caja y monto deben enviarse correctamente.' });
  }

  const trimmedQr = qr.trim();
  if (!trimmedQr) {
    return res.status(400).json({ ok: false, message: 'El contenido del QR no puede estar vacío.' });
  }

  const parsedMonto = Number(monto);
  if (Number.isNaN(parsedMonto)) {
    return res.status(400).json({ ok: false, message: 'El monto debe ser un número válido.' });
  }

  let qrDataUrl;
  try {
    qrDataUrl = await buildDataUrl(trimmedQr);
  } catch (error) {
    return res.status(400).json({
      ok: false,
      message: 'No se pudo interpretar el QR proporcionado.',
      details: error.message,
    });
  }

  const payload = buildPayload({
    qrDataUrl,
    agencia: agencia.trim(),
    caja: caja.trim(),
    monto: parsedMonto,
  });

  latestPayload = payload;
  latestByCaja[payload.cajaKey] = payload;
  feed.unshift(payload);
  if (feed.length > FEED_LIMIT) {
    feed.pop();
  }
  io.emit('qr:feed', payload);
  if (payload.cajaKey) {
    io.to(payload.cajaKey).emit('qr:update', payload);
  }

  return res.json({ ok: true });
});

app.get('/api/qr/latest', (req, res) => {
  const { caja } = req.query || {};

  if (caja) {
    const cajaKey = normalizeCaja(caja);
    const data = latestByCaja[cajaKey];
    if (!data) {
      return res
        .status(404)
        .json({ ok: false, message: `Aún no se ha recibido ningún QR para la caja ${caja}.` });
    }
    return res.json({ ok: true, data });
  }

  if (!latestPayload) {
    return res.status(404).json({ ok: false, message: 'Aún no se ha recibido ningún QR.' });
  }

  return res.json({ ok: true, data: latestPayload });
});

app.get('/api/qr/feed', (req, res) => res.json({ ok: true, data: feed }));

app.post('/api/qr/clear', (req, res) => {
  const { caja, agencia } = req.body || {};
  
  if (caja && typeof caja === 'string') {
    // Limpiar QR específico de una caja
    const cajaKey = normalizeCaja(caja);
    if (latestByCaja[cajaKey]) {
      const clearedData = latestByCaja[cajaKey];
      delete latestByCaja[cajaKey];
      
      // Si el QR eliminado es el mismo que el general, limpiar también el general
      if (latestPayload && 
          latestPayload.agencia === clearedData.agencia && 
          latestPayload.cajaKey === clearedData.cajaKey) {
        latestPayload = null;
        // Notificar a todos los clientes del visor general
        io.emit('qr:cleared', { caja: 'general', agencia: clearedData.agencia });
      }
      
      // Notificar a clientes conectados a esa caja
      io.to(cajaKey).emit('qr:cleared', { caja: cajaKey, agencia: clearedData.agencia });
      
      return res.json({ 
        ok: true, 
        message: `QR de la caja ${caja} marcado como usado y eliminado.` 
      });
    } else {
      return res.status(404).json({ 
        ok: false, 
        message: `No hay QR activo para la caja ${caja}.` 
      });
    }
  } else if (agencia && typeof agencia === 'string') {
    // Limpiar todos los QR de una agencia
    let clearedCount = 0;
    const clearedCajas = [];
    
    Object.keys(latestByCaja).forEach(cajaKey => {
      if (latestByCaja[cajaKey].agencia === agencia) {
        delete latestByCaja[cajaKey];
        clearedCount++;
        clearedCajas.push(cajaKey);
        
        // Notificar a clientes conectados a esa caja
        io.to(cajaKey).emit('qr:cleared', { caja: cajaKey, agencia });
      }
    });
    
    // También limpiar el payload general si es de la misma agencia
    if (latestPayload && latestPayload.agencia === agencia) {
      latestPayload = null;
      io.emit('qr:cleared', { caja: 'general', agencia });
      clearedCount++;
    }
    
    return res.json({ 
      ok: true, 
      message: `Se eliminaron ${clearedCount} QR de la agencia ${agencia}.`,
      clearedCajas 
    });
  } else {
    // Limpiar todos los QR
    latestPayload = null;
    const clearedCajas = Object.keys(latestByCaja);
    latestByCaja = {};
    
    // Notificar a todos los clientes
    io.emit('qr:cleared', { caja: 'all', agencia: 'all' });
    
    return res.json({ 
      ok: true, 
      message: 'Todos los QR han sido marcados como usados y eliminados.',
      clearedCajas 
    });
  }
});

io.on('connection', (socket) => {
  socket.emit('qr:init', { latest: latestPayload, feed });

  socket.on('joinCaja', (caja) => {
    const cajaKey = normalizeCaja(caja);
    if (!cajaKey) return;

    socket.join(cajaKey);
    const data = latestByCaja[cajaKey];
    if (data) {
      socket.emit('qr:update', data);
    }
  });
});

const PORT = process.env.PORT || 3100;

server.listen(PORT, () => {
  console.log(`Servidor disponible en http://localhost:${PORT}`);
});
