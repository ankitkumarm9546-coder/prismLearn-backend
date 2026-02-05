const express = require('express');
const router = express.Router();
const Chapter = require('../models/Chapter');
const Topic = require('../models/Topic');
const Subject = require('../models/Subject');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Middleware to verify teacher authentication
const verifyTeacherAuth = async (req, res, next) => {
  try {
    const token = req.headers['x-auth-token'] || (req.headers['authorization'] && req.headers['authorization'].split(' ')[1]);

    if (!token) {
      return res.status(401).json({ message: 'Access token required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    
    if (decoded.role !== 'teacher') {
      return res.status(403).json({ message: 'Access denied. Teacher authentication required.' });
    }

    let schoolId = decoded.school_id;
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

// Create Chapter
router.post('/', verifyTeacherAuth, async (req, res) => {
  try {
    const { subject_id, chapter_name, chapter_number, description } = req.body;
    const { teacherId, teacherSchoolId } = req;

    if (!subject_id || !chapter_name) {
      return res.status(400).json({ message: 'Subject ID and Chapter Name are required' });
    }

    // Verify subject exists and teacher is assigned to it
    const subject = await Subject.findOne({
      subject_id: subject_id,
      school_id: teacherSchoolId,
      teacher_id: teacherId
    });

    if (!subject) {
      return res.status(403).json({ message: 'Subject not found or you are not assigned to this subject' });
    }

    // Check if chapter already exists
    const existingChapter = await Chapter.findOne({
      subject_id: subject_id,
      chapter_name: chapter_name.trim(),
      school_id: teacherSchoolId
    });

    if (existingChapter) {
      return res.status(400).json({ message: 'Chapter with this name already exists for this subject' });
    }

    const chapter_id = `CHAP_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const newChapter = new Chapter({
      chapter_id,
      subject_id,
      school_id: teacherSchoolId,
      chapter_name: chapter_name.trim(),
      chapter_number: chapter_number || null,
      description: description || null,
      created_by: teacherId
    });

    await newChapter.save();

    res.status(201).json({ message: 'Chapter created successfully', chapter: newChapter });

  } catch (error) {
    console.error('Create chapter error:', error);
    res.status(500).json({ message: 'Failed to create chapter' });
  }
});

// Get all chapters for a subject
router.get('/subject/:subjectId', verifyTeacherAuth, async (req, res) => {
  try {
    const { subjectId } = req.params;
    const { teacherId, teacherSchoolId } = req;

    // Verify teacher has access to this subject
    const subject = await Subject.findOne({
      subject_id: subjectId,
      school_id: teacherSchoolId,
      teacher_id: teacherId
    });

    if (!subject) {
      return res.status(403).json({ message: 'Subject not found or you are not assigned to this subject' });
    }

    const chapters = await Chapter.find({
      subject_id: subjectId,
      school_id: teacherSchoolId
    })
    .sort({ chapter_number: 1, chapter_name: 1 });

    // Get topics count for each chapter
    const chaptersWithTopics = await Promise.all(
      chapters.map(async (chapter) => {
        const topicsCount = await Topic.countDocuments({ chapter_id: chapter.chapter_id });
        return {
          ...chapter.toObject(),
          topicsCount
        };
      })
    );

    res.status(200).json({ chapters: chaptersWithTopics });

  } catch (error) {
    console.error('Get chapters error:', error);
    res.status(500).json({ message: 'Failed to fetch chapters' });
  }
});

// Get single chapter
router.get('/:chapterId', verifyTeacherAuth, async (req, res) => {
  try {
    const { chapterId } = req.params;
    const { teacherSchoolId } = req;

    const chapter = await Chapter.findOne({
      chapter_id: chapterId,
      school_id: teacherSchoolId
    });

    if (!chapter) {
      return res.status(404).json({ message: 'Chapter not found' });
    }

    res.status(200).json({ chapter });

  } catch (error) {
    console.error('Get chapter error:', error);
    res.status(500).json({ message: 'Failed to fetch chapter' });
  }
});

// Update chapter
router.put('/:chapterId', verifyTeacherAuth, async (req, res) => {
  try {
    const { chapterId } = req.params;
    const { teacherId, teacherSchoolId } = req;
    const { chapter_name, chapter_number, description } = req.body;

    const chapter = await Chapter.findOne({
      chapter_id: chapterId,
      school_id: teacherSchoolId
    });

    if (!chapter) {
      return res.status(404).json({ message: 'Chapter not found' });
    }

    // Verify teacher owns the subject
    const subject = await Subject.findOne({
      subject_id: chapter.subject_id,
      teacher_id: teacherId,
      school_id: teacherSchoolId
    });

    if (!subject) {
      return res.status(403).json({ message: 'You are not authorized to update this chapter' });
    }

    if (chapter_name) {
      // Check for duplicate name
      const existing = await Chapter.findOne({
        subject_id: chapter.subject_id,
        chapter_name: chapter_name.trim(),
        chapter_id: { $ne: chapterId },
        school_id: teacherSchoolId
      });
      if (existing) {
        return res.status(400).json({ message: 'Chapter with this name already exists' });
      }
      chapter.chapter_name = chapter_name.trim();
    }

    if (chapter_number !== undefined) chapter.chapter_number = chapter_number;
    if (description !== undefined) chapter.description = description;

    await chapter.save();

    res.status(200).json({ message: 'Chapter updated successfully', chapter });

  } catch (error) {
    console.error('Update chapter error:', error);
    res.status(500).json({ message: 'Failed to update chapter' });
  }
});

// Delete chapter
router.delete('/:chapterId', verifyTeacherAuth, async (req, res) => {
  try {
    const { chapterId } = req.params;
    const { teacherId, teacherSchoolId } = req;

    const chapter = await Chapter.findOne({
      chapter_id: chapterId,
      school_id: teacherSchoolId
    });

    if (!chapter) {
      return res.status(404).json({ message: 'Chapter not found' });
    }

    // Verify teacher owns the subject
    const subject = await Subject.findOne({
      subject_id: chapter.subject_id,
      teacher_id: teacherId,
      school_id: teacherSchoolId
    });

    if (!subject) {
      return res.status(403).json({ message: 'You are not authorized to delete this chapter' });
    }

    // Delete all topics in this chapter
    await Topic.deleteMany({ chapter_id: chapterId });

    // Delete chapter
    await Chapter.deleteOne({ chapter_id: chapterId });

    res.status(200).json({ message: 'Chapter and its topics deleted successfully' });

  } catch (error) {
    console.error('Delete chapter error:', error);
    res.status(500).json({ message: 'Failed to delete chapter' });
  }
});

module.exports = router;

