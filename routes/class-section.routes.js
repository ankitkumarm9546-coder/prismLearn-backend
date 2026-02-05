const express = require('express');
const router = express.Router();
const ClassSection = require('../models/ClassSection');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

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

// Create Class and Section
router.post('/', verifySchoolAuth, async (req, res) => {
  try {
    const { class_name, section_name, academic_year, capacity, class_teacher, class_teacher_id } = req.body;
    const schoolId = req.schoolId;

    if (!class_name || !section_name || !academic_year) {
      return res.status(400).json({ message: 'Class name, section name, and academic year are required' });
    }

    // Generate unique ID
    const class_section_id = `CS_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Create full name (e.g., "Class 8A")
    const full_name = `${class_name}${section_name}`;

    // Check if this class-section combination already exists for this school
    const existing = await ClassSection.findOne({ 
      school_id: schoolId, 
      full_name: full_name,
      academic_year: academic_year
    });

    if (existing) {
      return res.status(400).json({ message: 'This class and section combination already exists for this academic year' });
    }

    const newClassSection = new ClassSection({
      class_section_id,
      school_id: schoolId,
      class_name,
      section_name,
      full_name,
      academic_year,
      capacity: capacity || 40,
      class_teacher: class_teacher || null,
      class_teacher_id: class_teacher_id || null,
      created_by: schoolId
    });

    await newClassSection.save();

    res.status(201).json({ 
      message: 'Class and section created successfully', 
      class_section: newClassSection 
    });

  } catch (error) {
    console.error('Create class section error:', error);
    res.status(500).json({ 
      message: 'Failed to create class and section', 
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get all classes and sections for a school
router.get('/', verifySchoolAuth, async (req, res) => {
  try {
    const schoolId = req.schoolId;
    const { academic_year } = req.query;

    const filter = { school_id: schoolId };
    if (academic_year) {
      filter.academic_year = academic_year;
    }

    const classSections = await ClassSection.find(filter)
      .sort({ class_name: 1, section_name: 1 });

    res.status(200).json({ class_sections: classSections });

  } catch (error) {
    console.error('Get class sections error:', error);
    res.status(500).json({ message: 'Failed to fetch classes and sections' });
  }
});

// Get single class section by ID
router.get('/:classSectionId', verifySchoolAuth, async (req, res) => {
  try {
    const { classSectionId } = req.params;
    const schoolId = req.schoolId;

    const classSection = await ClassSection.findOne({ 
      class_section_id: classSectionId,
      school_id: schoolId 
    });

    if (!classSection) {
      return res.status(404).json({ message: 'Class and section not found' });
    }

    res.status(200).json({ class_section: classSection });

  } catch (error) {
    console.error('Get class section error:', error);
    res.status(500).json({ message: 'Failed to fetch class and section' });
  }
});

// Update class section
router.put('/:classSectionId', verifySchoolAuth, async (req, res) => {
  try {
    const { classSectionId } = req.params;
    const schoolId = req.schoolId;
    const { class_name, section_name, capacity, class_teacher, class_teacher_id } = req.body;

    const classSection = await ClassSection.findOne({ 
      class_section_id: classSectionId,
      school_id: schoolId 
    });

    if (!classSection) {
      return res.status(404).json({ message: 'Class and section not found' });
    }

    if (class_name) classSection.class_name = class_name;
    if (section_name) {
      classSection.section_name = section_name;
      classSection.full_name = `${class_name || classSection.class_name}${section_name}`;
    }
    if (capacity !== undefined) classSection.capacity = capacity;
    if (class_teacher !== undefined) classSection.class_teacher = class_teacher;
    if (class_teacher_id !== undefined) {
      classSection.class_teacher_id = class_teacher_id;
      // If teacher_id is provided, fetch teacher name
      if (class_teacher_id) {
        const teacher = await User.findOne({ user_id: class_teacher_id, school_id: schoolId, role: 'teacher' });
        if (teacher) {
          classSection.class_teacher = teacher.name;
        }
      } else {
        classSection.class_teacher = null;
      }
    }

    await classSection.save();

    res.status(200).json({ 
      message: 'Class and section updated successfully', 
      class_section: classSection 
    });

  } catch (error) {
    console.error('Update class section error:', error);
    res.status(500).json({ message: 'Failed to update class and section' });
  }
});

// Delete class section (only if no students are assigned)
router.delete('/:classSectionId', verifySchoolAuth, async (req, res) => {
  try {
    const { classSectionId } = req.params;
    const schoolId = req.schoolId;

    const classSection = await ClassSection.findOne({ 
      class_section_id: classSectionId,
      school_id: schoolId 
    });

    if (!classSection) {
      return res.status(404).json({ message: 'Class and section not found' });
    }

    // Check if any students are assigned to this class
    const studentsCount = await User.countDocuments({ 
      class_id: classSectionId,
      school_id: schoolId,
      role: 'student'
    });

    if (studentsCount > 0) {
      return res.status(400).json({ 
        message: `Cannot delete class section. ${studentsCount} student(s) are assigned to this class.` 
      });
    }

    await ClassSection.deleteOne({ class_section_id: classSectionId });

    res.status(200).json({ message: 'Class and section deleted successfully' });

  } catch (error) {
    console.error('Delete class section error:', error);
    res.status(500).json({ message: 'Failed to delete class and section' });
  }
});

// Get students in a class section
router.get('/:classSectionId/students', verifySchoolAuth, async (req, res) => {
  try {
    const { classSectionId } = req.params;
    const schoolId = req.schoolId;

    const students = await User.find({ 
      class_id: classSectionId,
      school_id: schoolId,
      role: 'student'
    }).select('-password').sort({ name: 1 });

    res.status(200).json({ students });

  } catch (error) {
    console.error('Get students error:', error);
    res.status(500).json({ message: 'Failed to fetch students' });
  }
});

// Assign teacher to class section
router.post('/:classSectionId/assign-teacher', verifySchoolAuth, async (req, res) => {
  try {
    const { classSectionId } = req.params;
    const { teacher_id } = req.body;
    const schoolId = req.schoolId;

    if (!teacher_id) {
      return res.status(400).json({ message: 'Teacher ID is required' });
    }

    // Verify class section exists and belongs to school
    const classSection = await ClassSection.findOne({ 
      class_section_id: classSectionId,
      school_id: schoolId 
    });

    if (!classSection) {
      return res.status(404).json({ message: 'Class section not found' });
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

    // Update class section
    classSection.class_teacher_id = teacher_id;
    classSection.class_teacher = teacher.name;
    await classSection.save();

    res.status(200).json({ 
      message: 'Teacher assigned successfully',
      class_section: classSection
    });

  } catch (error) {
    console.error('Assign teacher error:', error);
    res.status(500).json({ message: 'Failed to assign teacher' });
  }
});

// Unassign teacher from class section
router.post('/:classSectionId/unassign-teacher', verifySchoolAuth, async (req, res) => {
  try {
    const { classSectionId } = req.params;
    const schoolId = req.schoolId;

    const classSection = await ClassSection.findOne({ 
      class_section_id: classSectionId,
      school_id: schoolId 
    });

    if (!classSection) {
      return res.status(404).json({ message: 'Class section not found' });
    }

    classSection.class_teacher_id = null;
    classSection.class_teacher = null;
    await classSection.save();

    res.status(200).json({ 
      message: 'Teacher unassigned successfully',
      class_section: classSection
    });

  } catch (error) {
    console.error('Unassign teacher error:', error);
    res.status(500).json({ message: 'Failed to unassign teacher' });
  }
});

module.exports = router;

