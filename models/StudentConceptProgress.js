const mongoose = require('mongoose');

const studentConceptProgressSchema = new mongoose.Schema({
  student_id: {
    type: String,
    required: true,
    index: true
  },
  topic_id: {
    type: String,
    required: true,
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
  accuracy: {
    type: Number,
    default: 0 // 0 to 1
  },
  attempts: {
    type: Number,
    default: 0
  },
  last_score: {
    type: Number,
    default: 0
  },
  last_evaluated_at: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

studentConceptProgressSchema.index({ student_id: 1, topic_id: 1 }, { unique: true });

studentConceptProgressSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('StudentConceptProgress', studentConceptProgressSchema);


