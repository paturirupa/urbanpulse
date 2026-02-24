
const Issue = require('../models/Issue');
const User = require('../models/User');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { validationResult } = require('express-validator');
const { sendIssueStatusUpdateEmail } = require('../utils/email');
const { predictSeverity, ruleBasedScore } = require('../ml/severityModel');
const { classifyIssue, classifyImage } = require('../services/mlClassifier');
const { computePriorityScore, CATEGORY_SCORES } = require('../utils/priorityScore');
const { processUploadedFiles } = require('../middleware/upload');

/**
 * Re-compute mlPriorityScore/priorityBand for every issue based on the
 * current timestamp (so daysPending is always fresh) and sort descending.
 */
const CATEGORY_TO_ISSUE_TYPE = {
  Infrastructure: 'road',
  Safety:         'electricity',
  Environment:    'drainage',
  Transportation: 'traffic',
  Utilities:      'water',
  Other:          'other',
};

/**
 * Pick the issue type and confidence to use for scoring.
 *
 * Rules:
 *  1. If ML returned a real class (not 'other'), use it ONLY when its base
 *     score is >= the user's category fallback base score.
 *     → ML can upgrade a score (e.g. Infrastructure issue detected as water)
 *       but cannot downgrade it (Safety issue mis-classified as road).
 *  2. Otherwise fall back to the user's category with a fixed 0.7 confidence
 *     so the chosen category is always respected.
 */
function resolveIssueType(mlType, category) {
  const fallback         = CATEGORY_TO_ISSUE_TYPE[category] || 'other';
  const hasMLClass       = mlType && mlType !== 'other';
  const mlBase           = hasMLClass ? (CATEGORY_SCORES[mlType] ?? 0)    : 0;
  const fallbackBase     = CATEGORY_SCORES[fallback] ?? 0;
  const mlTakesPriority  = hasMLClass && mlBase >= fallbackBase;
  return {
    effectiveIssueType:  mlTakesPriority ? mlType   : fallback,
    effectiveConfidence: mlTakesPriority ? null      : 0.7,   // null = use ML conf
    usingML:             mlTakesPriority,
  };
}

function enrichAndSort(issues) {
  return issues
    .map(issue => {
      const plain = issue.toObject ? issue.toObject() : issue;
      const { effectiveIssueType, effectiveConfidence, usingML } =
        resolveIssueType(plain.aiClassification?.issueType, plain.category);
      const { mlPriorityScore, priorityBand } = computePriorityScore({
        issueType:   effectiveIssueType,
        confidence:  usingML
          ? (plain.aiClassification?.confidence ?? 0.5)
          : effectiveConfidence,
        createdAt:   plain.createdAt,
        upvoteCount: plain.upvotes?.length || 0,
      });
      return { ...plain, mlPriorityScore, priorityBand };
    })
    .sort((a, b) => b.mlPriorityScore - a.mlPriorityScore);
}

/**
 * Fuse text and image ML predictions into a single classification result.
 *
 * Rules (applied in order):
 *  1. Both agree on the same specific type
 *       → boost confidence: geometric-mean × 1.15, capped at 0.95
 *  2. One side returned 'other' (uncertain)
 *       → trust the specific prediction; discard the uncertain one
 *  3. Both specific but different types
 *       → higher-confidence side wins; mark uncertain = true so
 *         resolveIssueType can apply the user's category floor
 *
 * @param {{ issueType, category, confidence }|null} textResult
 * @param {{ issueType, category, confidence }|null} imageResult
 * @returns {{ issueType, category, confidence, uncertain, imageUsed }|null}
 */
