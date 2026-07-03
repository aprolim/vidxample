const express = require('express');
const router = express.Router();
const videoController = require('../controllers/videoController');
const { authMiddleware, checkRole } = require('../middlewares/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configurar multer para subida de videos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 1024 * 1024 * 1024 // 1GB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Formato de video no soportado'), false);
    }
  }
});

// Rutas protegidas
router.use(authMiddleware);

// Subir video (solo creadores y admins)
router.post('/upload', 
  checkRole('creator', 'admin'),
  upload.single('video'),
  videoController.uploadVideo
);

// Obtener videos de un grupo
router.get('/group/:groupId', videoController.getGroupVideos);

// Streaming HLS (con protección)
router.get('/:videoId/playlist.m3u8', videoController.getHLSPlaylist);
router.get('/:videoId/key', videoController.getEncryptionKey);
router.get('/:videoId/segment/:segment', videoController.getVideoSegment);

// Eliminar video
router.delete('/:videoId', videoController.deleteVideo);

module.exports = router;