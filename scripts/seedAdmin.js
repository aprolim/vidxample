const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../src/models/User');
require('dotenv').config();

const createAdmin = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/video-platform');
    
    const adminExists = await User.findOne({ role: 'admin' });
    if (adminExists) {
      console.log('✅ Admin ya existe');
      process.exit(0);
    }

    const admin = new User({
      username: process.env.ADMIN_USERNAME || 'admin',
      email: 'admin@video-platform.com',
      password: process.env.ADMIN_PASSWORD || 'admin123',
      role: 'admin',
      credits: 1000,
      isActive: true
    });

    await admin.save();
    console.log('✅ Admin creado exitosamente');
    console.log(`👤 Usuario: ${admin.username}`);
    console.log(`🔑 Contraseña: ${process.env.ADMIN_PASSWORD || 'admin123'}`);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error creando admin:', error);
    process.exit(1);
  }
};

createAdmin();