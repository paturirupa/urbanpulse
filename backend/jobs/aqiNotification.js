/**
 * backend/jobs/aqiNotification.js
 *
 * Runs every day at 08:00 AM (local server time).
 * Fetches AQI from OpenWeatherMap Air Pollution API for each subscribed user's city,
 * then sends an SMS report with health suggestions via Twilio.
 *
 * Required env vars:
 *   OPENWEATHER_API_KEY  — OpenWeatherMap API key
 *   TWILIO_ACCOUNT_SID   — Twilio Account SID
 *   TWILIO_AUTH_TOKEN    — Twilio Auth Token
 *   TWILIO_PHONE_NUMBER  — Twilio sender number
 */

const cron    = require('node-cron');
const axios   = require('axios');
const User    = require('../models/User');
const { sendAQIReportSMS } = require('../utils/sms');

// ── Indian National AQI (NAQI) — PM2.5 sub-index (0–500 scale) ───────────────
const calculateIndianAQI = (pm25) => {
  const val = parseFloat(pm25) || 0;
  const bp = [
    { cLo:   0, cHi:  30, iLo:   0, iHi:  50, category: 'Good'        },
    { cLo:  31, cHi:  60, iLo:  51, iHi: 100, category: 'Satisfactory'},
    { cLo:  61, cHi:  90, iLo: 101, iHi: 200, category: 'Moderate'    },
    { cLo:  91, cHi: 120, iLo: 201, iHi: 300, category: 'Poor'        },
    { cLo: 121, cHi: 250, iLo: 301, iHi: 400, category: 'Very Poor'   },
    { cLo: 251, cHi: 500, iLo: 401, iHi: 500, category: 'Severe'      },
  ];
  const b = bp.find(b => val <= b.cHi) || bp[bp.length - 1];
  const aqi = Math.round(((b.iHi - b.iLo) / (b.cHi - b.cLo)) * (val - b.cLo) + b.iLo);
  return { aqi: Math.min(Math.max(aqi, 0), 500), category: b.category };
};

const AQI_SUGGESTIONS = {
  'Good':         'Safe for all. Enjoy outdoor activities.',
  'Satisfactory': 'Generally safe. Sensitive individuals: limit prolonged outdoor exertion.',
  'Moderate':     'Sensitive groups: reduce outdoor activity. Others: limit prolonged exertion.',
  'Poor':         'Wear N95 mask outdoors. Avoid prolonged exertion. Keep windows closed.',
  'Very Poor':    'Avoid outdoor activity. Stay indoors. Keep windows closed. Use air purifier.',
  'Severe':       'HEALTH EMERGENCY. Stay indoors. Avoid all outdoor activity. Seek medical help if breathing difficulty.',
};

// Geocode a city to lat/lon using OWM Geocoding API
async function getCoords(city) {
  const key = process.env.OPENWEATHER_API_KEY;
  if (!key) throw new Error('OPENWEATHER_API_KEY not set');
  const url = 'http://api.openweathermap.org/geo/1.0/direct'
    + '?q=' + encodeURIComponent(city)
    + '&limit=1&appid=' + key;
  const res = await axios.get(url, { timeout: 8000 });
  if (!res.data || res.data.length === 0) throw new Error('City not found: ' + city);
  return { lat: res.data[0].lat, lon: res.data[0].lon };
}

// Fetch AQI data for a lat/lon
async function fetchAQI(lat, lon) {
  const key = process.env.OPENWEATHER_API_KEY;
  const url = 'http://api.openweathermap.org/data/2.5/air_pollution'
    + '?lat=' + lat + '&lon=' + lon + '&appid=' + key;
  const res = await axios.get(url, { timeout: 8000 });
  const comp = res.data.list[0].components;
  const pm25Val = comp.pm2_5 || 0;
  const { aqi, category } = calculateIndianAQI(pm25Val);
  return {
    aqi,
    category,
    suggestion: AQI_SUGGESTIONS[category] || AQI_SUGGESTIONS['Moderate'],
    pm25:       pm25Val.toFixed(1),
    pm10:       (comp.pm10 || 0).toFixed(1),
    no2:        (comp.no2  || 0).toFixed(1),
    o3:         (comp.o3   || 0).toFixed(1),
  };
}

// ── Main job ───────────────────────────────────────────────────────────────────
async function runAQIJob() {
  console.log('[AQI Job] Starting daily AQI notification job...');

  let users;
  try {
    users = await User.find({ 'aqiSubscription.active': true, 'aqiSubscription.phoneVerified': true });
  } catch (err) {
    console.error('[AQI Job] Failed to fetch subscribed users:', err.message);
    return;
  }

  if (!users.length) {
    console.log('[AQI Job] No subscribed users. Skipping.');
    return;
  }

  console.log('[AQI Job] Sending AQI alerts to ' + users.length + ' user(s)...');

  // Cache coords/AQI per city to avoid redundant API calls
  const cityCache = {};

  for (const user of users) {
    const city  = (user.aqiSubscription.city || 'Hyderabad').trim();
    const phone = user.aqiSubscription.phone;

    if (!phone) continue;

    try {
      if (!cityCache[city]) {
        const coords = await getCoords(city);
        cityCache[city] = await fetchAQI(coords.lat, coords.lon);
      }
      const aqiData = cityCache[city];
      await sendAQIReportSMS(phone, city, aqiData);
      console.log('[AQI Job] Sent to ' + phone + ' (' + city + ' AQI ' + aqiData.aqi + ')');
    } catch (err) {
      console.error('[AQI Job] Failed for ' + phone + ':', err.message);
    }
  }

  console.log('[AQI Job] Done.');
}

// ── Schedule: every day at 8:00 AM ───────────────────────────────────────────
function startAQINotificationJob() {
  // Cron: minute=0, hour=8, day=*, month=*, weekday=*
  cron.schedule('0 8 * * *', () => {
    runAQIJob().catch(err => console.error('[AQI Job] Unhandled error:', err.message));
  }, {
    timezone: 'Asia/Kolkata',
  });
  console.log('[AQI Job] Scheduled daily at 08:00 AM IST.');
}

module.exports = { startAQINotificationJob, runAQIJob };
