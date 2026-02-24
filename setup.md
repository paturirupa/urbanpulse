# UrbanPulse Setup Guide

## 🚀 Quick Start

### Prerequisites
- Node.js (v16 or higher)
- MongoDB (local or cloud)
- Git

### 1. Clone and Install Dependencies

```bash
# Install root dependencies
npm install

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 2. Environment Configuration

#### Backend (.env)
Create a `.env` file in the `backend/` directory:

```env
# Server Configuration
PORT=5000
NODE_ENV=development

# MongoDB Configuration
MONGODB_URI=mongodb://localhost:27017/urbanpulse

# JWT Configuration
JWT_SECRET=your_super_secret_jwt_key_here_change_in_production
JWT_EXPIRE=30d

# Email Configuration (for email verification)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password

# File Upload Configuration
MAX_FILE_SIZE=5242880
UPLOAD_PATH=./uploads

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# CORS Configuration
CORS_ORIGIN=http://localhost:3000

# API Keys (for external services)
MAP_API_KEY=your_map_api_key
WEATHER_API_KEY=your_weather_api_key
```

#### Frontend (.env)
Create a `.env` file in the `frontend/` directory:

```env
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_MAP_API_KEY=your_map_api_key
```

### 3. Database Setup

#### Option A: Local MongoDB
1. Install MongoDB locally
2. Start MongoDB service
3. Create database: `urbanpulse`

#### Option B: MongoDB Atlas (Cloud)
1. Create account at [MongoDB Atlas](https://www.mongodb.com/atlas)
2. Create a cluster
3. Get connection string
4. Update `MONGODB_URI` in backend `.env`

### 4. Email Configuration (Optional)

For email verification to work:

1. Create a Gmail account or use existing
2. Enable 2-factor authentication
3. Generate App Password
4. Update email settings in backend `.env`

### 5. Start the Application

#### Development Mode
```bash
# From root directory
npm run dev
```

This will start:
- Backend server on http://localhost:5000
- Frontend development server on http://localhost:3000
- API documentation on http://localhost:5000/api/docs

#### Production Mode
```bash
# Build frontend
npm run build

# Start production server
npm start
```

### 6. Access the Application

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:5000/api
- **API Documentation**: http://localhost:5000/api/docs

## 🔐 Default Admin User

To create an admin user, you can either:

1. **Register normally** and manually update the user role in MongoDB:
```javascript
db.users.updateOne(
  { email: "your-email@example.com" },
  { $set: { role: "admin" } }
)
```

2. **Use the demo credentials** (if implemented):
   - Email: demo@urbanpulse.com
   - Password: Demo123!

## 🛠️ Development

### Project Structure
```
urbanpulse/
├── backend/                 # Node.js/Express server
│   ├── controllers/        # Route controllers
│   ├── models/            # MongoDB schemas
│   ├── routes/            # API routes
│   ├── middleware/        # Custom middleware
│   ├── utils/             # Utility functions
│   └── server.js          # Server entry point
├── frontend/              # React application
│   ├── public/           # Static files
│   ├── src/
│   │   ├── components/   # Reusable components
│   │   ├── pages/        # Page components
│   │   ├── services/     # API services
│   │   ├── contexts/     # React contexts
│   │   └── App.js        # Main app component
│   └── package.json
└── package.json          # Root package.json
```

### Available Scripts

#### Root Directory
- `npm run dev` - Start both frontend and backend in development
- `npm run server` - Start only backend server
- `npm run client` - Start only frontend development server
- `npm run install-all` - Install all dependencies
- `npm run build` - Build frontend for production

#### Backend
- `npm run dev` - Start with nodemon (auto-restart)
- `npm start` - Start production server
- `npm test` - Run tests

#### Frontend
- `npm start` - Start development server
- `npm run build` - Build for production
- `npm test` - Run tests

## 🔧 Configuration

### Backend Environment Variables
- `PORT` - Server port (default: 5000)
- `MONGODB_URI` - MongoDB connection string
- `JWT_SECRET` - Secret key for JWT tokens
- `EMAIL_*` - Email configuration for verification
- `CORS_ORIGIN` - Allowed frontend origin

### Frontend Environment Variables
- `REACT_APP_API_URL` - Backend API URL
- `REACT_APP_MAP_API_KEY` - Map service API key

## 🚀 Deployment

### Backend Deployment
1. Set `NODE_ENV=production`
2. Update `MONGODB_URI` to production database
3. Set secure `JWT_SECRET`
4. Configure email settings
5. Deploy to your preferred hosting service

### Frontend Deployment
1. Update `REACT_APP_API_URL` to production backend URL
2. Run `npm run build`
3. Deploy `build/` folder to Netlify, Vercel, or similar

## 🐛 Troubleshooting

### Common Issues

1. **MongoDB Connection Error**
   - Check if MongoDB is running
   - Verify connection string
   - Check network connectivity

2. **Email Not Sending**
   - Verify email credentials
   - Check if 2FA is enabled
   - Use App Password instead of regular password

3. **CORS Errors**
   - Check `CORS_ORIGIN` in backend `.env`
   - Ensure frontend URL matches

4. **JWT Token Issues**
   - Verify `JWT_SECRET` is set
   - Check token expiration settings

### Logs
- Backend logs appear in terminal
- Frontend errors in browser console
- Check MongoDB logs for database issues

## 📚 API Documentation

Once the server is running, visit:
http://localhost:5000/api/docs

This provides interactive API documentation with Swagger UI.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License. 