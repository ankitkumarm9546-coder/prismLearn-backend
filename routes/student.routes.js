const express = require('express');
const router = express.Router();
const User = require('../models/User');
const ClassSection = require('../models/ClassSection');
const Subject = require('../models/Subject');
const Chapter = require('../models/Chapter');
const Topic = require('../models/Topic');
const jwt = require('jsonwebtoken');

// Middleware to verify student authentication
const verifyStudentAuth = async (req, res, next) => {
  try {
    const token = req.headers['x-auth-token'] || (req.headers['authorization'] && req.headers['authorization'].split(' ')[1]);
    
    if (!token) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    
    // Find user to verify they exist and are a student
    // Token contains user_id (from auth.routes.js)
    const userId = decoded.user_id || decoded.userId; // Support both for compatibility
    const user = await User.findOne({ user_id: userId });
    
    if (!user) {
      return res.status(401).json({ message: 'User not found' });
    }

    if (user.role !== 'student') {
      return res.status(403).json({ message: 'Access denied. Student role required.' });
    }

    req.studentId = user.user_id;
    req.studentSchoolId = user.school_id;
    req.studentClassId = user.class_id;
    
    console.log(`[Student Auth] User: ${user.name} (${user.user_id}), Role: ${user.role}, Class ID: ${user.class_id}, School ID: ${user.school_id}`);
    
    next();
  } catch (error) {
    console.error('Student auth error:', error);
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Invalid token' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Token expired' });
    }
    return res.status(500).json({ message: 'Server error' });
  }
};

// Get student's class information
router.get('/class', verifyStudentAuth, async (req, res) => {
  try {
    const { studentClassId, studentSchoolId, studentId } = req;

    console.log(`[Student Class] Student ID: ${studentId}, Class ID: ${studentClassId}, School ID: ${studentSchoolId}`);

    if (!studentClassId) {
      console.log(`[Student Class] Student ${studentId} is not assigned to any class`);
      return res.status(200).json({ 
        class: null,
        message: 'Student is not assigned to any class' 
      });
    }

    // Query class section by class_section_id (which matches the class_id stored in User)
    const classSection = await ClassSection.findOne({
      class_section_id: studentClassId,
      school_id: studentSchoolId
    });

    if (!classSection) {
      console.log(`[Student Class] Class section not found for student ${studentId}`);
      console.log(`[Student Class] Looking for: class_section_id="${studentClassId}", school_id="${studentSchoolId}"`);
      
      // Check if class exists but with different school_id
      const classWithDifferentSchool = await ClassSection.findOne({
        class_section_id: studentClassId
      });
      
      if (classWithDifferentSchool) {
        console.log(`[Student Class] Class found but with different school_id: ${classWithDifferentSchool.school_id}`);
      }
      
      // Return available classes for debugging
      const availableClasses = await ClassSection.find({ school_id: studentSchoolId })
        .select('class_section_id full_name class_name section_name');
      console.log(`[Student Class] Available classes in school ${studentSchoolId}:`, availableClasses.map(c => ({
        class_section_id: c.class_section_id,
        full_name: c.full_name
      })));
      
      return res.status(404).json({ 
        message: 'Class section not found',
        debug: {
          studentClassId: studentClassId,
          studentSchoolId: studentSchoolId,
          availableClasses: availableClasses.map(c => ({
            class_section_id: c.class_section_id,
            full_name: c.full_name
          }))
        }
      });
    }

    console.log(`[Student Class] ✅ Found class: ${classSection.full_name} (${classSection.class_section_id})`);
    res.status(200).json({ class: classSection });

  } catch (error) {
    console.error('Get student class error:', error);
    res.status(500).json({ message: 'Failed to fetch class information' });
  }
});

// Get student's subjects
router.get('/subjects', verifyStudentAuth, async (req, res) => {
  try {
    const { studentClassId, studentSchoolId, studentId } = req;

    console.log(`[Student Subjects] Student ID: ${studentId}, Class ID: ${studentClassId}, School ID: ${studentSchoolId}`);

    if (!studentClassId) {
      return res.status(200).json({ subjects: [] });
    }

    // First try exact match with class_section_id
    let subjects = await Subject.find({
      class_section_id: studentClassId,
      school_id: studentSchoolId
    })
    .sort({ subject_name: 1 });

    // If no subjects found, try to find the class section first and use its class_section_id
    if (subjects.length === 0) {
      console.log(`[Student Subjects] No subjects found with exact class_section_id match, trying to find class section...`);
      const classSection = await ClassSection.findOne({
        $or: [
          { class_section_id: studentClassId, school_id: studentSchoolId },
          { full_name: studentClassId, school_id: studentSchoolId }
        ]
      });

      if (classSection) {
        console.log(`[Student Subjects] Found class section: ${classSection.full_name} (${classSection.class_section_id})`);
        subjects = await Subject.find({
          class_section_id: classSection.class_section_id,
          school_id: studentSchoolId
        })
        .sort({ subject_name: 1 });
      }
    }

    console.log(`[Student Subjects] Found ${subjects.length} subjects for student ${studentId}`);
    res.status(200).json({ subjects });

  } catch (error) {
    console.error('Get student subjects error:', error);
    res.status(500).json({ message: 'Failed to fetch subjects' });
  }
});

