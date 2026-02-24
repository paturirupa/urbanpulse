const mongoose = require('mongoose');

const issueSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Issue title is required'],
    trim: true,
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  description: {
    type: String,
    required: [true, 'Issue description is required'],
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters']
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
  priority: {
    type: String,
    enum: ['Low', 'Medium', 'High'],
    default: 'Medium'
  },
  // Rule-based severity score (0-100) and derived priority level
  severityScore: {
    type: Number,
    min: 0,
    max: 100,
    default: 0,
    index: true
  },
  priorityLevel: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium',
    index: true
  },
  // ML-integrated priority score (0–100) and band, recalculated on every fetch
  mlPriorityScore: {
    type: Number,
    min: 0,
    max: 100,
    default: 0,
    index: true
  },
  priorityBand: {
    type: String,
    enum: ['high', 'medium', 'low'],
    default: 'low',
    index: true
  },
  status: {
    type: String,
    enum: ['Open', 'In Progress', 'Resolved'],
    default: 'Open'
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
  category: {
    type: String,
    enum: ['Infrastructure', 'Safety', 'Environment', 'Transportation', 'Utilities', 'Other'],
    default: 'Other'
  },
  reportedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  images: [{
    url: String,
    caption: String,
    filename: String,
    mimetype: String,
    size: Number
  }],
  audio: {
    url: String,
    filename: String,
    mimetype: String,
    size: Number,
    transcription: String,
    transcriptionStatus: {
      type: String,
      enum: ['pending', 'completed', 'failed'],
      default: 'pending'
    }
  },
  tags: [{
    type: String,
    trim: true
  }],
  upvotes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  downvotes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  comments: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    text: {
      type: String,
      required: true,
      maxlength: [500, 'Comment cannot exceed 500 characters']
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  linkedEvents: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event'
  }],
  isDeleted: {
    type: Boolean,
    default: false
  },
  resolvedAt: Date,
  resolvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  resolutionNotes: {
    type: String,
    maxlength: [500, 'Resolution notes cannot exceed 500 characters']
  },
  // AI/ML Classification fields
  aiClassification: {
    issueType: {
      type: String,
      enum: [
        // CATEGORY_SCORES keys (used by computePriorityScore)
        'water', 'electricity', 'drainage', 'road', 'traffic',
        'garbage', 'public_facility',
        // Legacy values kept for backward compatibility with existing documents
        'infrastructure', 'safety', 'environment', 'transportation',
        'utilities', 'noise', 'vandalism', 'graffiti',
        'other'
      ],
      default: 'other'
    },
    predictedSeverity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    },
    priorityScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 50
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.5
    },
    classificationDate: {
      type: Date,
      default: Date.now
    },
    // Whether the first uploaded image was used for classification
    imageUsed: {
      type: Boolean,
      default: false
    },
    // True when text and image predictions disagreed (lower scoring trust)
    uncertain: {
      type: Boolean,
      default: false
    }
  }
}, {
  timestamps: true
});

// Index for geospatial queries - only create if coordinates exist
issueSchema.index({ 'location': '2dsphere' }, { sparse: true });

// Index for common queries
issueSchema.index({ status: 1, priority: 1 });
issueSchema.index({ reportedBy: 1 });
issueSchema.index({ createdAt: -1 });
issueSchema.index({ severityScore: -1 });
issueSchema.index({ priorityLevel: 1 });

// Pre-save middleware to handle location
issueSchema.pre('save', function(next) {
  // If location coordinates are not provided or invalid, remove the location field
  if (!this.location?.coordinates || 
      !Array.isArray(this.location.coordinates) || 
      this.location.coordinates.length !== 2 ||
      typeof this.location.coordinates[0] !== 'number' ||
      typeof this.location.coordinates[1] !== 'number') {
    if (this.location) {
      delete this.location;
    }
  } else {
    // Ensure type is set to 'Point' when coordinates are valid
    if (this.location) {
      this.location.type = 'Point';
    }
  }
  next();
});

