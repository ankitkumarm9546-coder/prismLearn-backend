const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');

const User = require('../models/User');
const Question = require('../models/Question');
const Assignment = require('../models/Assignment');
const AssignmentQuestion = require('../models/AssignmentQuestion');
const StudentAssignment = require('../models/StudentAssignment');
const StudentResponse = require('../models/StudentResponse');
const StudentConceptProgress = require('../models/StudentConceptProgress');
const Subject = require('../models/Subject');
const Chapter = require('../models/Chapter');
const Topic = require('../models/Topic');

// Generic auth middleware - we accept any authenticated user, role used per route
const verifyAuth = async (req, res, next) => {
  try {
    const token = req.headers['x-auth-token'] || (req.headers['authorization'] && req.headers['authorization'].split(' ')[1]);

    if (!token) {
      return res.status(401).json({ message: 'Access token required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');

    // Ensure we always have school_id on auth, even if it wasn't embedded in the token
    let schoolId = decoded.school_id;
    if (!schoolId && decoded.user_id) {
      const user = await User.findOne({ user_id: decoded.user_id });
      if (user) {
        schoolId = user.school_id;
      }
    }

    req.auth = { ...decoded, school_id: schoolId };
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(403).json({ message: 'Invalid token' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(403).json({ message: 'Token expired' });
    }
    console.error('[Engine Auth] Error:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};

// Utility to generate IDs
const generateId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

// Determine difficulty based on concept progress
const getDifficultyForStudent = (conceptProgress) => {
  if (!conceptProgress || conceptProgress.attempts === 0) {
    return 'easy'; // baseline
  }
  const acc = conceptProgress.accuracy || 0;
  if (acc < 0.6) return 'easy';
  if (acc < 0.8) return 'medium';
  return 'hard';
};

// 1️⃣ POST /engine/assignment/generate
router.post('/assignment/generate', verifyAuth, async (req, res) => {
  try {
    const { classId, subjectId, chapterId, topicId } = req.body;
    const decoded = req.auth;

    if (!classId || !subjectId || !chapterId || !topicId) {
      return res.status(400).json({ message: 'classId, subjectId, chapterId and topicId are required' });
    }

    // Only teachers or management can generate assignments
    if (!['teacher', 'management', 'director'].includes(decoded.role)) {
      return res.status(403).json({ message: 'Only teachers/management can generate assignments' });
    }

    // Determine schoolId: prefer token, fallback to subject
    let schoolId = decoded.school_id || null;
    if (!schoolId) {
      const subject = await Subject.findOne({ subject_id: subjectId });
      if (subject) {
        schoolId = subject.school_id;
      }
    }

    if (!schoolId) {
      return res.status(400).json({ message: 'school_id missing for this teacher/subject' });
    }

    // Get all students in this class
    const students = await User.find({
      school_id: schoolId,
      class_id: classId,
      role: 'student'
    });

    if (!students.length) {
      return res.status(404).json({ message: 'No students found for this class' });
    }

    const createdAssignments = [];

    for (const student of students) {
      // Check concept progress for this topic
      const concept = await StudentConceptProgress.findOne({
        student_id: student.user_id,
        topic_id: topicId
      });

      const difficulty = getDifficultyForStudent(concept);
      const type = concept && concept.attempts > 0 ? 'adaptive' : 'baseline';

      // Fetch questions for this topic & difficulty
      let questions = await Question.find({
        school_id: schoolId,
        class_id: classId,
        subject_id: subjectId,
        chapter_id: chapterId,
        topic_id: topicId,
        difficulty
      }).limit(10);

      // Fallback: if not enough, ignore difficulty
      if (!questions.length) {
        questions = await Question.find({
          school_id: schoolId,
          class_id: classId,
          subject_id: subjectId,
          chapter_id: chapterId,
          topic_id: topicId
        }).limit(10);
      }

      if (!questions.length) {
        return res.status(404).json({
          message: 'No questions found for this topic. Please seed questions first.'
        });
      }

      // Create assignment
      const assignmentId = generateId('ASSIGN');
      const assignment = new Assignment({
        assignment_id: assignmentId,
        school_id: schoolId,
        class_id: classId,
        subject_id: subjectId,
        chapter_id: chapterId,
        topic_id: topicId,
        type,
        title: `${type === 'baseline' ? 'Baseline' : 'Adaptive'} assignment for topic ${topicId}`,
        created_by: decoded.user_id || decoded.userId || 'system'
      });
      await assignment.save();

      // Link questions
      let order = 1;
      let totalMaxScore = 0;
      for (const q of questions) {
        await AssignmentQuestion.create({
          assignment_id: assignmentId,
          question_id: q.question_id,
          order,
          max_score: q.max_score,
          difficulty: q.difficulty
        });
        totalMaxScore += q.max_score;
        order += 1;
      }

      // Create student-assignment record
      const studentAssignment = new StudentAssignment({
        assignment_id: assignmentId,
        student_id: student.user_id,
        status: 'ASSIGNED',
        score: 0,
        max_score: totalMaxScore
      });
      await studentAssignment.save();

      createdAssignments.push({
        assignment_id: assignmentId,
        student_id: student.user_id,
        type,
        difficulty,
        questionCount: questions.length
      });
    }

    return res.status(201).json({
      message: 'Assignments generated successfully',
      assignments: createdAssignments
    });
  } catch (error) {
    console.error('[Engine] Generate assignment error:', error);
    return res.status(500).json({ message: 'Failed to generate assignment' });
  }
});

// 2️⃣ POST /engine/assignment/submit
router.post('/assignment/submit', verifyAuth, async (req, res) => {
  try {
    const { assignmentId, studentId, responses } = req.body;
    const decoded = req.auth;

    if (!assignmentId || !studentId || !Array.isArray(responses)) {
      return res.status(400).json({ message: 'assignmentId, studentId and responses are required' });
    }

    // Only the student himself can submit
    if (decoded.role !== 'student' || (decoded.user_id && decoded.user_id !== studentId)) {
      return res.status(403).json({ message: 'Only the student can submit this assignment' });
    }

    const assignment = await Assignment.findOne({ assignment_id: assignmentId });
    if (!assignment) {
      return res.status(404).json({ message: 'Assignment not found' });
    }

    const studentAssignment = await StudentAssignment.findOne({
      assignment_id: assignmentId,
      student_id: studentId
    });

    if (!studentAssignment) {
      return res.status(404).json({ message: 'Student assignment not found' });
    }

    // Save responses (no evaluation yet)
    for (const r of responses) {
      if (!r.questionId || typeof r.answer === 'undefined') continue;

      await StudentResponse.findOneAndUpdate(
        {
          assignment_id: assignmentId,
          student_id: studentId,
          question_id: r.questionId
        },
        {
          assignment_id: assignmentId,
          student_id: studentId,
          question_id: r.questionId,
          answer: r.answer
        },
        { upsert: true, new: true }
      );
    }

    studentAssignment.status = 'SUBMITTED';
    studentAssignment.submitted_at = new Date();
    await studentAssignment.save();

    return res.status(200).json({ message: 'Assignment submitted successfully' });
  } catch (error) {
    console.error('[Engine] Submit assignment error:', error);
    return res.status(500).json({ message: 'Failed to submit assignment' });
  }
});

// 3️⃣ POST /engine/assignment/evaluate
router.post('/assignment/evaluate', verifyAuth, async (req, res) => {
  try {
    const { assignmentId, studentId } = req.body;
    const decoded = req.auth;

    if (!assignmentId || !studentId) {
      return res.status(400).json({ message: 'assignmentId and studentId are required' });
    }

    // Teachers or system can evaluate
    if (!['teacher', 'management', 'director'].includes(decoded.role)) {
      return res.status(403).json({ message: 'Only teachers/management can evaluate assignments' });
    }

    const assignment = await Assignment.findOne({ assignment_id: assignmentId });
    if (!assignment) {
      return res.status(404).json({ message: 'Assignment not found' });
    }

    const studentAssignment = await StudentAssignment.findOne({
      assignment_id: assignmentId,
      student_id: studentId
    });

    if (!studentAssignment) {
      return res.status(404).json({ message: 'Student assignment not found' });
    }

    const aq = await AssignmentQuestion.find({ assignment_id: assignmentId });
    const responses = await StudentResponse.find({
      assignment_id: assignmentId,
      student_id: studentId
    });

    // Index responses by question_id
    const responseMap = new Map();
    responses.forEach(r => responseMap.set(r.question_id, r));

    let totalScore = 0;
    let totalMaxScore = 0;
    let correctCount = 0;
    let totalQuestions = aq.length;

    for (const qlink of aq) {
      const question = await Question.findOne({ question_id: qlink.question_id });
      if (!question) continue;

      totalMaxScore += qlink.max_score;

      const resp = responseMap.get(qlink.question_id);
      if (!resp) continue;

      const isCorrect = resp.answer === question.correct_answer;
      const score = isCorrect ? qlink.max_score : 0;

      resp.is_correct = isCorrect;
      resp.score = score;
      await resp.save();

      if (isCorrect) correctCount += 1;
      totalScore += score;
    }

    studentAssignment.status = 'EVALUATED';
    studentAssignment.score = totalScore;
    studentAssignment.max_score = totalMaxScore || studentAssignment.max_score;
    studentAssignment.evaluated_at = new Date();
    await studentAssignment.save();

    // Update concept progress for this topic
    const topicId = assignment.topic_id;
    const chapterId = assignment.chapter_id;
    const subjectId = assignment.subject_id;
    const schoolId = assignment.school_id;

    if (topicId && totalQuestions > 0) {
      const accuracy = correctCount / totalQuestions;

      const existing = await StudentConceptProgress.findOne({
        student_id: studentId,
        topic_id: topicId
      });

      if (existing) {
        const totalAttempts = existing.attempts + 1;
        // simple moving average
        existing.accuracy = (existing.accuracy * existing.attempts + accuracy) / totalAttempts;
        existing.attempts = totalAttempts;
        existing.last_score = accuracy;
        existing.last_evaluated_at = new Date();
        await existing.save();
      } else {
        await StudentConceptProgress.create({
          student_id: studentId,
          topic_id: topicId,
          chapter_id: chapterId,
          subject_id: subjectId,
          school_id: schoolId,
          accuracy,
          attempts: 1,
          last_score: accuracy,
          last_evaluated_at: new Date()
        });
      }
    }

    return res.status(200).json({
      message: 'Assignment evaluated successfully',
      result: {
        assignment_id: assignmentId,
        student_id: studentId,
        score: totalScore,
        max_score: totalMaxScore,
        accuracy: totalQuestions > 0 ? correctCount / totalQuestions : 0
      }
    });
  } catch (error) {
    console.error('[Engine] Evaluate assignment error:', error);
    return res.status(500).json({ message: 'Failed to evaluate assignment' });
  }
});

// Seed demo questions for Maths -> Area -> Rectangle
// NOTE: This is a helper for development/testing. Call once.
router.post('/seed/demo-questions', verifyAuth, async (req, res) => {
  try {
    // Only management/teacher type roles can seed
    if (!['teacher', 'management', 'director'].includes(req.auth.role)) {
      return res.status(403).json({ message: 'Only teachers/management can seed questions' });
    }

    const schoolId = req.auth.school_id;
    if (!schoolId) {
      return res.status(400).json({ message: 'school_id missing, cannot seed' });
    }

    // Find Maths subject for this school
    const subject = await Subject.findOne({
      school_id: schoolId,
      subject_name: 'Maths'
    });

    if (!subject) {
      return res.status(404).json({ message: 'Subject \"Maths\" not found for this school' });
    }

    // Find chapter "Area" under this subject
    const chapter = await Chapter.findOne({
      subject_id: subject.subject_id,
      chapter_name: 'Area'
    });

    if (!chapter) {
      return res.status(404).json({ message: 'Chapter \"Area\" not found under Maths' });
    }

    // Find topic "Rectangle" under this chapter
    const topic = await Topic.findOne({
      chapter_id: chapter.chapter_id,
      topic_name: 'Rectangle'
    });

    if (!topic) {
      return res.status(404).json({ message: 'Topic \"Rectangle\" not found under chapter Area' });
    }

    // Check if we already have questions for this topic
    const existingCount = await Question.countDocuments({
      school_id: schoolId,
      class_id: subject.class_section_id,
      subject_id: subject.subject_id,
      chapter_id: chapter.chapter_id,
      topic_id: topic.topic_id
    });

    if (existingCount > 0) {
      return res.status(200).json({ message: 'Questions already exist for this topic', count: existingCount });
    }

    const teacherId = req.auth.user_id || 'system';

    const baseData = {
      school_id: schoolId,
      class_id: subject.class_section_id,
      subject_id: subject.subject_id,
      chapter_id: chapter.chapter_id,
      topic_id: topic.topic_id,
      created_by: teacherId
    };

    const questions = [
      {
        question_id: generateId('Q'),
        question_text: 'Find the area of a rectangle with length 5 cm and breadth 3 cm.',
        options: ['8 cm²', '15 cm²', '10 cm²', '5 cm²'],
        correct_answer: '15 cm²',
        difficulty: 'easy',
        max_score: 1
      },
      {
        question_id: generateId('Q'),
        question_text: 'A rectangle has an area of 48 cm² and length 8 cm. What is its breadth?',
        options: ['4 cm', '5 cm', '6 cm', '8 cm'],
        correct_answer: '6 cm',
        difficulty: 'easy',
        max_score: 1
      },
      {
        question_id: generateId('Q'),
        question_text: 'The length of a rectangle is twice its breadth. If the area is 98 cm², find the length.',
        options: ['7 cm', '14 cm', '21 cm', '28 cm'],
        correct_answer: '14 cm',
        difficulty: 'medium',
        max_score: 2
      }
    ];

    await Question.insertMany(
      questions.map(q => ({
        ...q,
        ...baseData
      }))
    );

    return res.status(201).json({
      message: 'Demo questions seeded for Maths -> Area -> Rectangle',
      count: questions.length,
      subject_id: subject.subject_id,
      chapter_id: chapter.chapter_id,
      topic_id: topic.topic_id
    });
  } catch (error) {
    console.error('Seed demo questions error:', error);
    return res.status(500).json({ message: 'Failed to seed demo questions' });
  }
});

// Get student assignments (student view)
router.get('/student/:studentId/assignments', verifyAuth, async (req, res) => {
  try {
    const { studentId } = req.params;
    const userId = req.auth.user_id;

    // Verify student is accessing their own data
    if (userId !== studentId) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const studentAssignments = await StudentAssignment.find({ student_id: studentId })
      .sort({ assigned_at: -1 });

    res.status(200).json({ assignments: studentAssignments });

  } catch (error) {
    console.error('Get student assignments error:', error);
    res.status(500).json({ message: 'Failed to fetch assignments' });
  }
});

// Get assignment details with questions (for student or teacher)
router.get('/assignment/:assignmentId', verifyAuth, async (req, res) => {
  try {
    const { assignmentId } = req.params;

    const assignment = await Assignment.findOne({ assignment_id: assignmentId });
    if (!assignment) {
      return res.status(404).json({ message: 'Assignment not found' });
    }

    // Get assignment questions
    const assignmentQuestions = await AssignmentQuestion.find({ assignment_id: assignmentId })
      .sort({ question_order: 1 });

    // Get question details
    const questionIds = assignmentQuestions.map(aq => aq.question_id);
    const questions = await Question.find({ question_id: { $in: questionIds } })
      .sort({ question_id: 1 });

    // Reorder questions based on assignment_question order
    const orderedQuestions = assignmentQuestions.map(aq => {
      const question = questions.find(q => q.question_id === aq.question_id);
      return question;
    }).filter(q => q !== undefined);

    res.status(200).json({
      assignment: assignment,
      questions: orderedQuestions
    });

  } catch (error) {
    console.error('Get assignment details error:', error);
    res.status(500).json({ message: 'Failed to fetch assignment details' });
  }
});

module.exports = router;


