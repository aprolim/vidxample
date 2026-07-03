const mongoose = require('mongoose');

const groupSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: true,
    trim: true
  },
  description: { 
    type: String,
    trim: true
  },
  creator: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: true
  },
  videos: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Video' 
  }],
  qrCode: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'QRCode' 
  },
  isPublic: { 
    type: Boolean, 
    default: false 
  },
  allowedViewers: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User' 
  }],
  totalViews: { 
    type: Number, 
    default: 0 
  }
}, {
  timestamps: true
});

// Índices para búsquedas rápidas
groupSchema.index({ creator: 1 });
groupSchema.index({ name: 'text' });

module.exports = mongoose.model('Group', groupSchema);