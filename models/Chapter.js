const mongoose = require('mongoose');

const chapterSchema = new mongoose.Schema({
  chapter_id: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  subject_id: {
    type: String,
    required: true,
    index: true
  },
  school_id: {
    type: String,
    required: true,
    index: true
  },
  chapter_name: {
    type: String,
    required: true,
    trim: true
  },
  chapter_number: {
    type: Number,
    default: null
  },
  description: {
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

// Index for queries
chapterSchema.index({ subject_id: 1, school_id: 1 });
chapterSchema.index({ subject_id: 1, chapter_number: 1 });

chapterSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('Chapter', chapterSchema);

