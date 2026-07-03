const express = require('express');
const router = express.Router();
const groupController = require('../controllers/groupController');
const { authMiddleware, checkRole } = require('../middlewares/auth');

// Todas las rutas de grupos requieren autenticación
router.use(authMiddleware);

router.post('/', checkRole('creator', 'admin'), groupController.createGroup);
router.get('/my-groups', groupController.getMyGroups);
router.get('/accessible', groupController.getAccessibleGroups);
router.get('/:groupId', groupController.getGroupById);
router.put('/:groupId', groupController.updateGroup);
router.delete('/:groupId', groupController.deleteGroup);

module.exports = router;