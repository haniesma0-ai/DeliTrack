const express = require('express');
const router = express.Router();
const Notification = require('../models/Notification');
const { authenticate, authorize } = require('../middleware/auth.middleware');

// GET /notifications — toutes les notifications (gestionnaire / super_admin)
router.get(
  '/',
  authenticate,
  authorize('gestionnaire', 'super_admin'),
  async (req, res) => {
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 50;
      const skip = (page - 1) * limit;

      const filter = {};
      if (req.query.eventType) filter.eventType = req.query.eventType;
      if (req.query.status) filter.status = req.query.status;

      const [notifications, total] = await Promise.all([
        Notification.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        Notification.countDocuments(filter),
      ]);

      res.status(200).json({
        success: true,
        total,
        page,
        pages: Math.ceil(total / limit),
        count: notifications.length,
        notifications: notifications.map((n) => n.toJSON()),
      });
    } catch (error) {
      res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
  }
);

// GET /notifications/user/:userId — notifications d'un utilisateur
router.get(
  '/user/:userId',
  authenticate,
  async (req, res) => {
    try {
      // Un client ne peut voir que ses propres notifications
      if (
        req.user.role === 'client' &&
        req.params.userId !== req.user.userId
      ) {
        return res.status(403).json({
          success: false,
          message: 'Vous ne pouvez consulter que vos propres notifications.',
        });
      }

      const notifications = await Notification.find({
        recipientId: req.params.userId,
      })
        .sort({ createdAt: -1 })
        .limit(50);

      res.status(200).json({
        success: true,
        count: notifications.length,
        notifications: notifications.map((n) => n.toJSON()),
      });
    } catch (error) {
      res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
  }
);

module.exports = router;