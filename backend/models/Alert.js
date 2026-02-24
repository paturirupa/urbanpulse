const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Alert title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Alert description is required'],
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters']
  },
  type: {
    type: String,
    enum: ['air_quality', 'traffic', 'weather', 'safety', 'infrastructure', 'environmental', 'emergency', 'announcement'],
    required: true
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  source: {
    type: String,
    enum: ['admin', 'api', 'system', 'community', 'seed'],
    default: 'admin'
  },
  sourceName: {
    type: String,
    trim: true,
    maxlength: [100, 'Source name cannot exceed 100 characters']
  },
  externalId: {
    type: String,
    trim: true
  },
  location: {
    type: {
      type: String,
      enum: ['Point', 'Polygon']
    },
    coordinates: {
      type: mongoose.Schema.Types.Mixed,
      validate: {
        validator: function (val) {
          if (!val) return true;
          if (this.location.type === 'Point') {
            return Array.isArray(val) && val.length === 2 &&
              typeof val[0] === 'number' && typeof val[1] === 'number';
          }
          if (this.location.type === 'Polygon') {
            return Array.isArray(val) && val.length > 0 &&
              val.every(ring => Array.isArray(ring) && ring.length >= 3);
          }
          return false;
        },
        message: 'Invalid coordinates format'
      }
    },
    address: {
      type: String,
      trim: true,
      maxlength: [300, 'Address cannot exceed 300 characters']
    },
    city: {
      type: String,
      trim: true,
      maxlength: [100, 'City cannot exceed 100 characters']
    },
    state: {
      type: String,
      trim: true,
      maxlength: [100, 'State cannot exceed 100 characters']
    },
    country: {
      type: String,
      trim: true,
      maxlength: [100, 'Country cannot exceed 100 characters']
    }
  },
  data: {
    // Store raw data from external APIs
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  metrics: {
    // Store processed metrics
    airQualityIndex: {
      type: Number,
      min: 0,
      max: 500
    },
    trafficLevel: {
      type: String,
      enum: ['low', 'medium', 'high', 'severe']
    },
    temperature: {
      type: Number
    },
    humidity: {
      type: Number,
      min: 0,
      max: 100
    },
    windSpeed: {
      type: Number,
      min: 0
    },
    precipitation: {
      type: Number,
      min: 0
    }
  },
  status: {
    type: String,
    enum: ['active', 'resolved', 'expired', 'cancelled'],
    default: 'active'
  },
  priority: {
    type: Number,
    min: 1,
    max: 10,
    default: 5
  },
  startTime: {
    type: Date,
    default: Date.now
  },
  endTime: {
    type: Date,
    validate: {
      validator: function(v) {
        return !v || v > this.startTime;
      },
      message: 'End time must be after start time'
    }
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'approved'
  },
  visibility: {
    type: String,
    enum: ['public', 'community', 'restricted'],
    default: 'public'
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: [50, 'Tag cannot exceed 50 characters']
  }],
  affectedAreas: [{
    name: {
      type: String,
      trim: true,
      maxlength: [100, 'Area name cannot exceed 100 characters']
    },
    population: {
      type: Number,
      min: 0
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical']
    }
  }],
  recommendations: [{
    type: String,
    trim: true,
    maxlength: [500, 'Recommendation cannot exceed 500 characters']
  }],
  actions: [{
    action: {
      type: String,
      trim: true,
      maxlength: [200, 'Action cannot exceed 200 characters']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Action description cannot exceed 500 characters']
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed', 'cancelled'],
      default: 'pending'
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    dueDate: Date,
    completedAt: Date
  }],
  notifications: {
    email: {
      type: Boolean,
      default: true
    },
    push: {
      type: Boolean,
      default: true
    },
    sms: {
      type: Boolean,
      default: false
    },
    inApp: {
      type: Boolean,
      default: true
    }
  },
  isActive: {
    type: Boolean,
    default: true
  },
  upvotes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],
  upvoteCount: {
    type: Number,
    default: 0,
    min: 0,
  },
}, {
  timestamps: true
});

// Indexes
alertSchema.index({ type: 1, severity: 1 });
alertSchema.index({ source: 1, externalId: 1 });
alertSchema.index({ status: 1, startTime: 1 });
alertSchema.index({ createdBy: 1 });
alertSchema.index({ 'location': '2dsphere' }, { sparse: true });
alertSchema.index({ createdAt: -1 });
alertSchema.index({ endTime: 1 }, { sparse: true });
alertSchema.index({ upvoteCount: -1 });

// Pre-save middleware to handle location
alertSchema.pre('save', function(next) {
  if (!this.location?.coordinates || 
      !Array.isArray(this.location.coordinates)) {
    if (this.location) {
      delete this.location;
    }
  } else {
    // Set type based on coordinates structure
    if (this.location.coordinates.length === 2 && 
        typeof this.location.coordinates[0] === 'number') {
      this.location.type = 'Point';
    } else if (Array.isArray(this.location.coordinates[0])) {
      this.location.type = 'Polygon';
    }
  }
  next();
});