function fusePredictions(textResult, imageResult) {
  if (!textResult && !imageResult) return null;
  if (!imageResult) return { ...textResult, imageUsed: false, uncertain: textResult.uncertain ?? false };
  if (!textResult)  return { ...imageResult, imageUsed: true };

  const textType  = textResult.issueType;
  const imageType = imageResult.issueType;
  const textConf  = textResult.confidence  ?? 0.5;
  const imageConf = imageResult.confidence ?? 0.5;

  // Case 1: agree on a specific type → boost confidence
  if (textType === imageType && textType !== 'other') {
    const boosted = Math.min(0.95, Math.sqrt(textConf * imageConf) * 1.15);
    return {
      issueType:  textType,
      category:   textResult.category,
      confidence: Math.round(boosted * 10000) / 10000,
      uncertain:  false,
      imageUsed:  true,
    };
  }

  // Case 2: one side returned 'other' — trust the specific prediction
  if (textType === 'other' && imageType !== 'other') {
    return { ...imageResult, imageUsed: true,  uncertain: imageResult.uncertain ?? false };
  }
  if (imageType === 'other') {
    return { ...textResult, imageUsed: false, uncertain: textResult.uncertain  ?? false };
  }

  // Case 3: both specific but disagree — higher confidence wins, flag uncertain
  const usingImage = imageConf > textConf;
  const winner     = usingImage ? imageResult : textResult;
  return {
    issueType:  winner.issueType,
    category:   winner.category,
    confidence: winner.confidence,
    uncertain:  true,
    imageUsed:  usingImage,
  };
}

/**
 * @desc    Approve/reject issue (Admin only)
 * @route   PATCH /api/admin/issues/:id/approval
 * @access  Private (Admin)
 */
const updateIssueApproval = asyncHandler(async (req, res, next) => {
  const { approvalStatus, rejectionReason } = req.body;
  if (!['approved', 'rejected'].includes(approvalStatus)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid approval status'
    });
  }
  const issue = await Issue.findById(req.params.id);
  if (!issue) {
    return res.status(404).json({
      success: false,
      message: 'Issue not found'
    });
  }
  issue.approvalStatus = approvalStatus;
  issue.approvedBy = req.user._id;
  issue.approvedAt = new Date();
  if (approvalStatus === 'rejected') {
    issue.rejectionReason = rejectionReason;
  }
  if (approvalStatus === 'approved' && !issue.status) {
    issue.status = 'Open';
  }
  await issue.save();
  await issue.populate('reportedBy', 'username email profile.firstName profile.lastName');

  // ── Gamification: reward reporter when issue is approved ──────────────────
  if (approvalStatus === 'approved' && issue.reportedBy?._id) {
    User.findByIdAndUpdate(issue.reportedBy._id, {
      $inc: { 'stats.reputation': 15 }
    }).catch(err => console.error('[Gamification] Approval rep update failed:', err.message));
  }

  // Notify reporter about approval/rejection (non-blocking)
  try {
    const reporter = issue.reportedBy;
    const reporterEmail = reporter?.email;
    const reporterName = reporter?.username || `${reporter?.profile?.firstName || ''} ${reporter?.profile?.lastName || ''}`.trim() || 'Contributor';
    if (reporterEmail) {
      const newStatus = approvalStatus === 'approved' ? 'Approved' : 'Rejected';
      sendIssueStatusUpdateEmail(reporterEmail, reporterName, issue.title, newStatus)
        .then(() => console.info(`Approval email sent to ${reporterEmail} for issue ${issue._id}`))
        .catch(err => console.error(`Failed to send approval email to ${reporterEmail}:`, err?.message || err));
    } else {
      console.info(`No reporter email found for issue ${issue._id}; skipping approval email.`);
    }
  } catch (err) {
    console.error('Error while attempting to send approval email:', err?.message || err);
  }
  res.status(200).json({
    success: true,
    message: `Issue ${approvalStatus}`,
    data: {
      issue: issue.getPublicData()
    }
  });
});

/**
 * @desc    Create a new issue with admin notification
 * @route   POST /api/issues
 * @access  Private
 */
