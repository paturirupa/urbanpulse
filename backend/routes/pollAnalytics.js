const express = require('express');
const router = express.Router();
const Topic = require('../models/Topic');

// Get poll analytics for admin dashboard
router.get('/', async (req, res) => {
  try {
    // Aggregate poll data from all topics
    const topics = await Topic.find({ 'poll.question': { $exists: true, $ne: '' } }).lean();
    const pollSummaries = topics.map(topic => ({
      topicId: topic._id,
      title: topic.title,
      question: topic.poll.question,
      options: topic.poll.options.map(opt => ({
        text: opt.text,
        votes: opt.votes.length
      })),
      totalVotes: topic.poll.options.reduce((sum, opt) => sum + (opt.votes ? opt.votes.length : 0), 0)
    }));
    // Debug log
    console.log('Poll analytics summaries:', JSON.stringify(pollSummaries, null, 2));
    res.json({ success: true, data: { polls: pollSummaries } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch poll analytics', error: err.message });
  }
});

module.exports = router;
