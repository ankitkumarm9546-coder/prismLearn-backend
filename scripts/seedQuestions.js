/**
 * Simple script to seed demo questions into MongoDB for:
 *  Subject:  Maths
 *  Chapter:  Area
 *  Topic:    Rectangle
 *
 * Usage (from backend folder):
 *   node scripts/seedQuestions.js
 *
 * Make sure your .env (MongoDB connection) is configured and
 * that you already have:
 *  - a Subject with subject_name = 'Maths'
 *  - a Chapter with chapter_name = 'Area' under that subject
 *  - a Topic with topic_name = 'Rectangle' under that chapter
 */

require('dotenv').config();

const { connectDB, mongoose } = require('../config/database');
const User = require('../models/User');
const Subject = require('../models/Subject');
const Chapter = require('../models/Chapter');
const Topic = require('../models/Topic');
const Question = require('../models/Question');

// Utility to generate IDs similar to engine
const generateId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

async function seedQuestions() {
  try {
    await connectDB();

    console.log('🔍 Looking for Maths / Area / Rectangle hierarchy...');

    // Find a Maths subject (any school)
    const subject = await Subject.findOne({ subject_name: 'Maths' });
    if (!subject) {
      console.error('❌ Subject "Maths" not found. Please create it first.');
      return;
    }

    // Find chapter "Area" under this subject
    const chapter = await Chapter.findOne({
      subject_id: subject.subject_id,
      chapter_name: 'Area'
    });

    if (!chapter) {
      console.error('❌ Chapter "Area" not found under Maths. Please create it first.');
      return;
    }

    // Find topic "Rectangle" under this chapter (case-insensitive)
    let topic = await Topic.findOne({
      chapter_id: chapter.chapter_id,
      topic_name: { $regex: /^rectangle$/i }
    });

    if (!topic) {
      // List existing topics for this chapter
      const existingTopics = await Topic.find({ chapter_id: chapter.chapter_id });
      console.log(`\n📋 Existing topics for chapter "Area":`);
      existingTopics.forEach(t => console.log(`   - ${t.topic_name} (ID: ${t.topic_id})`));
      
      if (existingTopics.length === 0) {
        console.log('   (No topics found)');
      }
      
      console.log('\n💡 Options:');
      console.log('   1. Create the topic "Rectangle" in your teacher dashboard first');
      console.log('   2. Or update this script to use an existing topic name');
      console.log('   3. Or I can create the topic automatically - would you like that? (y/n)');
      
      // For now, let's try to create it automatically
      console.log('\n🔧 Attempting to create topic "Rectangle" automatically...');
      
      const topicId = generateId('TOPIC');
      topic = new Topic({
        topic_id: topicId,
        chapter_id: chapter.chapter_id,
        topic_name: 'Rectangle',
        topic_order: 1,
        content: 'Learn about calculating the area of rectangles',
        created_by: teacherId
      });
      
      await topic.save();
      console.log(`✅ Created topic "Rectangle" with ID: ${topicId}`);
    }

    const schoolId = subject.school_id;
    if (!schoolId) {
      console.error('❌ subject.school_id is empty. Make sure your Maths subject is linked to a school.');
      return;
    }

    // Try to infer a teacher user for created_by (optional)
    const teacher = await User.findOne({ school_id: schoolId, role: 'teacher' });
    const teacherId = teacher ? teacher.user_id : 'system';

    // Check if we already have questions for this topic
    const existingCount = await Question.countDocuments({
      school_id: schoolId,
      class_id: subject.class_section_id,
      subject_id: subject.subject_id,
      chapter_id: chapter.chapter_id,
      topic_id: topic.topic_id
    });

    if (existingCount > 0) {
      console.log(`ℹ️ Questions already exist for this topic. Count = ${existingCount}`);
      return;
    }

    console.log('✅ Found hierarchy. Seeding demo questions for Maths -> Area -> Rectangle...');

    const baseData = {
      school_id: schoolId,
      class_id: subject.class_section_id,
      subject_id: subject.subject_id,
      chapter_id: chapter.chapter_id,
      topic_id: topic.topic_id,
      created_by: teacherId
    };

    const now = new Date();

    const questions = [
      {
        question_id: generateId('Q'),
        question_text: 'Find the area of a rectangle with length 5 cm and breadth 3 cm.',
        options: ['8 cm²', '15 cm²', '10 cm²', '5 cm²'],
        correct_answer: '15 cm²',
        difficulty: 'easy',
        max_score: 1,
        created_at: now,
        updated_at: now
      },
      {
        question_id: generateId('Q'),
        question_text: 'A rectangle has an area of 48 cm² and length 8 cm. What is its breadth?',
        options: ['4 cm', '5 cm', '6 cm', '8 cm'],
        correct_answer: '6 cm',
        difficulty: 'easy',
        max_score: 1,
        created_at: now,
        updated_at: now
      },
      {
        question_id: generateId('Q'),
        question_text: 'The length of a rectangle is twice its breadth. If the area is 98 cm², find the length.',
        options: ['7 cm', '14 cm', '21 cm', '28 cm'],
        correct_answer: '14 cm',
        difficulty: 'medium',
        max_score: 2,
        created_at: now,
        updated_at: now
      }
    ];

    await Question.insertMany(
      questions.map(q => ({
        ...q,
        ...baseData
      }))
    );

    console.log('✅ Seeded demo questions successfully:');
    console.log(`   Subject ID : ${subject.subject_id}`);
    console.log(`   Chapter ID : ${chapter.chapter_id}`);
    console.log(`   Topic ID   : ${topic.topic_id}`);
    console.log(`   Questions  : ${questions.length}`);
  } catch (error) {
    console.error('❌ Error seeding questions:', error);
  } finally {
    await mongoose.connection.close();
    process.exit(0);
  }
}

seedQuestions();


