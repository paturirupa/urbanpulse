const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const { spawn } = require('child_process');
const path = require('path');
require('dotenv').config();

const weatherRoutes = require('./routes/weather');
const pollAnalyticsRoutes = require('./routes/pollAnalytics');
const { startAQINotificationJob } = require('./jobs/aqiNotification');

// ── Auto-start Flask ML API ───────────────────────────────────────────────────
const flaskScript = path.join(__dirname, '..', 'ml-model', 'app.py');
const flask = spawn('python', [flaskScript], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
flask.stdout.on('data', d => process.stdout.write(`[Flask] ${d}`));
flask.stderr.on('data', d => process.stderr.write(`[Flask] ${d}`));
flask.on('error', () => console.warn('[Flask] Could not start — ML classification will use category fallback'));
flask.on('exit', code => { if (code !== null) console.warn(`[Flask] Exited with code ${code}`); });
// Kill Flask when Node exits
process.on('exit',    () => flask.kill());
process.on('SIGINT',  () => { flask.kill(); process.exit(); });
process.on('SIGTERM', () => { flask.kill(); process.exit(); });


const app = express();

// If running behind a proxy (nginx, docker, or cloud), enable trust proxy
// so express and express-rate-limit can correctly read client IPs from X-Forwarded-For.
// In development on localhost this is safe and avoids a validation error seen when
// X-Forwarded-For is present but trust proxy is false.
app.set('trust proxy', true);


// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const issueRoutes = require('./routes/issues');
const pollRoutes = require('./routes/polls');
const eventRoutes = require('./routes/events');
const alertRoutes = require('./routes/alerts');
const adminRoutes = require('./routes/admin');
const topicRoutes = require('./routes/topics');
const analyticsRoutes = require('./routes/analytics');
const { router: subscriptionRoutes } = require('./routes/subscriptions');



// Import middleware
const { errorHandler } = require('./middleware/errorHandler');

// Swagger configuration
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'UrbanPulse API',
      version: '1.0.0',
      description: 'Smart Lifestyle & Civic Engagement Platform API',
    },
    servers: [
      {
        url: `http://localhost:${process.env.PORT || 5000}`,
        description: 'Development server',
      },
    ],
  },
  apis: ['./routes/*.js'],
};

const specs = swaggerJsdoc(swaggerOptions);

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
  // Use req.ip as the key so rate-limiting works consistently when behind proxies
  keyGenerator: (req /*, res */) => {
    return req.ip || req.connection?.remoteAddress || '';
  },
});

// Middleware
app.use(helmet());
app.use(compression());
app.use(morgan('combined'));
app.use(limiter);
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files
app.use('/uploads', express.static('uploads'));

// API Documentation
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(specs));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/issues', issueRoutes);
app.use('/api/polls', pollRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/topics', topicRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/subscriptions', subscriptionRoutes);

// Weather details and alerts
app.use('/api/weather', weatherRoutes);

// Register poll analytics route after all other routes
app.use('/api/poll-analytics', pollAnalyticsRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    message: 'UrbanPulse API is running',
    timestamp: new Date().toISOString(),
  });
});

// Error handling middleware
app.use(errorHandler);

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

// Database connection
mongoose
  .connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/urbanpulse')
  .then(() => {
    console.log('✅ Connected to MongoDB');
    startAQINotificationJob();
  })
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err);
    process.exit(1);
  });

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📚 API Documentation: http://localhost:${PORT}/api/docs`);
});

module.exports = app; 