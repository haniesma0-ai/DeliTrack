// livraison-service/src/rabbitmq/publisher.js
const amqp = require('amqplib');

// Variables de module — persistées entre les appels
let connection = null;
let channel = null;
const EXCHANGE_NAME = 'delitrack_exchange';
const EXCHANGE_TYPE = 'topic'; // Permet l'utilisation de wildcards dans les routing keys

/**
 * Établit la connexion à RabbitMQ et crée le channel.
 * Appelée au démarrage du service.
 * Implémente une logique de retry en cas d'échec.
 */
const connectRabbitMQ = async (retries = 10, delay = 3000) => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`[RabbitMQ] Tentative de connexion ${attempt}/${retries}...`);
      
      connection = await amqp.connect(process.env.RABBITMQ_URL);
      channel = await connection.createChannel();
      
      // Déclarer l'exchange (idempotent)
      // durable: true → l'exchange survit aux redémarrages de RabbitMQ
      await channel.assertExchange(EXCHANGE_NAME, EXCHANGE_TYPE, { durable: true });
      
      console.log('[RabbitMQ] ✅ Connecté et exchange configuré.');
      
      // Gérer les erreurs de connexion et se reconnecter
      connection.on('error', (err) => {
        console.error('[RabbitMQ] Erreur de connexion :', err.message);
        connection = null;
        channel = null;
        setTimeout(() => connectRabbitMQ(), 5000);
      });
      
      connection.on('close', () => {
        console.warn('[RabbitMQ] Connexion fermée. Reconnexion...');
        connection = null;
        channel = null;
        setTimeout(() => connectRabbitMQ(), 5000);
      });
      
      return; // Connexion réussie, sortir de la boucle
      
    } catch (error) {
      console.error(`[RabbitMQ] Échec tentative ${attempt} : ${error.message}`);
      
      if (attempt < retries) {
        console.log(`[RabbitMQ] Nouvelle tentative dans ${delay / 1000} secondes...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      } else {
        console.error('[RabbitMQ] Toutes les tentatives ont échoué. Le service continuera sans RabbitMQ.');
      }
    }
  }
};

/**
 * Publie un événement sur l'exchange RabbitMQ.
 *
 * @param {string} routingKey - Clé de routage (ex: 'livraison.status_changed')
 * @param {object} payload - Données à transmettre
 *
 * Le message est enveloppé dans une structure standard avec :
 * - event : le nom de l'événement (= routingKey)
 * - timestamp : horodatage ISO
 * - payload : les données métier
 */
const publishEvent = (routingKey, payload) => {
  if (!channel) {
    console.warn(`[RabbitMQ] Channel non disponible. Événement ${routingKey} perdu.`);
    return false;
  }
  
  try {
    const message = JSON.stringify({
      event: routingKey,
      timestamp: new Date().toISOString(),
      source: 'livraison-service',
      payload,
    });
    
    // Buffer.from() convertit la chaîne en Buffer (format requis par amqplib)
    // persistent: true → le message survit aux redémarrages de RabbitMQ
    channel.publish(EXCHANGE_NAME, routingKey, Buffer.from(message), {
      persistent: true,
      contentType: 'application/json',
    });
    
    console.log(`[RabbitMQ] 📤 Événement publié : ${routingKey}`);
    return true;
    
  } catch (error) {
    console.error(`[RabbitMQ] Erreur lors de la publication de ${routingKey} :`, error);
    return false;
  }
};

module.exports = { connectRabbitMQ, publishEvent };