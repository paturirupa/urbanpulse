const express = require('express');
const { protect } = require('../middleware/auth');
const { body } = require('express-validator');
const {
  createEvent,
  getEvents,
  getUpcomingEvents,
  rsvpToEvent
} = require('../controllers/eventController');

const router = express.Router();

// Public routes
router.get('/', getEvents);
router.get('/upcoming', getUpcomingEvents);

// Protected routes
router.post('/', protect, [
  body('title').notEmpty().withMessage('Title is required'),
  body('description').notEmpty().withMessage('Description is required'),
  body('startDate').isISO8601().withMessage('Valid start date is required'),
  body('endDate').isISO8601().withMessage('Valid end date is required'),
  body('location.address').notEmpty().withMessage('Address is required')
], createEvent);

router.post('/:id/rsvp', protect, [
  body('status').isIn(['attending', 'maybe', 'declined']).withMessage('Valid RSVP status is required')
], rsvpToEvent);

module.exports = router; 