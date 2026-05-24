// auth-service/src/middleware/auth.middleware.js
const jwt = require('jsonwebtoken');

/**
 * Middleware d'authentification.
 *
 * Vérifie que la requête contient un token JWT valide dans l'en-tête
 * Authorization au format "Bearer <token>".
 *
 * Si le token est valide, il attache le payload décodé à req.user
 * et passe au middleware suivant.
 *
 * Codes de réponse :
 * 401 — Token absent, malformé ou expiré (non authentifié)
 * 403 — Token valide mais rôle insuffisant (accès interdit)
 */
const authenticate = (req, res, next) => {
  const authHeader = req.headers['authorization'];

  if (!authHeader) {
    return res.status(401).json({
      success: false,
      message: "En-tête Authorization manquant. Format attendu : 'Bearer <token>'",
    });
  }

  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: "Format de token invalide. Utilisez le préfixe 'Bearer '",
    });
  }

  const token = authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Token manquant après le préfixe Bearer.',
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // Contient : { userId, role, name, iat, exp }
    next();
  } catch (error) {
    // Distinguer les types d'erreurs JWT pour faciliter le débogage
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expiré. Veuillez vous reconnecter.',
      });
    }

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Token invalide ou altéré.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Erreur interne lors de la vérification du token.',
    });
  }
};

/**
 * Middleware d'autorisation basé sur les rôles.
 *
 * Doit impérativement être utilisé APRÈS le middleware authenticate().
 * Vérifie que le rôle de l'utilisateur connecté (req.user.role)
 * est présent dans la liste des rôles autorisés.
 *
 * @param {...string} roles - Un ou plusieurs rôles autorisés
 *
 * Exemples d'utilisation :
 * router.post('/users', authenticate, authorize('super_admin'), createUser);
 * router.get('/livraisons', authenticate, authorize('gestionnaire', 'super_admin'), getLivraisons);
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Utilisateur non authentifié.',
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Accès refusé. Votre rôle '${req.user.role}' n'est pas autorisé pour cette action. Rôles requis : [${roles.join(', ')}]`,
      });
    }

    next();
  };
};

module.exports = { authenticate, authorize };