const express = require('express');
const router = express.Router();
const qrController = require('../controllers/qrController');
const { authMiddleware, checkRole } = require('../middlewares/auth');

// Ruta pública para información del QR
router.get('/info/:qrCode', qrController.getQRInfo);

// Rutas protegidas
router.use(authMiddleware);

router.post('/generate', checkRole('creator', 'admin'), qrController.generateQR);
router.get('/my-qrs', qrController.getMyQRCodes);
router.put('/:qrId/deactivate', qrController.deactivateQR);

module.exports = router;