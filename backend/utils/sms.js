/**
 * SMS utility — sends SMS via Twilio.
 *
 * Required env vars:
 *   TWILIO_ACCOUNT_SID  — Twilio Account SID
 *   TWILIO_AUTH_TOKEN   — Twilio Auth Token
 *   TWILIO_PHONE_NUMBER — Twilio sender number (e.g. +1415XXXXXXX)
 *
 * If Twilio env vars are absent the message is logged to console
 * (development fallback — no SMS is actually sent).
 */

let twilioClient = null;

const getTwilioClient = () => {
  if (twilioClient) return twilioClient;
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN } = process.env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN) return null;
  try {
    const twilio = require('twilio');
    twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
    return twilioClient;
  } catch {
    return null;
  }
};

/**
 * Send an SMS message.
 * @param {string} to      - Recipient phone number in E.164 format (e.g. +919876543210)
 * @param {string} body    - SMS body text (keep under 160 chars for single segment)
 * @returns {Promise<object>} Twilio message object or dev-fallback stub
 */
const sendSMS = async (to, body) => {
  const from = process.env.TWILIO_PHONE_NUMBER;
  const client = getTwilioClient();

  if (!client || !from) {
    // Development / unconfigured fallback — log only
    console.log('📱 SMS (dev fallback):');
    console.log(`  To:   ${to}`);
    console.log(`  Body: ${body}`);
    console.log('---');
    return { sid: 'dev-' + Date.now(), status: 'logged' };
  }

  try {
    const message = await client.messages.create({ body, from, to });
    console.log(`✅ SMS sent to ${to}, SID: ${message.sid}`);
    return message;
  } catch (err) {
    console.error(`❌ SMS failed to ${to}:`, err.message);
    if (process.env.NODE_ENV === 'development') {
      return { sid: 'failed-' + Date.now(), status: 'failed' };
    }
    throw err;
  }
};

/**
 * Send a 6-digit OTP via SMS for AQI subscription verification.
 * @param {string} phone - E.164 phone number
 * @param {string} otp   - 6-digit OTP string
 */
const sendOtpSMS = async (phone, otp) => {
  const body = `[UrbanPulse] Your AQI alert verification code is: ${otp}. Valid for 10 minutes. Do not share this code.`;
  return sendSMS(phone, body);
};

/**
 * Send the daily AQI report SMS.
 * @param {string} phone    - E.164 phone number
 * @param {string} city     - City name
 * @param {object} aqiData  - { aqi, category, pm25, pm10, no2, o3, suggestion }
 */
const sendAQIReportSMS = async (phone, city, aqiData) => {
  const { aqi, category, pm25 } = aqiData;

  const PRECAUTIONS = {
    'Good':         'Safe for all. Enjoy outdoor activities.',
    'Satisfactory': 'Generally safe. Sensitive individuals: limit prolonged outdoor exertion.',
    'Moderate':     'Sensitive groups: reduce outdoor activity. Others: limit prolonged exertion.',
    'Poor':         'Wear N95 mask outdoors. Avoid prolonged exertion. Keep windows closed.',
    'Very Poor':    'Avoid outdoor activity. Stay indoors. Keep windows closed. Use air purifier.',
    'Severe':       'HEALTH EMERGENCY. Stay indoors. Avoid all outdoor activity. Seek medical help if breathing difficulty.',
  };

  const precaution = PRECAUTIONS[category] || 'Check local advisories.';
  const body = `[UrbanPulse] Daily AQI - ${city}\nAQI: ${aqi}/500 (${category})\nPM2.5: ${pm25} ug/m3\nPrecaution: ${precaution}`;
  return sendSMS(phone, body);
};

module.exports = { sendSMS, sendOtpSMS, sendAQIReportSMS };
