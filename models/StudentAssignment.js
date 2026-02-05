const mongoose = require('mongoose');

const studentAssignmentSchema = new mongoose.Schema({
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
  status: {
    type: String,
    enum: ['ASSIGNED', 'SUBMITTED', 'EVALUATED'],
    default: 'ASSIGNED'
  },
  score: {
    type: Number,
    default: 0
  },
  max_score: {
    type: Number,
    default: 0
  },
  assigned_at: {
    type: Date,
    default: Date.now
  },
  submitted_at: {
    type: Date,
    default: null
  },
  evaluated_at: {
    type: Date,
    default: null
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

studentAssignmentSchema.index({ student_id: 1, assignment_id: 1 }, { unique: true });

studentAssignmentSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('StudentAssignment', studentAssignmentSchema);


