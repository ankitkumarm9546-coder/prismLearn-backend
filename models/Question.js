const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  question_id: {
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
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard'],
    default: 'easy',
    index: true
  },
  question_text: {
    type: String,
    required: true
  },
  options: {
    type: [String],
    default: []
  },
  correct_answer: {
    type: String,
    required: true
  },
  max_score: {
    type: Number,
    default: 1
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

questionSchema.index({ topic_id: 1, difficulty: 1 });

questionSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('Question', questionSchema);


