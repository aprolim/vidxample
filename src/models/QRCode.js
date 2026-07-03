const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const qrCodeSchema = new mongoose.Schema({
  code: { 
    type: String, 
    required: true, 
    unique: true,
    default: () => uuidv4()
  },
  group: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Group',
    required: true
  },
  creator: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: true
  },
  creditsCost: { 
    type: Number, 
    default: 1,
    min: 1
  },
  maxUses: { 
    type: Number, 
    default: 50,
    min: 1
  },
  usedCount: { 
    type: Number, 
    default: 0 
  },
  expiresAt: { 
    type: Date, 
    required: true,
    default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 días
  },
  isActive: { 
    type: Boolean, 
    default: true 
  },
  // 🆕 Para control de acceso por usuario
  usedBy: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    accessedAt: { type: Date, default: Date.now }
  }]
}, {
  timestamps: true
});

// Método para verificar si aún es válido
qrCodeSchema.methods.isValid = function() {
  return this.isActive && 
         this.usedCount < this.maxUses && 
         new Date() < this.expiresAt;
};

// Método para registrar uso
qrCodeSchema.methods.registerUse = async function(userId) {
  if (!this.isValid()) {
    throw new Error('QR inválido o expirado');
  }
  
  this.usedCount += 1;
  this.usedBy.push({ userId, accessedAt: new Date() });
  await this.save();
  
  return this;
};

module.exports = mongoose.model('QRCode', qrCodeSchema);