const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const School = require('../models/School');
const User = require('../models/User');
const router = express.Router();

// Generate unique school ID
const generateSchoolId = () => {
  return `school_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

// Register new school
router.post('/register', async (req, res) => {
  try {
    const { 
      school_name, 
      email, 
      password, 
      address, 
      phone, 
      principal_name, 
      established_year 
    } = req.body;

    // Validate required fields
    if (!school_name || !email || !password) {
      return res.status(400).json({ 
        message: 'Missing required fields: school_name, email, and password are required' 
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: 'Invalid email format' });
    }

    // Validate password length
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    // Check if email already exists
    const existingSchool = await School.findOne({ email: email.toLowerCase().trim() });

    if (existingSchool) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    // Hash password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Generate school_id
    const school_id = generateSchoolId();

    // Create school document
    const schoolData = {
      school_id,
      school_name: school_name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      address: address ? address.trim() : null,
      phone: phone ? phone.trim() : null,
      principal_name: principal_name ? principal_name.trim() : null,
      established_year: established_year || null
    };

    // Save school to database
    const school = await School.create(schoolData);

    // Generate JWT token
    const token = jwt.sign(
      { 
        school_id: school.school_id, 
        email: school.email,
        type: 'school'
      },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.status(201).json({
      school: school.toJSON(),
      token: token,
      message: 'School registered successfully'
    });

  } catch (error) {
    console.error('School registration error:', error);
    res.status(500).json({ 
      message: 'Server error during registration',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Login school
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate required fields
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    // Find school by email
    const school = await School.findOne({ email: email.toLowerCase().trim() });

    if (!school) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // Check if school is active
    if (!school.is_active) {
      return res.status(403).json({ message: 'School account is deactivated' });
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, school.password);

    if (!isValidPassword) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // Convert to JSON to remove password
    const schoolObject = school.toJSON();

    // Generate JWT token
    const token = jwt.sign(
      { 
        school_id: school.school_id, 
        email: school.email,
        type: 'school'
      },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.status(200).json({
      school: schoolObject,
      token: token,
      message: 'Login successful'
    });

  } catch (error) {
    console.error('School login error:', error);
    res.status(500).json({ 
      message: 'Server error during login',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get current school (protected route)
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({ message: 'Access token required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    
    if (decoded.type !== 'school') {
      return res.status(403).json({ message: 'Invalid token type' });
    }
    
    const school = await School.findOne({ school_id: decoded.school_id });

    if (!school) {
      return res.status(404).json({ message: 'School not found' });
    }

    res.status(200).json({ school: school.toJSON() });

  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(403).json({ message: 'Invalid token' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(403).json({ message: 'Token expired' });
    }
    console.error('Get school error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get users for a school (protected route)
router.get('/:schoolId/users', async (req, res) => {
  try {
    const { schoolId } = req.params;
    
    // Get token from header (support both 'x-auth-token' and 'Authorization' header)
    const token = req.headers['x-auth-token'] || (req.headers['authorization'] && req.headers['authorization'].split(' ')[1]);

    if (!token) {
      return res.status(401).json({ message: 'Access token required' });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    
    if (decoded.type !== 'school') {
      return res.status(403).json({ message: 'Invalid token type' });
    }

    // Verify that the school_id in token matches the requested school_id
    if (decoded.school_id !== schoolId) {
      return res.status(403).json({ message: 'Access denied. You can only view users for your own school.' });
    }

    // Find all users for this school
    const users = await User.find({ school_id: schoolId })
      .select('-password') // Exclude password from response
      .sort({ created_at: -1 }); // Sort by creation date, newest first

    res.status(200).json(users);

  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(403).json({ message: 'Invalid token' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(403).json({ message: 'Token expired' });
    }
    console.error('Get school users error:', error);
    res.status(500).json({ 
      message: 'Server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

module.exports = router;

