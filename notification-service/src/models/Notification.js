const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    livraisonId: {
      type: String,
      required: true,
      index: true,
    },
    trackingId: {
      type: String,
      default: null,
      index: true,
    },
    recipientId: {
      type: String,
      required: true,
      index: true,
    },
    recipientRole: {
      type: String,
      enum: ['client', 'livreur', 'gestionnaire'],
    },
    eventType: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    channel: {
      type: String,
      enum: ['email', 'sms', 'push', 'log'],
      default: 'log',
    },
    status: {
      type: String,
      enum: ['SENT', 'FAILED', 'PENDING'],
      default: 'PENDING',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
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

module.exports = mongoose.model('Notification', notificationSchema);

