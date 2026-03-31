require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const { apiLimiter, authLimiter, paymentLimiter } = require('./middleware/rateLimit');

const app = express();

app.use(helmet());

const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'http://localhost:3000',
  'http://localhost',
  'https://raorg-87fbb.web.app',      // Firebase Hosting
  'https://raorg-87fbb.firebaseapp.com' // Firebase Hosting alt
].filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    // Permite requests sin origin (Postman, extensiones) y los orígenes conocidos
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    // En desarrollo permite cualquier localhost
    if (origin && origin.includes('localhost')) return cb(null, true);
    cb(new Error('CORS bloqueado: ' + origin));
  },
  credentials: true,
  methods: ['GET','POST','PUT','DELETE','OPTIONS']
}));

app.use(express.json({ limit: '10kb' }));

app.use('/api/', apiLimiter);
app.use('/api/auth/', authLimiter);
app.use('/api/payments/', paymentLimiter);

app.use('/api/auth',     require('./routes/auth'));
app.use('/api/tasks',    require('./routes/tasks'));
app.use('/api/modules',  require('./routes/modules'));
app.use('/api/ras',      require('./routes/ras'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/payments', require('./routes/payments-verify')); // verifica PayPal con secret key
app.use('/api/premium',  require('./routes/premium'));
app.use('/api/sync',     require('./routes/sync'));

app.get('/health', (req, res) => res.json({
  status: 'ok', project: 'RaOrg Backend',
  timestamp: new Date().toISOString()
}));

app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`✅ RaOrg Backend en puerto ${PORT}`);
  console.log(`   Supabase : ${process.env.SUPABASE_URL}`);
  console.log(`   PayPal   : ${process.env.PAYPAL_MODE} mode`);
  console.log(`   CORS     : ${allowedOrigins.join(', ')}`);
});