const createIssue = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation errors',
      errors: errors.array()
    });
  }

  const issueData = {
    ...req.body,
    reportedBy: req.user._id,
    approvalStatus: 'pending' // Issues need admin approval
  };

  // Handle location data
  if (issueData.location) {
    if (issueData.location.coordinates && issueData.location.coordinates.length === 2) {
      issueData.location = {
        type: 'Point',
        coordinates: [parseFloat(issueData.location.coordinates[0]), parseFloat(issueData.location.coordinates[1])],
        address: issueData.location.address || ''
      };
    } else if (issueData.location.address) {
      issueData.location = {
        address: issueData.location.address
      };
    }
  }

  // Compute ageDays and other derived features for scorer
  const now = new Date();
  const createdAt = issueData.createdAt ? new Date(issueData.createdAt) : now;
  const ageDays = Math.max(0, Math.floor((now - createdAt) / (1000*60*60*24)));

  // Map Issue model categories to severityModel catWeights keys
  const CATEGORY_TO_SEVERITY_CAT = {
    Infrastructure: 'pothole',
    Safety:         'traffic',
    Environment:    'waste',
    Transportation: 'traffic',
    Utilities:      'water',
    Other:          'other',
  };

  // Detect semantic locationType from address keywords
  const addr = (issueData.location?.address || '').toLowerCase();
  let detectedLocationType = (issueData.locationType || '').toLowerCase();
  if (!detectedLocationType || detectedLocationType === 'other') {
    if (addr.includes('hospital') || addr.includes('clinic') || addr.includes('medical')) {
      detectedLocationType = 'hospital';
    } else if (addr.includes('school') || addr.includes('college') || addr.includes('university') || addr.includes('campus')) {
      detectedLocationType = 'school';
    } else if (addr.includes('highway') || addr.includes('expressway')) {
      detectedLocationType = 'highway';
    } else if (addr.includes('residential') || addr.includes('colony') || addr.includes('nagar') || addr.includes('apartment')) {
      detectedLocationType = 'residential';
    } else {
      detectedLocationType = 'other';
    }
  }

  const scorerInput = {
    category:     CATEGORY_TO_SEVERITY_CAT[issueData.category] || 'other',
    locationType: detectedLocationType,
    userSeverity: issueData.userSeverity || 3,
    reportsCount: issueData.reportsCount || 0,
    ageDays,
    isResolved: issueData.isResolved || false
  };

  try {
    const { score } = await predictSeverity(scorerInput);
    issueData.severityScore = score;
    if (score >= 80) issueData.priorityLevel = 'critical';
    else if (score >= 60) issueData.priorityLevel = 'high';
    else if (score >= 40) issueData.priorityLevel = 'medium';
    else issueData.priorityLevel = 'low';
  } catch (err) {
    // fallback
    issueData.severityScore = ruleBasedScore(scorerInput);
    // map to priorityLevel
    const s = issueData.severityScore;
    if (s >= 80) issueData.priorityLevel = 'critical';
    else if (s >= 60) issueData.priorityLevel = 'high';
    else if (s >= 40) issueData.priorityLevel = 'medium';
    else issueData.priorityLevel = 'low';
  }

  // ── ML text classification ────────────────────────────────────────────────
  // Calls the Flask ML API; if unavailable the issue is still created with
  // schema defaults for aiClassification.
  try {
    const mlResult = await classifyIssue(issueData.description);
    issueData.aiClassification = {
      issueType:          mlResult.issueType,
      confidence:         mlResult.confidence,
      classificationDate: new Date(),
    };
    // Only apply ML category if the user did not provide one explicitly
    if (!req.body.category) {
      issueData.category = mlResult.category;
    }
  } catch (err) {
    console.warn('[ML] Classification unavailable — using schema defaults:', err.message);
  }

  // ── Image classification (CLIP zero-shot) ─────────────────────────────────
  // Only runs when at least one image was uploaded with the issue.
  // Failures are non-fatal — the issue is still created without image ML.
  let imageMLResult = null;
  if (req.files?.images?.length) {
    try {
      imageMLResult = await classifyImage(req.files.images[0].path);
    } catch (err) {
      console.warn('[ML] Image classification unavailable:', err.message);
    }
  }

  // ── Fuse text + image predictions ─────────────────────────────────────────
  // Build a text result shape from whatever the text classifier set (may be
  // null if Flask was down) and fuse it with the image result.
  const textMLResult = issueData.aiClassification
    ? {
        issueType:  issueData.aiClassification.issueType,
        category:   issueData.category,
        confidence: issueData.aiClassification.confidence,
      }
    : null;

  const fused = fusePredictions(textMLResult, imageMLResult);
  if (fused) {
    issueData.aiClassification = {
      ...issueData.aiClassification,
      issueType:          fused.issueType,
      confidence:         fused.confidence,
      classificationDate: issueData.aiClassification?.classificationDate || new Date(),
      uncertain:          fused.uncertain  || false,
      imageUsed:          fused.imageUsed  || false,
    };
    // Only override the user's chosen category if they did not set one
    if (!req.body.category) {
      issueData.category = fused.category;
    }
  }

  // ── Priority scoring ──────────────────────────────────────────────────────
  // ML can upgrade a score (detect a more serious type) but cannot downgrade
  // below what the user's chosen category warrants.
  const { effectiveIssueType, effectiveConfidence, usingML } =
    resolveIssueType(issueData.aiClassification?.issueType, issueData.category);

  const { mlPriorityScore, priorityBand } = computePriorityScore({
    issueType:   effectiveIssueType,
    confidence:  usingML
      ? (issueData.aiClassification?.confidence ?? 0.5)
      : effectiveConfidence,
    createdAt:   new Date(),
    upvoteCount: 0,
  });
  issueData.mlPriorityScore = mlPriorityScore;
  issueData.priorityBand    = priorityBand;

  // ── Uploaded images ────────────────────────────────────────────────────────
  if (req.files && (req.files.images?.length || req.files.audio?.length)) {
    const uploaded = processUploadedFiles(req.files);
    if (uploaded.images?.length) issueData.images = uploaded.images;
  }

  // ── Duplicate detection ────────────────────────────────────────────────────
  // Three-tier check so paraphrased reports from different users are caught:
  //
  //  Tier 1 – same category within 500 m → block immediately.
  //           Different real-world problems at the same location almost always
  //           belong to different categories, so this is safe and catches
  //           "Open manhole" vs "Broken sewer cover" (both Utilities, 30 m apart).
  //
  //  Tier 2 – ANY category within 300 m + ≥ 1 shared keyword → block.
  //           Catches cross-category paraphrases with some text evidence.
  //
  //  Tier 3 – No GPS: same category + 2 matching keywords → block.
  //           Text-only path for users who don't share location.
  try {
    const DUP_STOP_WORDS = new Set([
      'this','that','there','with','have','from','they','will','been','were',
      'what','when','where','which','also','into','some','such','then','than',
      'more','very','just','like','over','after','about','these','those','your',
      'their','could','would','should','issue','problem','near','road','street',
      'area','please','here','around','along','side',
    ]);

    const extractKeywords = (text) =>
      new Set(
        (text || '')
          .toLowerCase()
          .replace(/[^\w\s]/g, ' ')
          .split(/\s+/)
          .filter(w => w.length >= 4 && !DUP_STOP_WORDS.has(w))
      );

    const newWords = new Set([
      ...extractKeywords(issueData.title),
      ...extractKeywords(issueData.description),
    ]);

    const countShared = (candidate) => {
      const cWords = new Set([
        ...extractKeywords(candidate.title),
        ...extractKeywords(candidate.description),
      ]);
      return [...newWords].filter(w => cWords.has(w)).length;
    };

    const hasCoords  = issueData.location?.coordinates?.length === 2;
    const coords     = hasCoords ? issueData.location.coordinates : null;
    const toRadians  = (metres) => metres / 6378100;
    let   duplicate  = null;

    if (hasCoords) {
      // ── Tier 1: same category within 500 m + ≥ 1 shared keyword ────────
      // The keyword requirement prevents false positives when two genuinely
      // different issues (e.g. "Pothole" vs "Broken streetlight") share the
      // same category and are near each other.
      const sameCatNearby = await Issue.find({
        isDeleted:      { $ne: true },
        approvalStatus: { $ne: 'rejected' },
        category:       issueData.category || 'Other',
        location: { $geoWithin: { $centerSphere: [coords, toRadians(500)] } },
      })
        .select('title description category status approvalStatus createdAt')
        .limit(25)
        .lean();

      for (const c of sameCatNearby) {
        if (countShared(c) >= 1) { duplicate = c; break; }
      }

      // ── Tier 2: any category within 300 m + ≥ 2 shared keywords ────────
      if (!duplicate) {
        const nearby = await Issue.find({
          isDeleted:      { $ne: true },
          approvalStatus: { $ne: 'rejected' },
          location: { $geoWithin: { $centerSphere: [coords, toRadians(300)] } },
        })
          .select('title description category status approvalStatus createdAt')
          .limit(25)
          .lean();

        for (const c of nearby) {
          if (countShared(c) >= 2) { duplicate = c; break; }
        }
      }
    }

    // ── Tier 3: no GPS — same category + 2 keyword matches ──────────────
    if (!duplicate && newWords.size >= 2) {
      const kwList = [...newWords].slice(0, 4);
      const textQuery = {
        isDeleted:      { $ne: true },
        approvalStatus: { $ne: 'rejected' },
        category:       issueData.category || 'Other',
        $and: kwList.slice(0, 2).map(w => ({
          $or: [
            { title:       { $regex: w, $options: 'i' } },
            { description: { $regex: w, $options: 'i' } },
          ],
        })),
      };

      const textCandidates = await Issue.find(textQuery)
        .select('title description category status approvalStatus createdAt')
        .limit(10)
        .lean();

      for (const c of textCandidates) {
        if (countShared(c) >= 2) { duplicate = c; break; }
      }
    }

    if (duplicate) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        message: 'This issue has already been reported.',
        data: { existingIssue: duplicate },
      });
    }
  } catch (dupErr) {
    console.error('[Duplicate check] Query failed:', dupErr.message);
  }
  // ─────────────────────────────────────────────────────────────────────────

  const issue = await Issue.create(issueData);

  // Populate reporter info
  await issue.populate('reportedBy', 'username profile.firstName profile.lastName');

  // TODO: Send notification to admins (implement notification service)
  console.log(`New issue reported: ${issue.title} by ${req.user.username}`);

  // ── Gamification: credit reporter ─────────────────────────────────────────
  User.findByIdAndUpdate(req.user._id, {
    $inc: { 'stats.issuesReported': 1, 'stats.reputation': 10 }
  }).catch(err => console.error('[Gamification] issuesReported update failed:', err.message));

  // ── Notify zone subscribers (non-blocking fire-and-forget) ─────────────────
  if (issue.location?.coordinates?.length === 2) {
    setImmediate(async () => {
      try {
        const { ZONES, detectZone } = require('../routes/subscriptions');
        const { sendZoneAlertEmail } = require('../utils/email');
        const User = require('../models/User');

        const zoneKey = detectZone(issue.location.coordinates);
        if (!zoneKey) return;

        const zoneName = ZONES[zoneKey].name;
        const subscribers = await User.find({
          subscribedZones: zoneKey,
          _id: { $ne: issue.reportedBy },
          'preferences.notifications.email': { $ne: false },
        }).select('email username');

        for (const sub of subscribers) {
          sendZoneAlertEmail(sub.email, sub.username, zoneName, issue.title, issue.category)
            .catch(err => console.error(`[Zone Alert] Failed to notify ${sub.email}:`, err.message));
        }
        if (subscribers.length > 0) {
          console.log(`[Zone Alert] Notified ${subscribers.length} subscribers in ${zoneName}`);
        }
      } catch (err) {
        console.error('[Zone Alert] Error notifying subscribers:', err.message);
      }
    });
  }

  res.status(201).json({
    success: true,
    message: 'Issue submitted for approval',
    data: {
      issue: issue.getPublicData()
    }
  });
});

