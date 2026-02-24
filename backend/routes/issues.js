const express = require('express');
const { body } = require('express-validator');
const { protect, authorize } = require('../middleware/auth');
const { uploadIssueFiles, handleUploadError } = require('../middleware/upload');
const Issue = require('../models/Issue');
const Event = require('../models/Event');
const {
  createIssue,
  getIssues,
  getPrioritizedIssues,
  getNearbyIssues,
  getIssue,
  updateIssueStatus,
  addComment,
  voteIssue,
  getRecentIssues,
  getIssueComments
} = require('../controllers/issueController');

const router = express.Router();

/**
 * @swagger
 * components:
 *   schemas:
 *     Issue:
 *       type: object
 *       required:
 *         - title
 *         - description
 *       properties:
 *         title:
 *           type: string
 *           maxLength: 100
 *         description:
 *           type: string
 *           maxLength: 1000
 *         location:
 *           type: object
 *           properties:
 *             coordinates:
 *               type: array
 *               items:
 *                 type: number
 *               minItems: 2
 *               maxItems: 2
 *             address:
 *               type: string
 *               maxLength: 200
 *         priority:
 *           type: string
 *           enum: [Low, Medium, High]
 *         category:
 *           type: string
 *           enum: [Infrastructure, Safety, Environment, Transportation, Utilities, Other]
 *         tags:
 *           type: array
 *           items:
 *             type: string
 */

/**
 * @swagger
 * /api/issues:
 *   post:
 *     summary: Create a new issue
 *     tags: [Issues]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Issue'
 *     responses:
 *       201:
 *         description: Issue created successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Not authorized
 */
router.post(
  '/',
  protect,
  uploadIssueFiles,
  handleUploadError,
  [
    body('title')
      .trim()
      .isLength({ min: 1, max: 100 })
      .withMessage('Title is required and must be between 1 and 100 characters'),
    body('description')
      .trim()
      .isLength({ min: 1, max: 1000 })
      .withMessage('Description is required and must be between 1 and 1000 characters'),
    body('priority')
      .optional()
      .isIn(['Low', 'Medium', 'High'])
      .withMessage('Priority must be Low, Medium, or High'),
    body('category')
      .optional()
      .isIn(['Infrastructure', 'Safety', 'Environment', 'Transportation', 'Utilities', 'Other'])
      .withMessage('Invalid category'),
    body('location.coordinates')
      .optional()
      .isArray({ min: 2, max: 2 })
      .withMessage('Coordinates must be an array of 2 numbers'),
    body('location.coordinates.*')
      .optional()
      .isFloat()
      .withMessage('Coordinates must be numbers'),
    body('location.address')
      .optional()
      .isLength({ max: 200 })
      .withMessage('Address cannot exceed 200 characters'),
    body('tags')
      .optional()
      .isArray()
      .withMessage('Tags must be an array')
  ],
  createIssue
);

/**
 * @swagger
 * /api/issues:
 *   get:
 *     summary: Get all issues
 *     tags: [Issues]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Number of items per page
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Open, In Progress, Resolved]
 *         description: Filter by status
 *       - in: query
 *         name: priority
 *         schema:
 *           type: string
 *           enum: [Low, Medium, High]
 *         description: Filter by priority
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *         description: Filter by category
 *     responses:
 *       200:
 *         description: List of issues
 *       401:
 *         description: Not authorized
 */
router.get('/', protect, getIssues);

// Prioritized issues by severity score
router.get('/prioritized', protect, getPrioritizedIssues);

// Alias route for priority as requested
router.get('/priority', protect, getPrioritizedIssues);

// Nearby issues by location
router.get('/nearby', protect, getNearbyIssues);

/**
 * @swagger
 * /api/issues/recent:
 *   get:
 *     summary: Get recent issues for dashboard
 *     tags: [Issues]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Number of recent issues to return
 *     responses:
 *       200:
 *         description: Recent issues
 *       401:
 *         description: Not authorized
 */
router.get('/recent', protect, getRecentIssues);

/**
 * @swagger
 * /api/issues/{id}:
 *   get:
 *     summary: Get a single issue
 *     tags: [Issues]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Issue ID
 *     responses:
 *       200:
 *         description: Issue details
 *       404:
 *         description: Issue not found
 *       401:
 *         description: Not authorized
 */
router.get('/:id', protect, getIssue);

