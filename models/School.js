const mongoose = require('mongoose');

const schoolSchema = new mongoose.Schema({
  school_id: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  school_name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    index: true,
    match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address']
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  address: {
    type: String,
    default: null
  },
  phone: {
    type: String,
    default: null
  },
  principal_name: {
    type: String,
    default: null
  },
  established_year: {
    type: Number,
    default: null
  },
  is_active: {
    type: Boolean,
    default: true,
    index: true
  },
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: false,
  collection: 'schools'
});

// Indexes for better query performance
schoolSchema.index({ email: 1 });
schoolSchema.index({ school_id: 1 });
schoolSchema.index({ is_active: 1 });

// Update updated_at before saving
schoolSchema.pre('save', function(next) {
  this.updated_at = Date.now();
  next();
});

// Remove password from JSON output
schoolSchema.methods.toJSON = function() {
  const schoolObject = this.toObject();
  delete schoolObject.password;
  return schoolObject;
};

const School = mongoose.model('School', schoolSchema);

module.exports = School;

