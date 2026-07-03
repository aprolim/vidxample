const Video = require('../models/Video');
const Group = require('../models/Group');
const User = require('../models/User');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { processVideoToHLS } = require('../services/videoProcessor');

// Subir video
exports.uploadVideo = async (req, res) => {
  try {
    const { groupId, title, description } = req.body;
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No se ha subido ningún archivo'
      });
    }

    // Verificar grupo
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
        message: 'No tienes permiso para subir videos a este grupo'
      });
    }

    // Generar clave de cifrado AES-128 (16 bytes para AES-128)
    const encryptionKey = crypto.randomBytes(16).toString('hex');
    
    // Crear video en DB
    const video = new Video({
      title: title || req.file.originalname,
      description: description || '',
      filename: req.file.filename,
      originalName: req.file.originalname,
      group: groupId,
      uploadedBy: req.user._id,
      size: req.file.size,
      mimeType: req.file.mimetype,
      encryptionKey: encryptionKey,
      isProcessed: false
    });

    await video.save();

    // Procesar video a HLS en segundo plano (asíncrono)
    // Podrías usar un job queue (Bull, RabbitMQ) para esto
    processVideoToHLS(req.file.path, video._id, encryptionKey)
      .then(() => {
        console.log(`✅ Video ${video._id} procesado exitosamente`);
      })
      .catch((error) => {
        console.error(`❌ Error procesando video ${video._id}:`, error);
      });

    // Agregar video al grupo
    group.videos.push(video._id);
    await group.save();

    res.status(201).json({
      success: true,
      message: 'Video subido exitosamente, procesando en segundo plano',
      data: {
        video: video,
        processingStatus: 'pending'
      }
    });
  } catch (error) {
    console.error('Error en uploadVideo:', error);
    res.status(500).json({
      success: false,
      message: 'Error subiendo video'
    });
  }
};

// Obtener videos de un grupo (con URLs firmadas)
exports.getGroupVideos = async (req, res) => {
  try {
    const { groupId } = req.params;

    // Verificar acceso al grupo
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({
        success: false,
        message: 'Grupo no encontrado'
      });
    }

    const hasAccess = req.user.accessibleGroups.includes(groupId) || 
                     req.user._id.toString() === group.creator.toString() ||
                     req.user.role === 'admin';

    if (!hasAccess && !group.isPublic) {
      return res.status(403).json({
        success: false,
        message: 'No tienes acceso a este grupo'
      });
    }

    // Obtener videos
    const videos = await Video.find({ 
      group: groupId,
      isProcessed: true 
    }).sort({ createdAt: -1 });

    // Generar URLs firmadas para cada video
    const videosWithSignedUrls = videos.map(video => {
      const token = crypto
        .createHmac('sha256', process.env.JWT_SECRET)
        .update(`${video._id}-${req.user._id}-${Date.now()}`)
        .digest('hex');

      return {
        ...video.toObject(),
        // URL del manifiesto HLS con token
        hlsUrl: `/api/videos/${video._id}/playlist.m3u8?token=${token}&userId=${req.user._id}`,
        // URL del thumbnail
        thumbnailUrl: video.thumbnail ? `/uploads/thumbnails/${video.thumbnail}` : null
      };
    });

    res.json({
      success: true,
      data: videosWithSignedUrls
    });
  } catch (error) {
    console.error('Error en getGroupVideos:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo videos'
    });
  }
};

// Obtener manifiesto HLS (playlist.m3u8)
exports.getHLSPlaylist = async (req, res) => {
  try {
    const { videoId } = req.params;
    const { token, userId } = req.query;

    // Verificar token
    const expectedToken = crypto
      .createHmac('sha256', process.env.JWT_SECRET)
      .update(`${videoId}-${userId}-${Date.now()}`)
      .digest('hex');

    // El token debe ser válido (simplificado, en producción guardar en DB)
    // Aquí solo verificamos que exista
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Token requerido'
      });
    }

    // Verificar usuario
    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Usuario inválido'
      });
    }

    // Verificar sesión
    if (user.sessionExpires && new Date() > user.sessionExpires) {
      return res.status(401).json({
        success: false,
        message: 'Sesión expirada'
      });
    }

    // Obtener video
    const video = await Video.findById(videoId).select('+encryptionKey');
    if (!video) {
      return res.status(404).json({
        success: false,
        message: 'Video no encontrado'
      });
    }

    // Verificar acceso al grupo
    const group = await Group.findById(video.group);
    const hasAccess = user.accessibleGroups.includes(video.group) || 
                     user.role === 'admin';

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: 'No tienes acceso a este video'
      });
    }

    // Leer el archivo playlist.m3u8
    const playlistPath = video.hlsPath;
    if (!playlistPath || !fs.existsSync(playlistPath)) {
      return res.status(404).json({
        success: false,
        message: 'Playlist no encontrada'
      });
    }

    // Leer y modificar la playlist para incluir la clave
    let playlistContent = fs.readFileSync(playlistPath, 'utf8');
    
    // Reemplazar la URL de la clave con una URL firmada
    const keyUrl = `/api/videos/${videoId}/key?token=${token}&userId=${userId}`;
    playlistContent = playlistContent.replace(
      /URI="[^"]*"/,
      `URI="${keyUrl}"`
    );

    // Reemplazar segmentos con URLs firmadas
    playlistContent = playlistContent.replace(
      /(segment_\d+\.ts)/g,
      (match) => `/api/videos/${videoId}/segment/${match}?token=${token}&userId=${userId}`
    );

    // Incrementar vistas
    video.views += 1;
    await video.save();

    res.set('Content-Type', 'application/vnd.apple.mpegurl');
    res.send(playlistContent);
  } catch (error) {
    console.error('Error en getHLSPlaylist:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo playlist'
    });
  }
};

