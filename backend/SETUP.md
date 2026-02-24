# UrbanPulse Backend Setup Guide

This guide covers the complete setup of the UrbanPulse civic engagement backend with all advanced features including AI/ML classification, real-time alerts, file uploads, and admin functionality.

## Prerequisites

- Node.js 16+ and npm
- MongoDB 4.4+
- Git

## Quick Start

1. **Clone and install dependencies:**
   ```bash
   cd backend
   npm install
   ```

2. **Set up environment variables:**
   ```bash
   cp env.example .env
   # Edit .env with your configuration
   ```

3. **Seed the admin user:**
   ```bash
   npm run seed:admin
   ```

4. **Start the server:**
   ```bash
   npm run dev
   ```

## Environment Configuration

### Required Variables

```env
# Server Configuration
PORT=5000
NODE_ENV=development

# MongoDB Configuration
MONGODB_URI=mongodb://localhost:27017/urbanpulse

# JWT Configuration
JWT_SECRET=your_super_secret_jwt_key_here_change_in_production
JWT_EXPIRE=30d

# Admin Configuration (REQUIRED for production)
DEFAULT_ADMIN_EMAIL=admin@yourdomain.com
DEFAULT_ADMIN_PASSWORD=SuperSecret!234
ALLOW_FALLBACK_CREDENTIALS=false
```

### Optional External Services

#### AI/ML Classification
```env
ML_CLASSIFICATION_ENDPOINT=https://your-ml-service.com/classify
ML_API_KEY=your_ml_api_key
```

#### Audio Transcription
```env
TRANSCRIPTION_API_ENDPOINT=https://api.assemblyai.com/v2/transcript
TRANSCRIPTION_API_KEY=your_assemblyai_key
TRANSCRIPTION_PROVIDER=assemblyai
```

#### Air Quality APIs
```env
AIR_QUALITY_API_URL=https://api.iqair.com
AIR_QUALITY_API_KEY=your_iqair_api_key
AIR_QUALITY_PROVIDER=iqair
```

#### Traffic APIs
```env
TRAFFIC_API_URL=https://api.tomtom.com/traffic/services/4
TRAFFIC_API_KEY=your_tomtom_api_key
TRAFFIC_PROVIDER=tomtom
```

## Admin Setup

### Creating the Default Admin

The system includes a secure admin seeding script that creates the default administrator:

```bash
npm run seed:admin
```

**Security Features:**
- Uses environment variables for credentials
- Fallback credentials only work in development
- Forces password change on first login
- Logs only safe information

### Admin Login Flow

1. **First Login:** Admin will be prompted to change password
2. **Password Change:** Use `/api/auth/change-password` endpoint
3. **Normal Access:** After password change, full admin access granted

### Admin Capabilities

- Issue management and classification
- User role management
- Alert creation and management
- Community content moderation
- Analytics and reporting

## File Upload Configuration

### Local Storage Setup

The system supports local file storage for images and audio:

```env
UPLOAD_PATH=./uploads
MAX_FILE_SIZE=5242880
BASE_URL=http://localhost:5000
```

### Supported File Types

**Images:** JPEG, PNG, GIF, WebP (max 5MB)
**Audio:** WAV, MP3, OGG, WebM (max 5MB)

### File Structure

```
uploads/
├── images/
│   ├── images-1234567890-123456789.jpg
│   └── ...
└── audio/
    ├── audio-1234567890-123456789.wav
    └── ...
```

## AI/ML Classification

### Configuration

The system provides a pluggable AI/ML classification interface:

```env
ML_CLASSIFICATION_ENDPOINT=https://your-ml-service.com/classify
ML_API_KEY=your_ml_api_key
```

### Fallback Rule-Based Classification

If no ML service is configured, the system uses intelligent rule-based classification:

- **Severity Detection:** Keywords like "emergency", "danger", "hazard"
- **Issue Type Classification:** Infrastructure, safety, environment, etc.
- **Priority Scoring:** Based on severity, location density, and recency
- **Location Density:** Considers nearby similar issues

### Classification Features

- Automatic classification on issue creation
- Batch reclassification of existing issues
- Confidence scoring
- Pluggable ML model interface

## Real-Time Alerts

### External API Integration

The system integrates with external APIs for real-time data:

#### Air Quality (IQAir/OpenAQ)
```env
AIR_QUALITY_API_URL=https://api.iqair.com
AIR_QUALITY_API_KEY=your_iqair_api_key
AIR_QUALITY_PROVIDER=iqair
```

#### Traffic (TomTom/Google)
```env
TRAFFIC_API_URL=https://api.tomtom.com/traffic/services/4
TRAFFIC_API_KEY=your_tomtom_api_key
TRAFFIC_PROVIDER=tomtom
```

