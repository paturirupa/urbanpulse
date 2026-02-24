const express = require('express');
const { protect } = require('../middleware/auth');
const Poll = require('../models/Poll');
const User = require('../models/User');
const router = express.Router();

// Get all polls (for admin analytics)
router.get('/', protect, async (req, res) => {
  try {
    const polls = await Poll.find().lean();
    res.status(200).json({ success: true, data: { polls } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching polls', error: error.message });
  }
});

// Get poll by issue ID
router.get('/issue/:issueId', protect, async (req, res) => {
  try {
    const poll = await Poll.findOne({ issue: req.params.issueId });
    if (!poll) return res.status(404).json({ success: false, message: 'Poll not found' });
    res.status(200).json({ success: true, data: { poll: poll.getResults() } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching poll', error: error.message });
  }
});

// Vote on a poll option
router.post('/issue/:issueId/vote', protect, async (req, res) => {
  try {
    const { optionIndex } = req.body;
    const poll = await Poll.findOne({ issue: req.params.issueId });
    if (!poll) return res.status(404).json({ success: false, message: 'Poll not found' });
    await poll.vote(req.user._id, optionIndex);
    await poll.save();

    // ── Gamification: credit voter ─────────────────────────────────────────
    User.findByIdAndUpdate(req.user._id, {
      $inc: { 'stats.pollsParticipated': 1, 'stats.reputation': 5 }
    }).catch(err => console.error('[Gamification] pollsParticipated update failed:', err.message));

    res.status(200).json({ success: true, data: { poll: poll.getResults() } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// Create poll (for completeness, not used by frontend yet)
router.post('/', protect, async (req, res) => {
  try {
    const { issue, title, description, options } = req.body;
    const poll = new Poll({
      issue,
      title,
      description,
      options: options.map(text => ({ text })),
      createdBy: req.user._id
    });
    await poll.save();
    res.status(201).json({ success: true, data: { poll } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error creating poll', error: error.message });
  }
});

module.exports = router;