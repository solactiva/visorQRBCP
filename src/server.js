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
  origin: ['http://localhost', 'http://localhost:3000', 'http://localhost:8080', 'http://192.168.1.102:3100'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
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
