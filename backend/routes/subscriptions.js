const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { protect } = require('../middleware/auth');
const User = require('../models/User');
const { sendEmail } = require('../utils/email');
const { sendOtpSMS } = require('../utils/sms');

const router = express.Router();

// Ã¢â€â‚¬Ã¢â€â‚¬ Hyderabad zone definitions Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
// Each zone has a lat/lng bounding box used to match issue coordinates.
const ZONES = {
  'banjara-hills':  { name: 'Banjara Hills',  emoji: 'Ã°Å¸ÂËœÃ¯Â¸Â', lat: [17.40, 17.45], lng: [78.42, 78.46], desc: 'Upmarket residential & commercial hub' },
  'jubilee-hills':  { name: 'Jubilee Hills',   emoji: 'Ã°Å¸Å’Â³', lat: [17.42, 17.46], lng: [78.39, 78.44], desc: 'Green neighbourhood with film industry presence' },
  'hitech-city':    { name: 'Hitech City',     emoji: 'Ã°Å¸â€™Â»', lat: [17.44, 17.49], lng: [78.36, 78.40], desc: 'IT corridor & CYBERABAD tech district' },
  'kukatpally':     { name: 'Kukatpally',      emoji: 'Ã°Å¸Ââ„¢Ã¯Â¸Â', lat: [17.48, 17.53], lng: [78.38, 78.43], desc: 'Dense residential area in north-west HYD' },
  'secunderabad':   { name: 'Secunderabad',    emoji: 'Ã°Å¸Å¡â€š', lat: [17.43, 17.48], lng: [78.48, 78.54], desc: 'Twin city, major railway junction' },
  'ameerpet':       { name: 'Ameerpet',        emoji: 'Ã°Å¸â€Â¶', lat: [17.43, 17.46], lng: [78.44, 78.47], desc: 'Central business & coaching hub' },
  'lb-nagar':       { name: 'LB Nagar',        emoji: 'Ã°Å¸Å’â€ ', lat: [17.34, 17.38], lng: [78.54, 78.58], desc: 'South-east residential township' },
  'dilsukhnagar':   { name: 'Dilsukhnagar',    emoji: 'Ã°Å¸ÂÂª', lat: [17.36, 17.40], lng: [78.52, 78.56], desc: 'Busy south Hyderabad commercial area' },
  'gachibowli':     { name: 'Gachibowli',      emoji: 'Ã°Å¸Å½â€œ', lat: [17.42, 17.47], lng: [78.33, 78.38], desc: 'University & IT park district' },
  'begumpet':       { name: 'Begumpet',        emoji: 'Ã¢Å“Ë†Ã¯Â¸Â', lat: [17.44, 17.47], lng: [78.46, 78.50], desc: 'Near old airport, diplomatic area' },
  'old-city':       { name: 'Old City',        emoji: 'Ã°Å¸â€¢Å’', lat: [17.35, 17.40], lng: [78.46, 78.50], desc: 'Historic Charminar neighbourhood' },
  'uppal':          { name: 'Uppal',           emoji: 'Ã°Å¸ÂÂ­', lat: [17.39, 17.43], lng: [78.55, 78.59], desc: 'Eastern industrial & residential zone' },
};

/**
 * Resolve which zone a [lng, lat] coordinate pair falls into.
 * Returns the zone key (e.g. 'banjara-hills') or null if outside all zones.
 */
function detectZone(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;
  const [lng, lat] = coordinates;
  for (const [key, z] of Object.entries(ZONES)) {
    if (lat >= z.lat[0] && lat <= z.lat[1] && lng >= z.lng[0] && lng <= z.lng[1]) {
      return key;
    }
  }
  return null;
}

// Ã¢â€â‚¬Ã¢â€â‚¬ Public route Ã¢â‚¬â€ list all zones Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
// GET /api/subscriptions/zones
router.get('/zones', (req, res) => {
  const zones = Object.entries(ZONES).map(([id, z]) => ({ id, ...z }));
  res.json({ success: true, data: { zones } });
});

// All routes below require authentication
router.use(protect);

