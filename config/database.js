const mongoose = require('mongoose');
require('dotenv').config();

// MongoDB connection string
const getConnectionString = () => {
  if (process.env.MONGODB_URI) {
    let uri = process.env.MONGODB_URI.trim();
    
    // Check if database name is already in the URI
    // Pattern: mongodb+srv://...@cluster.net/dbname?options or mongodb+srv://...@cluster.net/dbname
    const hasDbName = uri.match(/\.net\/[^\/?]+/);
    
    if (!hasDbName) {
      // No database name in URI, add it
      const dbName = process.env.DB_NAME || 'prismlearn';
      
      // Ensure URI ends with / before adding database name
      if (!uri.endsWith('/') && !uri.includes('?')) {
        uri += '/';
      } else if (uri.endsWith('/')) {
        // Already has trailing slash
      } else if (uri.includes('?')) {
        // Has query params but no db name, insert before ?
        uri = uri.replace('?', `/${dbName}?`);
      } else {
        uri += '/';
      }
      
      // Add database name
      if (!uri.includes('?')) {
        uri += dbName;
      } else {
        // Insert db name before query params
        uri = uri.replace('?', `/${dbName}?`);
      }
      
      // Add default options if not present
      if (!uri.includes('?')) {
        uri += '?retryWrites=true&w=majority';
      } else if (!uri.includes('retryWrites')) {
        uri += '&retryWrites=true&w=majority';
      }
    }
    
    return uri;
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

// Connect to MongoDB
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(getConnectionString(), {
      // Remove deprecated options, use default settings
    });
    
    console.log(`✅ Connected to MongoDB: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);
    process.exit(1);
  }
};

// Handle connection events
mongoose.connection.on('connected', () => {
  console.log('✅ Mongoose connected to MongoDB');
});

mongoose.connection.on('error', (err) => {
  console.error('❌ Mongoose connection error:', err);
});

mongoose.connection.on('disconnected', () => {
  console.log('⚠️ Mongoose disconnected from MongoDB');
});

// Graceful shutdown
process.on('SIGINT', async () => {
  await mongoose.connection.close();
  console.log('MongoDB connection closed through app termination');
  process.exit(0);
});

module.exports = {
  connectDB,
  mongoose
};

