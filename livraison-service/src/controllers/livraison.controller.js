// livraison-service/src/controllers/livraison.controller.js
const { validationResult } = require('express-validator');
const Livraison = require('../models/Livraison');
const { publishEvent } = require('../rabbitmq/publisher');

/**
 * Matrice des transitions de statut autorisées.
 * Clé = statut actuel, Valeur = tableau des statuts vers lesquels on peut transiter
 * Cette matrice est la règle métier fondamentale du cycle de vie d'une livraison.
 */
const ALLOWED_TRANSITIONS = {
  CREEE: ['EN_ATTENTE'],
  EN_ATTENTE: ['ASSIGNEE'],
  ASSIGNEE: ['PRISE_EN_CHARGE'],
  PRISE_EN_CHARGE: ['EN_ROUTE'],
  EN_ROUTE: ['LIVREE', 'ECHOUEE'],
  LIVREE: [],  // État terminal — aucune transition possible
  ECHOUEE: [], // État terminal — aucune transition possible
};

/**
 * Génère un trackingId unique et lisible.
 * Format : DT-YYYY-NNNN (ex: DT-2026-0042)
 */
const generateTrackingId = async () => {
  const year = new Date().getFullYear();
  const count = await Livraison.countDocuments();
  const sequence = String(count + 1).padStart(4, '0');
  return `DT-${year}-${sequence}`;
};

