const mongoose = require('mongoose');

const assignmentSchema = new mongoose.Schema({
  assignment_id: {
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
  class_id: {
    type: String,
    required: true,
    index: true
  },
  subject_id: {
    type: String,
    required: true,
    index: true
  },
  chapter_id: {
    type: String,
    required: true,
    index: true
  },
  topic_id: {
    type: String,
    required: true,
    index: true
  },
  type: {
    type: String,
    enum: ['baseline', 'adaptive'],
    required: true
  },
  title: {
    type: String,
    required: true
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

assignmentSchema.index({ class_id: 1, subject_id: 1, chapter_id: 1, topic_id: 1 });

assignmentSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('Assignment', assignmentSchema);


