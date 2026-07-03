const User = require('../models/User');

// Middleware para verificar tiempo de sesión
const sessionTimer = async (req, res, next) => {
  try {
    if (!req.user) return next();

    // Verificar si la sesión ha expirado
    if (req.user.sessionExpires && new Date() > req.user.sessionExpires) {
      // Limpiar la sesión
      req.user.sessionToken = null;
      req.user.sessionExpires = null;
      await req.user.save();
      
      return res.status(401).json({
        success: false,
        message: '⏰ Tiempo de sesión expirado (20 minutos). Por favor inicie sesión nuevamente.',
        code: 'SESSION_EXPIRED'
      });
    }

    // Si la sesión está activa, renovar el tiempo? 
    // (Opcional: renovar solo si faltan menos de 5 minutos)
    const timeRemaining = new Date(req.user.sessionExpires) - new Date();
    if (timeRemaining < 5 * 60 * 1000 && timeRemaining > 0) {
      // Extender 5 minutos más (hasta 20 total)
      req.user.sessionExpires = new Date(Date.now() + 20 * 60 * 1000);
      await req.user.save();
    }

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { sessionTimer };