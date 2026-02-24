const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { protect } = require('../middleware/auth');

// ── GET /api/users/leaderboard ──────────────────────────────────────────────
// Returns top 20 users ranked by reputation (descending).
// Also includes the current user's rank even if outside top 20.
router.get('/leaderboard', protect, async (req, res) => {
  try {
    // Use $ne: false to include users even if isActive field doesn't exist in old docs
    const top = await User.find({ isActive: { $ne: false } })
      .select('-password -emailVerificationToken -emailVerificationExpires -resetPasswordToken -resetPasswordExpires -dateOfBirth')
      .sort({ 'stats.reputation': -1 })
      .limit(20)
      .lean();

    // Attach rank numbers and strip to only needed fields
    const ranked = top.map((u, idx) => ({
      rank: idx + 1,
      _id: String(u._id),
      username: u.username || '',
      firstName: u.profile?.firstName || '',
      lastName: u.profile?.lastName || '',
      stats: {
        reputation:       (u.stats && u.stats.reputation)        || 0,
        issuesReported:   (u.stats && u.stats.issuesReported)    || 0,
        issuesResolved:   (u.stats && u.stats.issuesResolved)    || 0,
        pollsParticipated:(u.stats && u.stats.pollsParticipated) || 0,
      },
    }));

    const myIdStr = String(req.user._id);

    // Find current user's rank if not in top 20
    const myEntry = ranked.find(u => u._id === myIdStr);
    let myRank = myEntry ? myEntry.rank : null;
    if (!myEntry) {
      const myRep = (req.user.stats && req.user.stats.reputation) || 0;
      const betterCount = await User.countDocuments({
        isActive: { $ne: false },
        'stats.reputation': { $gt: myRep },
      });
      myRank = betterCount + 1;
    }

    const myStats = {
      reputation:        (req.user.stats && req.user.stats.reputation)        || 0,
      issuesReported:    (req.user.stats && req.user.stats.issuesReported)    || 0,
      issuesResolved:    (req.user.stats && req.user.stats.issuesResolved)    || 0,
      pollsParticipated: (req.user.stats && req.user.stats.pollsParticipated) || 0,
    };

    res.json({
      success: true,
      data: { leaderboard: ranked, myRank, myStats },
    });
  } catch (err) {
    console.error('[Leaderboard] Error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/users/me/stats ─────────────────────────────────────────────────
// Returns the current user's stats and computed rank.
router.get('/me/stats', protect, async (req, res) => {
  try {
    const myRep = (req.user.stats && req.user.stats.reputation) || 0;
    const betterCount = await User.countDocuments({
      isActive: { $ne: false },
      'stats.reputation': { $gt: myRep },
    });
    res.json({
      success: true,
      data: {
        stats: {
          reputation:        (req.user.stats && req.user.stats.reputation)        || 0,
          issuesReported:    (req.user.stats && req.user.stats.issuesReported)    || 0,
          issuesResolved:    (req.user.stats && req.user.stats.issuesResolved)    || 0,
          pollsParticipated: (req.user.stats && req.user.stats.pollsParticipated) || 0,
        },
        rank: betterCount + 1,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
