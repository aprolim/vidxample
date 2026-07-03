const QRCode = require('../models/QRCode');
const Group = require('../models/Group');
const User = require('../models/User');
const { v4: uuidv4 } = require('uuid');
const qrcode = require('qrcode');

// Generar QR para un grupo
exports.generateQR = async (req, res) => {
  try {
    const { groupId, maxUses, creditsCost } = req.body;
    const creatorId = req.user._id;

    // Verificar grupo
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({
        success: false,
        message: 'Grupo no encontrado'
      });
    }

    // Verificar propiedad
    if (group.creator.toString() !== creatorId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'No tienes permiso para generar QR para este grupo'
      });
    }

    // Verificar que el creador tenga créditos
    const creator = await User.findById(creatorId);
    const cost = creditsCost || 1;
    
    if (!creator.hasCredits(cost)) {
      return res.status(402).json({
        success: false,
        message: `Créditos insuficientes. Necesitas ${cost} crédito(s)`
      });
    }

    // Consumir créditos del creador
    await creator.consumeCredits(cost);

    // Crear QR
    const qrCode = new QRCode({
      group: groupId,
      creator: creatorId,
      creditsCost: cost,
      maxUses: maxUses || 50,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 días
    });

    await qrCode.save();

    // Asociar QR al grupo
    group.qrCode = qrCode._id;
    await group.save();

    // Generar imagen QR
    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
    const qrData = `${baseUrl}/access/${qrCode.code}`;
    
    const qrImage = await qrcode.toDataURL(qrData, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 300
    });

    res.status(201).json({
      success: true,
      message: 'QR generado exitosamente',
      data: {
        qrCode: {
          id: qrCode._id,
          code: qrCode.code,
          groupId: groupId,
          groupName: group.name,
          maxUses: qrCode.maxUses,
          usedCount: qrCode.usedCount,
          expiresAt: qrCode.expiresAt,
          creditsCost: qrCode.creditsCost
        },
        qrImage,
        qrUrl: qrData
      }
    });
  } catch (error) {
    console.error('Error en generateQR:', error);
    res.status(500).json({
      success: false,
      message: 'Error generando QR'
    });
  }
};

// Obtener información de QR (para escaneo)
exports.getQRInfo = async (req, res) => {
  try {
    const { qrCode } = req.params;

    const qr = await QRCode.findOne({ code: qrCode })
      .populate('group', 'name description')
      .populate('creator', 'username');

    if (!qr) {
      return res.status(404).json({
        success: false,
        message: 'QR no encontrado'
      });
    }

    if (!qr.isValid()) {
      return res.status(400).json({
        success: false,
        message: 'QR inválido o expirado',
        data: {
          isValid: false,
          reason: qr.usedCount >= qr.maxUses ? 'Límite de usos alcanzado' : 'QR expirado'
        }
      });
    }

    res.json({
      success: true,
      data: {
        qr: {
          code: qr.code,
          groupId: qr.group._id,
          groupName: qr.group.name,
          groupDescription: qr.group.description,
          creator: qr.creator.username,
          remainingUses: qr.maxUses - qr.usedCount,
          expiresAt: qr.expiresAt
        },
        requiresLogin: true
      }
    });
  } catch (error) {
    console.error('Error en getQRInfo:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo información del QR'
    });
  }
};

// Obtener todos los QR de un creador
exports.getMyQRCodes = async (req, res) => {
  try {
    const qrCodes = await QRCode.find({ creator: req.user._id })
      .populate('group', 'name description')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: qrCodes
    });
  } catch (error) {
    console.error('Error en getMyQRCodes:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo QR codes'
    });
  }
};

// Desactivar QR
exports.deactivateQR = async (req, res) => {
  try {
    const { qrId } = req.params;

    const qr = await QRCode.findById(qrId);
    if (!qr) {
      return res.status(404).json({
        success: false,
        message: 'QR no encontrado'
      });
    }

    // Verificar propiedad
    if (qr.creator.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'No tienes permiso para desactivar este QR'
      });
    }

    qr.isActive = false;
    await qr.save();

    res.json({
      success: true,
      message: 'QR desactivado exitosamente'
    });
  } catch (error) {
    console.error('Error en deactivateQR:', error);
    res.status(500).json({
      success: false,
      message: 'Error desactivando QR'
    });
  }
};