/**
 * @desc    Get all issues (with pagination and filters)
 * @route   GET /api/issues
 * @access  Private
 */
const getIssues = asyncHandler(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  // Build query
  const query = {};
  
  if (req.query.status) {
    query.status = req.query.status;
  }
  
  if (req.query.priority) {
    query.priority = req.query.priority;
  }
  
  if (req.query.category) {
    query.category = req.query.category;
  }

  // Show all issues to all users (remove the restrictive query)
  // Only filter by user if specifically requested
  if (req.query.myIssues === 'true') {
    query.reportedBy = req.user._id;
  }

  // Non-admin users should only see approved issues by default
  if (req.user.role !== 'admin' && req.query.myIssues !== 'true') {
    query.approvalStatus = 'approved';
  }

  const issues = await Issue.getIssuesWithUsers(query)
    .sort({ createdAt: -1 }) // Show newest first
    .skip(skip)
    .limit(limit);

  const total = await Issue.countDocuments(query);

  res.status(200).json({
    success: true,
    data: {
      issues: enrichAndSort(issues),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    }
  });
});

/**
 * @desc    Get prioritized issues sorted by severityScore (desc)
 * @route   GET /api/issues/prioritized
 * @access  Private
 */
const getPrioritizedIssues = asyncHandler(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const query = {};
  if (req.query.status) query.status = req.query.status;
  if (req.query.category) query.category = req.query.category;
  if (req.query.priorityLevel) query.priorityLevel = req.query.priorityLevel;
  if (req.query.approvalStatus) query.approvalStatus = req.query.approvalStatus;

  // Non-admin users should only see approved issues by default
  if (req.user.role !== 'admin' && !req.query.approvalStatus) {
    query.approvalStatus = 'approved';
  }

  const [issues, total] = await Promise.all([
    Issue.find(query)
      .populate('reportedBy', 'username profile.firstName profile.lastName')
      .populate('assignedTo', 'username profile.firstName profile.lastName')
      .populate('resolvedBy', 'username profile.firstName profile.lastName')
      .populate('linkedEvents', 'title startDate category status')
      .sort({ mlPriorityScore: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Issue.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: {
      issues: enrichAndSort(issues),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    }
  });
});

/**
 * @desc    Get nearby issues using geospatial query
 * @route   GET /api/issues/nearby?lat=..&lng=..&radius=..(meters)
 * @access  Private
 */
const getNearbyIssues = asyncHandler(async (req, res, next) => {
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  const radius = parseInt(req.query.radius) || 5000; // meters

  if (!isFinite(lat) || !isFinite(lng)) {
    return res.status(400).json({ success: false, message: 'lat and lng are required' });
  }
  const baseQuery = {
    location: {
      $near: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: radius
      }
    }
  };

  // Only include approved issues for non-admins
  if (req.user.role !== 'admin') {
    baseQuery.approvalStatus = 'approved';
  }

  const issues = await Issue.find(baseQuery)
    .populate('reportedBy', 'username')
    .sort({ severityScore: -1, createdAt: -1 })
    .limit(parseInt(req.query.limit) || 20);

  res.json({ success: true, data: { issues } });
});

