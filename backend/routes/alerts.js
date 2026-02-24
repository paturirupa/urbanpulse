const express = require('express');
const { protect, isAdmin } = require('../middleware/auth');
const Alert = require('../models/Alert');
const router = express.Router();

// ── Hardcoded civic alerts (temporary) — refreshed on every server start ──────
const HARDCODED_ALERTS = [
  {
    title: 'Heavy Waterlogging — Kukatpally Underpass',
    description:
      'Severe waterlogging reported at Kukatpally underpass due to overnight rainfall. ' +
      'Water levels are 2–3 feet deep. Commuters are advised to use alternate routes via KPHB Colony Road.',
    type: 'infrastructure',
    severity: 'high',
    source: 'seed',
    sourceName: 'GHMC Control Room',
    status: 'active',
    priority: 9,
    isActive: true,
    affectedAreas: [
      { name: 'Kukatpally', severity: 'high' },
      { name: 'KPHB Colony', severity: 'medium' },
    ],
    recommendations: [
      'Avoid Kukatpally underpass until water recedes.',
      'Use KPHB Colony Road or JNT University flyover as alternate routes.',
      'Do not attempt to drive through flooded areas.',
    ],
    startTime: new Date(),
    endTime: new Date(Date.now() + 12 * 60 * 60 * 1000),
    tags: ['waterlogging', 'traffic', 'rain'],
    location: { type: 'Point', coordinates: [78.4086, 17.4948], address: 'Kukatpally Underpass, Hyderabad', city: 'Hyderabad', state: 'Telangana', country: 'India' },
  },
];

(async () => {
  try {
    // Remove old seeded alerts and re-insert fresh ones on every restart
    await Alert.deleteMany({ source: 'seed' });
    await Alert.insertMany(HARDCODED_ALERTS);
    console.log(`[Alerts] Seeded ${HARDCODED_ALERTS.length} hardcoded civic alerts.`);
  } catch (e) {
    console.warn('[Alerts] Seed skipped:', e.message);
  }
})();

// ── GET /api/alerts  — public: get all active alerts ─────────────────────────
router.get('/', async (req, res) => {
  try {
    const { type, severity, status = 'active', limit = 20 } = req.query;

    const query = {};
    if (type) query.type = type;
    if (severity) query.severity = severity;
    if (status === 'active') {
      const now = new Date();
      query.status = 'active';
      query.isActive = true;
      query.startTime = { $lte: now };
      query.$or = [
        { endTime: { $exists: false } },
        { endTime: { $gt: now } },
      ];
    } else {
      query.status = status;
    }

    const alerts = await Alert.find(query)
      .populate('createdBy', 'username profile.firstName profile.lastName')
      .sort({ upvoteCount: -1, priority: -1, startTime: -1 })
      .limit(parseInt(limit));

    res.status(200).json({
      success: true,
      data: { alerts, total: alerts.length },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching alerts', error: error.message });
  }
});

// ── GET /api/alerts/nearby  — get alerts near lat/lng ────────────────────────
router.get('/nearby', async (req, res) => {
  try {
    const { lat, lng, radius = 10000 } = req.query;

    if (!lat || !lng) {
      // Fall back to all active alerts if no location provided
      const alerts = await Alert.getActiveAlerts();
      return res.status(200).json({ success: true, data: { alerts } });
    }

    const alerts = await Alert.getAlertsNearLocation(
      [parseFloat(lng), parseFloat(lat)],
      parseInt(radius)
    );

    res.status(200).json({ success: true, data: { alerts } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching nearby alerts', error: error.message });
  }
});

// ── GET /api/alerts/:id  — get single alert ───────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const alert = await Alert.findById(req.params.id)
      .populate('createdBy', 'username profile.firstName profile.lastName');
    if (!alert) return res.status(404).json({ success: false, message: 'Alert not found' });
    res.status(200).json({ success: true, data: { alert } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching alert', error: error.message });
  }
});

// ── POST /api/alerts  — admin: create new civic alert ────────────────────────
router.post('/', protect, isAdmin, async (req, res) => {
  try {
    const {
      title, description, type, severity, sourceName,
      affectedAreas, recommendations, tags,
      startTime, endTime, priority, location,
    } = req.body;

    const alert = await Alert.create({
      title,
      description,
      type,
      severity: severity || 'medium',
      source: 'admin',
      sourceName: sourceName || 'Admin',
      affectedAreas: affectedAreas || [],
      recommendations: recommendations || [],
      tags: tags || [],
      startTime: startTime ? new Date(startTime) : new Date(),
      endTime: endTime ? new Date(endTime) : undefined,
      priority: priority || 5,
      location: location || undefined,
      status: 'active',
      isActive: true,
      createdBy: req.user._id,
    });

    res.status(201).json({ success: true, data: { alert } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error creating alert', error: error.message });
  }
});

// ── PATCH /api/alerts/:id/resolve  — admin: resolve an alert ─────────────────
router.patch('/:id/resolve', protect, isAdmin, async (req, res) => {
  try {
    const alert = await Alert.findByIdAndUpdate(
      req.params.id,
      { status: 'resolved', isActive: false, endTime: new Date() },
      { new: true }
    );
    if (!alert) return res.status(404).json({ success: false, message: 'Alert not found' });
    res.status(200).json({ success: true, data: { alert } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error resolving alert', error: error.message });
  }
});

// ── PATCH /api/alerts/:id  — admin: update alert ─────────────────────────────
router.patch('/:id', protect, isAdmin, async (req, res) => {
  try {
    const alert = await Alert.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!alert) return res.status(404).json({ success: false, message: 'Alert not found' });
    res.status(200).json({ success: true, data: { alert } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error updating alert', error: error.message });
  }
});

// ── POST /api/alerts/:id/upvote  — authenticated: toggle upvote ──────────────
// If the user has already upvoted, removes their vote. Otherwise adds it.
router.post('/:id/upvote', protect, async (req, res) => {
  try {
    const alert = await Alert.findById(req.params.id);
    if (!alert) return res.status(404).json({ success: false, message: 'Alert not found' });

    const userId = req.user._id;
    const alreadyUpvoted = alert.upvotes.some(id => id.equals(userId));

    if (alreadyUpvoted) {
      await Alert.findByIdAndUpdate(req.params.id, {
        $pull: { upvotes: userId },
        $inc:  { upvoteCount: -1 },
      });
      return res.json({ success: true, upvoted: false, upvoteCount: Math.max(0, alert.upvoteCount - 1) });
    } else {
      await Alert.findByIdAndUpdate(req.params.id, {
        $addToSet: { upvotes: userId },
        $inc:      { upvoteCount: 1 },
      });
      return res.json({ success: true, upvoted: true, upvoteCount: alert.upvoteCount + 1 });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error toggling upvote', error: error.message });
  }
});

module.exports = router;
