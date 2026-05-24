// auth-service/src/controllers/auth.controller.js
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const User = require('../models/User');

/**
 * POST /auth/login
 * Authentifie un utilisateur et retourne un JWT.
 * Accessible à tous (route publique).
 */
const login = async (req, res) => {
  try {
    // Vérifier les erreurs de validation (définies dans les routes)
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array(),
      });
    }

    const { email, password } = req.body;

    // Chercher l'utilisateur par email (uniquement les comptes actifs)
    // Le champ password est exclu par défaut (sécurité), on le réincorpore avec .select()
    const user = await User.findOne({ email: email.toLowerCase(), isActive: true }).select('+password');
    
    // Message générique pour éviter l'énumération d'utilisateurs
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Identifiants invalides.',
      });
    }

    // Comparer le mot de passe fourni avec le hash en base
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Identifiants invalides.',
      });
    }

    // Construire le payload JWT (données embarquées dans le token)
    // NE PAS inclure le mot de passe ou des données sensibles volumineuses
    const tokenPayload = {
      userId: user._id.toString(),
      role: user.role,
      name: user.name,
      email: user.email,
    };

    const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    });

    // Calculer la date d'expiration pour l'afficher au client
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    res.status(200).json({
      success: true,
      message: 'Connexion réussie.',
      token,
      expiresAt,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('[Login] Erreur :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la connexion.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

/**
 * POST /auth/users
 * Crée un nouveau compte utilisateur.
 * RÉSERVÉ EXCLUSIVEMENT AU SUPER ADMINISTRATEUR.
 */
const createUser = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { name, email, password, role, phone } = req.body;

    // Sécurité : empêcher la création d'un autre super_admin via cet endpoint
    if (role === 'super_admin') {
      return res.status(400).json({
        success: false,
        message: "Il est impossible de créer un compte 'super_admin' via cet endpoint.",
      });
    }

    // Vérifier si l'email est déjà utilisé
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Un compte avec cet email existe déjà.',
      });
    }

    // Hasher le mot de passe avec bcrypt (10 rounds = bon équilibre sécurité/performance)
    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      role,
      phone: phone || null,
      createdBy: req.user.userId, // ID du super_admin extrait du token
    });

    await newUser.save();

    // Utiliser toJSON() qui exclut automatiquement le mot de passe (voir le modèle)
    res.status(201).json({
      success: true,
      message: `Compte ${role} créé avec succès.`,
      user: newUser.toJSON(),
    });
  } catch (error) {
    console.error('[CreateUser] Erreur :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la création du compte.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

/**
 * GET /auth/users
 * Liste tous les utilisateurs.
 * RÉSERVÉ AU SUPER ADMINISTRATEUR.
 */
const getAllUsers = async (req, res) => {
  try {
    // Support des filtres par rôle : GET /auth/users?role=livreur
    const filter = {};
    if (req.query.role) {
      filter.role = req.query.role;
    }
    
    const users = await User.find(filter).sort({ createdAt: -1 });
    
    res.status(200).json({
      success: true,
      count: users.length,
      users: users.map((u) => u.toJSON()),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * GET /auth/users/:id
 * Récupère un utilisateur par son ID.
 */
const getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé.',
      });
    }
    
    res.status(200).json({
      success: true,
      user: user.toJSON(),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * PATCH /auth/users/:id
 * Modifie un compte utilisateur (désactivation, changement de rôle, etc.)
 * RÉSERVÉ AU SUPER ADMINISTRATEUR.
 */
const updateUser = async (req, res) => {
  try {
    const { name, phone, isActive, role } = req.body;

    // Ne pas permettre de changer un rôle vers super_admin
    if (role === 'super_admin') {
      return res.status(400).json({
        success: false,
        message: "Impossible de promouvoir un compte au rôle 'super_admin'.",
      });
    }

    const updates = {};
    if (name) updates.name = name;
    if (phone !== undefined) updates.phone = phone;
    if (isActive !== undefined) updates.isActive = isActive;
    if (role) updates.role = role;

    const user = await User.findByIdAndUpdate(req.params.id, updates, {
      new: true, // Retourner le document mis à jour
      runValidators: true, // Appliquer les validations du schéma
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'Utilisateur non trouvé.' });
    }

    res.status(200).json({
      success: true,
      message: 'Compte mis à jour.',
      user: user.toJSON(),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * Fonction utilitaire : Créer le super admin au premier démarrage.
 * Appelée dans app.js après la connexion à MongoDB.
 */
const seedSuperAdmin = async () => {
  try {
    const existing = await User.findOne({ role: 'super_admin' });
    
    if (!existing) {
      const hashedPassword = await bcrypt.hash(process.env.SUPER_ADMIN_PASSWORD, 10);
      
      await User.create({
        name: 'Super Administrateur',
        email: process.env.SUPER_ADMIN_EMAIL,
        password: hashedPassword,
        role: 'super_admin',
        isActive: true,
      });
      
      console.log(`[SEED] ✅ Super Admin créé : ${process.env.SUPER_ADMIN_EMAIL}`);
    } else {
      console.log('[SEED] Super Admin existe déjà. Pas de création nécessaire.');
    }
  } catch (error) {
    console.error('[SEED] Erreur lors de la création du super admin :', error.message);
  }
};

module.exports = {
  login,
  createUser,
  getAllUsers,
  getUserById,
  updateUser,
  seedSuperAdmin,
};