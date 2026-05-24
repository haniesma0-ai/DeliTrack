// livraison-service/src/app.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDatabase = require('./config/database');
const livraisonRoutes = require('./routes/livraison.routes');
const { connectRabbitMQ } = require('./rabbitmq/publisher');

const app = express();
const PORT = process.env.PORT || 3003;

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Logging en développement
if (process.env.NODE_ENV === 'development') {
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
  });
}

// Routes
app.use('/livraisons', livraisonRoutes);

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'livraison-service',
    status: 'healthy',
    timestamp: new Date().toISOString(),
  });
});

// Gestion des 404
app.use('*', (req, res) => {
  res.status(404).json({ 
    success: false, 
    message: `Route introuvable : ${req.method} ${req.originalUrl}` 
  });
});

// Gestionnaire d'erreurs global
app.use((err, req, res, next) => {
  console.error('[Error Handler]', err.stack);
  res.status(500).json({ success: false, message: 'Erreur interne du serveur.' });
});

// Démarrage du serveur
const startServer = async () => {
  await connectDatabase();
  await connectRabbitMQ();
  
  app.listen(PORT, () => {
    console.log(`\n[Server] ✅ livraison-service démarré sur http://localhost:${PORT}`);
    console.log(`[Server] Health check : http://localhost:${PORT}/health\n`);
  });
};

startServer().catch((err) => {
  console.error('[Fatal] Impossible de démarrer livraison-service :', err);
  process.exit(1);
});