const User = require('../models/User');
const QRCode = require('../models/QRCode');
const Group = require('../models/Group');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

// Generar token JWT
const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '20m' } // 20 minutos
  );
};

// Registrar nuevo usuario (desde QR)
exports.registerFromQR = async (req, res) => {
  try {
    const { username, email, password, qrCode } = req.body;

    // Verificar si el QR es válido
    const qr = await QRCode.findOne({ code: qrCode });
    if (!qr || !qr.isValid()) {
      return res.status(400).json({
        success: false,
        message: 'QR inválido o expirado'
      });
    }

    // Verificar si usuario ya existe
    const existingUser = await User.findOne({ 
      $or: [{ username }, { email }] 
    });
    
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'El usuario o email ya existe. Por favor inicia sesión.'
      });
    }

    // Crear nuevo usuario
    const user = new User({
      username,
      email,
      password,
      role: 'viewer'
    });

    // Obtener el grupo del QR
    const group = await Group.findById(qr.group);
    if (!group) {
      return res.status(404).json({
        success: false,
        message: 'Grupo no encontrado'
      });
    }

    // Agregar el grupo a los accesibles del usuario
    user.accessibleGroups.push(group._id);

    // Verificar créditos del creador
    const creator = await User.findById(qr.creator);
    if (!creator || !creator.hasCredits(1)) {
      return res.status(402).json({
        success: false,
        message: 'El creador no tiene créditos suficientes'
      });
    }

    // Consumir crédito del creador
    await creator.consumeCredits(1);

    // Registrar acceso en historial
    user.accessHistory.push({
      groupId: group._id,
      creatorId: creator._id,
      creditsConsumed: 1
    });

    // Registrar uso del QR
    await qr.registerUse(user._id);

    // Guardar usuario
    await user.save();

    // Crear sesión de 20 minutos
    const token = generateToken(user);
    user.sessionToken = token;
    user.sessionExpires = new Date(Date.now() + 20 * 60 * 1000); // 20 min
    await user.save();

    res.status(201).json({
      success: true,
      message: 'Usuario registrado y sesión iniciada',
      data: {
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          role: user.role
        },
        token,
        sessionExpires: user.sessionExpires,
        groupId: group._id,
        groupName: group.name
      }
    });

  } catch (error) {
    console.error('Error en registerFromQR:', error);
    res.status(500).json({
      success: false,
      message: 'Error registrando usuario'
    });
  }
};

// Login normal (desde QR)
exports.loginFromQR = async (req, res) => {
  try {
    const { username, password, qrCode } = req.body;

    // Verificar QR
    const qr = await QRCode.findOne({ code: qrCode });
    if (!qr || !qr.isValid()) {
      return res.status(400).json({
        success: false,
        message: 'QR inválido o expirado'
      });
    }

    // Buscar usuario
    const user = await User.findOne({ username });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Credenciales inválidas'
      });
    }

    // Verificar password
    const isValidPassword = await user.comparePassword(password);
    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        message: 'Credenciales inválidas'
      });
    }

    // Verificar si ya tiene acceso a este grupo
    const group = await Group.findById(qr.group);
    if (!group) {
      return res.status(404).json({
        success: false,
        message: 'Grupo no encontrado'
      });
    }

    // Si no tiene el grupo en accesibles, agregarlo
    if (!user.accessibleGroups.includes(group._id)) {
      user.accessibleGroups.push(group._id);
    }

    // Verificar créditos del creador
    const creator = await User.findById(qr.creator);
    if (!creator || !creator.hasCredits(1)) {
      return res.status(402).json({
        success: false,
        message: 'El creador no tiene créditos suficientes'
      });
    }

    // Consumir crédito del creador
    await creator.consumeCredits(1);

    // Registrar acceso
    user.accessHistory.push({
      groupId: group._id,
      creatorId: creator._id,
      creditsConsumed: 1
    });

    // Registrar uso del QR
    await qr.registerUse(user._id);

    // Crear nueva sesión (20 minutos)
    const token = generateToken(user);
    user.sessionToken = token;
    user.sessionExpires = new Date(Date.now() + 20 * 60 * 1000);
    user.lastLogin = new Date();
    await user.save();

    res.json({
      success: true,
      message: 'Sesión iniciada correctamente',
      data: {
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          role: user.role,
          accessibleGroups: user.accessibleGroups
        },
        token,
        sessionExpires: user.sessionExpires,
        groupId: group._id,
        groupName: group.name
      }
    });

  } catch (error) {
    console.error('Error en loginFromQR:', error);
    res.status(500).json({
      success: false,
      message: 'Error iniciando sesión'
    });
  }
};

// Logout
exports.logout = async (req, res) => {
  try {
    if (req.user) {
      req.user.sessionToken = null;
      req.user.sessionExpires = null;
      await req.user.save();
    }
    
    res.json({
      success: true,
      message: 'Sesión cerrada correctamente'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error cerrando sesión'
    });
  }
};

// Verificar sesión actual
exports.checkSession = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'No hay sesión activa'
      });
    }

    const timeRemaining = req.user.sessionExpires 
      ? Math.max(0, Math.floor((new Date(req.user.sessionExpires) - new Date()) / 1000))
      : 0;

    res.json({
      success: true,
      data: {
        user: {
          id: req.user._id,
          username: req.user.username,
          role: req.user.role
        },
        sessionExpires: req.user.sessionExpires,
        timeRemaining, // segundos
        accessibleGroups: req.user.accessibleGroups
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error verificando sesión'
    });
  }
};
// Añadir este método para login normal (sin QR)

// Login normal (para admin y usuarios sin QR)
exports.loginNormal = async (req, res) => {
  try {
    const { username, password } = req.body;

    // Buscar usuario
    const user = await User.findOne({ username });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Credenciales inválidas'
      });
    }

    // Verificar password
    const isValidPassword = await user.comparePassword(password);
    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        message: 'Credenciales inválidas'
      });
    }

    // Verificar que el usuario esté activo
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Usuario inactivo'
      });
    }

    // Generar token
    const token = generateToken(user);
    user.sessionToken = token;
    user.sessionExpires = new Date(Date.now() + 20 * 60 * 1000);
    user.lastLogin = new Date();
    await user.save();

    res.json({
      success: true,
      message: 'Sesión iniciada correctamente',
      data: {
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          role: user.role,
          credits: user.credits,
          accessibleGroups: user.accessibleGroups
        },
        token,
        sessionExpires: user.sessionExpires
      }
    });

  } catch (error) {
    console.error('Error en loginNormal:', error);
    res.status(500).json({
      success: false,
      message: 'Error iniciando sesión'
    });
  }
};