require('dotenv').config();

const express = require('express');
const cors = require('cors');
const connectDatabase = require('./config/database');
const clientRoutes = require('./routes/client.routes');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/clients', clientRoutes);

app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'client-service',
    status: 'healthy',
    timestamp: new Date().toISOString(),
  });
});

app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route introuvable : ${req.method} ${req.originalUrl}`,
  });
});

app.use((err, req, res, next) => {
  console.error('[Error]', err.stack);
  res.status(500).json({ success: false, message: 'Erreur interne.' });
});

const startServer = async () => {
  await connectDatabase();

  app.listen(PORT, () => {
    console.log(
      `\n[Server] client-service demarre sur http://localhost:${PORT}\n`
    );
  });
};

startServer().catch((err) => {
  console.error('[Fatal]', err);
  process.exit(1);
});