/**
 * @swagger
 * /api/issues/{id}/status:
 *   patch:
 *     summary: Update issue status (Admin only)
 *     tags: [Issues]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Issue ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [Open, In Progress, Resolved]
 *               resolutionNotes:
 *                 type: string
 *               assignedTo:
 *                 type: string
 *     responses:
 *       200:
 *         description: Status updated successfully
 *       404:
 *         description: Issue not found
 *       401:
 *         description: Not authorized
 *       403:
 *         description: Admin access required
 */
router.patch(
  '/:id/status',
  protect,
  authorize('admin'),
  [
    body('status')
      .isIn(['Open', 'In Progress', 'Resolved'])
      .withMessage('Status must be Open, In Progress, or Resolved'),
    body('resolutionNotes')
      .optional()
      .isLength({ max: 500 })
      .withMessage('Resolution notes cannot exceed 500 characters'),
    body('assignedTo')
      .optional()
      .isMongoId()
      .withMessage('Invalid assignedTo ID')
  ],
  updateIssueStatus
);

/**
 * @swagger
 * /api/issues/{id}/comments:
 *   post:
 *     summary: Add comment to issue
 *     tags: [Issues]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Issue ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               text:
 *                 type: string
 *                 maxLength: 500
 *     responses:
 *       200:
 *         description: Comment added successfully
 *       404:
 *         description: Issue not found
 *       401:
 *         description: Not authorized
 */
router.post(
  '/:id/comments',
  protect,
  [
    body('text')
      .trim()
      .isLength({ min: 1, max: 500 })
      .withMessage('Comment must be between 1 and 500 characters')
  ],
  addComment
);

/**
 * @swagger
 * /api/issues/{id}/comments:
 *   get:
 *     summary: Get comments for a single issue
 *     tags: [Issues]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Issue ID
 *     responses:
 *       200:
 *         description: List of comments
 *       404:
 *         description: Issue not found
 *       401:
 *         description: Not authorized
 */
router.get('/:id/comments', protect, getIssueComments);

/**
 * @swagger
 * /api/issues/{id}/vote:
 *   post:
 *     summary: Vote on issue
 *     tags: [Issues]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Issue ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               voteType:
 *                 type: string
 *                 enum: [upvote, downvote]
 *     responses:
 *       200:
 *         description: Vote recorded successfully
 *       404:
 *         description: Issue not found
 *       401:
 *         description: Not authorized
 */
router.post(
  '/:id/vote',
  protect,
  [
    body('voteType')
      .isIn(['upvote', 'downvote'])
      .withMessage('Vote type must be "upvote" or "downvote"')
  ],
  voteIssue
);

// Link an event to an issue (bidirectional)
router.post('/:id/link-event', protect, async (req, res) => {
  try {
    const { eventId } = req.body;
    if (!eventId) return res.status(400).json({ success: false, message: 'eventId is required' });

    const [issue, event] = await Promise.all([
      Issue.findById(req.params.id),
      Event.findById(eventId)
    ]);

    if (!issue) return res.status(404).json({ success: false, message: 'Issue not found' });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // Use $addToSet to avoid duplicates and skip validators
    await Promise.all([
      Issue.findByIdAndUpdate(req.params.id, { $addToSet: { linkedEvents: eventId } }),
      Event.findByIdAndUpdate(eventId, { $addToSet: { linkedIssues: req.params.id } })
    ]);

    const updated = await Issue.findById(req.params.id).populate('linkedEvents', 'title startDate category status');
    res.json({ success: true, message: 'Event linked to issue', data: { linkedEvents: updated.linkedEvents } });
  } catch (err) {
    console.error('[LinkEvent] Error:', err.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Unlink an event from an issue (bidirectional)
router.delete('/:id/link-event/:eventId', protect, async (req, res) => {
  try {
    const { id: issueId, eventId } = req.params;

    const [issue, event] = await Promise.all([
      Issue.findById(issueId),
      Event.findById(eventId)
    ]);

    if (!issue) return res.status(404).json({ success: false, message: 'Issue not found' });
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // Use $pull to remove without triggering validators
    await Promise.all([
      Issue.findByIdAndUpdate(issueId, { $pull: { linkedEvents: eventId } }),
      Event.findByIdAndUpdate(eventId, { $pull: { linkedIssues: issueId } })
    ]);

    res.json({ success: true, message: 'Event unlinked from issue' });
  } catch (err) {
    console.error('[UnlinkEvent] Error:', err.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router; 