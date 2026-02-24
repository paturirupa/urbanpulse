const express = require('express');
const { protect, isAdmin } = require('../middleware/auth');
const Issue = require('../models/Issue');
const Poll  = require('../models/Poll');
const User  = require('../models/User');
const { getAdminEvents, updateEventApproval } = require('../controllers/adminEventController');
const { enrichAndSort, updateIssueApproval } = require('../controllers/issueController');

const router = express.Router();

// Apply admin middleware to all routes
router.use(protect);
router.use(isAdmin);

/**
 * @swagger
 * /api/admin/issues:
 *   get:
 *     summary: Get all issues for admin (with filters)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Open, In Progress, Resolved]
 *       - in: query
 *         name: priority
 *         schema:
 *           type: string
 *           enum: [Low, Medium, High]
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *     responses:
 *       200:
 *         description: List of all issues
 *       401:
 *         description: Not authorized
 */
router.get('/issues', async (req, res) => {
  try {
    const { status, priority, category, approvalStatus, search, limit = 20, page = 1 } = req.query;

    // Build MongoDB query (priority excluded — it is applied after enrichment
    // because enrichAndSort recomputes priorityBand on the fly from ML scores)
    const query = { isDeleted: { $ne: true } };
    if (status) query.status = status;
    if (category) query.category = category;
    if (approvalStatus && approvalStatus !== 'all') query.approvalStatus = approvalStatus;
    if (search) query.$or = [
      { title:       { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];

    // Fetch all matching issues (no limit yet — priority post-filter requires full set)
    const rawIssues = await Issue.getIssuesWithUsers(query);

    // Enrich (recomputes priorityBand from ML scores) and sort by mlPriorityScore
    let enriched = enrichAndSort(rawIssues);

    // Apply priority filter AFTER enrichment because priorityBand is computed on-the-fly
    if (priority) {
      enriched = enriched.filter(i => i.priorityBand === priority);
    }

    // Manual pagination on the enriched+filtered array
    const pageNum  = parseInt(page);
    const limitNum = parseInt(limit);
    const total    = enriched.length;
    const skip     = (pageNum - 1) * limitNum;
    const paginated = enriched.slice(skip, skip + limitNum);

    res.status(200).json({
      success: true,
      data: {
        issues: paginated,
        pagination: {
          page:  pageNum,
          limit: limitNum,
          total,
          pages: Math.ceil(total / limitNum),
        },
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching issues',
      error: error.message
    });
  }
});

/**
 * @swagger
 * /api/admin/issues/{id}:
 *   get:
 *     summary: Get single issue for admin
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Issue details
 *       404:
 *         description: Issue not found
 */
router.get('/issues/:id', async (req, res) => {
  try {
    const issue = await Issue.getIssuesWithUsers({ _id: req.params.id });
    
    if (!issue.length) {
      return res.status(404).json({
        success: false,
        message: 'Issue not found'
      });
    }

    res.status(200).json({
      success: true,
      data: {
        issue: issue[0]
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching issue',
      error: error.message
    });
  }
});


// Issue approval route
router.patch('/issues/:id/approval', updateIssueApproval);

// Soft-delete a resolved issue
router.patch('/issues/:id/delete', async (req, res) => {
  try {
    // Use findByIdAndUpdate to bypass Mongoose schema validation — works even
    // if the running server hasn't fully reloaded the updated Issue schema.
    const issue = await Issue.findById(req.params.id).select('status isDeleted');
    if (!issue) {
      return res.status(404).json({ success: false, message: 'Issue not found' });
    }
    if (issue.status !== 'Resolved') {
      return res.status(400).json({ success: false, message: 'Only resolved issues can be deleted' });
    }
    await Issue.findByIdAndUpdate(req.params.id, { $set: { isDeleted: true } });
    res.json({ success: true, message: 'Issue deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error deleting issue', error: error.message });
  }
});

// Event approval routes
router.get('/events', getAdminEvents);
router.patch('/events/:id/approval', updateEventApproval);

// ── Spike Detection ────────────────────────────────────────────────────────
// GET /api/admin/spike-alerts
// Compares last-24h issue counts per category against the prior 7-day daily
// average. Returns categories reporting at >= 2× their baseline rate.
router.get('/spike-alerts', async (req, res) => {
  try {
    const now          = new Date();
    const oneDayAgo    = new Date(now - 24  * 60 * 60 * 1000);
    const eightDaysAgo = new Date(now -  8 * 24 * 60 * 60 * 1000);

    // Issues per category in the last 24 hours
    const recent = await Issue.aggregate([
      { $match: { createdAt: { $gte: oneDayAgo } } },
      {
        $group: {
          _id: { $toLower: { $ifNull: ['$category', '$type'] } },
          count: { $sum: 1 }
        }
      }
    ]);

    // Issues per category over the 7 days before that (days 2–8 ago)
    const baseline = await Issue.aggregate([
      { $match: { createdAt: { $gte: eightDaysAgo, $lt: oneDayAgo } } },
      {
        $group: {
          _id: { $toLower: { $ifNull: ['$category', '$type'] } },
          total: { $sum: 1 }
        }
      }
    ]);

    // Build baseline daily-average map
    const baselineMap = {};
    baseline.forEach(b => {
      if (b._id) baselineMap[b._id] = b.total / 7;
    });

    const MIN_REPORTS = 3;   // ignore noise below this count
    const SPIKE_RATIO = 2.0; // 2× daily average = spike

    const alerts = [];
    recent.forEach(r => {
      if (!r._id) return;
      const dailyAvg = baselineMap[r._id] ?? 0.5; // default when no history
      const ratio    = r.count / dailyAvg;
      if (r.count >= MIN_REPORTS && ratio >= SPIKE_RATIO) {
        alerts.push({
          category: r._id,
          count24h: r.count,
          dailyAvg: Math.round(dailyAvg * 10) / 10,
          ratio:    Math.round(ratio * 10) / 10,
          level:    ratio >= 4 ? 'critical' : 'warning',
        });
      }
    });

    alerts.sort((a, b) => b.ratio - a.ratio);

    res.json({
      success: true,
      data: { alerts, generatedAt: now }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── 30-Day Reported vs Resolved Trend ─────────────────────────────────────────
// GET /api/admin/trend?days=30
// Returns an array of { date, reported, resolved } for each calendar day in the
// window. "reported" = issues created that day; "resolved" = issues whose
// updatedAt falls that day AND status === 'Resolved'.
router.get('/trend', async (req, res) => {
  try {
    const days = Math.min(parseInt(req.query.days) || 30, 90);

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - (days - 1));
    startDate.setHours(0, 0, 0, 0);

    // Build ordered list of date strings for the window
    const dateLabels = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      dateLabels.push(d.toISOString().slice(0, 10));
    }

    const [reportedAgg, resolvedAgg] = await Promise.all([
      // Issues created in the window
      Issue.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
      ]),
      // Issues resolved (updatedAt) in the window
      Issue.aggregate([
        { $match: { status: 'Resolved', updatedAt: { $gte: startDate } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$updatedAt' } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const reportedMap = {};
    reportedAgg.forEach(r => { reportedMap[r._id] = r.count; });
    const resolvedMap = {};
    resolvedAgg.forEach(r => { resolvedMap[r._id] = r.count; });

    const trend = dateLabels.map(date => ({
      date,
      reported: reportedMap[date] || 0,
      resolved: resolvedMap[date] || 0,
    }));

    res.json({ success: true, data: { trend, days } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/admin/backfill-stats ─────────────────────────────────────────
// Recalculates gamification stats for every user from existing Issue/Poll data.
// Safe to run multiple times (uses $set, not $inc).
router.post('/backfill-stats', async (req, res) => {
  try {
    const users = await User.find({}).select('_id username').lean();
    const results = [];

    for (const u of users) {
      const uid = u._id;

      const [issuesReported, issuesApproved, issuesResolved, pollsParticipated] =
        await Promise.all([
          Issue.countDocuments({ reportedBy: uid }),
          Issue.countDocuments({ reportedBy: uid, approvalStatus: 'approved' }),
          Issue.countDocuments({ reportedBy: uid, status: 'Resolved' }),
          Poll.countDocuments({ 'options.votes.user': uid }),
        ]);

      const reputation =
        issuesReported    * 10 +
        issuesApproved    * 15 +
        issuesResolved    * 20 +
        pollsParticipated *  5;

      await User.findByIdAndUpdate(uid, {
        $set: {
          'stats.issuesReported':    issuesReported,
          'stats.issuesResolved':    issuesResolved,
          'stats.pollsParticipated': pollsParticipated,
          'stats.reputation':        reputation,
        },
      });

      results.push({ username: u.username, issuesReported, issuesApproved, issuesResolved, pollsParticipated, reputation });
    }

    res.json({
      success: true,
      message: `Backfilled stats for ${users.length} users`,
      data: { results },
    });
  } catch (err) {
    console.error('[Backfill] Error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;