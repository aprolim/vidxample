const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authMiddleware } = require('../middlewares/auth');

// Rutas públicas
router.post('/register', authController.registerFromQR);
router.post('/login', authController.loginFromQR);
router.post('/login-normal', authController.loginNormal);

// Rutas protegidas
router.post('/logout', authMiddleware, authController.logout);
router.get('/session', authMiddleware, authController.checkSession);

module.exports = router;