const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Event title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Event description is required'],
    trim: true,
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  startDate: {
    type: Date,
    required: [true, 'Start date is required'],
    validate: {
      validator: function(v) {
        return v > new Date();
      },
      message: 'Start date must be in the future'
    }
  },
  endDate: {
    type: Date,
    required: [true, 'End date is required'],
    validate: {
      validator: function(v) {
        return v > this.startDate;
      },
      message: 'End date must be after start date'
    }
  },
  location: {
    type: {
      type: String,
      enum: ['Point']
    },
    coordinates: {
      type: [Number],
      validate: {
        validator: function (val) {
          return !val || (Array.isArray(val) &&
            val.length === 2 &&
            typeof val[0] === 'number' &&
            typeof val[1] === 'number');
        },
        message: 'Location coordinates must be an array of two numbers [longitude, latitude]'
      }
    },
    address: {
      type: String,
      required: [true, 'Event address is required'],
      trim: true,
      maxlength: [300, 'Address cannot exceed 300 characters']
    },
    venue: {
      type: String,
      trim: true,
      maxlength: [200, 'Venue name cannot exceed 200 characters']
    }
  },
  category: {
    type: String,
    enum: ['community', 'civic', 'environmental', 'educational', 'social', 'cultural', 'sports', 'other'],
    default: 'community'
  },
  organizer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  coOrganizers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  attendees: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    status: {
      type: String,
      enum: ['attending', 'maybe', 'declined'],
      default: 'attending'
    },
    rsvpDate: {
      type: Date,
      default: Date.now
    },
    notes: {
      type: String,
      maxlength: [500, 'Notes cannot exceed 500 characters']
    }
  }],
  capacity: {
    type: Number,
    min: 1,
    validate: {
      validator: function(v) {
        return !v || v >= this.attendees.filter(a => a.status === 'attending').length;
      },
      message: 'Capacity cannot be less than current attendees'
    }
  },
  isFree: {
    type: Boolean,
    default: true
  },
  price: {
    type: Number,
    min: 0,
    default: 0
  },
  currency: {
    type: String,
    default: 'USD',
    maxlength: 3
  },
  images: [{
    url: String,
    caption: String,
    filename: String
  }],
  tags: [{
    type: String,
    trim: true,
    maxlength: [50, 'Tag cannot exceed 50 characters']
  }],
  status: {
    type: String,
    enum: ['draft', 'pending', 'published', 'cancelled', 'completed'],
    default: 'draft'
  },
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedAt: Date,
  rejectionReason: {
    type: String,
    maxlength: [500, 'Rejection reason cannot exceed 500 characters']
  },
  visibility: {
    type: String,
    enum: ['public', 'community', 'private'],
    default: 'public'
  },
  settings: {
    allowComments: {
      type: Boolean,
      default: true
    },
    requireApproval: {
      type: Boolean,
      default: false
    },
    allowSharing: {
      type: Boolean,
      default: true
    },
    sendReminders: {
      type: Boolean,
      default: true
    }
  },
  contactInfo: {
    email: {
      type: String,
      match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
    },
    phone: {
      type: String,
      match: [/^\+?[\d\s-()]+$/, 'Please enter a valid phone number']
    },
    website: {
      type: String,
      match: [/^https?:\/\/.+/, 'Please enter a valid URL']
    }
  },
  comments: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    text: {
      type: String,
      required: true,
      maxlength: [1000, 'Comment cannot exceed 1000 characters']
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  linkedIssues: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Issue'
  }],
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes
eventSchema.index({ startDate: 1, endDate: 1 });
eventSchema.index({ organizer: 1 });
eventSchema.index({ category: 1 });
eventSchema.index({ status: 1 });
eventSchema.index({ 'location': '2dsphere' }, { sparse: true });
eventSchema.index({ createdAt: -1 });

// Pre-save middleware to handle location
eventSchema.pre('save', function(next) {
  if (!this.location?.coordinates || 
      !Array.isArray(this.location.coordinates) || 
      this.location.coordinates.length !== 2 ||
      typeof this.location.coordinates[0] !== 'number' ||
      typeof this.location.coordinates[1] !== 'number') {
    if (this.location) {
      delete this.location.coordinates;
      delete this.location.type;
    }
  } else {
    if (this.location) {
      this.location.type = 'Point';
    }
  }
  next();
});

// Method to check if event is currently active (renamed to avoid conflict)
eventSchema.methods.isCurrentlyActive = function() {
  const now = new Date();
  return this.status === 'published' && 
         this.isActive && 
         now >= this.startDate && 
         now <= this.endDate;
};

