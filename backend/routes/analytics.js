const express = require('express');
const router = express.Router();
const User  = require('../models/User');
const Issue = require('../models/Issue');
const Poll  = require('../models/Poll');
const Alert = require('../models/Alert');
const Topic = require('../models/Topic');

// GET /api/analytics/summary
router.get('/summary', async (req, res) => {
  try {
    const [
      totalUsers,
      aqiSubscribers,
      totalIssues,
      issuesByStatus,
      issuesByCategory,
      resolvedIssues,
      totalPolls,
      activePolls,
      voteAgg,
      totalAlerts,
      alertsBySeverity,
      alertsByType,
      recentIssues,
      topPolls,
      totalTopics,
      mostActiveTopic,
    ] = await Promise.all([
      // Users
      User.countDocuments({ isActive: true }),
      User.countDocuments({ 'aqiSubscription.active': true }),

      // Issues
      Issue.countDocuments(),
      Issue.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Issue.aggregate([
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Issue.countDocuments({ status: 'Resolved' }),

      // Polls
      Poll.countDocuments(),
      Poll.countDocuments({ status: 'active' }),
      Poll.aggregate([
        { $group: { _id: null, totalVotes: { $sum: '$totalVotes' } } },
      ]),

      // Alerts
      Alert.countDocuments({ approvalStatus: 'approved' }),
      Alert.aggregate([
        { $match: { approvalStatus: 'approved' } },
        { $group: { _id: '$severity', count: { $sum: 1 } } },
      ]),
      Alert.aggregate([
        { $match: { approvalStatus: 'approved' } },
        { $group: { _id: '$type', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),

      // Recent issues
      Issue.find({ approvalStatus: 'approved' })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('title category status priorityLevel createdAt'),

      // Top active polls by votes
      Poll.find({ status: 'active' })
        .sort({ totalVotes: -1 })
        .limit(3)
        .select('title totalVotes category'),

      // Topics
      Topic.countDocuments(),
      Topic.aggregate([
        { $addFields: { commentCount: { $size: { $ifNull: ['$comments', []] } } } },
        { $sort: { commentCount: -1 } },
        { $limit: 1 },
        { $project: { title: 1, commentCount: 1 } },
      ]),
    ]);

    // Reshape aggregation results into plain objects
    const issuesByStatusMap = {};
    issuesByStatus.forEach(s => { issuesByStatusMap[s._id] = s.count; });

    const issuesByCategoryMap = {};
    issuesByCategory.forEach(c => { issuesByCategoryMap[c._id] = c.count; });

    const alertsBySeverityMap = {};
    alertsBySeverity.forEach(s => { alertsBySeverityMap[s._id] = s.count; });

    const alertsByTypeMap = {};
    alertsByType.forEach(t => { alertsByTypeMap[t._id] = t.count; });

    const resolutionRate = totalIssues > 0
      ? Math.round((resolvedIssues / totalIssues) * 100)
      : 0;

    const totalVotes    = voteAgg[0]?.totalVotes || 0;
    const topTopic      = mostActiveTopic[0] || null;

    res.json({
      success: true,
      data: {
        // ── Nested (detailed) sections ───────────────────────────────────────
        users: {
          total:           totalUsers,
          aqiSubscribers,
        },
        issues: {
          total:           totalIssues,
          resolved:        resolvedIssues,
          resolutionRate,  // %
          byStatus:        issuesByStatusMap,
          byCategory:      issuesByCategoryMap,
          recent:          recentIssues,
        },
        polls: {
          total:           totalPolls,
          active:          activePolls,
          totalVotes,
          top:             topPolls,
        },
        alerts: {
          total:           totalAlerts,
          bySeverity:      alertsBySeverityMap,
          byType:          alertsByTypeMap,
        },
        topics: {
          total:           totalTopics,
          mostActive:      topTopic ? { title: topTopic.title, comments: topTopic.commentCount } : null,
        },

        // ── Flat fields for Dashboard.js backward compatibility ───────────
        totalTopics,
        totalPolls,
        totalVotes,
        mostActiveTopic: topTopic
          ? { title: topTopic.title, comments: topTopic.commentCount }
          : null,
      },
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch analytics',
      error:   err.message,
    });
  }
});

module.exports = router;
