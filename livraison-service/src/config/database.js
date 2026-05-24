// livraison-service/src/config/database.js
const mongoose = require('mongoose');
const connectDatabase = async () => {
try {
const conn = await mongoose.connect(process.env.MONGO_URI);
console.log(`[MongoDB] Connecté : ${conn.connection.host}`);
} catch (error) {
console.error(`[MongoDB] Erreur de connexion : ${error.message}`);
process.exit(1);
}
};
module.exports = connectDatabase;