// GET /api/subscriptions Ã¢â‚¬â€ return zones list with subscribed flag for current user
// req.user is already populated by protect (all fields except password)
router.get('/', (req, res) => {
  try {
    const subscribed = req.user.subscribedZones || [];
    const zones = Object.entries(ZONES).map(([id, z]) => ({
      id,
      ...z,
      subscribed: subscribed.includes(id),
    }));
    res.json({ success: true, data: { subscribedZones: subscribed, zones } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// â”€â”€ AQI SMS Subscription â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// These must be defined BEFORE /:zone routes to avoid Express matching 'aqi' as a zone param.

router.get('/aqi/status', (req, res) => {
  try {
    const sub = req.user.aqiSubscription || {};
    res.json({
      success: true,
      data: {
        active:        sub.active        || false,
        phone:         sub.phone         || null,
        phoneVerified: sub.phoneVerified || false,
        city:          sub.city          || 'Hyderabad',
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/aqi/request-otp', async (req, res) => {
  try {
    const { phone, city } = req.body;
    if (!phone) return res.status(400).json({ success: false, message: 'Phone number is required.' });

    const stripped = phone.replace(/[\s\-()]/g, '');
    let e164 = stripped;
    if (/^[6-9]\d{9}$/.test(e164)) e164 = '+91' + e164;
    if (!e164.startsWith('+')) e164 = '+' + e164;
    if (!/^\+\d{7,15}$/.test(e164)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid phone number.' });
    }

    const otp        = crypto.randomInt(100000, 999999).toString();
    const otpHash    = await bcrypt.hash(otp, 10);
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000);

    await User.findByIdAndUpdate(req.user._id, {
      'aqiSubscription.phone':         e164,
      'aqiSubscription.city':          city || 'Hyderabad',
      'aqiSubscription.phoneVerified': false,
      'aqiSubscription.active':        false,
      'aqiSubscription.otpHash':       otpHash,
      'aqiSubscription.otpExpires':    otpExpires,
    });

    await sendOtpSMS(e164, otp);
    res.json({ success: true, message: 'OTP sent to ' + e164 + '. Enter it below to verify.' });
  } catch (err) {
    console.error('[AQI OTP]', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/aqi/verify-otp', async (req, res) => {
  try {
    const { otp } = req.body;
    if (!otp) return res.status(400).json({ success: false, message: 'OTP is required.' });

    const user = await User.findById(req.user._id)
      .select('+aqiSubscription.otpHash +aqiSubscription.otpExpires');
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    const sub = user.aqiSubscription;
    if (!sub || !sub.otpHash || !sub.otpExpires) {
      return res.status(400).json({ success: false, message: 'No pending OTP. Please request a new one.' });
    }
    if (new Date() > sub.otpExpires) {
      return res.status(400).json({ success: false, message: 'OTP has expired. Please request a new one.' });
    }
    const valid = await bcrypt.compare(otp.toString().trim(), sub.otpHash);
    if (!valid) {
      return res.status(400).json({ success: false, message: 'Incorrect OTP. Please try again.' });
    }

    await User.findByIdAndUpdate(req.user._id, {
      'aqiSubscription.phoneVerified': true,
      'aqiSubscription.active':        true,
      'aqiSubscription.otpHash':       null,
      'aqiSubscription.otpExpires':    null,
    });
    res.json({ success: true, message: 'Phone verified! You will receive daily AQI alerts at 8:00 AM.' });
  } catch (err) {
    console.error('[AQI Verify]', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/aqi', async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, {
      'aqiSubscription.active':        false,
      'aqiSubscription.phoneVerified': false,
      'aqiSubscription.phone':         null,
    });
    res.json({ success: true, message: 'Unsubscribed from daily AQI alerts.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/subscriptions/:zone Ã¢â‚¬" subscribe
router.post('/:zone', async (req, res) => {
  try {
    const { zone } = req.params;
    if (!ZONES[zone]) {
      return res.status(400).json({ success: false, message: `Unknown zone: ${zone}` });
    }
    await User.findByIdAndUpdate(req.user._id, { $addToSet: { subscribedZones: zone } });

    // Send confirmation email (non-blocking)
    const zoneName = ZONES[zone].name;
    const zoneEmoji = ZONES[zone].emoji;
    const zoneDesc  = ZONES[zone].desc;
    if (req.user.email) {
      const username = req.user.username || 'there';
      const subject = `[UrbanPulse] Subscribed to ${zoneName} zone alerts`;
      const html = `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr><td align="center">
      <table width="100%" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
        <tr>
          <td style="background:linear-gradient(135deg,#0d9488,#14b8a6);padding:28px 32px;">
            <p style="margin:0;color:#ccfbf1;font-size:12px;letter-spacing:1px;text-transform:uppercase;font-weight:600;">UrbanPulse Ã‚Â· Zone Subscriptions</p>
            <h1 style="margin:6px 0 0;color:#ffffff;font-size:22px;font-weight:700;">${zoneEmoji} Subscribed to ${zoneName}</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px;">
            <p style="margin:0 0 16px;font-size:15px;color:#374151;">Hello <strong>${username}</strong>,</p>
            <p style="margin:0 0 20px;font-size:14px;color:#6b7280;line-height:1.6;">
              You are now subscribed to <strong>${zoneName}</strong> zone alerts. You will receive an email every time a new civic issue is reported in this area.
            </p>
            <div style="background:#f0fdfa;border:1px solid #99f6e4;border-left:4px solid #0d9488;border-radius:8px;padding:14px 18px;margin-bottom:24px;">
              <p style="margin:0;font-size:13px;font-weight:700;color:#0f766e;">${zoneEmoji} ${zoneName}</p>
              <p style="margin:4px 0 0;font-size:12px;color:#6b7280;">${zoneDesc}</p>
            </div>
            <p style="margin:0;font-size:14px;color:#6b7280;line-height:1.6;">
              To manage your zone subscriptions, visit the Zone Alerts section in your UrbanPulse dashboard.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:18px 32px;">
            <p style="margin:0;font-size:12px;color:#9ca3af;line-height:1.6;">
              This is an automated notification from <strong style="color:#6b7280;">UrbanPulse</strong>. To unsubscribe from zone alerts, visit your Zone Subscriptions page.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`.trim();
      const message = `Hello ${username},\n\nYou are now subscribed to ${zoneName} zone alerts.\n\nYou will receive an email whenever a new civic issue is reported in ${zoneName}.\n\nTo manage your subscriptions, visit UrbanPulse.\n\nThank you,\nThe UrbanPulse Team`;
      sendEmail({ email: req.user.email, subject, message, html })
        .then(() => console.info(`[Zone Sub] Confirmation email sent to ${req.user.email} for zone ${zoneName}`))
        .catch(err => console.error(`[Zone Sub] Failed to send confirmation to ${req.user.email}:`, err.message));
    }

    res.json({ success: true, message: `Subscribed to ${zoneName}` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/subscriptions/:zone Ã¢â‚¬â€ unsubscribe
router.delete('/:zone', async (req, res) => {
  try {
    const { zone } = req.params;
    if (!ZONES[zone]) {
      return res.status(400).json({ success: false, message: `Unknown zone: ${zone}` });
    }
    await User.findByIdAndUpdate(req.user._id, { $pull: { subscribedZones: zone } });
    res.json({ success: true, message: `Unsubscribed from ${ZONES[zone].name}` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = { router, ZONES, detectZone };
