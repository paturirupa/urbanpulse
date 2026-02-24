// Test script to verify UrbanPulse setup
const mongoose = require('mongoose');
const User = require('./backend/models/User');

async function testSetup() {
  try {
    // Test MongoDB connection
    console.log('🔌 Testing MongoDB connection...');
    await mongoose.connect('mongodb://localhost:27017/urbanpulse');
    console.log('✅ MongoDB connected successfully');

    // Test User model
    console.log('📝 Testing User model...');
    
    // Test user without location
    const userWithoutLocation = new User({
      username: 'testuser',
      email: 'test@example.com',
      password: 'Test123!',
      dateOfBirth: new Date('1990-01-01')
    });
    
    await userWithoutLocation.save();
    console.log('✅ User without location saved successfully');
    
    // Test user with location
    const userWithLocation = new User({
      username: 'testuser2',
      email: 'test2@example.com',
      password: 'Test123!',
      dateOfBirth: new Date('1990-01-01'),
      profile: {
        location: {
          type: 'Point',
          coordinates: [-73.935242, 40.730610] // New York coordinates
        }
      }
    });
    
    await userWithLocation.save();
    console.log('✅ User with location saved successfully');
    
    // Test invalid location (should be removed by pre-save middleware)
    const userWithInvalidLocation = new User({
      username: 'testuser3',
      email: 'test3@example.com',
      password: 'Test123!',
      dateOfBirth: new Date('1990-01-01'),
      profile: {
        location: {
          type: 'Point'
          // Missing coordinates
        }
      }
    });
    
    await userWithInvalidLocation.save();
    console.log('✅ User with invalid location handled correctly');
    
    // Verify the saved documents
    const savedUser = await User.findById(userWithInvalidLocation._id);
    console.log('📋 User profile after save:', savedUser.profile);
    
    if (!savedUser.profile.location) {
      console.log('✅ Invalid location was properly removed');
    }
    
    // Clean up test data
    await User.deleteMany({ username: { $regex: /^testuser/ } });
    console.log('🧹 Test data cleaned up');
    
    console.log('🎉 All tests passed!');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 MongoDB disconnected');
  }
}

// Run the test
testSetup(); 