/**
 * @desc    Get single issue
 * @route   GET /api/issues/:id
 * @access  Private
 */
const getIssue = asyncHandler(async (req, res, next) => {
  const issue = await Issue.getIssuesWithUsers({ _id: req.params.id });

  if (!issue || issue.length === 0) {
    return next(new AppError('Issue not found', 404));
  }

  // Check if user can access this issue
  const issueData = issue[0];
  // If the issue is not approved, only the reporter or an admin can view it
  if (issueData.approvalStatus !== 'approved') {
    if (req.user.role !== 'admin' && issueData.reportedBy._id.toString() !== req.user._id.toString()) {
      return next(new AppError('Not authorized to access this issue', 403));
    }
  } else {
    // For approved issues, keep the existing resolved-access rule
    if (req.user.role !== 'admin' && 
        issueData.reportedBy._id.toString() !== req.user._id.toString() &&
        issueData.status === 'Resolved') {
      return next(new AppError('Not authorized to access this issue', 403));
    }
  }

  res.status(200).json({
    success: true,
    data: {
      issue: issueData.getPublicData()
    }
  });
});

/**
 * @desc    Update issue status (Admin only)
 * @route   PATCH /api/issues/:id/status
 * @access  Private (Admin)
 */

const updateIssueStatus = asyncHandler(async (req, res, next) => {
  const { status, resolutionNotes, assignedTo, priority } = req.body;

  if (!['Open', 'In Progress', 'Resolved'].includes(status)) {
    return next(new AppError('Invalid status', 400));
  }

  const issue = await Issue.findById(req.params.id);
  
  if (!issue) {
    return next(new AppError('Issue not found', 404));
  }

  // Update issue
  issue.status = status;
  if (resolutionNotes) {
    issue.resolutionNotes = resolutionNotes;
  }
  if (assignedTo) {
    issue.assignedTo = assignedTo;
  }
  // priority field is no longer set manually by users/admin here; use priorityLevel/severityScore

  await issue.save();

  // ── Gamification: reward reporter on resolution ───────────────────────────
  if (status === 'Resolved' && issue.reportedBy) {
    User.findByIdAndUpdate(issue.reportedBy, {
      $inc: { 'stats.issuesResolved': 1, 'stats.reputation': 20 }
    }).catch(err => console.error('[Gamification] Resolved stats update failed:', err.message));
  }

  // Populate updated issue
  await issue.populate('reportedBy', 'username profile.firstName profile.lastName email');
  await issue.populate('assignedTo', 'username profile.firstName profile.lastName');

  // Send notification email to reporter about status change (non-blocking)
  try {
    const reporter = issue.reportedBy;
    const reporterEmail = reporter?.email;
    const reporterName = reporter?.username || `${reporter?.profile?.firstName || ''} ${reporter?.profile?.lastName || ''}`.trim() || 'Contributor';

    if (reporterEmail) {
      // fire-and-forget: don't await to avoid delaying API response
      sendIssueStatusUpdateEmail(reporterEmail, reporterName, issue.title, status)
        .then(() => console.info(`Status update email sent to ${reporterEmail} for issue ${issue._id}`))
        .catch(err => console.error(`Failed to send status email to ${reporterEmail}:`, err.message));
    } else {
      console.info(`No reporter email found for issue ${issue._id}; skipping status email.`);
    }
  } catch (emailErr) {
    // Log but don't fail the request
    console.error('Unexpected error while attempting to send issue status email:', emailErr?.message || emailErr);
  }

  res.status(200).json({
    success: true,
    message: 'Issue status updated successfully',
    data: {
      issue: issue.getPublicData()
    }
  });
});