// Method to check if alert is currently active
alertSchema.methods.checkIsActive = function() {
  const now = new Date();
  return this.status === 'active' &&
         this.isActive &&
         now >= this.startTime &&
         (!this.endTime || now <= this.endTime);
};

// Method to check if alert is expired
alertSchema.methods.isExpired = function() {
  const now = new Date();
  return this.endTime && now > this.endTime;
};

// Method to get alert duration in minutes
alertSchema.methods.getDuration = function() {
  const end = this.endTime || new Date();
  return Math.floor((end - this.startTime) / (1000 * 60));
};

// Method to get public alert data
alertSchema.methods.getPublicData = function() {
  return {
    id: this._id,
    title: this.title,
    description: this.description,
    type: this.type,
    severity: this.severity,
    source: this.source,
    location: this.location,
    metrics: this.metrics,
    status: this.status,
    priority: this.priority,
    startTime: this.startTime,
    endTime: this.endTime,
    tags: this.tags,
    affectedAreas: this.affectedAreas,
    recommendations: this.recommendations,
    upvoteCount: this.upvoteCount || 0,
    isActive: this.checkIsActive(),
    isExpired: this.isExpired(),
    duration: this.getDuration()
  };
};

// Method to update from external API data
alertSchema.methods.updateFromAPI = function(apiData) {
  this.data = apiData;
  
  // Update metrics based on API data
  if (apiData.aqi) {
    this.metrics.airQualityIndex = apiData.aqi;
  }
  if (apiData.traffic_level) {
    this.metrics.trafficLevel = apiData.traffic_level;
  }
  if (apiData.temperature) {
    this.metrics.temperature = apiData.temperature;
  }
  if (apiData.humidity) {
    this.metrics.humidity = apiData.humidity;
  }
  if (apiData.wind_speed) {
    this.metrics.windSpeed = apiData.wind_speed;
  }
  if (apiData.precipitation) {
    this.metrics.precipitation = apiData.precipitation;
  }
  
  // Update severity based on metrics
  this.updateSeverity();
  
  return this.save();
};

// Method to update severity based on metrics
alertSchema.methods.updateSeverity = function() {
  if (this.type === 'air_quality' && this.metrics.airQualityIndex) {
    if (this.metrics.airQualityIndex >= 300) {
      this.severity = 'critical';
    } else if (this.metrics.airQualityIndex >= 200) {
      this.severity = 'high';
    } else if (this.metrics.airQualityIndex >= 100) {
      this.severity = 'medium';
    } else {
      this.severity = 'low';
    }
  } else if (this.type === 'traffic' && this.metrics.trafficLevel) {
    if (this.metrics.trafficLevel === 'severe') {
      this.severity = 'high';
    } else if (this.metrics.trafficLevel === 'high') {
      this.severity = 'medium';
    } else {
      this.severity = 'low';
    }
  }
};

// Static method to get active alerts
alertSchema.statics.getActiveAlerts = function(query = {}) {
  const now = new Date();
  return this.find({
    ...query,
    status: 'active',
    isActive: true,
    startTime: { $lte: now },
    $or: [
      { endTime: { $exists: false } },
      { endTime: { $gt: now } }
    ]
  }).populate('createdBy', 'username profile.firstName profile.lastName')
    .sort({ upvoteCount: -1, priority: -1, startTime: -1 });
};

// Static method to get alerts by type
alertSchema.statics.getAlertsByType = function(type, query = {}) {
  return this.find({
    ...query,
    type: type
  }).populate('createdBy', 'username profile.firstName profile.lastName')
    .sort({ startTime: -1 });
};

// Static method to get alerts near location
alertSchema.statics.getAlertsNearLocation = function(coordinates, maxDistance = 50000, query = {}) {
  return this.find({
    ...query,
    status: 'active',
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
  }).populate('createdBy', 'username profile.firstName profile.lastName')
    .sort({ priority: -1, startTime: -1 });
};

// Static method to get alerts by severity
alertSchema.statics.getAlertsBySeverity = function(severity, query = {}) {
  return this.find({
    ...query,
    severity: severity
  }).populate('createdBy', 'username profile.firstName profile.lastName')
    .sort({ startTime: -1 });
};

// Static method to get expired alerts
alertSchema.statics.getExpiredAlerts = function() {
  const now = new Date();
  return this.find({
    status: 'active',
    endTime: { $lt: now }
  });
};

// Static method to auto-expire alerts
alertSchema.statics.autoExpireAlerts = async function() {
  const expiredAlerts = await this.getExpiredAlerts();
  
  for (const alert of expiredAlerts) {
    alert.status = 'expired';
    await alert.save();
  }
  
  return expiredAlerts.length;
};

module.exports = mongoose.model('Alert', alertSchema); 