const mongoose = require('mongoose');

const classSectionSchema = new mongoose.Schema({
  class_section_id: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  school_id: {
    type: String,
    required: true,
    index: true
  },
  class_name: {
    type: String,
    required: true
  },
  section_name: {
    type: String,
    required: true
  },
  full_name: {
    type: String,
    required: true
  },
  academic_year: {
    type: String,
    required: true
  },
  capacity: {
    type: Number,
    default: 40
  },
  current_strength: {
    type: Number,
    default: 0
  },
  class_teacher: {
    type: String,
    default: null
  },
  class_teacher_id: {
    type: String,
    default: null,
    index: true
  },
  created_by: {
    type: String,
    required: true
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
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// Compound index for school_id and full_name
classSectionSchema.index({ school_id: 1, full_name: 1 }, { unique: true });

classSectionSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('ClassSection', classSectionSchema);

