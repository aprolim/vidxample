const User = require('../models/User');
const Group = require('../models/Group');
const Video = require('../models/Video');
const QRCode = require('../models/QRCode');

// Asignar rol a usuario
exports.assignRole = async (req, res) => {
  try {
    const { userId, role } = req.body;

    if (!['admin', 'creator', 'viewer'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Rol inválido'
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado'
      });
    }

    // No permitir cambiar el rol de un admin (excepto otro admin)
    if (user.role === 'admin' && req.user.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'No puedes modificar el rol de otro admin'
      });
    }

    user.role = role;
    await user.save();

    res.json({
      success: true,
      message: 'Rol actualizado exitosamente',
      data: {
        userId: user._id,
        username: user.username,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Error en assignRole:', error);
    res.status(500).json({
      success: false,
      message: 'Error asignando rol'
    });
  }
};

// Dar créditos a un creador
exports.giveCredits = async (req, res) => {
  try {
    const { userId, amount } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Cantidad de créditos inválida'
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado'
      });
    }

    if (user.role !== 'creator' && user.role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Solo se pueden dar créditos a creadores o admins'
      });
    }

    user.credits += amount;
    await user.save();

    res.json({
      success: true,
      message: `Se añadieron ${amount} créditos a ${user.username}`,
      data: {
        userId: user._id,
        username: user.username,
        credits: user.credits
      }
    });
  } catch (error) {
    console.error('Error en giveCredits:', error);
    res.status(500).json({
      success: false,
      message: 'Error dando créditos'
    });
  }
};

// Obtener estadísticas del sistema
exports.getSystemStats = async (req, res) => {
  try {
    const [
      totalUsers,
      totalCreators,
      totalGroups,
      totalVideos,
      totalQRs,
      totalViews
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'creator' }),
      Group.countDocuments(),
      Video.countDocuments(),
      QRCode.countDocuments(),
      Video.aggregate([{ $group: { _id: null, total: { $sum: '$views' } } }])
    ]);

    res.json({
      success: true,
      data: {
        users: {
          total: totalUsers,
          creators: totalCreators,
          viewers: totalUsers - totalCreators - 1 // menos admin
        },
        content: {
          groups: totalGroups,
          videos: totalVideos,
          qrCodes: totalQRs
        },
        engagement: {
          totalViews: totalViews[0]?.total || 0
        }
      }
    });
  } catch (error) {
    console.error('Error en getSystemStats:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo estadísticas'
    });
  }
};

// Obtener todos los usuarios (admin)
exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.find()
      .select('-password -sessionToken')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: users
    });
  } catch (error) {
    console.error('Error en getAllUsers:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo usuarios'
    });
  }
};

// Obtener todos los grupos (admin)
exports.getAllGroups = async (req, res) => {
  try {
    const groups = await Group.find()
      .populate('creator', 'username email')
      .populate('videos', 'title views')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: groups
    });
  } catch (error) {
    console.error('Error en getAllGroups:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo grupos'
    });
  }
};