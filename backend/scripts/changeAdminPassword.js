require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function changeAdminPassword() {
  await mongoose.connect(process.env.MONGODB_URI);
  const admin = await User.findOne({ email: process.env.DEFAULT_ADMIN_EMAIL });
  if (!admin) {
    console.error('Admin user not found.');
    await mongoose.disconnect();
    return;
  }
  admin.password = 'SuperSecret!234';
  admin.mustChangePassword = false;
  await admin.save();
  console.log('Admin password set to SuperSecret!234 (hashed) and mustChangePassword set to false.');
  await mongoose.disconnect();
}

changeAdminPassword();
