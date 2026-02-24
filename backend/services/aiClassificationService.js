const Issue = require('../models/Issue');

/**
 * AI/ML Classification Service
 * Provides a pluggable interface for ML models with fallback rule-based logic
 */
class AIClassificationService {
  constructor() {
    this.mlEndpoint = process.env.ML_CLASSIFICATION_ENDPOINT;
    this.severityKeywords = {
      critical: ['emergency', 'danger', 'hazard', 'fire', 'flood', 'collapse', 'gas leak'],
      high: ['broken', 'damaged', 'blocked', 'overflow', 'leak', 'broken glass', 'pothole'],
      medium: ['dirty', 'litter', 'noise', 'light', 'sign', 'bench'],
      low: ['cosmetic', 'aesthetic', 'minor', 'small']
    };
    
    this.typeKeywords = {
      infrastructure: ['road', 'street', 'sidewalk', 'bridge', 'building', 'pavement', 'pothole'],
      safety: ['danger', 'hazard', 'unsafe', 'broken glass', 'sharp', 'fall'],
      environment: ['pollution', 'litter', 'garbage', 'trash', 'dirty', 'clean'],
      transportation: ['traffic', 'bus', 'train', 'parking', 'road', 'street'],
      utilities: ['water', 'electricity', 'gas', 'sewer', 'drain', 'pipe'],
      noise: ['noise', 'loud', 'sound', 'music', 'construction'],
      vandalism: ['graffiti', 'vandalism', 'damage', 'broken', 'destroyed']
    };
  }

  /**
   * Classify an issue using ML service or fallback to rule-based logic
   */
  async classifyIssue(issueData) {
    try {
      // Try ML service first if configured
      if (this.mlEndpoint) {
        const mlResult = await this.callMLService(issueData);
        if (mlResult) {
          return mlResult;
        }
      }
      
      // Fallback to rule-based classification
      return this.ruleBasedClassification(issueData);
    } catch (error) {
      console.error('Classification error:', error);
      // Return default classification on error
      return this.getDefaultClassification();
    }
  }

  /**
   * Call external ML service
   */
  async callMLService(issueData) {
    try {
      const response = await fetch(this.mlEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.ML_API_KEY || ''}`
        },
        body: JSON.stringify({
          text: issueData.description,
          title: issueData.title,
          category: issueData.category,
          images: issueData.images?.length > 0,
          audio: !!issueData.audio?.url
        })
      });

      if (!response.ok) {
        throw new Error(`ML service responded with status: ${response.status}`);
      }

      const result = await response.json();
      
      return {
        issueType: result.issueType || 'other',
        predictedSeverity: result.predictedSeverity || 'medium',
        priorityScore: result.priorityScore || 50,
        confidence: result.confidence || 0.5
      };
    } catch (error) {
      console.error('ML service call failed:', error);
      return null;
    }
  }

  /**
   * Rule-based classification using keywords and heuristics
   */
  ruleBasedClassification(issueData) {
    const text = `${issueData.title} ${issueData.description}`.toLowerCase();
    
    // Determine severity based on keywords
    let predictedSeverity = 'medium';
    for (const [severity, keywords] of Object.entries(this.severityKeywords)) {
      if (keywords.some(keyword => text.includes(keyword))) {
        predictedSeverity = severity;
        break;
      }
    }

    // Determine issue type based on keywords
    let issueType = 'other';
    for (const [type, keywords] of Object.entries(this.typeKeywords)) {
      if (keywords.some(keyword => text.includes(keyword))) {
        issueType = type;
        break;
      }
    }

    // Calculate priority score based on multiple factors
    let priorityScore = 50;
    
    // Severity multiplier
    const severityMultiplier = {
      critical: 1.8,
      high: 1.4,
      medium: 1.0,
      low: 0.6
    };
    
    priorityScore *= severityMultiplier[predictedSeverity];

    // Location density factor (if coordinates provided)
    if (issueData.location?.coordinates) {
      priorityScore = this.adjustForLocationDensity(issueData.location.coordinates, priorityScore);
    }

    // Time factor (recent issues get higher priority)
    const hoursSinceCreation = (Date.now() - new Date(issueData.createdAt).getTime()) / (1000 * 60 * 60);
    if (hoursSinceCreation < 24) {
      priorityScore *= 1.2; // 20% boost for issues less than 24 hours old
    }

    // Cap priority score
    priorityScore = Math.min(100, Math.max(0, priorityScore));

    return {
      issueType,
      predictedSeverity,
      priorityScore: Math.round(priorityScore),
      confidence: 0.7 // Rule-based confidence is moderate
    };
  }

  /**
   * Adjust priority based on nearby issue density
   */
  async adjustForLocationDensity(coordinates, baseScore) {
    try {
      const [longitude, latitude] = coordinates;
      
      // Find nearby issues within 1km radius
      const nearbyIssues = await Issue.find({
        location: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [longitude, latitude]
            },
            $maxDistance: 1000 // 1km
          }
        },
        status: { $in: ['Open', 'In Progress'] },
        createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } // Last 7 days
      });

      const densityFactor = Math.min(1.5, 1 + (nearbyIssues.length * 0.1));
      return baseScore * densityFactor;
    } catch (error) {
      console.error('Error calculating location density:', error);
      return baseScore;
    }
  }

  /**
   * Get default classification
   */
  getDefaultClassification() {
    return {
      issueType: 'other',
      predictedSeverity: 'medium',
      priorityScore: 50,
      confidence: 0.5
    };
  }

  /**
   * Reclassify existing issues (for batch processing)
   */
  async reclassifyIssues(limit = 100) {
    try {
      const issues = await Issue.find({
        'aiClassification.issueType': 'other',
        status: { $in: ['Open', 'In Progress'] }
      }).limit(limit);

      const results = [];
      for (const issue of issues) {
        const classification = await this.classifyIssue({
          title: issue.title,
          description: issue.description,
          category: issue.category,
          location: issue.location,
          images: issue.images,
          audio: issue.audio,
          createdAt: issue.createdAt
        });

        issue.aiClassification = {
          ...classification,
          classificationDate: new Date()
        };
        
        await issue.save();
        results.push({ issueId: issue._id, classification });
      }

      return results;
    } catch (error) {
      console.error('Error reclassifying issues:', error);
      throw error;
    }
  }
}

module.exports = new AIClassificationService(); 