/**
 * @desc    Add comment to issue
 * @route   POST /api/issues/:id/comments
 * @access  Private
 */
const addComment = asyncHandler(async (req, res, next) => {
  const { text } = req.body;

  if (!text || text.trim().length === 0) {
    return next(new AppError('Comment text is required', 400));
  }

  const issue = await Issue.findById(req.params.id);
  
  if (!issue) {
    return next(new AppError('Issue not found', 404));
  }

  // Add comment
  issue.comments.push({
    user: req.user._id,
    text: text.trim(),
    createdAt: new Date()
  });

  await issue.save();

  // Populate the new comment with user info
  await issue.populate('comments.user', 'username profile.firstName profile.lastName');

  const newComment = issue.comments[issue.comments.length - 1];

  res.status(201).json({
    success: true,
    message: 'Comment added successfully',
    data: {
      comment: {
        _id: newComment._id,
        text: newComment.text,
        createdAt: newComment.createdAt,
        user: {
          _id: newComment.user._id,
          username: newComment.user.username,
          firstName: newComment.user.profile?.firstName,
          lastName: newComment.user.profile?.lastName
        }
      }
    }
  });
});

/**
 * @desc    Vote on issue (like/dislike)
 * @route   POST /api/issues/:id/vote
 * @access  Private
 */
