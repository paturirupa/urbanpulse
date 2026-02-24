require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

// Default fallback credentials (only for development)
const DEFAULT_ADMIN_EMAIL = 'admin@local.test';
const DEFAULT_ADMIN_PASSWORD = 'ChangeMe123!';

async function seedAdmin() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI environment variable is required');
    }

    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

    // Get admin credentials from environment
    const adminEmail = process.env.DEFAULT_ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL;
    const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;

    // Security check for fallback credentials
    if (process.env.NODE_ENV !== 'development' && 
        (adminEmail === DEFAULT_ADMIN_EMAIL || adminPassword === DEFAULT_ADMIN_PASSWORD)) {
      console.warn('⚠️  WARNING: Using fallback admin credentials in non-development environment!');
      console.warn('⚠️  Please set DEFAULT_ADMIN_EMAIL and DEFAULT_ADMIN_PASSWORD in your .env file');
      
      if (!process.env.ALLOW_FALLBACK_CREDENTIALS) {
        console.error('❌ Aborting: Set ALLOW_FALLBACK_CREDENTIALS=true to override this safety check');
        process.exit(1);
      }
    }

    // Check if admin user already exists
    let adminUser = await User.findOne({ email: adminEmail });

    if (adminUser) {
      // Update existing admin user
      adminUser.role = 'admin';
      adminUser.isEmailVerified = true;
      adminUser.isActive = true;
      adminUser.mustChangePassword = true;
      
      // Only update password if it's different (to avoid unnecessary hashing)
      if (adminPassword !== DEFAULT_ADMIN_PASSWORD || process.env.FORCE_PASSWORD_UPDATE === 'true') {
        adminUser.password = adminPassword;
      }
      
      await adminUser.save();
      console.log(`✅ Updated existing admin: ${adminEmail}`);
    } else {
      // Create new admin user
      adminUser = new User({
        username: 'admin',
        email: adminEmail,
        password: adminPassword,
        role: 'admin',
        isEmailVerified: true,
        isActive: true,
        mustChangePassword: true,
        dateOfBirth: new Date('1990-01-01'), // Default date for admin
        profile: {
          firstName: 'Admin',
          lastName: 'User'
        }
      });

      await adminUser.save();
      console.log(`✅ Created default admin: ${adminEmail}`);
    }

    console.log('🎉 Admin seeding completed successfully!');
    console.log(`📧 Admin email: ${adminEmail}`);
    console.log('🔐 Admin will be prompted to change password on first login');

  } catch (error) {
    console.error('❌ Error seeding admin:', error.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
}

// Run the seeding function
seedAdmin(); 