// Rule-based severity computation hook
// Runs on UPDATE only (votes, status changes) — NOT on initial creation.
// On creation, issueController sets severityScore/priorityLevel via the ML
// model; running this hook then would silently overwrite those values.
issueSchema.pre('save', function(next) {
  if (this.isNew) return next();

  // Base score
  let score = 0;

  // Category weighting
  const categoryWeights = {
    Infrastructure: 20,
    Safety: 35,
    Environment: 15,
    Transportation: 25,
    Utilities: 30,
    Other: 10
  };
  score += categoryWeights[this.category] || 10;

  // Location context from address keywords (simple heuristic)
  const addr = (this.location && this.location.address || '').toLowerCase();
  if (/(school|campus)/.test(addr)) score += 20;
  if (/(hospital|clinic)/.test(addr)) score += 25;
  if (/(high-traffic|high traffic|junction|intersection|highway|main road)/.test(addr)) score += 15;
  if (/(residential|apartment|colony|neighborhood)/.test(addr)) score += 10;

  // User votes influence (normalized up to 20 points)
  const netVotes = (this.upvotes?.length || 0) - (this.downvotes?.length || 0);
  score += Math.max(0, Math.min(20, netVotes));

  // Recency: issues reported very recently get urgency points that decay over time
  const hoursSince = (Date.now() - (this.createdAt ? +this.createdAt : Date.now())) / 36e5;
  if (hoursSince <= 6) score += 20;
  else if (hoursSince <= 24) score += 15;
  else if (hoursSince <= 72) score += 8;

  // Frequency: repeated reports hinted by tags or description keywords (heuristic)
  const desc = (this.description || '').toLowerCase();
  const repeats = (desc.match(/again|repeated|since last week|months|recurring/g) || []).length;
  score += Math.min(10, repeats * 3);

  // Clamp 0-100
  score = Math.max(0, Math.min(100, Math.round(score)));
  this.severityScore = score;

  // Map to priority level
  if (score >= 80) this.priorityLevel = 'critical';
  else if (score >= 60) this.priorityLevel = 'high';
  else if (score >= 40) this.priorityLevel = 'medium';
  else this.priorityLevel = 'low';

  // Also refresh mlPriorityScore so votes and time are reflected in the stored value
  try {
    const { computePriorityScore } = require('../utils/priorityScore');
    const CATEGORY_TO_ISSUE_TYPE = {
      Infrastructure: 'road', Safety: 'electricity', Environment: 'drainage',
      Transportation: 'traffic', Utilities: 'water', Other: 'other',
    };
    const mlIssueType = this.aiClassification?.issueType && this.aiClassification.issueType !== 'other'
      ? this.aiClassification.issueType
      : (CATEGORY_TO_ISSUE_TYPE[this.category] || 'other');
    const { mlPriorityScore, priorityBand } = computePriorityScore({
      issueType:   mlIssueType,
      confidence:  this.aiClassification?.confidence ?? 0.7,
      createdAt:   this.createdAt,
      upvoteCount: this.upvotes?.length || 0,
    });
    this.mlPriorityScore = mlPriorityScore;
    this.priorityBand    = priorityBand;
  } catch (err) {
    console.warn('[Issue pre-save] Could not refresh mlPriorityScore:', err.message);
  }

  next();
});

// Method to get public issue data (without sensitive info)
issueSchema.methods.getPublicData = function() {
  const issueObject = this.toObject();
  
  // Remove sensitive fields
  delete issueObject.__v;
  
  return issueObject;
};

// Static method to get issues with populated user data
issueSchema.statics.getIssuesWithUsers = function(query = {}) {
  return this.find(query)
    .populate('reportedBy', 'username profile.firstName profile.lastName')
    .populate('assignedTo', 'username profile.firstName profile.lastName')
    .populate('resolvedBy', 'username profile.firstName profile.lastName')
    .populate('comments.user', 'username profile.firstName profile.lastName')
    .populate('linkedEvents', 'title startDate category status')
    .sort({ createdAt: -1 });
};

module.exports = mongoose.model('Issue', issueSchema); 