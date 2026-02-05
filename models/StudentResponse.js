const mongoose = require('mongoose');

const studentResponseSchema = new mongoose.Schema({
  assignment_id: {
    type: String,
    required: true,
    index: true
  },
  student_id: {
    type: String,
    required: true,
    index: true
  },
  question_id: {
    type: String,
    required: true,
    index: true
  },
  answer: {
    type: String,
    required: true
  },
  is_correct: {
    type: Boolean,
    default: false
  },
  score: {
    type: Number,
    default: 0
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

studentResponseSchema.index({ assignment_id: 1, student_id: 1, question_id: 1 }, { unique: true });

studentResponseSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('StudentResponse', studentResponseSchema);


