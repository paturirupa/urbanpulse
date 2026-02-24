/**
 * One-time migration script: backfill gamification stats for all users
 * from existing Issue and Poll data in the database.
 *
 * Run with:  node scripts/backfillStats.js
 * from the backend directory.
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User  = require('../models/User');
const Issue = require('../models/Issue');
const Poll  = require('../models/Poll');

async function run() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/urbanpulse');
  console.log('Connected to MongoDB');

  const users = await User.find({}).select('_id username').lean();
  console.log(`Found ${users.length} users. Starting backfill…\n`);

  let updated = 0;

  for (const u of users) {
    const uid = u._id;

    // Count issues this user reported
    const issuesReported = await Issue.countDocuments({ reportedBy: uid });

    // Count their approved issues (approval bonus)
    const issuesApproved = await Issue.countDocuments({
      reportedBy: uid,
      approvalStatus: 'approved',
    });

    // Count their resolved issues
    const issuesResolved = await Issue.countDocuments({
      reportedBy: uid,
      status: 'Resolved',
    });

    // Count distinct polls this user voted in
    const pollsParticipated = await Poll.countDocuments({
      'options.votes.user': uid,
    });

    // Reputation formula (matches the live increments)
    //  +10 per issue reported
    //  +15 per issue approved
    //  +20 per issue resolved
    //  +5  per poll voted
    const reputation =
      issuesReported   * 10 +
      issuesApproved   * 15 +
      issuesResolved   * 20 +
      pollsParticipated * 5;

    await User.findByIdAndUpdate(uid, {
      $set: {
        'stats.issuesReported':    issuesReported,
        'stats.issuesResolved':    issuesResolved,
        'stats.pollsParticipated': pollsParticipated,
        'stats.reputation':        reputation,
      },
    });

    console.log(
      `  ${u.username.padEnd(20)} ` +
      `reported=${issuesReported}  approved=${issuesApproved}  resolved=${issuesResolved}  polls=${pollsParticipated}  → rep=${reputation}`
    );
    updated++;
  }

  console.log(`\nDone. Updated ${updated} users.`);
  await mongoose.disconnect();
}

run().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