// Get student dashboard stats
router.get('/stats', verifyStudentAuth, async (req, res) => {
  try {
    const { studentClassId, studentSchoolId } = req;

    // Get subjects count
    const subjectsCount = studentClassId 
      ? await Subject.countDocuments({
          class_section_id: studentClassId,
          school_id: studentSchoolId
        })
      : 0;

    // Mock assignments data (can be enhanced with actual Assignment model later)
    const totalAssignments = 0;
    const pendingAssignments = 0;
    const completedAssignments = 0;
    const averageGrade = 0;

    res.status(200).json({
      stats: {
        totalSubjects: subjectsCount,
        totalAssignments,
        pendingAssignments,
        completedAssignments,
        averageGrade
      }
    });

  } catch (error) {
    console.error('Get student stats error:', error);
    res.status(500).json({ message: 'Failed to fetch stats' });
  }
});

// Get student's assignments (mock for now, can be enhanced with Assignment model)
router.get('/assignments', verifyStudentAuth, async (req, res) => {
  try {
    const { studentClassId, studentSchoolId, studentId } = req;

    // Mock assignments - in future, this would query from Assignment model
    const assignments = [];

    res.status(200).json({ assignments });

  } catch (error) {
    console.error('Get student assignments error:', error);
    res.status(500).json({ message: 'Failed to fetch assignments' });
  }
});

// Get student's grades (mock for now, can be enhanced with Grade/Assessment model)
router.get('/grades', verifyStudentAuth, async (req, res) => {
  try {
    const { studentClassId, studentSchoolId, studentId } = req;

    // Mock grades - in future, this would query from Grade/Assessment model
    const grades = [];

    res.status(200).json({ grades });

  } catch (error) {
    console.error('Get student grades error:', error);
    res.status(500).json({ message: 'Failed to fetch grades' });
  }
});

// Get chapters for a subject (student view)
router.get('/subject/:subjectId/chapters', verifyStudentAuth, async (req, res) => {
  try {
    const { subjectId } = req.params;
    const { studentClassId, studentSchoolId } = req;

    // Verify subject belongs to student's class
    const subject = await Subject.findOne({
      subject_id: subjectId,
      class_section_id: studentClassId,
      school_id: studentSchoolId
    });

    if (!subject) {
      return res.status(404).json({ message: 'Subject not found or not accessible' });
    }

    const chapters = await Chapter.find({
      subject_id: subjectId,
      school_id: studentSchoolId
    })
    .sort({ chapter_number: 1, chapter_name: 1 });

    // Get topics count for each chapter
    const chaptersWithTopics = await Promise.all(
      chapters.map(async (chapter) => {
        const topics = await Topic.find({ chapter_id: chapter.chapter_id })
          .sort({ topic_number: 1, topic_name: 1 })
          .select('topic_id topic_name topic_number');
        return {
          ...chapter.toObject(),
          topics: topics
        };
      })
    );

    res.status(200).json({ chapters: chaptersWithTopics });

  } catch (error) {
    console.error('Get student chapters error:', error);
    res.status(500).json({ message: 'Failed to fetch chapters' });
  }
});

// Get topics for a chapter (student view)
router.get('/chapter/:chapterId/topics', verifyStudentAuth, async (req, res) => {
  try {
    const { chapterId } = req.params;
    const { studentClassId, studentSchoolId } = req;

    // Verify chapter exists and belongs to student's class
    const chapter = await Chapter.findOne({
      chapter_id: chapterId,
      school_id: studentSchoolId
    });

    if (!chapter) {
      return res.status(404).json({ message: 'Chapter not found' });
    }

    // Verify subject belongs to student's class
    const subject = await Subject.findOne({
      subject_id: chapter.subject_id,
      class_section_id: studentClassId,
      school_id: studentSchoolId
    });

    if (!subject) {
      return res.status(403).json({ message: 'You do not have access to this chapter' });
    }

    const topics = await Topic.find({
      chapter_id: chapterId,
      school_id: studentSchoolId
    })
    .sort({ topic_number: 1, topic_name: 1 });

    res.status(200).json({ topics });

  } catch (error) {
    console.error('Get student topics error:', error);
    res.status(500).json({ message: 'Failed to fetch topics' });
  }
});

// Get student profile
router.get('/profile', verifyStudentAuth, async (req, res) => {
  try {
    const { studentId, studentSchoolId, studentClassId } = req;

    const student = await User.findOne({ user_id: studentId })
      .select('-password');

    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    let classInfo = null;
    if (studentClassId) {
      classInfo = await ClassSection.findOne({
        class_section_id: studentClassId,
        school_id: studentSchoolId
      });
    }

    res.status(200).json({
      student: {
        ...student.toObject(),
        class: classInfo
      }
    });

  } catch (error) {
    console.error('Get student profile error:', error);
    res.status(500).json({ message: 'Failed to fetch profile' });
  }
});

module.exports = router;

