const axios = require('axios');
const Client = require('../models/Client');

// GET /clients/profil
const getMyProfile = async (req, res) => {
  try {
    let client = await Client.findOne({ userId: req.user.userId });

    if (!client) {
      client = await Client.create({
        userId: req.user.userId,
        name: req.user.name,
        email: req.user.email,
      });
    }

    res.status(200).json({ success: true, client: client.toJSON() });
  } catch (error) {
    console.error('[getMyProfile]', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

// PATCH /clients/profil
const updateMyProfile = async (req, res) => {
  try {
    const { phone, address, preferences } = req.body;

    const updates = {};
    if (phone !== undefined) updates.phone = phone;
    if (address !== undefined) updates.address = address;
    if (preferences !== undefined) updates.preferences = preferences;

    const client = await Client.findOneAndUpdate(
      { userId: req.user.userId },
      updates,
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.status(200).json({
      success: true,
      message: 'Profil mis à jour.',
      client: client.toJSON(),
    });
  } catch (error) {
    console.error('[updateMyProfile]', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

// GET /clients/historique
const getHistorique = async (req, res) => {
  try {
    const response = await axios.get(
      `${process.env.LIVRAISON_SERVICE_URL}/livraisons/client/${req.user.userId}`,
      {
        headers: {
          Authorization: req.headers['authorization'],
          'X-Internal-Service': 'client-service',
        },
        timeout: 8000,
      }
    );

    res.status(200).json({
      success: true,
      historique: response.data.livraisons || [],
      total: response.data.count || 0,
    });
  } catch (error) {
    console.error('[getHistorique]', error.message);

    if (error.code === 'ECONNREFUSED' || error.code === 'ECONNABORTED') {
      return res.status(503).json({
        success: false,
        message: 'Le service des livraisons est temporairement indisponible.',
      });
    }

    res.status(500).json({
      success: false,
      message: "Erreur lors de la récupération de l'historique.",
    });
  }
};

// GET /clients — tous les clients (gestionnaire)
const getAllClients = async (req, res) => {
  try {
    const clients = await Client.find().sort({ createdAt: -1 });
    res.status(200).json({
      success: true,
      count: clients.length,
      clients: clients.map((c) => c.toJSON()),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

// GET /clients/:userId — profil d'un client par userId (gestionnaire)
const getClientByUserId = async (req, res) => {
  try {
    const client = await Client.findOne({ userId: req.params.userId });

    if (!client) {
      return res.status(404).json({
        success: false,
        message: 'Profil client non trouvé.',
      });
    }

    res.status(200).json({ success: true, client: client.toJSON() });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

module.exports = {
  getMyProfile,
  updateMyProfile,
  getHistorique,
  getAllClients,
  getClientByUserId,
};