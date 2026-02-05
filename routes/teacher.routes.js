const express = require('express');
const router = express.Router();
const User = require('../models/User');
const ClassSection = require('../models/ClassSection');
const Subject = require('../models/Subject');
const Assignment = require('../models/Assignment');
const StudentAssignment = require('../models/StudentAssignment');
const StudentResponse = require('../models/StudentResponse');
const AssignmentQuestion = require('../models/AssignmentQuestion');
const Question = require('../models/Question');
const Chapter = require('../models/Chapter');
const Topic = require('../models/Topic');
const jwt = require('jsonwebtoken');

// Middleware to verify teacher authentication
const verifyTeacherAuth = async (req, res, next) => {
  try {
    const token = req.headers['x-auth-token'] || (req.headers['authorization'] && req.headers['authorization'].split(' ')[1]);

    if (!token) {
      return res.status(401).json({ message: 'Access token required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    
    // Check if user is a teacher
    if (decoded.role !== 'teacher') {
      return res.status(403).json({ message: 'Access denied. Teacher authentication required.' });
    }

    // Get school_id from token or database
    let schoolId = decoded.school_id;
    
    // If school_id not in token, fetch from database
    if (!schoolId) {
      const user = await User.findOne({ user_id: decoded.user_id });
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      schoolId = user.school_id;
    }

    if (!schoolId) {
      return res.status(400).json({ message: 'Teacher must be associated with a school' });
    }

    req.teacherId = decoded.user_id;
    req.teacherSchoolId = schoolId;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(403).json({ message: 'Invalid token' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(403).json({ message: 'Token expired' });
    }
    console.error('Teacher auth error:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};

// Get teacher's subjects (subjects assigned to this teacher)
router.get('/subjects', verifyTeacherAuth, async (req, res) => {
  try {
    const { teacherId, teacherSchoolId } = req;

    console.log(`[Teacher Subjects] Looking for subjects for teacher: ${teacherId}, school: ${teacherSchoolId}`);

    // Get only subjects assigned to this teacher
    const subjects = await Subject.find({ 
      school_id: teacherSchoolId,
      teacher_id: teacherId
    })
    .sort({ subject_name: 1 });

    console.log(`[Teacher Subjects] Found ${subjects.length} subjects for teacher ${teacherId}`);

    // Get class-section and student information for each subject
    const subjectsWithDetails = await Promise.all(
      subjects.map(async (subject) => {
        // Get class-section details
        const classSection = await ClassSection.findOne({
          class_section_id: subject.class_section_id,
          school_id: teacherSchoolId
        });

        // Get students count for this class-section
        const studentCount = await User.countDocuments({
          class_id: subject.class_section_id,
          school_id: teacherSchoolId,
          role: 'student'
        });

        return {
          id: subject.subject_id,
          subject_id: subject.subject_id,
          subject_name: subject.subject_name,
          subject_code: subject.subject_code,
          class_section_id: subject.class_section_id,
          class_name: classSection ? classSection.class_name : 'Unknown',
          section_name: classSection ? classSection.section_name : 'Unknown',
          full_name: classSection ? classSection.full_name : 'Unknown',
          academic_year: classSection ? classSection.academic_year : 'Unknown',
          studentCount: studentCount,
          capacity: classSection ? classSection.capacity : 0,
          schedule: `Mon, Wed, Fri - 9:00 AM` // Default, can be enhanced
        };
      })
    );

    res.status(200).json({ subjects: subjectsWithDetails });

  } catch (error) {
    console.error('Get teacher subjects error:', error);
    res.status(500).json({ message: 'Failed to fetch subjects' });
  }
});

// Keep /classes endpoint for backward compatibility, but return subjects
router.get('/classes', verifyTeacherAuth, async (req, res) => {
  try {
    const { teacherId, teacherSchoolId } = req;

    // Get subjects assigned to this teacher
    const subjects = await Subject.find({ 
      school_id: teacherSchoolId,
      teacher_id: teacherId
    })
    .sort({ subject_name: 1 });

    // Get class-section and student information for each subject
    const subjectsWithDetails = await Promise.all(
      subjects.map(async (subject) => {
        const classSection = await ClassSection.findOne({
          class_section_id: subject.class_section_id,
          school_id: teacherSchoolId
        });

        const studentCount = await User.countDocuments({
          class_id: subject.class_section_id,
          school_id: teacherSchoolId,
          role: 'student'
        });

        return {
          id: subject.subject_id,
          class_section_id: subject.class_section_id,
          name: classSection ? classSection.full_name : 'Unknown',
          class_name: classSection ? classSection.class_name : 'Unknown',
          section_name: classSection ? classSection.section_name : 'Unknown',
          subject: subject.subject_name,
          subject_name: subject.subject_name,
          subject_code: subject.subject_code,
          studentCount: studentCount,
          capacity: classSection ? classSection.capacity : 0,
          academic_year: classSection ? classSection.academic_year : 'Unknown',
          schedule: `Mon, Wed, Fri - 9:00 AM`
        };
      })
    );

    res.status(200).json({ classes: subjectsWithDetails });

  } catch (error) {
    console.error('Get teacher classes error:', error);
    res.status(500).json({ message: 'Failed to fetch classes' });
  }
});

// Get students in a specific class (only if teacher is assigned to that class)
router.get('/classes/:classId/students', verifyTeacherAuth, async (req, res) => {
  try {
    const { classId } = req.params;
    const { teacherId, teacherSchoolId } = req;

    // Verify that this class is assigned to the teacher
    const classSection = await ClassSection.findOne({
      class_section_id: classId,
      school_id: teacherSchoolId,
      class_teacher_id: teacherId
    });

    if (!classSection) {
      return res.status(403).json({ message: 'You are not assigned to this class' });
    }

    const students = await User.find({
      class_id: classId,
      school_id: teacherSchoolId,
      role: 'student'
    })
    .select('-password')
    .sort({ name: 1 });

    // Calculate average grades (mock for now, can be enhanced with actual assignment data)
    const studentsWithGrades = students.map(student => ({
      id: student.user_id,
      name: student.name,
      email: student.email,
      class: classId,
      averageGrade: Math.floor(Math.random() * 30) + 70, // Mock grade 70-100
      assignmentsCompleted: Math.floor(Math.random() * 5) + 5 // Mock 5-10
    }));

    res.status(200).json({ students: studentsWithGrades });

  } catch (error) {
    console.error('Get class students error:', error);
    res.status(500).json({ message: 'Failed to fetch students' });
  }
});

// Get all students for teacher (only from assigned subjects' class-sections)
router.get('/students', verifyTeacherAuth, async (req, res) => {
  try {
    const { teacherId, teacherSchoolId } = req;

    // Get subjects assigned to this teacher
    const assignedSubjects = await Subject.find({ 
      school_id: teacherSchoolId,
      teacher_id: teacherId
    });

    // Get unique class-section IDs from subjects
    const classSectionIds = [...new Set(assignedSubjects.map(s => s.class_section_id))];

    // Get students only from assigned class-sections
    const students = await User.find({
      school_id: teacherSchoolId,
      role: 'student',
      class_id: { $in: classSectionIds }
    })
    .select('-password')
    .sort({ name: 1 });

    // Get class information for each student
    const studentsWithClass = await Promise.all(
      students.map(async (student) => {
        let className = 'Not Assigned';
        if (student.class_id) {
          const classSection = await ClassSection.findOne({ class_section_id: student.class_id });
          if (classSection) {
            className = classSection.full_name;
          }
        }

        return {
          id: student.user_id,
          name: student.name,
          email: student.email,
          class: className,
          class_id: student.class_id,
          averageGrade: Math.floor(Math.random() * 30) + 70,
          assignmentsCompleted: Math.floor(Math.random() * 5) + 5
        };
      })
    );

    res.status(200).json({ students: studentsWithClass });

  } catch (error) {
    console.error('Get teacher students error:', error);
    res.status(500).json({ message: 'Failed to fetch students' });
  }
});

// Get teacher dashboard stats
router.get('/stats', verifyTeacherAuth, async (req, res) => {
  try {
    const { teacherId, teacherSchoolId } = req;

    // Get only subjects assigned to this teacher
    const assignedSubjects = await Subject.find({ 
      school_id: teacherSchoolId,
      teacher_id: teacherId
    });

    const totalSubjects = assignedSubjects.length;

    // Get unique class-section IDs from subjects
    const classSectionIds = [...new Set(assignedSubjects.map(s => s.class_section_id))];
    
    // Get students in assigned class-sections
    const totalStudents = await User.countDocuments({
      school_id: teacherSchoolId,
      role: 'student',
      class_id: { $in: classSectionIds }
    });

    // Get pending assessments (mock for now)
    const pendingAssessments = 0; // Can be enhanced with actual assignment data

    // Calculate average performance (mock for now)
    const averageClassPerformance = 85; // Can be enhanced with actual grade data

    res.status(200).json({
      stats: {
        totalClasses: totalSubjects, // Keep for backward compatibility
        totalSubjects: totalSubjects,
        totalStudents,
        pendingAssessments,
        averageClassPerformance
      }
    });

  } catch (error) {
    console.error('Get teacher stats error:', error);
    res.status(500).json({ message: 'Failed to fetch stats' });
  }
});

// Get assessments (mock data for now, can be enhanced with actual assignment system)
router.get('/assessments', verifyTeacherAuth, async (req, res) => {
  try {
    const { teacherId, teacherSchoolId } = req;

    // Get subjects assigned to this teacher
    const subjects = await Subject.find({ 
      school_id: teacherSchoolId,
      teacher_id: teacherId
    })
    .limit(3);

    const assessments = await Promise.all(
      subjects.map(async (subject) => {
        const classSection = await ClassSection.findOne({
          class_section_id: subject.class_section_id,
          school_id: teacherSchoolId
        });

        const totalStudents = await User.countDocuments({
          class_id: subject.class_section_id,
          school_id: teacherSchoolId,
          role: 'student'
        });

        const submissions = Math.floor(totalStudents * 0.8); // Mock 80% submission rate

        return {
          id: `ASSESS_${subject.subject_id}_${Date.now()}`,
          title: `${subject.subject_name} - Chapter Quiz`,
          subject: subject.subject_name,
          class: classSection ? classSection.full_name : 'Unknown',
          dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days from now
          submissions: submissions,
          totalStudents: totalStudents
        };
      })
    );

    res.status(200).json({ assessments });

  } catch (error) {
    console.error('Get teacher assessments error:', error);
    res.status(500).json({ message: 'Failed to fetch assessments' });
  }
});

// Get teacher's assignments (all assignments created by this teacher)
router.get('/assignments', verifyTeacherAuth, async (req, res) => {
  try {
    const teacherId = req.teacherId;
    const schoolId = req.teacherSchoolId;

    // Get all subjects assigned to this teacher
    const subjects = await Subject.find({
      school_id: schoolId,
      teacher_id: teacherId
    });

    const subjectIds = subjects.map(s => s.subject_id);

    // Get all assignments for these subjects
    const assignments = await Assignment.find({
      school_id: schoolId,
      subject_id: { $in: subjectIds },
      created_by: teacherId
    }).sort({ created_at: -1 });

    // Get student assignment counts for each assignment
    const assignmentsWithStats = await Promise.all(
      assignments.map(async (assignment) => {
        const studentAssignments = await StudentAssignment.find({
          assignment_id: assignment.assignment_id
        });

        const stats = {
          total: studentAssignments.length,
          assigned: studentAssignments.filter(sa => sa.status === 'ASSIGNED').length,
          submitted: studentAssignments.filter(sa => sa.status === 'SUBMITTED').length,
          evaluated: studentAssignments.filter(sa => sa.status === 'EVALUATED').length
        };

        // Get subject, chapter, topic names
        const subject = subjects.find(s => s.subject_id === assignment.subject_id);
        const chapter = await Chapter.findOne({ chapter_id: assignment.chapter_id });
        const topic = await Topic.findOne({ topic_id: assignment.topic_id });

        return {
          assignment_id: assignment.assignment_id,
          subject_id: assignment.subject_id,
          subject_name: subject?.subject_name || 'Unknown',
          chapter_id: assignment.chapter_id,
          chapter_name: chapter?.chapter_name || 'Unknown',
          topic_id: assignment.topic_id,
          topic_name: topic?.topic_name || 'Unknown',
          assignment_type: assignment.assignment_type || assignment.type,
          difficulty: assignment.difficulty,
          created_at: assignment.created_at,
          stats: stats
        };
      })
    );

    res.status(200).json({ assignments: assignmentsWithStats });
  } catch (error) {
    console.error('Get teacher assignments error:', error);
    res.status(500).json({ message: 'Failed to fetch assignments' });
  }
});

// Get submitted assignments that need evaluation
router.get('/assignments/submitted', verifyTeacherAuth, async (req, res) => {
  try {
    const teacherId = req.teacherId;
    const schoolId = req.teacherSchoolId;

    // Get all subjects assigned to this teacher
    const subjects = await Subject.find({
      school_id: schoolId,
      teacher_id: teacherId
    });

    const subjectIds = subjects.map(s => s.subject_id);

    // Get all assignments for these subjects
    const assignments = await Assignment.find({
      school_id: schoolId,
      subject_id: { $in: subjectIds },
      created_by: teacherId
    });

    const assignmentIds = assignments.map(a => a.assignment_id);

    // Get all submitted student assignments
    const submittedAssignments = await StudentAssignment.find({
      assignment_id: { $in: assignmentIds },
      status: 'SUBMITTED'
    }).sort({ submitted_at: -1 });

    // Enrich with student and assignment details
    const enriched = await Promise.all(
      submittedAssignments.map(async (sa) => {
        const assignment = assignments.find(a => a.assignment_id === sa.assignment_id);
        const student = await User.findOne({ user_id: sa.student_id });
        const subject = subjects.find(s => s.subject_id === assignment?.subject_id);
        const chapter = await Chapter.findOne({ chapter_id: assignment?.chapter_id });
        const topic = await Topic.findOne({ topic_id: assignment?.topic_id });

        return {
          student_assignment_id: sa.student_assignment_id,
          assignment_id: sa.assignment_id,
          student_id: sa.student_id,
          student_name: student?.name || 'Unknown',
          student_email: student?.email || '',
          subject_name: subject?.subject_name || 'Unknown',
          chapter_name: chapter?.chapter_name || 'Unknown',
          topic_name: topic?.topic_name || 'Unknown',
          submitted_at: sa.submitted_at,
          created_at: assignment?.created_at
        };
      })
    );

    console.log(`[Teacher Assignments] Found ${enriched.length} submitted assignments for teacher ${teacherId}`);
    res.status(200).json({ submittedAssignments: enriched });
  } catch (error) {
    console.error('Get submitted assignments error:', error);
    res.status(500).json({ message: 'Failed to fetch submitted assignments' });
  }
});

// Get assignment details with student responses (for evaluation)
router.get('/assignments/:assignmentId/student/:studentId', verifyTeacherAuth, async (req, res) => {
  try {
    const { assignmentId, studentId } = req.params;
    const teacherId = req.teacherId;
    const schoolId = req.teacherSchoolId;

    // Verify assignment belongs to this teacher
    const assignment = await Assignment.findOne({ assignment_id: assignmentId });
    if (!assignment) {
      return res.status(404).json({ message: 'Assignment not found' });
    }

    const subject = await Subject.findOne({
      subject_id: assignment.subject_id,
      school_id: schoolId,
      teacher_id: teacherId
    });

    if (!subject) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Get student assignment
    const studentAssignment = await StudentAssignment.findOne({
      assignment_id: assignmentId,
      student_id: studentId
    });

    if (!studentAssignment) {
      return res.status(404).json({ message: 'Student assignment not found' });
    }

    // Get assignment questions
    const assignmentQuestions = await AssignmentQuestion.find({
      assignment_id: assignmentId
    }).sort({ question_order: 1 });

    // Get questions
    const questionIds = assignmentQuestions.map(aq => aq.question_id);
    const questions = await Question.find({ question_id: { $in: questionIds } });

    // Get student responses
    const responses = await StudentResponse.find({
      assignment_id: assignmentId,
      student_id: studentId
    });

    const responseMap = new Map();
    responses.forEach(r => responseMap.set(r.question_id, r));

    // Combine questions with responses
    const questionsWithResponses = assignmentQuestions.map(aq => {
      const question = questions.find(q => q.question_id === aq.question_id);
      const response = responseMap.get(aq.question_id);

      return {
        assignment_question_id: aq.assignment_question_id,
        question_id: aq.question_id,
        question_order: aq.question_order,
        question_text: question?.question_text || '',
        question_type: question?.question_type || '',
        options: question?.options || [],
        correct_answer: question?.correct_answer || '',
        student_answer: response?.answer || '',
        is_correct: response?.is_correct,
        score: response?.score,
        max_score: aq.max_score || question?.points || 1,
        difficulty: question?.difficulty || 'easy'
      };
    });

    const student = await User.findOne({ user_id: studentId });

    res.status(200).json({
      assignment: assignment,
      studentAssignment: studentAssignment,
      student: {
        user_id: student?.user_id,
        name: student?.name,
        email: student?.email
      },
      questions: questionsWithResponses
    });
  } catch (error) {
    console.error('Get assignment details error:', error);
    res.status(500).json({ message: 'Failed to fetch assignment details' });
  }
});

module.exports = router;

