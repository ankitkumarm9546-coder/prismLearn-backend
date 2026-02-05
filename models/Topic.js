const mongoose = require('mongoose');

const topicSchema = new mongoose.Schema({
  topic_id: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  chapter_id: {
    type: String,
    required: true,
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
  topic_name: {
    type: String,
    required: true,
    trim: true
  },
  topic_number: {
    type: Number,
    default: null
  },
  description: {
    type: String,
    default: null
  },
  content: {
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
topicSchema.index({ chapter_id: 1, school_id: 1 });
topicSchema.index({ subject_id: 1, school_id: 1 });
topicSchema.index({ chapter_id: 1, topic_number: 1 });

topicSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('Topic', topicSchema);