// Method to check if event is upcoming
eventSchema.methods.isUpcoming = function() {
  const now = new Date();
  return this.status === 'published' && 
         this.isActive && 
         now < this.startDate;
};

// Method to check if event is past
eventSchema.methods.isPast = function() {
  const now = new Date();
  return now > this.endDate;
};

// Method to get attendee count by status
eventSchema.methods.getAttendeeCount = function(status = 'attending') {
  return this.attendees.filter(attendee => attendee.status === status).length;
};

// Method to check if user is attending
eventSchema.methods.isUserAttending = function(userId) {
  return this.attendees.some(attendee => 
    attendee.user.toString() === userId.toString() && 
    attendee.status === 'attending'
  );
};

// Method to get user's RSVP status
eventSchema.methods.getUserRSVPStatus = function(userId) {
  const attendee = this.attendees.find(a => 
    a.user.toString() === userId.toString()
  );
  return attendee ? attendee.status : null;
};

// Method to RSVP to event
eventSchema.methods.rsvp = function(userId, status, notes = '') {
  if (this.isPast()) {
    throw new Error('Cannot RSVP to past event');
  }

  if (status === 'attending' && this.capacity) {
    const attendingCount = this.getAttendeeCount('attending');
    if (attendingCount >= this.capacity) {
      throw new Error('Event is at full capacity');
    }
  }

  const existingIndex = this.attendees.findIndex(a => 
    a.user.toString() === userId.toString()
  );

  if (existingIndex !== -1) {
    // Update existing RSVP
    this.attendees[existingIndex].status = status;
    this.attendees[existingIndex].rsvpDate = new Date();
    this.attendees[existingIndex].notes = notes;
  } else {
    // Add new RSVP
    this.attendees.push({
      user: userId,
      status,
      rsvpDate: new Date(),
      notes
    });
  }

  return this.save();
};

// Method to cancel RSVP
eventSchema.methods.cancelRSVP = function(userId) {
  const attendeeIndex = this.attendees.findIndex(a => 
    a.user.toString() === userId.toString()
  );

  if (attendeeIndex === -1) {
    throw new Error('User has not RSVPed to this event');
  }

  this.attendees.splice(attendeeIndex, 1);
  return this.save();
};

// Method to get event details for public view
eventSchema.methods.getPublicDetails = function() {
  return {
    id: this._id,
    title: this.title,
    description: this.description,
    startDate: this.startDate,
    endDate: this.endDate,
    location: this.location,
    category: this.category,
    organizer: this.organizer,
    capacity: this.capacity,
    isFree: this.isFree,
    price: this.price,
    currency: this.currency,
    images: this.images,
    tags: this.tags,
    status: this.status,
    approvalStatus: this.approvalStatus,
    rejectionReason: this.rejectionReason,
    visibility: this.visibility,
    contactInfo: this.contactInfo,
    attendeeCount: this.getAttendeeCount('attending'),
    maybeCount: this.getAttendeeCount('maybe'),
    linkedIssues: this.linkedIssues,
    isActive: this.isCurrentlyActive(),
    isUpcoming: this.isUpcoming(),
    isPast: this.isPast()
  };
};

// Static method to get upcoming events
eventSchema.statics.getUpcomingEvents = function(query = {}) {
  const now = new Date();
  return this.find({
    ...query,
    status: 'published',
    isActive: true,
    startDate: { $gt: now }
  }).populate('organizer', 'username profile.firstName profile.lastName')
    .populate('coOrganizers', 'username profile.firstName profile.lastName')
    .populate('linkedIssues', 'title category status priority')
    .sort({ startDate: 1 });
};

// Static method to get events near location
eventSchema.statics.getEventsNearLocation = function(coordinates, maxDistance = 10000, query = {}) {
  return this.find({
    ...query,
    status: 'published',
    isActive: true,
    'location.coordinates': {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: coordinates
        },
        $maxDistance: maxDistance
      }
    }
  }).populate('organizer', 'username profile.firstName profile.lastName')
    .sort({ startDate: 1 });
};

// Static method to get events with user RSVP status
eventSchema.statics.getEventsWithRSVPStatus = function(userId, query = {}) {
  return this.find(query)
    .populate('organizer', 'username profile.firstName profile.lastName')
    .populate('coOrganizers', 'username profile.firstName profile.lastName')
    .lean()
    .then(events => {
      return events.map(event => {
        const eventObj = event.toObject ? event.toObject() : event;
        eventObj.userRSVPStatus = event.attendees.find(a => 
          a.user.toString() === userId.toString()
        )?.status || null;
        eventObj.isAttending = eventObj.userRSVPStatus === 'attending';
        return eventObj;
      });
    });
};

module.exports = mongoose.model('Event', eventSchema); 