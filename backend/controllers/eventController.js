const asyncHandler = require('../middleware/async');
const Event = require('../models/Event');
const { validationResult } = require('express-validator');

/**
 * @desc    Create a new event
 * @route   POST /api/events
 * @access  Private
 */
const createEvent = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation errors',
      errors: errors.array()
    });
  }

  const eventData = {
    ...req.body,
    organizer: req.user._id,
    status: 'pending', // Events need admin approval
    approvalStatus: 'pending'
  };

  const event = await Event.create(eventData);

  res.status(201).json({
    success: true,
    message: 'Event submitted for approval',
    data: {
      event: event.getPublicDetails()
    }
  });
});

/**
 * @desc    Get all approved events
 * @route   GET /api/events
 * @access  Public
 */
const getEvents = asyncHandler(async (req, res, next) => {
  const { category, limit = 10, page = 1 } = req.query;
  
  const query = {
    approvalStatus: 'approved',
    status: 'published'
  };
  
  if (category) {
    query.category = category;
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  const events = await Event.find(query)
    .populate('organizer', 'username profile.firstName profile.lastName')
    .populate('linkedIssues', 'title category status priority')
    .sort({ startDate: 1 })
    .limit(parseInt(limit))
    .skip(skip);

  const total = await Event.countDocuments(query);

  res.status(200).json({
    success: true,
    data: {
      events: events.map(event => event.getPublicDetails()),
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / parseInt(limit)),
        hasNext: skip + events.length < total,
        hasPrev: parseInt(page) > 1
      }
    }
  });
});

/**
 * @desc    Get upcoming events for dashboard
 * @route   GET /api/events/upcoming
 * @access  Public
 */
const getUpcomingEvents = asyncHandler(async (req, res, next) => {
  const limit = parseInt(req.query.limit) || 5;
  
  const events = await Event.getUpcomingEvents({
    approvalStatus: 'approved'
  }).limit(limit);

  res.status(200).json({
    success: true,
    data: {
      events: events.map(event => event.getPublicDetails())
    }
  });
});

/**
 * @desc    RSVP to an event
 * @route   POST /api/events/:id/rsvp
 * @access  Private
 */
const rsvpToEvent = asyncHandler(async (req, res, next) => {
  const { status, notes } = req.body;
  
  const event = await Event.findById(req.params.id);
  if (!event) {
    return res.status(404).json({
      success: false,
      message: 'Event not found'
    });
  }

  if (event.approvalStatus !== 'approved') {
    return res.status(400).json({
      success: false,
      message: 'Cannot RSVP to unapproved event'
    });
  }

  await event.rsvp(req.user._id, status, notes);

  res.status(200).json({
    success: true,
    message: 'RSVP updated successfully',
    data: {
      event: event.getPublicDetails()
    }
  });
});

module.exports = {
  createEvent,
  getEvents,
  getUpcomingEvents,
  rsvpToEvent
};