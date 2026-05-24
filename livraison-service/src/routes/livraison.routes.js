// livraison-service/src/routes/livraison.routes.js
const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router();
const {
  createLivraison,
  getAllLivraisons,
  getMesLivraisons,
  getMesMissions,
  getLivraisonByTrackingId,
  getLivraisonById,
  getClientLivraisons,
  assignLivraison,
  updateStatus,
} = require('../controllers/livraison.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

// ─────────────────────────────────────────────
// ROUTES CLIENTS
// ─────────────────────────────────────────────

// Créer une livraison
router.post(
  '/',
  authenticate,
  authorize('client'),
  [
    body('adresseDepart').trim().notEmpty().withMessage("L'adresse de départ est requise"),
    body('adresseArrivee').trim().notEmpty().withMessage("L'adresse d'arrivée est requise"),
    body('description').optional().trim(),
  ],
  createLivraison
);

// Mes livraisons (pour le client connecté)
router.get('/mes-livraisons', authenticate, authorize('client'), getMesLivraisons);

// Suivi par tracking ID (client, gestionnaire et livreur)
router.get(
  '/tracking/:trackingId',
  authenticate,
  authorize('client', 'gestionnaire', 'livreur'),
  getLivraisonByTrackingId
);

// Historique des livraisons d'un client (pour le gestionnaire)
router.get(
  '/client/:clientId',
  authenticate,
  authorize('gestionnaire', 'super_admin'),
  getClientLivraisons
);

// ─────────────────────────────────────────────
// ROUTES LIVREURS
// ─────────────────────────────────────────────

// Mes missions (pour le livreur connecté)
router.get('/mes-missions', authenticate, authorize('livreur'), getMesMissions);

// Mettre à jour le statut d'une livraison
router.patch(
  '/:id/status',
  authenticate,
  authorize('livreur'),
  [
    param('id').isMongoId().withMessage('ID de livraison invalide'),
    body('status')
      .isIn(['PRISE_EN_CHARGE', 'EN_ROUTE', 'LIVREE', 'ECHOUEE'])
      .withMessage('Statut invalide pour un livreur'),
    body('comment').optional().trim(),
  ],
  updateStatus
);

// ─────────────────────────────────────────────
// ROUTES GESTIONNAIRES
// ─────────────────────────────────────────────

// Toutes les livraisons (vue superviseur)
router.get('/', authenticate, authorize('gestionnaire', 'super_admin'), getAllLivraisons);

// Assigner un livreur
router.patch(
  '/:id/assign',
  authenticate,
  authorize('gestionnaire', 'super_admin'),
  [
    param('id').isMongoId().withMessage('ID de livraison invalide'),
    body('livreurId').notEmpty().withMessage('livreurId est requis'),
  ],
  assignLivraison
);

// ─────────────────────────────────────────────
// ROUTE COMMUNE
// ─────────────────────────────────────────────

// Détail d'une livraison par ID
router.get(
  '/:id',
  authenticate,
  authorize('client', 'livreur', 'gestionnaire', 'super_admin'),
  getLivraisonById
);

module.exports = router;