const express = require('express');
const router = express.Router();
const Topic = require('../models/Topic');
const Chapter = require('../models/Chapter');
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

// Create Topic
router.post('/', verifyTeacherAuth, async (req, res) => {
  try {
    const { chapter_id, topic_name, topic_number, description, content } = req.body;
    const { teacherId, teacherSchoolId } = req;

    if (!chapter_id || !topic_name) {
      return res.status(400).json({ message: 'Chapter ID and Topic Name are required' });
    }

    // Verify chapter exists and teacher owns the subject
    const chapter = await Chapter.findOne({
      chapter_id: chapter_id,
      school_id: teacherSchoolId
    });

    if (!chapter) {
      return res.status(404).json({ message: 'Chapter not found' });
    }

    // Verify teacher is assigned to the subject
    const subject = await Subject.findOne({
      subject_id: chapter.subject_id,
      school_id: teacherSchoolId,
      teacher_id: teacherId
    });

    if (!subject) {
      return res.status(403).json({ message: 'You are not assigned to this subject' });
    }

    // Check if topic already exists
    const existingTopic = await Topic.findOne({
      chapter_id: chapter_id,
      topic_name: topic_name.trim(),
      school_id: teacherSchoolId
    });

    if (existingTopic) {
      return res.status(400).json({ message: 'Topic with this name already exists in this chapter' });
    }

    const topic_id = `TOPIC_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const newTopic = new Topic({
      topic_id,
      chapter_id,
      subject_id: chapter.subject_id,
      school_id: teacherSchoolId,
      topic_name: topic_name.trim(),
      topic_number: topic_number || null,
      description: description || null,
      content: content || null,
      created_by: teacherId
    });

    await newTopic.save();

    res.status(201).json({ message: 'Topic created successfully', topic: newTopic });

  } catch (error) {
    console.error('Create topic error:', error);
    res.status(500).json({ message: 'Failed to create topic' });
  }
});

// Get all topics for a chapter
router.get('/chapter/:chapterId', verifyTeacherAuth, async (req, res) => {
  try {
    const { chapterId } = req.params;
    const { teacherId, teacherSchoolId } = req;

    // Verify chapter exists and teacher has access
    const chapter = await Chapter.findOne({
      chapter_id: chapterId,
      school_id: teacherSchoolId
    });

    if (!chapter) {
      return res.status(404).json({ message: 'Chapter not found' });
    }

    // Verify teacher is assigned to the subject
    const subject = await Subject.findOne({
      subject_id: chapter.subject_id,
      teacher_id: teacherId,
      school_id: teacherSchoolId
    });

    if (!subject) {
      return res.status(403).json({ message: 'You are not assigned to this subject' });
    }

    const topics = await Topic.find({
      chapter_id: chapterId,
      school_id: teacherSchoolId
    })
    .sort({ topic_number: 1, topic_name: 1 });

    res.status(200).json({ topics });

  } catch (error) {
    console.error('Get topics error:', error);
    res.status(500).json({ message: 'Failed to fetch topics' });
  }
});

// Get single topic
router.get('/:topicId', verifyTeacherAuth, async (req, res) => {
  try {
    const { topicId } = req.params;
    const { teacherSchoolId } = req;

    const topic = await Topic.findOne({
      topic_id: topicId,
      school_id: teacherSchoolId
    });

    if (!topic) {
      return res.status(404).json({ message: 'Topic not found' });
    }

    res.status(200).json({ topic });

  } catch (error) {
    console.error('Get topic error:', error);
    res.status(500).json({ message: 'Failed to fetch topic' });
  }
});

// Update topic
router.put('/:topicId', verifyTeacherAuth, async (req, res) => {
  try {
    const { topicId } = req.params;
    const { teacherId, teacherSchoolId } = req;
    const { topic_name, topic_number, description, content } = req.body;

    const topic = await Topic.findOne({
      topic_id: topicId,
      school_id: teacherSchoolId
    });

    if (!topic) {
      return res.status(404).json({ message: 'Topic not found' });
    }

    // Verify teacher owns the subject
    const subject = await Subject.findOne({
      subject_id: topic.subject_id,
      teacher_id: teacherId,
      school_id: teacherSchoolId
    });

    if (!subject) {
      return res.status(403).json({ message: 'You are not authorized to update this topic' });
    }

    if (topic_name) {
      // Check for duplicate name
      const existing = await Topic.findOne({
        chapter_id: topic.chapter_id,
        topic_name: topic_name.trim(),
        topic_id: { $ne: topicId },
        school_id: teacherSchoolId
      });
      if (existing) {
        return res.status(400).json({ message: 'Topic with this name already exists in this chapter' });
      }
      topic.topic_name = topic_name.trim();
    }

    if (topic_number !== undefined) topic.topic_number = topic_number;
    if (description !== undefined) topic.description = description;
    if (content !== undefined) topic.content = content;

    await topic.save();

    res.status(200).json({ message: 'Topic updated successfully', topic });

  } catch (error) {
    console.error('Update topic error:', error);
    res.status(500).json({ message: 'Failed to update topic' });
  }
});

// Delete topic
router.delete('/:topicId', verifyTeacherAuth, async (req, res) => {
  try {
    const { topicId } = req.params;
    const { teacherId, teacherSchoolId } = req;

    const topic = await Topic.findOne({
      topic_id: topicId,
      school_id: teacherSchoolId
    });

    if (!topic) {
      return res.status(404).json({ message: 'Topic not found' });
    }

    // Verify teacher owns the subject
    const subject = await Subject.findOne({
      subject_id: topic.subject_id,
      teacher_id: teacherId,
      school_id: teacherSchoolId
    });

    if (!subject) {
      return res.status(403).json({ message: 'You are not authorized to delete this topic' });
    }

    await Topic.deleteOne({ topic_id: topicId });

    res.status(200).json({ message: 'Topic deleted successfully' });

  } catch (error) {
    console.error('Delete topic error:', error);
    res.status(500).json({ message: 'Failed to delete topic' });
  }
});

module.exports = router;

