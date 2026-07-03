const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authMiddleware = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (!token) {
      return res.status(401).json({ 
        success: false, 
        message: 'No autorizado - Token requerido' 
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    
    if (!user || !user.isActive) {
      return res.status(401).json({ 
        success: false, 
        message: 'Usuario no encontrado o inactivo' 
      });
    }

    // Verificar que la sesión no haya expirado
    if (user.sessionExpires && new Date() > user.sessionExpires) {
      return res.status(401).json({ 
        success: false, 
        message: 'Sesión expirada - Por favor inicie sesión nuevamente' 
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ 
      success: false, 
      message: 'Token inválido o expirado' 
    });
  }
};

// Middleware para verificar roles
const checkRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ 
        success: false, 
        message: 'No autorizado' 
      });
    }
    
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, 
        message: `Acceso denegado - Rol requerido: ${roles.join(', ')}` 
      });
    }
    
    next();
  };
};

// Middleware para verificar créditos
const checkCredits = (amount = 1) => {
  return async (req, res, next) => {
    try {
      if (!req.user.hasCredits(amount)) {
        return res.status(402).json({ 
          success: false, 
          message: `Créditos insuficientes. Necesitas ${amount} crédito(s)` 
        });
      }
      next();
    } catch (error) {
      return res.status(500).json({ 
        success: false, 
        message: 'Error verificando créditos' 
      });
    }
  };
};

module.exports = { authMiddleware, checkRole, checkCredits };