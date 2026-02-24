const axios = require('axios');
const express = require('express');
const router = express.Router();

// Indian National AQI (NAQI) — PM2.5 sub-index (0–500 scale)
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
  'Good':         'Air quality is excellent. Enjoy outdoor activities freely.',
  'Satisfactory': 'Air quality is acceptable. Sensitive individuals should limit prolonged outdoor exertion.',
  'Moderate':     'Sensitive groups may experience health effects. Consider reducing prolonged outdoor activity.',
  'Poor':         'Everyone may experience health effects. Wear N95 mask outdoors. Avoid prolonged outdoor exertion.',
  'Very Poor':    'Serious health effects for everyone. Avoid all outdoor activity. Keep windows and doors closed.',
  'Severe':       'Health emergency! Stay indoors with windows closed. Use an air purifier. Seek medical help if breathing is difficult.',
};

// GET /api/weather?city=CityName
router.get('/', async (req, res) => {
  const city = req.query.city;
  if (!city) return res.status(400).json({ success: false, message: 'City is required' });
  try {
    const apiKey = process.env.OPENWEATHER_API_KEY;
    // 1. Geocoding: if query looks like a neighborhood (contains 'Hyderabad' or a comma)
    // prefer Nominatim (better for place names / neighborhoods), otherwise try OpenWeather first.
    let lat, lon, used = null;
    const looksLikeNeighborhood = city.toLowerCase().includes('hyderabad') || city.includes(',');

    if (looksLikeNeighborhood) {
      try {
        const nomRes = await axios.get(`https://nominatim.openstreetmap.org/search`, {
          params: { q: city, format: 'json', limit: 1 },
          headers: { 'User-Agent': 'MajorProject/1.0 (+https://example.com)' }
        });
        if (nomRes.data && nomRes.data.length) {
          lat = parseFloat(nomRes.data[0].lat);
          lon = parseFloat(nomRes.data[0].lon);
          used = 'nominatim';
        }
      } catch (e) {
        // ignore and fallback to OpenWeather
      }
    }

    if (!lat || !lon) {
      try {
        const geoRes = await axios.get(
          `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(city)},IN&limit=1&appid=${apiKey}`
        );
        if (geoRes.data && geoRes.data.length) {
          lat = geoRes.data[0].lat;
          lon = geoRes.data[0].lon;
          used = 'openweather';
        }
      } catch (e) {
        // ignore
      }
    }

    // Final fallback: if OpenWeather didn't resolve and we haven't tried Nominatim earlier, try it now
    if ((!lat || !lon) && !used) {
      try {
        const nomRes = await axios.get(`https://nominatim.openstreetmap.org/search`, {
          params: { q: city, format: 'json', limit: 1 },
          headers: { 'User-Agent': 'MajorProject/1.0 (+https://example.com)' }
        });
        if (nomRes.data && nomRes.data.length) {
          lat = parseFloat(nomRes.data[0].lat);
          lon = parseFloat(nomRes.data[0].lon);
          used = 'nominatim';
        }
      } catch (e) {
        // ignore
      }
    }

    if (!lat || !lon) return res.status(404).json({ success: false, message: 'Location not found' });
    // small debug log to help diagnosing geocoding issues
    console.info(`weather: geocoded '${city}' -> ${lat},${lon} (via ${used})`);
    // 2. Get weather and AQI in parallel
    const [weatherRes, aqiRes] = await Promise.all([
      axios.get(
        `https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric`
      ),
      axios.get(
        `http://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${apiKey}`
      ).catch(() => null), // AQI is non-critical; don't fail the whole request
    ]);
    const data = weatherRes.data;
    // 3. Parse AQI data — calculate Indian NAQI (0–500) from PM2.5
    let aqi = null;
    if (aqiRes && aqiRes.data && aqiRes.data.list && aqiRes.data.list[0]) {
      const comp = aqiRes.data.list[0].components || {};
      const pm25Val = comp.pm2_5 || 0;
      const { aqi: aqiIndex, category } = calculateIndianAQI(pm25Val);
      aqi = {
        aqi:        aqiIndex,
        category,
        suggestion: AQI_SUGGESTIONS[category] || AQI_SUGGESTIONS['Moderate'],
        pm25:       pm25Val.toFixed(1),
        pm10:       (comp.pm10 || 0).toFixed(1),
        no2:        (comp.no2  || 0).toFixed(1),
        o3:         (comp.o3   || 0).toFixed(1),
      };
    }
    // 4. Format response for frontend
    const current = data.current || {};
    const daily = data.daily || [];
    let alerts = data.alerts || [];
    // Inject mock alerts for Nizamabad for testing
    if (city.toLowerCase() === 'nizamabad') {
      alerts = [
        {
          event: 'Mock Thunderstorm Warning',
          description: 'Severe thunderstorm expected in Nizamabad district. Stay indoors and avoid travel.',
          start: Math.floor(Date.now() / 1000),
          end: Math.floor(Date.now() / 1000) + 3600 * 6,
          sender_name: 'IMD Nizamabad',
        },
        {
          event: 'Mock Flood Alert',
          description: 'Heavy rainfall may cause local flooding in low-lying areas.',
          start: Math.floor(Date.now() / 1000),
          end: Math.floor(Date.now() / 1000) + 3600 * 12,
          sender_name: 'Disaster Management',
        },
      ];
    }
    res.json({
      success: true,
      data: {
        city,
        current: {
          temp: current.temp,
          feels_like: current.feels_like,
          weather: current.weather && current.weather[0] ? current.weather[0].main : '',
          description: current.weather && current.weather[0] ? current.weather[0].description : '',
          humidity: current.humidity,
          wind_speed: current.wind_speed,
          dt: current.dt,
        },
        forecast: daily.slice(0, 4).map(day => ({
          dt: day.dt,
          temp: day.temp.day,
          weather: day.weather && day.weather[0] ? day.weather[0].main : '',
          humidity: day.humidity,
        })),
        aqi,
        alerts,
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.response?.data?.message || err.message });
  }
});

module.exports = router;
