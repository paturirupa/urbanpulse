require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function resetAdminPassword() {
  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI environment variable is required');
    }

    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

    const adminEmail = process.env.DEFAULT_ADMIN_EMAIL || 'admin@local.test';
    const newPassword = process.env.NEW_ADMIN_PASSWORD || 'NewSecurePassword123!';

    const adminUser = await User.findOne({ email: adminEmail });
    
    if (!adminUser) {
      console.error('❌ Admin user not found');
      process.exit(1);
    }

    // Update password and clear mustChangePassword flag
    adminUser.password = newPassword;
    adminUser.mustChangePassword = false;
    await adminUser.save();

    console.log(`✅ Admin password reset successfully for: ${adminEmail}`);
    console.log(`🔐 New password: ${newPassword}`);

  } catch (error) {
    console.error('❌ Error resetting admin password:', error.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
}

resetAdminPassword(); 