### Alert Types

- **Air Quality:** AQI-based alerts with severity levels
- **Traffic:** Congestion alerts with real-time updates
- **Weather:** Weather-related alerts
- **Admin Created:** Custom alerts by administrators
- **System:** Automated system alerts

### Alert Management

- Automatic creation from API data
- Manual creation by admins
- Expiration handling
- Location-based filtering
- Severity-based prioritization

## Audio Transcription

### Configuration

```env
TRANSCRIPTION_API_ENDPOINT=https://api.assemblyai.com/v2/transcript
TRANSCRIPTION_API_KEY=your_assemblyai_key
TRANSCRIPTION_PROVIDER=assemblyai
```

### Supported Providers

- **AssemblyAI:** Professional transcription service
- **OpenAI Whisper:** High-quality speech recognition
- **Generic:** Custom transcription services

### Features

- Automatic transcription on audio upload
- Status tracking (pending, completed, failed)
- Fallback mock transcription for development
- Multiple language support

## Community Features

### Polls

- Dynamic poll creation with multiple options
- Vote tracking and prevention of duplicates
- Location-based polls
- Category-based organization
- Real-time results

### Events

- Event creation with RSVP functionality
- Location-based event discovery
- Capacity management
- Co-organizer support
- Contact information and venue details

### Forums (Coming Soon)

- Threaded discussions
- Upvoting/downvoting
- Moderation tools
- Engagement tracking

## API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/change-password` - Password change (for admin)
- `GET /api/auth/me` - Get current user

### Issues
- `POST /api/issues` - Create issue (with file uploads)
- `GET /api/issues` - Get issues with filters
- `GET /api/issues/:id` - Get specific issue
- `PUT /api/issues/:id` - Update issue

### Admin
- `GET /api/admin/issues` - Admin issue management
- `POST /api/admin/alerts` - Create alerts
- `GET /api/admin/users` - User management
- `PUT /api/admin/users/:id/role` - Update user roles

### Community
- `POST /api/polls` - Create polls
- `POST /api/polls/:id/vote` - Vote on polls
- `GET /api/events` - Get events
- `POST /api/events/:id/rsvp` - RSVP to events

### Alerts
- `GET /api/alerts` - Get active alerts
- `GET /api/alerts/nearby` - Get alerts near location

## Security Features

### Authentication & Authorization
- JWT-based authentication
- Role-based access control (user, moderator, admin)
- Password hashing with bcrypt
- Forced password change for new admins

### File Upload Security
- File type validation
- Size limits
- Secure filename generation
- Path traversal protection

### API Security
- Rate limiting
- Input validation
- CORS configuration
- Helmet security headers

## Development vs Production

### Development
- Fallback admin credentials allowed
- Mock transcription service
- Local file storage
- Detailed error logging

### Production
- Environment-specific admin credentials required
- Real external API integration
- Cloud storage recommended
- Minimal error logging
- HTTPS required

## Monitoring & Logging

### Log Levels
- **Error:** System errors and failures
- **Warn:** Security warnings and fallbacks
- **Info:** General system information
- **Debug:** Detailed debugging information

### Key Metrics
- Issue creation and resolution rates
- User engagement statistics
- API response times
- Error rates and types

## Troubleshooting

### Common Issues

1. **Admin seeding fails:**
   - Check MongoDB connection
   - Verify environment variables
   - Ensure unique admin email

2. **File uploads fail:**
   - Check upload directory permissions
   - Verify file size limits
   - Check file type restrictions

3. **External APIs not working:**
   - Verify API keys and endpoints
   - Check network connectivity
   - Review API rate limits

4. **Classification not working:**
   - Check ML service configuration
   - Verify fallback classification is enabled
   - Review issue data format

### Debug Mode

Enable debug logging:
```env
NODE_ENV=development
DEBUG=urbanpulse:*
```

## Performance Optimization

### Database Indexes
- Geospatial indexes for location queries
- Compound indexes for common filters
- Text indexes for search functionality

### Caching
- Redis recommended for session storage
- API response caching for external services
- Static file caching

### File Storage
- CDN recommended for production
- Image compression and optimization
- Audio file optimization

## Deployment

### Docker (Recommended)
```dockerfile
FROM node:16-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 5000
CMD ["npm", "start"]
```

### Environment-Specific Configs
- Development: Local MongoDB, mock services
- Staging: Staging APIs, test data
- Production: Production APIs, real data

## Support

For issues and questions:
1. Check the troubleshooting section
2. Review API documentation
3. Check server logs
4. Contact the development team

## License

MIT License - see LICENSE file for details. 