const voteIssue = asyncHandler(async (req, res, next) => {
  const { voteType } = req.body; // 'upvote' or 'downvote'

  if (!['upvote', 'downvote'].includes(voteType)) {
    return next(new AppError('Invalid vote type. Must be "upvote" or "downvote"', 400));
  }

  const issue = await Issue.findById(req.params.id);
  
  if (!issue) {
    return next(new AppError('Issue not found', 404));
  }

  const userId = req.user._id;

  // Remove existing votes from this user
  issue.upvotes = issue.upvotes.filter(id => id.toString() !== userId.toString());
  issue.downvotes = issue.downvotes.filter(id => id.toString() !== userId.toString());

  // Add new vote
  if (voteType === 'upvote') {
    issue.upvotes.push(userId);
  } else {
    issue.downvotes.push(userId);
  }

  await issue.save();

  // ── Auto-create / escalate civic alert on upvote milestone ─────────────────
  if (voteType === 'upvote') {
    const upvoteCount = issue.upvotes.length;
    const THRESHOLDS = [10, 20, 50];

    if (THRESHOLDS.includes(upvoteCount)) {
      try {
        const Alert = require('../models/Alert');

        const CATEGORY_TO_ALERT_TYPE = {
          Infrastructure: 'infrastructure',
          Safety:         'safety',
          Environment:    'environmental',
          Transportation: 'traffic',
          Utilities:      'infrastructure',
          Other:          'announcement',
        };

        const severity  = upvoteCount >= 50 ? 'critical' : upvoteCount >= 20 ? 'high' : 'medium';
        const alertType = CATEGORY_TO_ALERT_TYPE[issue.category] || 'announcement';
        const priority  = upvoteCount >= 50 ? 9 : upvoteCount >= 20 ? 7 : 5;

        const existingAlert = await Alert.findOne({ externalId: issue._id.toString() });

        if (!existingAlert) {
          await Alert.create({
            title:       `High Community Concern: ${issue.title}`,
            description: issue.description,
            type:        alertType,
            severity,
            source:      'community',
            sourceName:  'UrbanPulse Community',
            externalId:  issue._id.toString(),
            status:      'active',
            isActive:    true,
            priority,
            affectedAreas: issue.location?.address
              ? [{ name: issue.location.address, severity }]
              : [],
            tags: ['community-verified', 'upvoted'],
            startTime: new Date(),
            location: issue.location?.coordinates?.length === 2
              ? {
                  type:        'Point',
                  coordinates: issue.location.coordinates,
                  address:     issue.location.address || '',
                  city:        'Hyderabad',
                  state:       'Telangana',
                  country:     'India',
                }
              : undefined,
          });
          console.log(`[Alerts] Auto-created community alert for issue ${issue._id} at ${upvoteCount} upvotes`);
        } else {
          // Escalate severity if the new threshold is higher
          const SEVERITY_RANK = { low: 0, medium: 1, high: 2, critical: 3 };
          if (SEVERITY_RANK[severity] > SEVERITY_RANK[existingAlert.severity]) {
            existingAlert.severity = severity;
            existingAlert.priority = priority;
            await existingAlert.save();
            console.log(`[Alerts] Escalated community alert for issue ${issue._id} to ${severity}`);
          }
        }
      } catch (alertErr) {
        // Non-fatal — do not fail the vote response
        console.error('[Alerts] Failed to auto-create community alert:', alertErr.message);
      }
    }
  }

  res.status(200).json({
    success: true,
    message: `${voteType} recorded successfully`,
    data: {
      upvotes: issue.upvotes.length,
      downvotes: issue.downvotes.length,
      userVote: voteType
    }
  });
});

