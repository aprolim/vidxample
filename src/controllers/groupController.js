const Group = require('../models/Group');
const Video = require('../models/Video');
const QRCode = require('../models/QRCode');
const User = require('../models/User');

// Crear nuevo grupo
exports.createGroup = async (req, res) => {
  try {
    const { name, description, isPublic } = req.body;
    
    // Verificar que el usuario sea creador o admin
    if (!['creator', 'admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Solo los creadores pueden crear grupos'
      });
    }

    const group = new Group({
      name,
      description,
      creator: req.user._id,
      isPublic: isPublic || false
    });

    await group.save();

    res.status(201).json({
      success: true,
      message: 'Grupo creado exitosamente',
      data: group
    });
  } catch (error) {
    console.error('Error en createGroup:', error);
    res.status(500).json({
      success: false,
      message: 'Error creando grupo'
    });
  }
};

// Obtener todos los grupos del usuario (como creador)
exports.getMyGroups = async (req, res) => {
  try {
    const groups = await Group.find({ creator: req.user._id })
      .populate('videos', 'title duration views')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: groups
    });
  } catch (error) {
    console.error('Error en getMyGroups:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo grupos'
    });
  }
};

// Obtener grupos accesibles para el usuario (como viewer)
exports.getAccessibleGroups = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate({
        path: 'accessibleGroups',
        populate: {
          path: 'videos',
          select: 'title duration views thumbnail'
        }
      });

    res.json({
      success: true,
      data: user.accessibleGroups
    });
  } catch (error) {
    console.error('Error en getAccessibleGroups:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo grupos accesibles'
    });
  }
};

// Obtener grupo por ID (con verificación de acceso)
exports.getGroupById = async (req, res) => {
  try {
    const { groupId } = req.params;
    
    const group = await Group.findById(groupId)
      .populate('creator', 'username')
      .populate('videos');

    if (!group) {
      return res.status(404).json({
        success: false,
        message: 'Grupo no encontrado'
      });
    }

    // Verificar acceso
    const hasAccess = req.user.accessibleGroups.includes(groupId) || 
                     req.user._id.toString() === group.creator._id.toString() ||
                     req.user.role === 'admin';

    if (!hasAccess && !group.isPublic) {
      return res.status(403).json({
        success: false,
        message: 'No tienes acceso a este grupo'
      });
    }

    res.json({
      success: true,
      data: group
    });
  } catch (error) {
    console.error('Error en getGroupById:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo grupo'
    });
  }
};

// Actualizar grupo
exports.updateGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { name, description, isPublic } = req.body;

    const group = await Group.findById(groupId);
    
    if (!group) {
      return res.status(404).json({
        success: false,
        message: 'Grupo no encontrado'
      });
    }

    // Verificar propiedad
    if (group.creator.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'No tienes permiso para modificar este grupo'
      });
    }

    if (name) group.name = name;
    if (description !== undefined) group.description = description;
    if (isPublic !== undefined) group.isPublic = isPublic;

    await group.save();

    res.json({
      success: true,
      message: 'Grupo actualizado exitosamente',
      data: group
    });
  } catch (error) {
    console.error('Error en updateGroup:', error);
    res.status(500).json({
      success: false,
      message: 'Error actualizando grupo'
    });
  }
};

// Eliminar grupo (y todos sus videos)
exports.deleteGroup = async (req, res) => {
  try {
    const { groupId } = req.params;

    const group = await Group.findById(groupId);
    
    if (!group) {
      return res.status(404).json({
        success: false,
        message: 'Grupo no encontrado'
      });
    }

    // Verificar propiedad
    if (group.creator.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'No tienes permiso para eliminar este grupo'
      });
    }

    // Eliminar todos los videos del grupo
    await Video.deleteMany({ group: groupId });
    
    // Eliminar QR asociado
    if (group.qrCode) {
      await QRCode.findByIdAndDelete(group.qrCode);
    }

    // Eliminar grupo
    await group.deleteOne();

    res.json({
      success: true,
      message: 'Grupo eliminado exitosamente'
    });
  } catch (error) {
    console.error('Error en deleteGroup:', error);
    res.status(500).json({
      success: false,
      message: 'Error eliminando grupo'
    });
  }
};