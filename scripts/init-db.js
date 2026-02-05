const mongoose = require('mongoose');
require('dotenv').config();

// MongoDB connection string
const getConnectionString = () => {
  if (process.env.MONGODB_URI) {
    return process.env.MONGODB_URI;
  }
  
  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || 27017;
  const database = process.env.DB_NAME || 'prismlearn';
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;
  
  if (user && password) {
    return `mongodb://${user}:${password}@${host}:${port}/${database}?authSource=admin`;
  }
  
  return `mongodb://${host}:${port}/${database}`;
};

async function initDatabase() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    
    const connectionString = getConnectionString();
    await mongoose.connect(connectionString);
    
    console.log('✅ Connected to MongoDB');
    
    // Import User model to ensure schema is registered
    require('../models/User');
    
    // Check if users collection exists and has documents
    const User = mongoose.model('User');
    const userCount = await User.countDocuments();
    
    console.log(`📊 Users in database: ${userCount}`);
    console.log('✅ Database initialization complete!');
    console.log('💡 The users collection will be created automatically when first user is registered.');
    
    await mongoose.connection.close();
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Error initializing database:', error);
    process.exit(1);
  }
}

initDatabase();