/**
 * @desc    Get issue comments
 * @route   GET /api/issues/:id/comments
 * @access  Private
 */
const getIssueComments = asyncHandler(async (req, res, next) => {
  const issue = await Issue.findById(req.params.id)
    .populate('comments.user', 'username profile.firstName profile.lastName')
    .select('comments');

  if (!issue) {
    return next(new AppError('Issue not found', 404));
  }

  res.status(200).json({
    success: true,
    data: {
      comments: issue.comments.map(comment => ({
        _id: comment._id,
        text: comment.text,
        createdAt: comment.createdAt,
        user: {
          _id: comment.user._id,
          username: comment.user.username,
          firstName: comment.user.profile?.firstName,
          lastName: comment.user.profile?.lastName
        }
      }))
    }
  });
});

/**
 * @desc    Get recent issues for dashboard (only approved)
 * @route   GET /api/issues/recent
 * @access  Private
 */
const getRecentIssues = asyncHandler(async (req, res, next) => {
  const limit = parseInt(req.query.limit) || 5;

  // Show only approved issues to all users
  const query = {
    approvalStatus: 'approved'
  };

  const issues = await Issue.getIssuesWithUsers(query)
    .sort({ createdAt: -1 })
    .limit(limit);

  res.status(200).json({
    success: true,
    data: {
      issues: enrichAndSort(issues)
    }
  });
});

/**
 * @desc    Get admin dashboard stats
 * @route   GET /api/admin/dashboard
 * @access  Private (Admin)
 */
const getAdminDashboard = asyncHandler(async (req, res, next) => {
  // Get issue statistics
  const issueStats = await Issue.aggregate([
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ]);

  const priorityStats = await Issue.aggregate([
    {
      $group: {
        _id: '$priority',
        count: { $sum: 1 }
      }
    }
  ]);

  const categoryStats = await Issue.aggregate([
    {
      $group: {
        _id: '$category',
        count: { $sum: 1 }
      }
    }
  ]);

  // Get recent issues
  const recentIssues = await Issue.find()
    .populate('reportedBy', 'username profile.firstName profile.lastName')
    .sort({ createdAt: -1 })
    .limit(10);

  // Get total counts
  const totalIssues = await Issue.countDocuments();
  const openIssues = await Issue.countDocuments({ status: 'Open' });
  const inProgressIssues = await Issue.countDocuments({ status: 'In Progress' });
  const resolvedIssues = await Issue.countDocuments({ status: 'Resolved' });

  res.status(200).json({
    success: true,
    data: {
      stats: {
        total: totalIssues,
        open: openIssues,
        inProgress: inProgressIssues,
        resolved: resolvedIssues,
        byStatus: issueStats,
        byPriority: priorityStats,
        byCategory: categoryStats
      },
      recentIssues: recentIssues.map(issue => issue.getPublicData())
    }
  });
});

module.exports = {
  createIssue,
  getIssues,
  getPrioritizedIssues,
  getNearbyIssues,
  getIssue,
  updateIssueStatus,
  addComment,
  voteIssue,
  getRecentIssues,
  getIssueComments,
  getAdminDashboard,
  updateIssueApproval,
  enrichAndSort,
};