const express = require('express');
const router = express.Router();
const Subject = require('../models/Subject');
const ClassSection = require('../models/ClassSection');
const User = require('../models/User');
const jwt = require('jsonwebtoken');

// Middleware to verify school authentication
const verifySchoolAuth = (req, res, next) => {
  try {
    const token = req.headers['x-auth-token'] || (req.headers['authorization'] && req.headers['authorization'].split(' ')[1]);

    if (!token) {
      return res.status(401).json({ message: 'Access token required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    
    if (decoded.type !== 'school') {
      return res.status(403).json({ message: 'Invalid token type' });
    }

    req.schoolId = decoded.school_id;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(403).json({ message: 'Invalid token' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(403).json({ message: 'Token expired' });
    }
    return res.status(500).json({ message: 'Server error' });
  }
};

// Create Subject for a Class-Section
router.post('/', verifySchoolAuth, async (req, res) => {
  try {
    const { class_section_id, subject_name, subject_code, teacher_id } = req.body;
    const schoolId = req.schoolId;

    if (!class_section_id || !subject_name) {
      return res.status(400).json({ message: 'Class section ID and subject name are required' });
    }

    // Verify class section exists and belongs to school
    const classSection = await ClassSection.findOne({
      class_section_id: class_section_id,
      school_id: schoolId
    });

    if (!classSection) {
      return res.status(404).json({ message: 'Class section not found' });
    }

    // Check if subject already exists for this class-section
    const existing = await Subject.findOne({
      class_section_id: class_section_id,
      subject_name: subject_name.trim()
    });

    if (existing) {
      return res.status(400).json({ message: 'This subject already exists for this class-section' });
    }

    // Generate unique ID
    const subject_id = `SUBJ_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    let teacherName = null;
    if (teacher_id) {
      // Verify teacher exists and belongs to school
      const teacher = await User.findOne({
        user_id: teacher_id,
        school_id: schoolId,
        role: 'teacher'
      });

      if (!teacher) {
        return res.status(404).json({ message: 'Teacher not found or does not belong to this school' });
      }

      teacherName = teacher.name;
    }

    const newSubject = new Subject({
      subject_id,
      school_id: schoolId,
      class_section_id,
      subject_name: subject_name.trim(),
      subject_code: subject_code || null,
      teacher_id: teacher_id || null,
      teacher_name: teacherName,
      created_by: schoolId
    });

    await newSubject.save();

    res.status(201).json({
      message: 'Subject created successfully',
      subject: newSubject
    });

  } catch (error) {
    console.error('Create subject error:', error);
    res.status(500).json({
      message: 'Failed to create subject',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get all subjects for a class-section
router.get('/class-section/:classSectionId', verifySchoolAuth, async (req, res) => {
  try {
    const { classSectionId } = req.params;
    const schoolId = req.schoolId;

    // Verify class section belongs to school
    const classSection = await ClassSection.findOne({
      class_section_id: classSectionId,
      school_id: schoolId
    });

    if (!classSection) {
      return res.status(404).json({ message: 'Class section not found' });
    }

    const subjects = await Subject.find({
      class_section_id: classSectionId,
      school_id: schoolId
    }).sort({ subject_name: 1 });

    res.status(200).json({ subjects });

  } catch (error) {
    console.error('Get subjects error:', error);
    res.status(500).json({ message: 'Failed to fetch subjects' });
  }
});

// Get all subjects for a school
router.get('/', verifySchoolAuth, async (req, res) => {
  try {
    const schoolId = req.schoolId;
    const { class_section_id } = req.query;

    const filter = { school_id: schoolId };
    if (class_section_id) {
      filter.class_section_id = class_section_id;
    }

    const subjects = await Subject.find(filter).sort({ subject_name: 1 });

    res.status(200).json({ subjects });

  } catch (error) {
    console.error('Get subjects error:', error);
    res.status(500).json({ message: 'Failed to fetch subjects' });
  }
});

// Get single subject by ID
router.get('/:subjectId', verifySchoolAuth, async (req, res) => {
  try {
    const { subjectId } = req.params;
    const schoolId = req.schoolId;

    const subject = await Subject.findOne({
      subject_id: subjectId,
      school_id: schoolId
    });

    if (!subject) {
      return res.status(404).json({ message: 'Subject not found' });
    }

    res.status(200).json({ subject });

  } catch (error) {
    console.error('Get subject error:', error);
    res.status(500).json({ message: 'Failed to fetch subject' });
  }
});

// Update subject
router.put('/:subjectId', verifySchoolAuth, async (req, res) => {
  try {
    const { subjectId } = req.params;
    const { subject_name, subject_code, teacher_id } = req.body;
    const schoolId = req.schoolId;

    const subject = await Subject.findOne({
      subject_id: subjectId,
      school_id: schoolId
    });

    if (!subject) {
      return res.status(404).json({ message: 'Subject not found' });
    }

    if (subject_name) {
      // Check if new name conflicts with existing subject in same class-section
      const existing = await Subject.findOne({
        class_section_id: subject.class_section_id,
        subject_name: subject_name.trim(),
        subject_id: { $ne: subjectId }
      });

      if (existing) {
        return res.status(400).json({ message: 'This subject name already exists for this class-section' });
      }

      subject.subject_name = subject_name.trim();
    }

    if (subject_code !== undefined) subject.subject_code = subject_code;
    
    if (teacher_id !== undefined) {
      if (teacher_id) {
        // Verify teacher exists and belongs to school
        const teacher = await User.findOne({
          user_id: teacher_id,
          school_id: schoolId,
          role: 'teacher'
        });

        if (!teacher) {
          return res.status(404).json({ message: 'Teacher not found or does not belong to this school' });
        }

        subject.teacher_id = teacher_id;
        subject.teacher_name = teacher.name;
      } else {
        subject.teacher_id = null;
        subject.teacher_name = null;
      }
    }

    await subject.save();

    res.status(200).json({
      message: 'Subject updated successfully',
      subject: subject
    });

  } catch (error) {
    console.error('Update subject error:', error);
    res.status(500).json({ message: 'Failed to update subject' });
  }
});

// Assign teacher to subject
router.post('/:subjectId/assign-teacher', verifySchoolAuth, async (req, res) => {
  try {
    const { subjectId } = req.params;
    const { teacher_id } = req.body;
    const schoolId = req.schoolId;

    if (!teacher_id) {
      return res.status(400).json({ message: 'Teacher ID is required' });
    }

    const subject = await Subject.findOne({
      subject_id: subjectId,
      school_id: schoolId
    });

    if (!subject) {
      return res.status(404).json({ message: 'Subject not found' });
    }

    // Verify teacher exists and belongs to school
    const teacher = await User.findOne({
      user_id: teacher_id,
      school_id: schoolId,
      role: 'teacher'
    });

    if (!teacher) {
      return res.status(404).json({ message: 'Teacher not found or does not belong to this school' });
    }

    subject.teacher_id = teacher_id;
    subject.teacher_name = teacher.name;
    await subject.save();

    res.status(200).json({
      message: 'Teacher assigned successfully',
      subject: subject
    });

  } catch (error) {
    console.error('Assign teacher error:', error);
    res.status(500).json({ message: 'Failed to assign teacher' });
  }
});

// Unassign teacher from subject
router.post('/:subjectId/unassign-teacher', verifySchoolAuth, async (req, res) => {
  try {
    const { subjectId } = req.params;
    const schoolId = req.schoolId;

    const subject = await Subject.findOne({
      subject_id: subjectId,
      school_id: schoolId
    });

    if (!subject) {
      return res.status(404).json({ message: 'Subject not found' });
    }

    subject.teacher_id = null;
    subject.teacher_name = null;
    await subject.save();

    res.status(200).json({
      message: 'Teacher unassigned successfully',
      subject: subject
    });

  } catch (error) {
    console.error('Unassign teacher error:', error);
    res.status(500).json({ message: 'Failed to unassign teacher' });
  }
});

// Delete subject
router.delete('/:subjectId', verifySchoolAuth, async (req, res) => {
  try {
    const { subjectId } = req.params;
    const schoolId = req.schoolId;

    const subject = await Subject.findOne({
      subject_id: subjectId,
      school_id: schoolId
    });

    if (!subject) {
      return res.status(404).json({ message: 'Subject not found' });
    }

    await Subject.deleteOne({ subject_id: subjectId });

    res.status(200).json({ message: 'Subject deleted successfully' });

  } catch (error) {
    console.error('Delete subject error:', error);
    res.status(500).json({ message: 'Failed to delete subject' });
  }
});

module.exports = router;

