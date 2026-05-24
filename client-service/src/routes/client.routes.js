const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth.middleware');

const {
  getMyProfile,
  updateMyProfile,
  getHistorique,
  getAllClients,
  getClientByUserId,
} = require('../controllers/client.controller');

// Routes client connecté
router.get('/profil',     authenticate, authorize('client'), getMyProfile);
router.patch('/profil',   authenticate, authorize('client'), updateMyProfile);
router.get('/historique', authenticate, authorize('client'), getHistorique);

// Routes gestionnaire / super_admin
router.get('/', authenticate, authorize('gestionnaire', 'super_admin'), getAllClients);
router.get(
  '/:userId',
  authenticate,
  authorize('gestionnaire', 'super_admin'),
  getClientByUserId
);

module.exports = router;