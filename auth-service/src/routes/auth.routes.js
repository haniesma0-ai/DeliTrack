// auth-service/src/routes/auth.routes.js
const express = require('express');
const { body } = require('express-validator');
const router = express.Router();

const {
  login,
  createUser,
  getAllUsers,
  getUserById,
  updateUser,
} = require('../controllers/auth.controller');

const { authenticate, authorize } = require('../middleware/auth.middleware');

// ─────────────────────────────────────────────
// ROUTES PUBLIQUES (pas de JWT requis)
// ─────────────────────────────────────────────

/**
 * POST /auth/login
 * Règles de validation avec express-validator.
 * Les règles sont vérifiées dans le contrôleur via validationResult().
 */
router.post(
  '/login',
  [
    body('email').isEmail().withMessage('Email invalide').normalizeEmail(),
    body('password').notEmpty().withMessage('Le mot de passe est requis'),
  ],
  login
);

// ─────────────────────────────────────────────
// ROUTES INTER-SERVICES
// Permettent aux autres microservices de valider un token
// ─────────────────────────────────────────────

/**
 * GET /auth/verify
 * Endpoint de vérification utilisé par les autres services.
 * Retourne le payload du token si valide.
 */
router.get('/verify', authenticate, (req, res) => {
  res.status(200).json({
    success: true,
    valid: true,
    user: req.user,
  });
});

// ─────────────────────────────────────────────
// ROUTES PROTÉGÉES — SUPER ADMIN UNIQUEMENT
// ─────────────────────────────────────────────

/**
 * POST /auth/users
 * Crée un nouveau compte. Réservé au super_admin.
 */
router.post(
  '/users',
  authenticate,
  authorize('super_admin'),
  [
    body('name')
      .trim()
      .isLength({ min: 2 })
      .withMessage('Le nom doit contenir au moins 2 caractères'),
    body('email').isEmail().withMessage('Email invalide').normalizeEmail(),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Le mot de passe doit contenir au moins 8 caractères')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .withMessage('Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre'),
    body('role')
      .isIn(['client', 'livreur', 'gestionnaire'])
      .withMessage("Rôle invalide. Valeurs acceptées : 'client', 'livreur', 'gestionnaire'"),
    body('phone').optional().isMobilePhone().withMessage('Numéro de téléphone invalide'),
  ],
  createUser
);

/**
 * GET /auth/users
 * Liste tous les comptes. Réservé au super_admin.
 */
router.get('/users', authenticate, authorize('super_admin'), getAllUsers);

/**
 * GET /auth/users/:id
 * Détail d'un compte. Super admin et gestionnaire autorisés.
 */
router.get('/users/:id', authenticate, authorize('super_admin', 'gestionnaire'), getUserById);

/**
 * PATCH /auth/users/:id
 * Modification d'un compte. Réservé au super_admin.
 */
router.patch('/users/:id', authenticate, authorize('super_admin'), updateUser);

module.exports = router;