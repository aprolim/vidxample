const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  username: { 
    type: String, 
    required: true, 
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 30
  },
  email: { 
    type: String, 
    required: true, 
    unique: true,
    lowercase: true,
    match: /^\S+@\S+\.\S+$/
  },
  password: { 
    type: String, 
    required: true,
    minlength: 6
  },
  role: { 
    type: String, 
    enum: ['admin', 'creator', 'viewer'], 
    default: 'viewer' 
  },
  credits: { 
    type: Number, 
    default: 0,
    min: 0
  },
  accessibleGroups: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Group' 
  }],
  accessHistory: [{
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Group' },
    creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    accessedAt: { type: Date, default: Date.now },
    creditsConsumed: { type: Number, default: 1 }
  }],
  isActive: { 
    type: Boolean, 
    default: true 
  },
  sessionToken: { type: String },
  sessionExpires: { type: Date }
}, {
  timestamps: true
});

// Hash password antes de guardar
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Método para comparar password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Método para verificar si tiene créditos suficientes
userSchema.methods.hasCredits = function(amount = 1) {
  return this.credits >= amount;
};

// Método para consumir créditos
userSchema.methods.consumeCredits = async function(amount = 1) {
  if (!this.hasCredits(amount)) {
    throw new Error('Créditos insuficientes');
  }
  this.credits -= amount;
  await this.save();
  return this.credits;
};

module.exports = mongoose.model('User', userSchema);