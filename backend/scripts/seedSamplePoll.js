const mongoose = require('mongoose');
const Topic = require('../models/Topic');
const User = require('../models/User');

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/urbanpulse');

  // Find any user to use as voter
  const users = await User.find().limit(2);
  if (users.length < 2) {
    console.error('Need at least 2 users in the database to seed poll votes.');
    process.exit(1);
  }

  const topic = new Topic({
    title: 'Sample Analytics Poll',
    description: 'This is a seeded poll for analytics dashboard testing.',
    createdBy: users[0]._id,
    poll: {
      question: 'Which feature do you want next?',
      options: [
        { text: 'Dark Mode', votes: [{ user: users[0]._id }] },
        { text: 'Mobile App', votes: [{ user: users[1]._id }] },
        { text: 'More Analytics', votes: [] }
      ]
    },
    comments: [],
  });

  await topic.save();
  console.log('Sample poll topic created with votes.');
  process.exit(0);
}

seed();