
const express = require('express');
const router = express.Router();
const Topic = require('../models/Topic');
const { protect, isAdmin, isAdminOrModerator } = require('../middleware/auth');
const { sendEmail } = require('../utils/email');

// Debug endpoint to list all topics with poll structure
router.get('/debug/all', async (req, res) => {
  try {
    const topics = await Topic.find().lean();
    res.json({ success: true, data: { topics } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch topics', error: err.message });
  }
});

// Get all topics
router.get('/', async (req, res) => {
  try {
    const topics = await Topic.find().populate('createdBy', 'username').lean();
    res.json({ success: true, data: { topics } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch topics', error: err.message });
  }
});

// Create topic (admin only)
router.post('/', protect, isAdmin, async (req, res) => {
  try {
    const { title, description, poll } = req.body;
    const topic = new Topic({
      title,
      description,
      poll: poll || undefined,
      createdBy: req.user._id
    });
    await topic.save();
    res.status(201).json({ success: true, data: { topic } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to create topic', error: err.message });
  }
});

// Get single topic
router.get('/:id', async (req, res) => {
  try {
    const topic = await Topic.findById(req.params.id).populate('createdBy', 'username').lean();
    if (!topic) return res.status(404).json({ success: false, message: 'Topic not found' });
    res.json({ success: true, data: { topic } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch topic', error: err.message });
  }
});

// Vote on poll
router.post('/:id/vote', protect, async (req, res) => {
  try {
    const { optionIndex } = req.body;
    const topic = await Topic.findById(req.params.id);
    if (!topic || !topic.poll) return res.status(404).json({ success: false, message: 'Poll not found' });
    // Enforce expiry
    if (topic.poll.expiryDate && new Date(topic.poll.expiryDate) < new Date()) {
      return res.status(400).json({ success: false, message: 'Poll has expired' });
    }
    if (optionIndex < 0 || optionIndex >= topic.poll.options.length) return res.status(400).json({ success: false, message: 'Invalid option' });
    // Prevent double voting by same user
    if (topic.poll.options.some(opt => opt.votes.some(v => v.user.equals(req.user._id)))) {
      return res.status(400).json({ success: false, message: 'User already voted' });
    }
    topic.poll.options[optionIndex].votes.push({ user: req.user._id });
    await topic.save();
    res.json({ success: true, data: { poll: topic.poll } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to vote', error: err.message });
  }
});

// Admin: create or update poll on a topic
router.post('/:id/poll', protect, isAdminOrModerator, async (req, res) => {
  try {
    const { question, options, expiryDate, target } = req.body;
    if (!question || !Array.isArray(options) || options.length < 2) {
      return res.status(400).json({ success: false, message: 'Question and at least two options are required' });
    }
    const topic = await Topic.findById(req.params.id).populate('createdBy', 'email username');
    if (!topic) return res.status(404).json({ success: false, message: 'Topic not found' });

    topic.poll = {
      question,
      options: options.map(text => ({ text })),
      expiryDate: expiryDate ? new Date(expiryDate) : undefined,
      target: target || undefined
    };

    await topic.save();

    // Basic email notification: notify topic creator if they accept emails
    if (topic.createdBy?.email) {
      try {
        await sendEmail({
          email: topic.createdBy.email,
          subject: 'New Poll Created',
          message: `A new poll has been created on your topic: \n\n${question}`
        });
      } catch (e) {
        // best-effort: log and continue
        console.log('Poll email notify failed:', e.message);
      }
    }

    res.status(201).json({ success: true, data: { poll: topic.poll } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to create or update poll', error: err.message });
  }
});

// List active polls for community forum
router.get('/polls/active', async (req, res) => {
  try {
    const now = new Date();
    const topics = await Topic.find({
      'poll.question': { $exists: true, $ne: '' },
      $or: [
        { 'poll.expiryDate': { $exists: false } },
        { 'poll.expiryDate': { $gte: now } }
      ]
    })
      .select('title poll createdAt')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: { polls: topics } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to list active polls', error: err.message });
  }
});

// Add comment
router.post('/:id/comments', protect, async (req, res) => {
  try {
    const { text } = req.body;
    const topic = await Topic.findById(req.params.id);
    if (!topic) return res.status(404).json({ success: false, message: 'Topic not found' });
    topic.comments.push({ user: req.user._id, text });
    await topic.save();
    res.status(201).json({ success: true, data: { comments: topic.comments } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add comment', error: err.message });
  }
});

// Get comments
router.get('/:id/comments', async (req, res) => {
  try {
    const topic = await Topic.findById(req.params.id).populate('comments.user', 'username');
    if (!topic) return res.status(404).json({ success: false, message: 'Topic not found' });
    res.json({ success: true, data: { comments: topic.comments } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch comments', error: err.message });
  }
});

module.exports = router;
