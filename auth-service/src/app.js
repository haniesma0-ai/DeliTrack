// auth-service/src/app.js
require('dotenv').config(); // Charger les variables d'environnement EN PREMIER
const express = require('express');
const cors = require('cors');
const connectDatabase = require('./config/database');
const authRoutes = require('./routes/auth.routes');
const { seedSuperAdmin } = require('./controllers/auth.controller');

const app = express();
const PORT = process.env.PORT || 3001;

// ─────────────────────────────────────────────
// Middlewares globaux
// ─────────────────────────────────────────────

// Autoriser les requêtes cross-origin (ex: depuis un frontend React)
app.use(cors());

// Parser le corps des requêtes en JSON
app.use(express.json());

// Parser le corps des requêtes en URL-encoded (formulaires HTML)
app.use(express.urlencoded({ extended: true }));

// Middleware de logging simple (en développement)
if (process.env.NODE_ENV === 'development') {
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
  });
}

// ─────────────────────────────────────────────
// Routes
// ─────────────────────────────────────────────

// Toutes les routes du service sont préfixées par /auth
app.use('/auth', authRoutes);

// Health check — utilisé par Docker Compose pour vérifier que le service est vivant
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'auth-service',
    status: 'healthy',
    timestamp: new Date().toISOString(),
  });
});

// Gestion des routes inexistantes (404)
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route introuvable : ${req.method} ${req.originalUrl}`,
  });
});

// Gestionnaire d'erreurs global (doit avoir 4 paramètres pour être reconnu par Express)
app.use((err, req, res, next) => {
  console.error('[Error Handler]', err.stack);
  res.status(500).json({
    success: false,
    message: 'Erreur interne du serveur.',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

// ─────────────────────────────────────────────
// Démarrage du serveur
// ─────────────────────────────────────────────

const startServer = async () => {
  // 1. Connexion à MongoDB
  await connectDatabase();
  
  // 2. Créer le super admin si inexistant (premier démarrage)
  await seedSuperAdmin();
  
  // 3. Démarrer le serveur Express
  app.listen(PORT, () => {
    console.log(`\n[Server] ✅ auth-service démarré sur http://localhost:${PORT}`);
    console.log(`[Server] Environnement : ${process.env.NODE_ENV}`);
    console.log(`[Server] Health check : http://localhost:${PORT}/health\n`);
  });
};

startServer().catch((err) => {
  console.error('[Fatal] Impossible de démarrer auth-service :', err);
  process.exit(1);
});