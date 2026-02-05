# PrismLearn Backend API

Backend API server for PrismLearn application built with Node.js and Express.

## Features

- User authentication (register/login)
- JWT token-based authentication
- PostgreSQL database
- Password hashing with bcrypt
- CORS enabled for Angular frontend
- Environment-based configuration

## Prerequisites

- Node.js (v14 or higher)
- MongoDB (v4.4 or higher) - Local installation or MongoDB Atlas account
- npm or yarn

## Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up environment variables:**
   ```bash
   cp .env.example .env
   ```
   
   Then edit `.env` with your MongoDB connection:
   
   **For Local MongoDB:**
   ```env
   PORT=3000
   JWT_SECRET=your-super-secret-jwt-key
   DB_HOST=localhost
   DB_PORT=27017
   DB_NAME=prismlearn
   ```
   
   **For MongoDB Atlas (Cloud):**
   ```env
   PORT=3000
   JWT_SECRET=your-super-secret-jwt-key
   MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/prismlearn?retryWrites=true&w=majority
   ```

3. **Set up MongoDB:**
   
   **Option A: Local MongoDB**
   - Install MongoDB locally: https://www.mongodb.com/try/download/community
   - Start MongoDB service
   - Run: `npm run init-db` (optional, just tests connection)
   
   **Option B: MongoDB Atlas (Cloud)**
   - Create free account at https://www.mongodb.com/cloud/atlas
   - Create a cluster and get connection string
   - Add connection string to `.env` as `MONGODB_URI`
   
   **Note:** The users collection will be created automatically when the first user registers.

## Running the Server

### Development mode (with auto-reload):
```bash
npm run dev
```

### Production mode:
```bash
npm start
```

The server will start on `http://localhost:3000` (or the PORT specified in `.env`)

## API Endpoints

### Health Check
- **GET** `/health` - Check if server is running

### Authentication

#### Register
- **POST** `/api/auth/register`
  ```json
  {
    "name": "John Doe",
    "email": "john@example.com",
    "password": "password123",
    "role": "student",
    "class_id": "class_123",
    "session_id": "session_2024",
    "school_id": "school_456"
  }
  ```

#### Login
- **POST** `/api/auth/login`
  ```json
  {
    "email": "john@example.com",
    "password": "password123"
  }
  ```

#### Get Current User
- **GET** `/api/auth/me`
  - Requires Authorization header: `Bearer <token>`

## Response Format

### Success Response
```json
{
  "user": {
    "user_id": "user_123",
    "name": "John Doe",
    "email": "john@example.com",
    "role": "student",
    "class_id": "class_123",
    "session_id": "session_2024",
    "school_id": "school_456",
    "created_at": "2024-01-01T00:00:00.000Z"
  },
  "token": "jwt_token_here",
  "message": "Success message"
}
```

### Error Response
```json
{
  "message": "Error message"
}
```

## Database Schema

### users collection (MongoDB)
- `user_id` (String, Unique, Indexed) - Unique user identifier
- `name` (String, Required) - User's full name
- `email` (String, Unique, Required, Indexed) - User's email address
- `password` (String, Required) - Hashed password (bcrypt)
- `role` (String, Required, Enum, Indexed) - User role: teacher, management, director, student, or parent
- `class_id` (String, Optional, Indexed) - Optional class identifier
- `session_id` (String, Optional) - Optional session identifier
- `school_id` (String, Optional, Indexed) - Optional school identifier
- `created_at` (Date, Default: Date.now) - Account creation timestamp

**Indexes:**
- `email` - For fast email lookups
- `role` - For role-based queries
- `class_id` - For class-based queries
- `school_id` - For school-based queries

## Security Notes

1. **JWT Secret**: Change the `JWT_SECRET` in production to a strong, random string
2. **Password Hashing**: Passwords are hashed using bcrypt with 10 salt rounds
3. **CORS**: Configured to allow requests from Angular frontend
4. **Environment Variables**: Never commit `.env` file to version control

## Troubleshooting

### Database Connection Error
- Ensure MongoDB is running (if using local MongoDB)
- Check MongoDB connection string in `.env`
- For MongoDB Atlas: Verify network access and credentials
- Test connection: `npm run init-db`

### Port Already in Use
- Change `PORT` in `.env` file
- Or kill the process using the port

### Module Not Found
- Run `npm install` to install dependencies

## Development

To use nodemon for auto-reload during development:
```bash
npm run dev
```

Make sure to install nodemon globally or it's in devDependencies.