// Obtener clave de cifrado
exports.getEncryptionKey = async (req, res) => {
  try {
    const { videoId } = req.params;
    const { token, userId } = req.query;

    // Verificar token y usuario (similar al método anterior)
    if (!token || !userId) {
      return res.status(401).json({
        success: false,
        message: 'Token y userId requeridos'
      });
    }

    const user = await User.findById(userId);
    if (!user || !user.isActive || (user.sessionExpires && new Date() > user.sessionExpires)) {
      return res.status(401).json({
        success: false,
        message: 'Sesión inválida o expirada'
      });
    }

    const video = await Video.findById(videoId).select('+encryptionKey');
    if (!video) {
      return res.status(404).json({
        success: false,
        message: 'Video no encontrado'
      });
    }

    // Verificar acceso
    const group = await Group.findById(video.group);
    const hasAccess = user.accessibleGroups.includes(video.group) || 
                     user.role === 'admin';

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: 'No tienes acceso a este video'
      });
    }

    // Devolver la clave en formato HEX (16 bytes para AES-128)
    const keyBuffer = Buffer.from(video.encryptionKey, 'hex');
    res.set('Content-Type', 'application/octet-stream');
    res.send(keyBuffer);
  } catch (error) {
    console.error('Error en getEncryptionKey:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo clave'
    });
  }
};

// Obtener segmento de video
exports.getVideoSegment = async (req, res) => {
  try {
    const { videoId, segment } = req.params;
    const { token, userId } = req.query;

    // Verificaciones similares
    if (!token || !userId) {
      return res.status(401).json({
        success: false,
        message: 'Token y userId requeridos'
      });
    }

    const user = await User.findById(userId);
    if (!user || !user.isActive || (user.sessionExpires && new Date() > user.sessionExpires)) {
      return res.status(401).json({
        success: false,
        message: 'Sesión inválida o expirada'
      });
    }

    const video = await Video.findById(videoId);
    if (!video) {
      return res.status(404).json({
        success: false,
        message: 'Video no encontrado'
      });
    }

    // Ruta del segmento
    const segmentPath = path.join(video.segmentsPath, segment);
    if (!fs.existsSync(segmentPath)) {
      return res.status(404).json({
        success: false,
        message: 'Segmento no encontrado'
      });
    }

    res.sendFile(segmentPath);
  } catch (error) {
    console.error('Error en getVideoSegment:', error);
    res.status(500).json({
      success: false,
      message: 'Error obteniendo segmento'
    });
  }
};

// Eliminar video
exports.deleteVideo = async (req, res) => {
  try {
    const { videoId } = req.params;

    const video = await Video.findById(videoId);
    if (!video) {
      return res.status(404).json({
        success: false,
        message: 'Video no encontrado'
      });
    }

    // Verificar propiedad
    const group = await Group.findById(video.group);
    if (group.creator.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'No tienes permiso para eliminar este video'
      });
    }

    // Eliminar archivos físicos
    try {
      // Eliminar archivo original
      if (video.filename && fs.existsSync(path.join(process.env.UPLOAD_PATH, video.filename))) {
        fs.unlinkSync(path.join(process.env.UPLOAD_PATH, video.filename));
      }
      
      // Eliminar archivos HLS
      if (video.hlsPath && fs.existsSync(video.hlsPath)) {
        fs.unlinkSync(video.hlsPath);
      }
      
      // Eliminar carpeta de segmentos
      if (video.segmentsPath && fs.existsSync(video.segmentsPath)) {
        fs.rmSync(video.segmentsPath, { recursive: true, force: true });
      }
    } catch (err) {
      console.error('Error eliminando archivos:', err);
    }

    // Eliminar de la base de datos
    await video.deleteOne();

    // Eliminar del grupo
    await Group.findByIdAndUpdate(video.group, {
      $pull: { videos: videoId }
    });

    res.json({
      success: true,
      message: 'Video eliminado exitosamente'
    });
  } catch (error) {
    console.error('Error en deleteVideo:', error);
    res.status(500).json({
      success: false,
      message: 'Error eliminando video'
    });
  }
};