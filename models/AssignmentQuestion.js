const mongoose = require('mongoose');

const assignmentQuestionSchema = new mongoose.Schema({
  assignment_id: {
    type: String,
    required: true,
    index: true
  },
  question_id: {
    type: String,
    required: true,
    index: true
  },
  order: {
    type: Number,
    default: 0
  },
  max_score: {
    type: Number,
    default: 1
  },
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard'],
    default: 'easy'
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

assignmentQuestionSchema.index({ assignment_id: 1, order: 1 });

assignmentQuestionSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('AssignmentQuestion', assignmentQuestionSchema);