// ─────────────────────────────────────────────────────────────────────────────
// CRÉER UNE LIVRAISON
// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /livraisons
 * Accessible aux clients uniquement.
 * Le clientId est extrait du token JWT (jamais du body, pour éviter l'usurpation).
 */
const createLivraison = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { adresseDepart, adresseArrivee, description } = req.body;
    const clientId = req.user.userId; // Extrait du JWT, non modifiable par le client

    const trackingId = await generateTrackingId();

    const livraison = new Livraison({
      trackingId,
      clientId,
      adresseDepart,
      adresseArrivee,
      description,
      status: 'CREEE',
      statusHistory: [
        {
          status: 'CREEE',
          updatedBy: clientId,
          updatedByRole: 'client',
          comment: 'Demande de livraison créée par le client.',
        },
      ],
    });

    await livraison.save();

    // Publier l'événement APRÈS la sauvegarde réussie
    publishEvent('livraison.created', {
      livraisonId: livraison._id.toString(),
      trackingId: livraison.trackingId,
      clientId: livraison.clientId,
      adresseDepart: livraison.adresseDepart,
      adresseArrivee: livraison.adresseArrivee,
      status: livraison.status,
    });

    res.status(201).json({
      success: true,
      message: 'Livraison créée avec succès.',
      livraison: livraison.toJSON(),
    });
  } catch (error) {
    console.error('[CreateLivraison]', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.', error: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// LISTER LES LIVRAISONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /livraisons
 * Accessible au gestionnaire uniquement — vue globale.
 * Support des filtres : ?status=EN_ATTENTE&page=1&limit=10
 */
const getAllLivraisons = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.livreurId) filter.livreurId = req.query.livreurId;
    
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;
    
    const [livraisons, total] = await Promise.all([
      Livraison.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Livraison.countDocuments(filter),
    ]);
    
    res.status(200).json({
      success: true,
      total,
      page,
      pages: Math.ceil(total / limit),
      livraisons: livraisons.map((l) => l.toJSON()),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * GET /livraisons/mes-livraisons
 * Retourne uniquement les livraisons du client authentifié.
 * Le clientId est extrait du token — un client ne peut voir que ses propres livraisons.
 */
const getMesLivraisons = async (req, res) => {
  try {
    const clientId = req.user.userId;
    const filter = { clientId };
    if (req.query.status) filter.status = req.query.status;
    
    const livraisons = await Livraison.find(filter).sort({ createdAt: -1 });
    
    res.status(200).json({
      success: true,
      count: livraisons.length,
      livraisons: livraisons.map((l) => l.toJSON()),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * GET /livraisons/mes-missions
 * Retourne les livraisons assignées au livreur authentifié.
 */
const getMesMissions = async (req, res) => {
  try {
    const livreurId = req.user.userId;
    const filter = { livreurId };
    if (req.query.status) filter.status = req.query.status;
    
    const missions = await Livraison.find(filter).sort({ assignedAt: -1 });
    
    res.status(200).json({
      success: true,
      count: missions.length,
      missions: missions.map((m) => m.toJSON()),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * GET /livraisons/tracking/:trackingId
 * Suivi public par tracking ID.
 * Accessible à tout utilisateur authentifié.
 */
const getLivraisonByTrackingId = async (req, res) => {
  try {
    const livraison = await Livraison.findOne({ trackingId: req.params.trackingId });
    
    if (!livraison) {
      return res.status(404).json({
        success: false,
        message: `Aucune livraison trouvée avec le tracking ID : ${req.params.trackingId}`,
      });
    }
    
    // Un client ne peut tracker que ses propres livraisons
    if (req.user.role === 'client' && livraison.clientId !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: "Vous n'êtes pas autorisé à consulter cette livraison.",
      });
    }
    
    res.status(200).json({
      success: true,
      livraison: livraison.toJSON(),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * GET /livraisons/:id
 * Récupère une livraison par son ID MongoDB.
 */
const getLivraisonById = async (req, res) => {
  try {
    const livraison = await Livraison.findById(req.params.id);
    
    if (!livraison) {
      return res.status(404).json({ success: false, message: 'Livraison non trouvée.' });
    }
    
    // Un client ne peut consulter que ses propres livraisons
    if (req.user.role === 'client' && livraison.clientId !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: "Vous n'êtes pas autorisé à consulter cette livraison.",
      });
    }
    
    // Un livreur ne peut consulter que ses missions
    if (req.user.role === 'livreur' && livraison.livreurId !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: "Cette livraison ne vous est pas assignée.",
      });
    }
    
    res.status(200).json({ success: true, livraison: livraison.toJSON() });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * GET /livraisons/client/:clientId
 * Historique des livraisons d'un client donné.
 * Accessible au gestionnaire pour supervision.
 */
const getClientLivraisons = async (req, res) => {
  try {
    const livraisons = await Livraison.find({ clientId: req.params.clientId }).sort({
      createdAt: -1,
    });
    
    res.status(200).json({
      success: true,
      count: livraisons.length,
      livraisons: livraisons.map((l) => l.toJSON()),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// MODIFIER UNE LIVRAISON
// ─────────────────────────────────────────────────────────────────────────────

/**
 * PATCH /livraisons/:id/assign
 * Assigne un livreur à une livraison.
 * Accessible au gestionnaire uniquement.
 */
const assignLivraison = async (req, res) => {
  try {
    const { livreurId } = req.body;
    
    if (!livreurId) {
      return res.status(400).json({ success: false, message: 'livreurId est requis.' });
    }
    
    const livraison = await Livraison.findById(req.params.id);
    if (!livraison) {
      return res.status(404).json({ success: false, message: 'Livraison non trouvée.' });
    }
    
    // Vérifier que la livraison est dans un état permettant l'assignation
    if (!['CREEE', 'EN_ATTENTE'].includes(livraison.status)) {
      return res.status(400).json({
        success: false,
        message: `Impossible d'assigner une livraison au statut '${livraison.status}'`,
      });
    }
    
    const previousStatus = livraison.status;
    livraison.livreurId = livreurId;
    livraison.status = 'ASSIGNEE';
    livraison.assignedAt = new Date();
    livraison.statusHistory.push({
      status: 'ASSIGNEE',
      updatedBy: req.user.userId,
      updatedByRole: 'gestionnaire',
      comment: `Livraison assignée au livreur ${livreurId} par le gestionnaire.`,
    });
    
    await livraison.save();
    
    publishEvent('livraison.assigned', {
      livraisonId: livraison._id.toString(),
      trackingId: livraison.trackingId,
      clientId: livraison.clientId,
      livreurId: livraison.livreurId,
      assignedBy: req.user.userId,
      previousStatus,
      newStatus: 'ASSIGNEE',
    });
    
    res.status(200).json({
      success: true,
      message: 'Livraison assignée avec succès.',
      livraison: livraison.toJSON(),
    });
  } catch (error) {
    console.error('[AssignLivraison]', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * PATCH /livraisons/:id/status
 * Met à jour le statut d'une livraison.
 * Accessible au livreur assigné uniquement.
 */
const updateStatus = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }
    
    const { status: newStatus, comment } = req.body;
    const livreurId = req.user.userId;
    const livraison = await Livraison.findById(req.params.id);
    
    if (!livraison) {
      return res.status(404).json({ success: false, message: 'Livraison non trouvée.' });
    }
    
    // Vérifier que c'est bien ce livreur qui est assigné
    if (livraison.livreurId !== livreurId) {
      return res.status(403).json({
        success: false,
        message: "Cette livraison ne vous est pas assignée. Vous ne pouvez pas modifier son statut.",
      });
    }
    
    // Vérifier que la transition est légale selon la matrice
    const allowedNextStatuses = ALLOWED_TRANSITIONS[livraison.status] || [];
    if (!allowedNextStatuses.includes(newStatus)) {
      return res.status(400).json({
        success: false,
        message: `Transition de statut invalide : '${livraison.status}' → '${newStatus}'`,
        currentStatus: livraison.status,
        allowedTransitions: allowedNextStatuses,
      });
    }
    
    const previousStatus = livraison.status;
    
    // Mettre à jour le statut et l'historique
    livraison.status = newStatus;
    livraison.statusHistory.push({
      status: newStatus,
      updatedBy: livreurId,
      updatedByRole: 'livreur',
      comment: comment || null,
    });
    
    // Mettre à jour les timestamps selon le nouveau statut
    if (newStatus === 'PRISE_EN_CHARGE') livraison.pickedUpAt = new Date();
    if (newStatus === 'LIVREE') livraison.deliveredAt = new Date();
    
    await livraison.save();
    
    // Déterminer la routing key appropriée
    const routingKey = newStatus === 'LIVREE' ? 'livraison.delivered' : 'livraison.status_changed';
    
    publishEvent(routingKey, {
      livraisonId: livraison._id.toString(),
      trackingId: livraison.trackingId,
      clientId: livraison.clientId,
      livreurId: livraison.livreurId,
      previousStatus,
      newStatus,
      updatedBy: livreurId,
      comment: comment || null,
    });
    
    res.status(200).json({
      success: true,
      message: `Statut mis à jour : ${previousStatus} → ${newStatus}`,
      livraison: livraison.toJSON(),
    });
  } catch (error) {
    console.error('[UpdateStatus]', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

module.exports = {
  createLivraison,
  getAllLivraisons,
  getMesLivraisons,
  getMesMissions,
  getLivraisonByTrackingId,
  getLivraisonById,
  getClientLivraisons,
  assignLivraison,
  updateStatus,
};