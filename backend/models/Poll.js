const mongoose = require('mongoose');

const pollSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Poll title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Poll description is required'],
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters']
  },
  options: [{
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: [200, 'Option text cannot exceed 200 characters']
    },
    votes: [{
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      votedAt: {
        type: Date,
        default: Date.now
      }
    }]
  }],
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  category: {
    type: String,
    enum: ['civic', 'environment', 'transportation', 'safety', 'infrastructure', 'general'],
    default: 'general'
  },
  status: {
    type: String,
    enum: ['active', 'closed', 'draft'],
    default: 'active'
  },
  visibility: {
    type: String,
    enum: ['public', 'community', 'restricted'],
    default: 'public'
  },
  settings: {
    allowMultipleVotes: {
      type: Boolean,
      default: false
    },
    allowAnonymousVotes: {
      type: Boolean,
      default: false
    },
    requireVerification: {
      type: Boolean,
      default: false
    },
    maxVotesPerUser: {
      type: Number,
      default: 1,
      min: 1,
      max: 10
    }
  },
  startDate: {
    type: Date,
    default: Date.now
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
      trim: true,
      maxlength: [200, 'Address cannot exceed 200 characters']
    }
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: [50, 'Tag cannot exceed 50 characters']
  }],
  totalVotes: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes
pollSchema.index({ status: 1, endDate: 1 });
pollSchema.index({ createdBy: 1 });
pollSchema.index({ category: 1 });
pollSchema.index({ 'location': '2dsphere' }, { sparse: true });
pollSchema.index({ createdAt: -1 });

// Pre-save middleware to handle location
pollSchema.pre('save', function(next) {
  if (!this.location?.coordinates || 
      !Array.isArray(this.location.coordinates) || 
      this.location.coordinates.length !== 2 ||
      typeof this.location.coordinates[0] !== 'number' ||
      typeof this.location.coordinates[1] !== 'number') {
    if (this.location) {
      delete this.location;
    }
  } else {
    if (this.location) {
      this.location.type = 'Point';
    }
  }
  next();
});

// Pre-save middleware to update total votes
pollSchema.pre('save', function(next) {
  if (this.options) {
    this.totalVotes = this.options.reduce((total, option) => {
      return total + (option.votes ? option.votes.length : 0);
    }, 0);
  }
  next();
});


// Method to check if poll is currently active (not to conflict with isActive property)
pollSchema.methods.isPollActive = function() {
  const now = new Date();
  return this.status === 'active' && 
         this.isActive && 
         now >= this.startDate && 
         now <= this.endDate;
};

// Method to check if user has voted
pollSchema.methods.hasUserVoted = function(userId) {
  return this.options.some(option => 
    option.votes.some(vote => vote.user.toString() === userId.toString())
  );
};

// Method to get user's votes
pollSchema.methods.getUserVotes = function(userId) {
  const userVotes = [];
  this.options.forEach((option, optionIndex) => {
    option.votes.forEach(vote => {
      if (vote.user.toString() === userId.toString()) {
        userVotes.push({
          optionIndex,
          optionText: option.text,
          votedAt: vote.votedAt
        });
      }
    });
  });
  return userVotes;
};


// Method to vote on an option
pollSchema.methods.vote = function(userId, optionIndex) {
  if (!this.isPollActive()) {
    throw new Error('Poll is not active');
  }

  if (optionIndex < 0 || optionIndex >= this.options.length) {
    throw new Error('Invalid option index');
  }

  // Check if user has already voted (if multiple votes not allowed)
  if (!this.settings.allowMultipleVotes && this.hasUserVoted(userId)) {
    throw new Error('User has already voted');
  }

  // Check vote limit
  const userVoteCount = this.getUserVotes(userId).length;
  if (userVoteCount >= this.settings.maxVotesPerUser) {
    throw new Error('User has reached maximum vote limit');
  }

  // Add vote
  this.options[optionIndex].votes.push({
    user: userId,
    votedAt: new Date()
  });

  return this.save();
};

// Method to remove user's vote
pollSchema.methods.removeVote = function(userId, optionIndex) {
  if (optionIndex < 0 || optionIndex >= this.options.length) {
    throw new Error('Invalid option index');
  }

  const option = this.options[optionIndex];
  const voteIndex = option.votes.findIndex(vote => 
    vote.user.toString() === userId.toString()
  );

  if (voteIndex === -1) {
    throw new Error('User has not voted on this option');
  }

  option.votes.splice(voteIndex, 1);
  return this.save();
};


// Method to get poll results (without sensitive data)
pollSchema.methods.getResults = function() {
  return {
    id: this._id,
    title: this.title,
    description: this.description,
    totalVotes: this.totalVotes,
    options: this.options.map(option => ({
      text: option.text,
      votes: option.votes.length,
      percentage: this.totalVotes > 0 ? 
        Math.round((option.votes.length / this.totalVotes) * 100) : 0
    })),
    status: this.status,
    endDate: this.endDate,
    isActive: this.isPollActive()
  };
};

// Static method to get active polls
pollSchema.statics.getActivePolls = function(query = {}) {
  const now = new Date();
  return this.find({
    ...query,
    status: 'active',
    isActive: true,
    startDate: { $lte: now },
    endDate: { $gte: now }
  }).populate('createdBy', 'username profile.firstName profile.lastName')
    .sort({ createdAt: -1 });
};

// Static method to get polls with user vote status
pollSchema.statics.getPollsWithVoteStatus = function(userId, query = {}) {
  return this.find(query)
    .populate('createdBy', 'username profile.firstName profile.lastName')
    .lean()
    .then(polls => {
      return polls.map(poll => {
        const pollObj = poll.toObject ? poll.toObject() : poll;
        pollObj.hasVoted = poll.options.some(option => 
          option.votes.some(vote => vote.user.toString() === userId.toString())
        );
        pollObj.userVotes = poll.options.map((option, index) => ({
          optionIndex: index,
          optionText: option.text,
          hasVoted: option.votes.some(vote => 
            vote.user.toString() === userId.toString()
          )
        }));
        return pollObj;
      });
    });
};

module.exports = mongoose.model('Poll', pollSchema); 