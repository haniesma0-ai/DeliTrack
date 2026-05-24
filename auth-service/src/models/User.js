// auth-service/src/models/User.js
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Le nom est obligatoire'],
      trim: true,
      minlength: [2, 'Le nom doit contenir au moins 2 caractères'],
      maxlength: [100, 'Le nom ne peut pas dépasser 100 caractères'],
    },
    email: {
      type: String,
      required: [true, "L'email est obligatoire"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Format d'email invalide"],
    },
    password: {
      type: String,
      required: [true, 'Le mot de passe est obligatoire'],
      minlength: [8, 'Le mot de passe doit contenir au moins 8 caractères'],
    },
    role: {
      type: String,
      enum: {
        values: ['client', 'livreur', 'gestionnaire', 'super_admin'],
        message: 'Rôle invalide : {VALUE}',
      },
      required: [true, 'Le rôle est obligatoire'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // Spécification de sécurité : Seul le super_admin peut créer des comptes
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    phone: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    // Ajoute automatiquement les champs createdAt et updatedAt
    timestamps: true,
    // Transforme le document lors de la conversion en JSON (API)
    toJSON: {
      transform: (doc, ret) => {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        delete ret.password; // Ne JAMAIS exposer le hash du mot de passe dans les réponses
        return ret;
      },
    },
  }
);

// Index pour accélérer les performances des requêtes
userSchema.index({ email: 1 });
userSchema.index({ role: 1 });

module.exports = mongoose.model('User', userSchema);