const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authMiddleware, checkRole } = require('../middlewares/auth');

// Todas las rutas de admin requieren autenticación y rol admin
router.use(authMiddleware, checkRole('admin'));

router.post('/assign-role', adminController.assignRole);
router.post('/give-credits', adminController.giveCredits);
router.get('/stats', adminController.getSystemStats);
router.get('/users', adminController.getAllUsers);
router.get('/groups', adminController.getAllGroups);

module.exports = router;