// livraison-service/src/models/Livraison.js
const mongoose = require('mongoose');

// Sous-schéma pour l'historique des statuts
// Chaque changement d'état est tracé avec qui l'a fait et quand
const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
    },
    updatedBy: {
      type: String, // userId de l'acteur (client, livreur, gestionnaire)
      required: true,
    },
    updatedByRole: {
      type: String,
      required: true,
    },
    comment: {
      type: String,
      default: null,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false } // Ne pas créer d'_id pour chaque entrée d'historique
);

const livraisonSchema = new mongoose.Schema(
  {
    // Identifiant lisible pour le suivi (ex: DT-2026-0001)
    trackingId: {
      type: String,
      unique: true,
      index: true,
    },
    // Référence au client (userId de l'auth-service)
    clientId: {
      type: String,
      required: [true, 'clientId est obligatoire'],
      index: true,
    },
    // Référence au livreur (null jusqu'à l'assignation)
    livreurId: {
      type: String,
      default: null,
      index: true,
    },
    // Adresses de départ et d'arrivée
    adresseDepart: {
      type: String,
      required: [true, "L'adresse de départ est obligatoire"],
      trim: true,
    },
    adresseArrivee: {
      type: String,
      required: [true, "L'adresse d'arrivée est obligatoire"],
      trim: true,
    },
    // Description du colis
    description: {
      type: String,
      trim: true,
      default: null,
    },
    // Statut actuel de la livraison
    status: {
      type: String,
      enum: {
        values: ['CREEE', 'EN_ATTENTE', 'ASSIGNEE', 'PRISE_EN_CHARGE', 'EN_ROUTE', 'LIVREE', 'ANNULEE'],
        message: 'Statut invalide : {VALUE}',
      },
      default: 'CREEE',
      index: true,
    },
    // Historique complet des changements de statut
    statusHistory: [statusHistorySchema],
    // Métadonnées temporelles
    assignedAt: { type: Date, default: null },
    pickedUpAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
  },
  {
    timestamps: true, // crée automatiquement createdAt et updatedAt
    toJSON: {
      transform: (doc, ret) => {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Index composé pour améliorer les requêtes fréquentes (recherches par utilisateur + statut)
livraisonSchema.index({ clientId: 1, status: 1 });
livraisonSchema.index({ livreurId: 1, status: 1 });

module.exports = mongoose.model('Livraison', livraisonSchema);