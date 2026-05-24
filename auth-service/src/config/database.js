// auth-service/src/config/database.js
const mongoose = require('mongoose');
/**
 * Établit la connexion à MongoDB.
 * Utilise les options recommandées pour les versions récentes de Mongoose.
 */
const connectDatabase = async () => {
try {
const conn = await mongoose.connect(process.env.MONGO_URI);
console.log(`[MongoDB] Connecté : ${conn.connection.host}`);
} catch (error) {
console.error(`[MongoDB] Erreur de connexion : ${error.message}`);
// Arrêter le processus si la base de données est inaccessible
    process.exit(1);
}
};
// Écouter les événements de connexion pour le monitoring
mongoose.connection.on('disconnected', () => {
console.warn('[MongoDB] Déconnecté. Tentative de reconnexion...');
});
module.exports = connectDatabase;