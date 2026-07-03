const mongoose = require('mongoose');

const videoSchema = new mongoose.Schema({
  title: { 
    type: String, 
    required: true,
    trim: true
  },
  description: { 
    type: String,
    trim: true
  },
  filename: { 
    type: String, 
    required: true 
  },
  originalName: { 
    type: String, 
    required: true 
  },
  group: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Group',
    required: true
  },
  uploadedBy: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: true
  },
  duration: { 
    type: Number, 
    default: 0 
  },
  size: { 
    type: Number, 
    default: 0 
  },
  mimeType: { 
    type: String,
    default: 'video/mp4'
  },
  // 🆕 SEGURIDAD: Cifrado y HLS
  encryptionKey: { 
    type: String, 
    select: false // No se devuelve en queries normales
  },
  hlsPath: { 
    type: String // Ruta al archivo .m3u8
  },
  segmentsPath: { 
    type: String // Ruta a la carpeta de segmentos
  },
  thumbnail: { 
    type: String // URL del thumbnail
  },
  views: { 
    type: Number, 
    default: 0 
  },
  isProcessed: { 
    type: Boolean, 
    default: false 
  },
  // 🆕 Para control de acceso temporal
  accessToken: { 
    type: String,
    select: false
  },
  tokenExpires: { 
    type: Date,
    select: false
  }
}, {
  timestamps: true
});

// Índices
videoSchema.index({ group: 1 });
videoSchema.index({ uploadedBy: 1 });

module.exports = mongoose.model('Video', videoSchema);