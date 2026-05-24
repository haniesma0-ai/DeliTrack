const amqp = require('amqplib');
const Notification = require('../models/Notification');

const EXCHANGE_NAME = 'delitrack_exchange';
const QUEUE_NAME = 'notifications_queue';

const buildMessages = (event) => {
  const { payload } = event;
  const notifications = [];

  switch (event.event) {
    case 'livraison.created':
      notifications.push({
        recipientId: payload.clientId,
        recipientRole: 'client',
        message:
          `Votre demande de livraison ${payload.trackingId} a ete creee avec succes. ` +
          `Elle est en attente d'assignation.`,
      });
      break;

    case 'livraison.assigned':
      notifications.push({
        recipientId: payload.clientId,
        recipientRole: 'client',
        message:
          `Votre livraison ${payload.trackingId} a ete assignee a un livreur. ` +
          `Il va bientot prendre en charge votre colis.`,
      });
      notifications.push({
        recipientId: payload.livreurId,
        recipientRole: 'livreur',
        message: `Nouvelle mission assignee : livraison ${payload.trackingId}.`,
      });
      break;

    case 'livraison.status_changed':
      const statusMessages = {
        PRISE_EN_CHARGE:
          `Votre colis ${payload.trackingId} a ete pris en charge par le livreur.`,
        EN_ROUTE:
          `Votre colis ${payload.trackingId} est en route vers vous !`,
        ECHOUEE:
          `La livraison ${payload.trackingId} a echoue. Contactez notre support.`,
      };
      notifications.push({
        recipientId: payload.clientId,
        recipientRole: 'client',
        message:
          statusMessages[payload.newStatus] ||
          `Statut mis a jour : ${payload.newStatus} pour ${payload.trackingId}.`,
      });
      break;

    case 'livraison.delivered':
      notifications.push({
        recipientId: payload.clientId,
        recipientRole: 'client',
        message:
          `Votre livraison ${payload.trackingId} a ete livree avec succes ! Merci d'utiliser DeliTrack.`,
      });
      break;

    default:
      console.warn(`[Consumer] Evenement non gere : ${event.event}`);
  }

  return notifications;
};

const sendNotification = async (notifData, eventType, metadata) => {
  const notification = new Notification({
    livraisonId: metadata.livraisonId || 'unknown',
    trackingId: metadata.trackingId || null,
    recipientId: notifData.recipientId,
    recipientRole: notifData.recipientRole,
    eventType,
    message: notifData.message,
    channel: 'log',
    status: 'PENDING',
    metadata,
  });

  try {
    console.log(
      `\n[NOTIFICATION] Envoi a ${notifData.recipientRole} (${notifData.recipientId})`
    );
    console.log(`[NOTIFICATION] Message : ${notifData.message}`);

    notification.status = 'SENT';
    await notification.save();

    console.log(
      `[NOTIFICATION] Notification sauvegardee en base (ID: ${notification._id})\n`
    );
  } catch (error) {
    notification.status = 'FAILED';
    await notification.save();
    console.error(`[NOTIFICATION] Echec :`, error.message);
  }
};

const startConsumer = async (retries = 10, delay = 3000) => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(
        `[RabbitMQ Consumer] Tentative de connexion ${attempt}/${retries}...`
      );

      const connection = await amqp.connect(process.env.RABBITMQ_URL);
      const channel = await connection.createChannel();

      await channel.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });
      await channel.assertQueue(QUEUE_NAME, { durable: true });
      await channel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, 'livraison.*');

      channel.prefetch(1);

      console.log(
        '[RabbitMQ Consumer] En ecoute sur la queue :',
        QUEUE_NAME
      );

      channel.consume(QUEUE_NAME, async (msg) => {
        if (!msg) return;

        try {
          const event = JSON.parse(msg.content.toString());
          console.log(
            `\n[RabbitMQ Consumer] Evenement recu : ${event.event}`
          );

          const notifications = buildMessages(event);

          for (const notif of notifications) {
            await sendNotification(notif, event.event, event.payload);
          }

          channel.ack(msg);
        } catch (error) {
          console.error(
            '[RabbitMQ Consumer] Erreur lors du traitement :',
            error.message
          );
          channel.nack(msg, false, false);
        }
      });

      connection.on('close', () => {
        console.warn(
          '[RabbitMQ Consumer] Connexion fermee. Reconnexion...'
        );
        setTimeout(() => startConsumer(), 5000);
      });

      return;
    } catch (error) {
      console.error(
        `[RabbitMQ Consumer] Echec tentative ${attempt} : ${error.message}`
      );
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  console.error(
    '[RabbitMQ Consumer] Toutes les tentatives ont echoue.'
  );
};

module.exports = { startConsumer };