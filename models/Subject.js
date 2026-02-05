const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema({
  subject_id: {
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
  class_section_id: {
    type: String,
    required: true,
    index: true
  },
  subject_name: {
    type: String,
    required: true,
    trim: true
  },
  subject_code: {
    type: String,
    default: null
  },
  teacher_id: {
    type: String,
    default: null,
    index: true
  },
  teacher_name: {
    type: String,
    default: null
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

// Compound index to ensure unique subject per class-section
subjectSchema.index({ class_section_id: 1, subject_name: 1 }, { unique: true });

// Index for teacher queries
subjectSchema.index({ teacher_id: 1, school_id: 1 });

subjectSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('Subject', subjectSchema);

