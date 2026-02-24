import React, { useState, useEffect } from 'react';
import axios from 'axios';
import api from '../services/api';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

// ── Constants ─────────────────────────────────────────────────────────────────

// Indian NAQI categories (0–500 scale)
const AQI_STYLES = {
  'Good':         { range: '0–50',   color: 'text-green-800',   bg: 'bg-green-50',   bar: 'bg-green-500',   border: 'border-green-300',   emoji: '😊' },
  'Satisfactory': { range: '51–100', color: 'text-lime-800',    bg: 'bg-lime-50',    bar: 'bg-lime-500',    border: 'border-lime-300',    emoji: '🙂' },
  'Moderate':     { range: '101–200',color: 'text-yellow-800',  bg: 'bg-yellow-50',  bar: 'bg-yellow-500',  border: 'border-yellow-300',  emoji: '😐' },
  'Poor':         { range: '201–300',color: 'text-orange-800',  bg: 'bg-orange-50',  bar: 'bg-orange-500',  border: 'border-orange-300',  emoji: '😷' },
  'Very Poor':    { range: '301–400',color: 'text-red-800',     bg: 'bg-red-50',     bar: 'bg-red-600',     border: 'border-red-400',     emoji: '🚨' },
  'Severe':       { range: '401–500',color: 'text-purple-900',  bg: 'bg-purple-50',  bar: 'bg-purple-700',  border: 'border-purple-500',  emoji: '☠️' },
};

const AQI_INFO = {
  'Good':         { suggestion: 'Air quality is excellent. Enjoy outdoor activities freely.' },
  'Satisfactory': { suggestion: 'Air quality is acceptable. Sensitive individuals should limit prolonged outdoor exertion.' },
  'Moderate':     { suggestion: 'Sensitive groups may experience health effects. Consider reducing prolonged outdoor activity.' },
  'Poor':         { suggestion: 'Everyone may experience health effects. Wear N95 mask outdoors. Avoid prolonged exertion.' },
  'Very Poor':    { suggestion: 'Serious health effects for everyone. Avoid all outdoor activity. Keep windows and doors closed.' },
  'Severe':       { suggestion: 'Health emergency! Stay indoors. Use air purifier. Seek medical help if breathing is difficult.' },
};

const getAqiStyle = (category) => AQI_STYLES[category] || AQI_STYLES['Moderate'];

// Major Indian cities for AQI comparison
const COMPARISON_CITIES = [
  'Hyderabad', 'Delhi', 'Mumbai', 'Bangalore', 'Chennai',
  'Kolkata', 'Pune', 'Ahmedabad', 'Jaipur', 'Lucknow',
];

const HYDERABAD_AREAS = [
  'Banjara Hills', 'Jubilee Hills', 'Gachibowli', 'Madhapur', 'Kondapur',
  'Secunderabad', 'Kukatpally', 'Ameerpet', 'Begumpet', 'Hitech City',
  'Charminar', 'Mehdipatnam', 'Dilsukhnagar', 'LB Nagar', 'ECIL',
];

const WEATHER_ICONS = {
  Clear:       { icon: '☀️', gradient: 'from-amber-400 to-orange-400',   text: 'text-amber-900',  bg: 'bg-amber-50'  },
  Clouds:      { icon: '☁️', gradient: 'from-slate-400 to-gray-500',     text: 'text-slate-900',  bg: 'bg-slate-50'  },
  Rain:        { icon: '🌧️', gradient: 'from-blue-500 to-indigo-600',    text: 'text-blue-900',   bg: 'bg-blue-50'   },
  Drizzle:     { icon: '🌦️', gradient: 'from-blue-400 to-cyan-500',      text: 'text-blue-900',   bg: 'bg-blue-50'   },
  Thunderstorm:{ icon: '⛈️', gradient: 'from-purple-600 to-indigo-800',  text: 'text-purple-100', bg: 'bg-purple-50' },
  Snow:        { icon: '❄️', gradient: 'from-cyan-200 to-blue-300',      text: 'text-cyan-900',   bg: 'bg-cyan-50'   },
  Mist:        { icon: '🌫️', gradient: 'from-gray-300 to-gray-400',      text: 'text-gray-800',   bg: 'bg-gray-50'   },
  Haze:        { icon: '🌫️', gradient: 'from-yellow-200 to-orange-200',  text: 'text-yellow-900', bg: 'bg-yellow-50' },
  default:     { icon: '🌡️', gradient: 'from-teal-400 to-cyan-500',      text: 'text-teal-900',   bg: 'bg-teal-50'   },
};
const getWeatherStyle = (c) => WEATHER_ICONS[c] || WEATHER_ICONS.default;

const WEATHER_ALERT_SEVERITY = (event = '') => {
  const e = event.toLowerCase();
  if (e.includes('extreme') || e.includes('warning') || e.includes('cyclone') || e.includes('flood'))
    return { label:'Severe',   color:'bg-red-100 border-red-500 text-red-800',       badge:'bg-red-500',    icon:'🚨' };
  if (e.includes('watch') || e.includes('advisory') || e.includes('thunder') || e.includes('rain'))
    return { label:'Moderate', color:'bg-orange-100 border-orange-400 text-orange-800', badge:'bg-orange-400', icon:'⚠️' };
  return      { label:'Info',     color:'bg-blue-100 border-blue-400 text-blue-800',     badge:'bg-blue-400',   icon:'ℹ️' };
};

// ── Civic alert type config ───────────────────────────────────────────────────
const CIVIC_TYPE_CONFIG = {
  infrastructure: { icon: '🏗️', label: 'Infrastructure', color: 'bg-orange-100 text-orange-700 border-orange-200' },
  traffic:        { icon: '🚦', label: 'Traffic',         color: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
  weather:        { icon: '🌩️', label: 'Weather',         color: 'bg-blue-100 text-blue-700 border-blue-200'       },
  safety:         { icon: '🚨', label: 'Safety',          color: 'bg-red-100 text-red-700 border-red-200'          },
  environmental:  { icon: '🌿', label: 'Environment',     color: 'bg-green-100 text-green-700 border-green-200'    },
  air_quality:    { icon: '💨', label: 'Air Quality',     color: 'bg-purple-100 text-purple-700 border-purple-200' },
  emergency:      { icon: '🆘', label: 'Emergency',       color: 'bg-red-100 text-red-800 border-red-300'          },
  announcement:   { icon: '📢', label: 'Announcement',    color: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
};

const CIVIC_SEVERITY_CONFIG = {
  critical: { bar: 'border-l-red-600',    badge: 'bg-red-600 text-white',       dot: 'bg-red-600'    },
  high:     { bar: 'border-l-orange-500', badge: 'bg-orange-500 text-white',     dot: 'bg-orange-500' },
  medium:   { bar: 'border-l-amber-400',  badge: 'bg-amber-400 text-white',      dot: 'bg-amber-400'  },
  low:      { bar: 'border-l-green-500',  badge: 'bg-green-500 text-white',      dot: 'bg-green-500'  },
};

const timeAgo = (dateStr) => {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

// ── Component ─────────────────────────────────────────────────────────────────

const Alerts = () => {
  const [activeTab, setActiveTab] = useState('civic'); // 'civic' | 'weather'

  // ── Civic state ──────────────────────────────────────────────────────────────
  const [civicAlerts, setCivicAlerts] = useState([]);
  const [civicLoading, setCivicLoading] = useState(false);
  const [civicError, setCivicError] = useState(null);
  const [upvotedAlerts, setUpvotedAlerts] = useState(new Set()); // IDs the current user has upvoted

  const fetchCivicAlerts = async () => {
    setCivicLoading(true);
    setCivicError(null);
    try {
      const res = await api.get('/alerts');
      if (res.data.success) {
        setCivicAlerts(res.data.data.alerts);
      } else {
        setCivicError(res.data.message || 'Failed to load civic alerts.');
      }
    } catch (err) {
      setCivicError(err.response?.data?.message || err.message || 'Failed to load civic alerts.');
    } finally {
      setCivicLoading(false);
    }
  };

  const handleUpvote = async (alertId) => {
    try {
      const res = await api.post(`/alerts/${alertId}/upvote`);
      if (res.data.success) {
        const { upvoted, upvoteCount } = res.data;
        // Update the count in place
        setCivicAlerts(prev => prev.map(a =>
          a._id === alertId ? { ...a, upvoteCount } : a
        ));
        // Track which alerts the user has upvoted
        setUpvotedAlerts(prev => {
          const next = new Set(prev);
          if (upvoted) next.add(alertId); else next.delete(alertId);
          return next;
        });
      }
    } catch (err) {
      if (err.response?.status === 401) {
        alert('Please log in to upvote alerts.');
      }
    }
  };

  // ── Weather state ─────────────────────────────────────────────────────────
  const [areaInput, setAreaInput]     = useState('');
  const [currentArea, setCurrentArea] = useState('Hyderabad');
  const [weather, setWeather]         = useState(null);
  const [alerts, setAlerts]           = useState(null);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState(null);

  // ── AQI subscription state ────────────────────────────────────────────────
  const [aqiStatus, setAqiStatus]   = useState(null);
  const [aqiStep, setAqiStep]       = useState('idle'); // 'idle' | 'otp_sent'
  const [aqiPhone, setAqiPhone]     = useState('');
  const [aqiCity, setAqiCity]       = useState('Hyderabad');
  const [aqiOtp, setAqiOtp]         = useState('');
  const [aqiLoading, setAqiLoading] = useState(false);
  const [aqiMsg, setAqiMsg]         = useState(null); // { type: 'success'|'error', text: string }

  // ── AQI live dashboard state ───────────────────────────────────────────────
  const [aqiDashCity, setAqiDashCity]       = useState('Hyderabad');
  const [aqiDashInput, setAqiDashInput]     = useState('');
  const [aqiDashData, setAqiDashData]       = useState(null);
  const [aqiDashLoading, setAqiDashLoading] = useState(false);
  const [aqiDashError, setAqiDashError]     = useState(null);

  // ── City comparison state ──────────────────────────────────────────────────
  const [compData, setCompData]             = useState({}); // { cityName: { loading, data, error } }
  const [selectedCompCity, setSelectedCompCity] = useState(null);
  const [compFetched, setCompFetched]       = useState(false);

  const fetchAqiStatus = async () => {
    try {
      const res = await api.get('/subscriptions/aqi/status');
      if (res.data.success) setAqiStatus(res.data.data);
    } catch (_) {
      // silently fail — user may not be logged in
    }
  };

  const fetchAqiDash = async (query) => {
    setAqiDashLoading(true);
    setAqiDashError(null);
    setAqiDashData(null);
    try {
      const res = await axios.get(`/api/weather?city=${encodeURIComponent(query)}`);
      if (res.data.success && res.data.data.aqi) {
        setAqiDashData(res.data.data.aqi);
        setAqiDashCity(query);
      } else if (res.data.success) {
        setAqiDashError('AQI data not available for this location.');
      } else {
        setAqiDashError(res.data.message || 'Failed to fetch AQI data.');
      }
    } catch (err) {
      setAqiDashError(err.response?.data?.message || err.message || 'Failed to fetch AQI data.');
    } finally {
      setAqiDashLoading(false);
    }
  };

  const fetchComparisonCities = () => {
    setCompFetched(true);
    COMPARISON_CITIES.forEach(city => {
      setCompData(prev => ({ ...prev, [city]: { loading: true, data: null, error: null } }));
      axios.get(`/api/weather?city=${encodeURIComponent(city)}`)
        .then(res => {
          if (res.data.success && res.data.data.aqi) {
            setCompData(prev => ({ ...prev, [city]: { loading: false, data: res.data.data.aqi, error: null } }));
          } else {
            setCompData(prev => ({ ...prev, [city]: { loading: false, data: null, error: 'N/A' } }));
          }
        })
        .catch(() => {
          setCompData(prev => ({ ...prev, [city]: { loading: false, data: null, error: 'Failed' } }));
        });
    });
  };

  const handleRequestOTP = async () => {
    setAqiLoading(true);
    setAqiMsg(null);
    try {
      const res = await api.post('/subscriptions/aqi/request-otp', { phone: aqiPhone, city: aqiCity });
      if (res.data.success) {
        setAqiStep('otp_sent');
        setAqiMsg({ type: 'success', text: res.data.message });
      } else {
        setAqiMsg({ type: 'error', text: res.data.message });
      }
    } catch (err) {
      setAqiMsg({ type: 'error', text: err.response?.data?.message || err.message });
    } finally {
      setAqiLoading(false);
    }
  };

  const handleVerifyOTP = async () => {
    setAqiLoading(true);
    setAqiMsg(null);
    try {
      const res = await api.post('/subscriptions/aqi/verify-otp', { otp: aqiOtp });
      if (res.data.success) {
        setAqiStep('idle');
        setAqiOtp('');
        setAqiMsg({ type: 'success', text: res.data.message });
        await fetchAqiStatus();
      } else {
        setAqiMsg({ type: 'error', text: res.data.message });
      }
    } catch (err) {
      setAqiMsg({ type: 'error', text: err.response?.data?.message || err.message });
    } finally {
      setAqiLoading(false);
    }
  };

  const handleUnsubscribeAQI = async () => {
    setAqiLoading(true);
    setAqiMsg(null);
    try {
      const res = await api.delete('/subscriptions/aqi');
      if (res.data.success) {
        setAqiStatus(null);
        setAqiStep('idle');
        setAqiPhone('');
        setAqiOtp('');
        setAqiMsg({ type: 'success', text: res.data.message });
      } else {
        setAqiMsg({ type: 'error', text: res.data.message });
      }
    } catch (err) {
      setAqiMsg({ type: 'error', text: err.response?.data?.message || err.message });
    } finally {
      setAqiLoading(false);
    }
  };

  const fetchWeather = async (query) => {
    setLoading(true);
    setError(null);
    setWeather(null);
    setAlerts(null);
    try {
      const res = await axios.get(`/api/weather?city=${encodeURIComponent(query)}`);
      if (res.data.success) {
        setWeather(res.data.data);
        setAlerts(res.data.data.alerts || []);
        setCurrentArea(query);
      } else {
        setError(res.data.message || 'Failed to fetch weather data.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to fetch weather data.');
    } finally {
      setLoading(false);
    }
  };

  // Load on mount
  useEffect(() => {
    fetchCivicAlerts();
    fetchWeather('Hyderabad');
    fetchAqiStatus();
    fetchAqiDash('Hyderabad');
  }, []);

  // Fetch city comparison when AQI tab is first opened
  useEffect(() => {
    if (activeTab === 'aqi' && !compFetched) {
      fetchComparisonCities();
    }
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAreaSearch = () => {
    const q = areaInput.trim();
    if (!q) return setError('Please enter an area name.');
    fetchWeather(`${q}, Hyderabad`);
  };

  const wStyle = weather ? getWeatherStyle(weather.current.weather) : getWeatherStyle('default');

  const tabs = [
    { id: 'civic',   label: 'Civic Alerts',   icon: '🚨', count: civicAlerts.length },
    { id: 'weather', label: 'Weather Alerts',  icon: '🌦️', count: null              },
    { id: 'aqi',     label: 'Air Quality',     icon: '💨', count: null              },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 py-8 px-4">
      <div className="max-w-4xl mx-auto">

        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 bg-white rounded-full px-5 py-2 shadow-sm border border-indigo-100 mb-4">
            <span className="text-xl">📍</span>
            <span className="font-semibold text-indigo-700 text-sm tracking-wide uppercase">Hyderabad Alerts</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 mb-1">
            City Alerts <span className="text-indigo-500">Dashboard</span>
          </h1>
          <p className="text-gray-500 text-sm">Live civic & weather alerts for Hyderabad</p>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-2 bg-white rounded-2xl p-1.5 shadow-sm border border-gray-100 mb-6">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-semibold text-sm transition ${
                activeTab === tab.id
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <span>{tab.icon}</span>
              {tab.label}
              {tab.count !== null && (
                <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                  activeTab === tab.id
                    ? 'bg-white/25 text-white'
                    : tab.count > 0 ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-500'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── CIVIC ALERTS TAB ────────────────────────────────────────────────── */}
        {activeTab === 'civic' && (
          <div>
            {/* Toolbar */}
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-gray-700 uppercase tracking-wide flex items-center gap-2">
                🚨 Active Civic Alerts
                <span className={`text-xs font-semibold px-3 py-1 rounded-full ${
                  civicAlerts.length > 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                }`}>
                  {civicAlerts.length > 0 ? `${civicAlerts.length} Active` : 'All Clear'}
                </span>
              </h2>
              <button
                onClick={fetchCivicAlerts}
                disabled={civicLoading}
                className="text-xs text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg font-semibold transition"
              >
                {civicLoading ? 'Refreshing...' : '↻ Refresh'}
              </button>
            </div>

            {civicError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4 flex items-center gap-3">
                <span className="text-red-500">⚠️</span>
                <p className="text-red-700 text-sm font-medium">{civicError}</p>
              </div>
            )}

            {civicLoading && civicAlerts.length === 0 && (
              <div className="space-y-3">
                {[...Array(2)].map((_, i) => (
                  <div key={i} className="bg-white rounded-2xl p-5 animate-pulse border border-gray-100">
                    <div className="h-4 bg-gray-200 rounded w-2/3 mb-3" />
                    <div className="h-3 bg-gray-200 rounded w-full mb-2" />
                    <div className="h-3 bg-gray-200 rounded w-3/4" />
                  </div>
                ))}
              </div>
            )}

            {!civicLoading && civicAlerts.length === 0 && !civicError && (
              <div className="bg-green-50 border border-green-200 rounded-2xl p-8 text-center">
                <div className="text-5xl mb-3">✅</div>
                <div className="font-semibold text-green-800 text-lg mb-1">No Active Civic Alerts</div>
                <div className="text-green-600 text-sm">All systems normal in Hyderabad right now.</div>
              </div>
            )}

            {civicAlerts.length > 0 && (
              <div className="space-y-4">
                {civicAlerts.map((alert) => {
                  const typeConf = CIVIC_TYPE_CONFIG[alert.type] || CIVIC_TYPE_CONFIG.announcement;
                  const sevConf  = CIVIC_SEVERITY_CONFIG[alert.severity] || CIVIC_SEVERITY_CONFIG.medium;
                  return (
                    <div
                      key={alert._id}
                      className={`bg-white rounded-2xl shadow-sm border border-gray-100 border-l-4 ${sevConf.bar} overflow-hidden`}
                    >
                      <div className="p-5">
                        {/* Top row */}
                        <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xl">{typeConf.icon}</span>
                            <h3 className="font-bold text-gray-900 text-base">{alert.title}</h3>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${typeConf.color}`}>
                              {typeConf.label}
                            </span>
                            <span className={`text-xs font-bold px-2.5 py-1 rounded-full capitalize ${sevConf.badge}`}>
                              {alert.severity}
                            </span>
                          </div>
                        </div>

                        {/* Description */}
                        <p className="text-gray-600 text-sm mb-3 leading-relaxed">{alert.description}</p>

                        {/* Affected areas */}
                        {alert.affectedAreas?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-3">
                            <span className="text-xs text-gray-400 font-medium self-center">📍 Areas:</span>
                            {alert.affectedAreas.map((a, i) => (
                              <span key={i} className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full font-medium">
                                {a.name}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Recommendations */}
                        {alert.recommendations?.length > 0 && (
                          <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 mb-3">
                            <p className="text-xs font-bold text-amber-700 mb-1.5">💡 What to do:</p>
                            <ul className="space-y-1">
                              {alert.recommendations.map((r, i) => (
                                <li key={i} className="text-xs text-amber-800 flex gap-1.5">
                                  <span className="text-amber-500 shrink-0">•</span> {r}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Footer meta */}
                        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400 pt-2 border-t border-gray-50">
                          <span>🕐 {timeAgo(alert.startTime)}</span>
                          {alert.endTime && (
                            <span>⏳ Ends: {new Date(alert.endTime).toLocaleString('en-IN', { dateStyle:'medium', timeStyle:'short' })}</span>
                          )}
                          {alert.sourceName && <span>📡 {alert.sourceName}</span>}
                          {alert.tags?.length > 0 && (
                            <span>{alert.tags.map(t => `#${t}`).join(' ')}</span>
                          )}
                          {/* Upvote button */}
                          <button
                            onClick={() => handleUpvote(alert._id)}
                            className={`ml-auto flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold transition ${
                              upvotedAlerts.has(alert._id)
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-gray-600 border-gray-300 hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-300'
                            }`}
                            title="Upvote this alert"
                          >
                            👍 {alert.upvoteCount || 0}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── WEATHER ALERTS TAB ──────────────────────────────────────────────── */}
        {activeTab === 'weather' && (
          <div>
            {/* Search Bar */}
            <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-5 mb-6">
              <div className="flex gap-3 items-center flex-wrap">
                <div className="relative flex-1 min-w-[200px]">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
                  <input
                    type="text"
                    value={areaInput}
                    onChange={e => { setAreaInput(e.target.value); setError(null); }}
                    onKeyDown={e => e.key === 'Enter' && handleAreaSearch()}
                    placeholder="Search area in Hyderabad (e.g. Gachibowli)"
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400 text-sm transition"
                  />
                </div>
                <button
                  onClick={handleAreaSearch}
                  disabled={loading}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold rounded-xl shadow-sm transition text-sm whitespace-nowrap"
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                      </svg>
                      Loading...
                    </span>
                  ) : 'Get Weather'}
                </button>
                <button
                  onClick={() => { setAreaInput(''); fetchWeather('Hyderabad'); }}
                  disabled={loading}
                  className="px-4 py-2.5 border border-gray-200 hover:bg-gray-50 disabled:opacity-50 text-gray-600 font-medium rounded-xl transition text-sm"
                >
                  Reset
                </button>
              </div>

              {/* Area chips */}
              <div className="mt-4">
                <p className="text-xs text-gray-400 uppercase tracking-wider mb-2 font-medium">Popular Areas</p>
                <div className="flex flex-wrap gap-2">
                  {HYDERABAD_AREAS.map(area => (
                    <button
                      key={area}
                      onClick={() => { setAreaInput(''); fetchWeather(`${area}, Hyderabad`); }}
                      disabled={loading}
                      className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-full text-xs font-medium transition disabled:opacity-50"
                    >
                      {area}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Error */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 flex items-center gap-3">
                <span className="text-red-500 text-lg">⚠️</span>
                <p className="text-red-700 text-sm font-medium">{error}</p>
              </div>
            )}

            {/* Loading skeleton */}
            {loading && !weather && (
              <div className="bg-white rounded-2xl shadow-md p-6 mb-6 animate-pulse">
                <div className="flex gap-6">
                  <div className="flex-1">
                    <div className="h-6 bg-gray-200 rounded mb-3 w-2/3" />
                    <div className="h-12 bg-gray-200 rounded mb-2 w-1/2" />
                    <div className="h-4 bg-gray-200 rounded w-1/3" />
                  </div>
                  <div className="flex-1"><div className="h-32 bg-gray-200 rounded" /></div>
                </div>
              </div>
            )}

            {/* Current weather card */}
            {weather && (
              <div className={`bg-gradient-to-br ${wStyle.gradient} rounded-2xl shadow-lg p-6 mb-6 text-white`}>
                <div className="flex flex-col md:flex-row gap-6 items-start md:items-center">
                  <div className="flex-1">
                    <div className="text-white/80 text-sm font-medium mb-1">📍 {currentArea}</div>
                    <div className="text-white/70 text-xs mb-4">
                      {weather.current.dt ? new Date(weather.current.dt * 1000).toLocaleString('en-IN', {
                        weekday:'long', day:'numeric', month:'long', hour:'2-digit', minute:'2-digit'
                      }) : ''}
                    </div>
                    <div className="flex items-center gap-5 mb-4">
                      <span className="text-7xl filter drop-shadow-md">{wStyle.icon}</span>
                      <div>
                        <div className="text-6xl font-black leading-none">{Math.round(weather.current.temp)}°</div>
                        <div className="text-white/90 text-xl font-semibold mt-1 capitalize">{weather.current.description}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { label:'Feels Like', value:`${Math.round(weather.current.feels_like ?? weather.current.temp)}°C`, icon:'🌡️' },
                        { label:'Humidity',   value:`${weather.current.humidity}%`,        icon:'💧' },
                        { label:'Wind',       value:`${weather.current.wind_speed} km/h`,  icon:'💨' },
                        { label:'Condition',  value:weather.current.weather,               icon:'🌤️' },
                      ].map(item => (
                        <div key={item.label} className="bg-white/20 backdrop-blur-sm rounded-xl px-3 py-2">
                          <div className="text-white/70 text-xs">{item.icon} {item.label}</div>
                          <div className="text-white font-bold text-sm mt-0.5">{item.value}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {weather.forecast?.length > 0 && (
                    <div className="flex-1 min-w-[220px] bg-white/15 rounded-xl p-4">
                      <div className="text-white/80 text-xs font-semibold uppercase tracking-wider mb-3">5-Day Trend</div>
                      <Line
                        data={{
                          labels: weather.forecast.map(d => new Date(d.dt*1000).toLocaleDateString('en-IN',{weekday:'short'})),
                          datasets: [{
                            data: weather.forecast.map(d => d.temp),
                            borderColor:'rgba(255,255,255,0.9)', backgroundColor:'rgba(255,255,255,0.15)',
                            tension:0.4, fill:true, pointRadius:4, pointBackgroundColor:'#fff',
                            pointBorderColor:'rgba(255,255,255,0.8)', borderWidth:2,
                          }],
                        }}
                        options={{
                          responsive:true,
                          plugins:{ legend:{ display:false } },
                          scales:{
                            x:{ ticks:{ color:'rgba(255,255,255,0.75)', font:{size:11} }, grid:{ display:false } },
                            y:{ ticks:{ color:'rgba(255,255,255,0.75)', font:{size:11} }, grid:{ color:'rgba(255,255,255,0.1)' }, beginAtZero:false },
                          },
                        }}
                        height={110}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 5-day forecast */}
            {weather?.forecast?.length > 0 && (
              <div className="mb-6">
                <h2 className="text-base font-bold text-gray-700 mb-3 uppercase tracking-wide">5-Day Forecast</h2>
                <div className="grid grid-cols-5 gap-2">
                  {weather.forecast.map((day, idx) => {
                    const s = getWeatherStyle(day.weather);
                    return (
                      <div key={idx} className={`${idx===0 ? `bg-gradient-to-br ${s.gradient} text-white shadow-md`:'bg-white text-gray-700 border border-gray-100'} rounded-xl p-3 text-center hover:-translate-y-0.5 hover:shadow-md transition-transform`}>
                        <div className={`text-xs font-semibold mb-2 ${idx===0?'text-white/80':'text-gray-500'}`}>
                          {idx===0?'Today':new Date(day.dt*1000).toLocaleDateString('en-IN',{weekday:'short',day:'numeric'})}
                        </div>
                        <div className="text-2xl mb-2">{s.icon}</div>
                        <div className="font-bold text-sm mb-1">{Math.round(day.temp)}°C</div>
                        <div className={`text-xs ${idx===0?'text-white/70':'text-gray-400'}`}>💧 {day.humidity}%</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* AQI Daily SMS Subscription Card */}
            <div className="mb-6">
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                {/* Header */}
                <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">💨</span>
                    <div>
                      <h3 className="text-white font-bold text-base">Daily AQI Alerts</h3>
                      <p className="text-purple-200 text-xs">Receive air quality reports every morning at 8:00 AM via SMS</p>
                    </div>
                  </div>
                  {aqiStatus?.active && (
                    <span className="bg-green-400 text-green-900 text-xs font-bold px-3 py-1 rounded-full">Active</span>
                  )}
                </div>

                <div className="p-5">
                  {/* Feedback message */}
                  {aqiMsg && (
                    <div className={`mb-4 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2 ${aqiMsg.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                      <span>{aqiMsg.type === 'success' ? '✅' : '⚠️'}</span>
                      {aqiMsg.text}
                    </div>
                  )}

                  {/* ── ACTIVE STATE ── */}
                  {aqiStatus?.active ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1 text-sm text-gray-600">
                        <div className="flex items-center gap-2">
                          <span className="text-green-500">✓</span>
                          <span>Phone: <strong>{aqiStatus.phone}</strong></span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-green-500">✓</span>
                          <span>City: <strong>{aqiStatus.city}</strong></span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-blue-500">🕗</span>
                          <span>Daily at <strong>8:00 AM IST</strong></span>
                        </div>
                      </div>
                      <button
                        onClick={handleUnsubscribeAQI}
                        disabled={aqiLoading}
                        className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-sm font-semibold transition disabled:opacity-50"
                      >
                        {aqiLoading ? 'Please wait...' : 'Unsubscribe'}
                      </button>
                    </div>
                  ) : aqiStep === 'otp_sent' ? (
                    /* ── OTP VERIFICATION STEP ── */
                    <div>
                      <p className="text-sm text-gray-600 mb-3">Enter the 6-digit OTP sent to <strong>{aqiPhone}</strong>:</p>
                      <div className="flex gap-3 items-center flex-wrap">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={aqiOtp}
                          onChange={e => setAqiOtp(e.target.value.replace(/\D/g, ''))}
                          placeholder="6-digit OTP"
                          className="flex-1 min-w-[140px] px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-300 text-sm tracking-widest font-mono text-center"
                        />
                        <button
                          onClick={handleVerifyOTP}
                          disabled={aqiLoading || aqiOtp.length < 6}
                          className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white font-semibold rounded-xl text-sm transition"
                        >
                          {aqiLoading ? 'Verifying...' : 'Verify OTP'}
                        </button>
                        <button
                          onClick={() => { setAqiStep('idle'); setAqiMsg(null); }}
                          className="text-sm text-gray-500 hover:text-gray-700 underline"
                        >
                          Back
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* ── SUBSCRIBE STEP ── */
                    <div className="space-y-3">
                      <p className="text-sm text-gray-500">Enter your phone number to subscribe to daily AQI SMS alerts.</p>
                      <div className="flex flex-wrap gap-3">
                        <div className="flex-1 min-w-[160px]">
                          <label className="block text-xs text-gray-400 font-medium mb-1">Phone Number</label>
                          <input
                            type="tel"
                            value={aqiPhone}
                            onChange={e => setAqiPhone(e.target.value)}
                            placeholder="e.g. 9876543210"
                            className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-300 text-sm"
                          />
                        </div>
                        <div className="flex-1 min-w-[160px]">
                          <label className="block text-xs text-gray-400 font-medium mb-1">City</label>
                          <select
                            value={aqiCity}
                            onChange={e => setAqiCity(e.target.value)}
                            className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-300 text-sm bg-white"
                          >
                            {['Hyderabad', 'Banjara Hills', 'Gachibowli', 'Madhapur', 'Kondapur', 'Secunderabad', 'Kukatpally', 'Ameerpet', 'Hitech City', 'Charminar'].map(c => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <button
                        onClick={handleRequestOTP}
                        disabled={aqiLoading || !aqiPhone.trim()}
                        className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white font-semibold rounded-xl text-sm shadow-sm transition"
                      >
                        {aqiLoading ? 'Sending OTP...' : 'Send OTP & Subscribe'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Weather alerts from OWM */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-gray-700 uppercase tracking-wide">OpenWeatherMap Alerts</h2>
                {alerts !== null && (
                  <span className={`text-xs font-semibold px-3 py-1 rounded-full ${alerts.length>0?'bg-red-100 text-red-700':'bg-green-100 text-green-700'}`}>
                    {alerts.length>0?`${alerts.length} Alert${alerts.length>1?'s':''}`:'All Clear'}
                  </span>
                )}
              </div>
              {alerts !== null && alerts.length === 0 && (
                <div className="bg-green-50 border border-green-200 rounded-2xl p-6 text-center">
                  <div className="text-4xl mb-3">✅</div>
                  <div className="font-semibold text-green-800 text-lg">No Active Weather Alerts</div>
                  <div className="text-green-600 text-sm mt-1">Weather conditions in {currentArea} are currently safe.</div>
                </div>
              )}
              {alerts && alerts.length > 0 && (
                <div className="space-y-3">
                  {alerts.map((alert, idx) => {
                    const s = WEATHER_ALERT_SEVERITY(alert.event);
                    return (
                      <div key={idx} className={`${s.color} border-l-4 rounded-2xl p-5 shadow-sm`}>
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="text-xl">{s.icon}</span>
                            <div>
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full text-white ${s.badge} mr-2`}>{s.label}</span>
                              <span className="font-bold text-base">{alert.event}</span>
                            </div>
                          </div>
                          <div className="text-xs font-medium opacity-70 whitespace-nowrap">
                            {new Date(alert.start*1000).toLocaleDateString('en-IN',{day:'numeric',month:'short'})} → {new Date(alert.end*1000).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}
                          </div>
                        </div>
                        <p className="text-sm mt-3 leading-relaxed opacity-90">{alert.description}</p>
                        {alert.sender_name && <div className="text-xs opacity-70 mt-2">📡 {alert.sender_name}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── AQI TAB ──────────────────────────────────────────────────────────── */}
        {activeTab === 'aqi' && (
          <div>

            {/* ── AQI Scale Legend ───────────────────────────────────────────── */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-5">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Indian National AQI Scale (0–500)</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(AQI_STYLES).map(([cat, s]) => (
                  <div key={cat} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${s.bg} ${s.border} ${s.color}`}>
                    <span>{s.emoji}</span>
                    <span>{cat}</span>
                    <span className="opacity-60">{s.range}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* ── City Comparison Grid ───────────────────────────────────────── */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-gray-700 uppercase tracking-wide">Live AQI — City Comparison</h2>
                <button
                  onClick={() => { setCompData({}); setCompFetched(false); setSelectedCompCity(null); setTimeout(fetchComparisonCities, 0); }}
                  className="text-xs text-purple-600 hover:text-purple-700 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-lg font-semibold transition"
                >
                  ↻ Refresh All
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {COMPARISON_CITIES.map(city => {
                  const entry = compData[city];
                  const isSelected = selectedCompCity === city;
                  if (!entry || entry.loading) {
                    return (
                      <div key={city} className="bg-white rounded-2xl border border-gray-100 p-4 animate-pulse flex flex-col items-center">
                        <div className="h-3 bg-gray-200 rounded w-3/4 mb-3" />
                        <div className="h-8 bg-gray-200 rounded w-1/2 mb-2" />
                        <div className="h-3 bg-gray-200 rounded w-2/3" />
                      </div>
                    );
                  }
                  if (entry.error || !entry.data) {
                    return (
                      <div key={city} className="bg-gray-50 rounded-2xl border border-gray-200 p-4 flex flex-col items-center text-center">
                        <div className="text-xs font-semibold text-gray-600 mb-2">{city}</div>
                        <div className="text-xs text-gray-400">—</div>
                      </div>
                    );
                  }
                  const { aqi, category } = entry.data;
                  const style = getAqiStyle(category);
                  const pct = Math.min((aqi / 500) * 100, 100);
                  return (
                    <button
                      key={city}
                      onClick={() => setSelectedCompCity(isSelected ? null : city)}
                      className={`rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                        isSelected
                          ? `${style.bg} ${style.border} ring-2 ring-offset-1 ring-purple-400 shadow-md`
                          : `${style.bg} ${style.border} shadow-sm`
                      }`}
                    >
                      <div className={`text-xs font-bold mb-1 ${style.color}`}>{city}</div>
                      <div className={`text-3xl font-black mb-0.5 ${style.color}`}>{aqi}</div>
                      <div className={`text-xs font-semibold mb-2 ${style.color}`}>{style.emoji} {category}</div>
                      {/* Mini AQI bar */}
                      <div className="h-1.5 rounded-full bg-gray-200 overflow-hidden">
                        <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ── Selected City Detail ───────────────────────────────────────── */}
            {selectedCompCity && compData[selectedCompCity]?.data && (() => {
              const d = compData[selectedCompCity].data;
              const style = getAqiStyle(d.category);
              const pct = Math.min((d.aqi / 500) * 100, 100);
              return (
                <div className={`${style.bg} border ${style.border} rounded-2xl shadow-sm p-6 mb-5`}>
                  <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <span className="text-4xl">{style.emoji}</span>
                      <div>
                        <div className="text-xs text-gray-400 font-medium uppercase tracking-wider">📍 {selectedCompCity}</div>
                        <div className={`text-3xl font-black ${style.color}`}>{d.aqi} <span className="text-base font-semibold">/ 500</span></div>
                        <div className={`text-sm font-bold ${style.color}`}>{d.category} <span className="text-xs opacity-60">{style.range}</span></div>
                      </div>
                    </div>
                    <button onClick={() => setSelectedCompCity(null)} className="text-xs text-gray-400 hover:text-gray-600 bg-white border border-gray-200 px-3 py-1.5 rounded-lg transition">✕ Close</button>
                  </div>

                  {/* AQI progress bar */}
                  <div className="mb-4">
                    <div className="flex justify-between text-xs text-gray-400 mb-1"><span>0</span><span>100</span><span>200</span><span>300</span><span>400</span><span>500</span></div>
                    <div className="relative h-3 bg-gray-200 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${style.bar} transition-all duration-500`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {/* Health recommendation */}
                  <div className="bg-white/70 rounded-xl p-3 mb-4 border border-white">
                    <p className="text-xs font-bold text-gray-600 mb-1">💡 Health Recommendation</p>
                    <p className="text-sm text-gray-700 leading-relaxed">{AQI_INFO[d.category]?.suggestion}</p>
                  </div>

                  {/* Precautions */}
                  <div className="bg-white/70 rounded-xl p-3 mb-4 border border-white">
                    <p className="text-xs font-bold text-gray-600 mb-2">⚠️ Precautions</p>
                    {d.category === 'Good' && <p className="text-xs text-gray-700">No precautions needed. Air is safe for everyone including sensitive groups.</p>}
                    {d.category === 'Satisfactory' && <ul className="text-xs text-gray-700 space-y-1"><li>• People with respiratory/heart conditions should monitor their health.</li><li>• Limit prolonged outdoor exercise if you experience discomfort.</li></ul>}
                    {d.category === 'Moderate' && <ul className="text-xs text-gray-700 space-y-1"><li>• Children, elderly, and those with respiratory conditions: reduce outdoor time.</li><li>• Consider wearing a mask during prolonged outdoor activity.</li><li>• Keep inhalers/medication handy if asthmatic.</li></ul>}
                    {d.category === 'Poor' && <ul className="text-xs text-gray-700 space-y-1"><li>• Wear N95/FFP2 mask when going outdoors.</li><li>• Avoid strenuous outdoor activity.</li><li>• Keep windows and doors closed.</li><li>• Use air purifier indoors if available.</li></ul>}
                    {d.category === 'Very Poor' && <ul className="text-xs text-gray-700 space-y-1"><li>• Avoid all outdoor physical activity.</li><li>• Stay indoors as much as possible.</li><li>• Seal gaps in windows/doors. Use air purifier.</li><li>• Vulnerable individuals should consult a doctor.</li></ul>}
                    {d.category === 'Severe' && <ul className="text-xs text-red-700 space-y-1"><li>• <strong>Health emergency.</strong> Stay indoors with windows closed.</li><li>• Do NOT go outdoors unless absolutely necessary.</li><li>• Use air purifier/AC with HEPA filter.</li><li>• Seek medical help immediately if breathing difficulty occurs.</li></ul>}
                  </div>

                  {/* Pollutant breakdown */}
                  <div>
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Pollutant Levels</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { label: 'PM2.5', value: d.pm25, unit: 'μg/m³', icon: '🔴', limit: 60 },
                        { label: 'PM10',  value: d.pm10, unit: 'μg/m³', icon: '🟠', limit: 100 },
                        { label: 'NO₂',   value: d.no2,  unit: 'μg/m³', icon: '🟡', limit: 80 },
                        { label: 'O₃',    value: d.o3,   unit: 'μg/m³', icon: '🟢', limit: 100 },
                      ].map(p => (
                        <div key={p.label} className="bg-white border border-gray-100 rounded-xl px-3 py-3 text-center shadow-sm">
                          <div className="text-base mb-1">{p.icon}</div>
                          <div className="text-xs text-gray-400 font-medium mb-0.5">{p.label}</div>
                          <div className="font-bold text-gray-800 text-sm">{p.value}</div>
                          <div className="text-xs text-gray-400">{p.unit}</div>
                          <div className="mt-1.5 h-1 rounded-full bg-gray-200 overflow-hidden">
                            <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${Math.min((parseFloat(p.value) / p.limit) * 100, 100)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ── Custom City Search ─────────────────────────────────────────── */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-5">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Search Any City</p>
              <div className="flex gap-3 items-center">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
                  <input
                    type="text"
                    value={aqiDashInput}
                    onChange={e => { setAqiDashInput(e.target.value); setAqiDashError(null); }}
                    onKeyDown={e => { if (e.key === 'Enter' && aqiDashInput.trim()) { fetchAqiDash(aqiDashInput.trim()); setSelectedCompCity(null); } }}
                    placeholder="Enter any city (e.g. Visakhapatnam)"
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-300 text-sm transition"
                  />
                </div>
                <button
                  onClick={() => { if (aqiDashInput.trim()) { fetchAqiDash(aqiDashInput.trim()); setSelectedCompCity(null); } }}
                  disabled={aqiDashLoading}
                  className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white font-semibold rounded-xl shadow-sm transition text-sm whitespace-nowrap"
                >
                  {aqiDashLoading ? 'Loading...' : 'Check AQI'}
                </button>
              </div>
              {aqiDashError && <p className="mt-2 text-xs text-red-600">{aqiDashError}</p>}
            </div>

            {/* ── Custom City AQI Result ─────────────────────────────────────── */}
            {aqiDashData && !selectedCompCity && (() => {
              const style = getAqiStyle(aqiDashData.category);
              const pct = Math.min((aqiDashData.aqi / 500) * 100, 100);
              return (
                <div className={`${style.bg} border ${style.border} rounded-2xl shadow-sm p-6 mb-5`}>
                  <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <span className="text-4xl">{style.emoji}</span>
                      <div>
                        <div className="text-xs text-gray-400 font-medium uppercase tracking-wider mb-0.5">📍 {aqiDashCity}</div>
                        <div className={`text-3xl font-black ${style.color}`}>{aqiDashData.aqi} <span className="text-base font-semibold">/ 500</span></div>
                        <div className={`text-sm font-bold ${style.color}`}>{aqiDashData.category} <span className="text-xs opacity-60">{style.range}</span></div>
                      </div>
                    </div>
                    <button onClick={() => fetchAqiDash(aqiDashCity)} className="text-xs text-purple-600 bg-white border border-purple-200 px-3 py-1.5 rounded-lg font-semibold transition">↻ Refresh</button>
                  </div>
                  <div className="mb-4">
                    <div className="flex justify-between text-xs text-gray-400 mb-1"><span>0</span><span>100</span><span>200</span><span>300</span><span>400</span><span>500</span></div>
                    <div className="relative h-3 bg-gray-200 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="bg-white/70 rounded-xl p-3 mb-4 border border-white">
                    <p className="text-xs font-bold text-gray-600 mb-1">💡 Recommendation</p>
                    <p className="text-sm text-gray-700">{AQI_INFO[aqiDashData.category]?.suggestion}</p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'PM2.5', value: aqiDashData.pm25, unit: 'μg/m³', icon: '🔴' },
                      { label: 'PM10',  value: aqiDashData.pm10, unit: 'μg/m³', icon: '🟠' },
                      { label: 'NO₂',   value: aqiDashData.no2,  unit: 'μg/m³', icon: '🟡' },
                      { label: 'O₃',    value: aqiDashData.o3,   unit: 'μg/m³', icon: '🟢' },
                    ].map(p => (
                      <div key={p.label} className="bg-white border border-gray-100 rounded-xl px-3 py-3 text-center shadow-sm">
                        <div className="text-base mb-1">{p.icon}</div>
                        <div className="text-xs text-gray-400 font-medium mb-0.5">{p.label}</div>
                        <div className="font-bold text-gray-800 text-sm">{p.value}</div>
                        <div className="text-xs text-gray-400">{p.unit}</div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* ── Daily SMS Subscription ─────────────────────────────────────── */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">📱</span>
                  <div>
                    <h3 className="text-white font-bold text-base">Daily AQI SMS Alerts</h3>
                    <p className="text-purple-200 text-xs">Get air quality reports every morning at 8:00 AM via SMS</p>
                  </div>
                </div>
                {aqiStatus?.active && (
                  <span className="bg-green-400 text-green-900 text-xs font-bold px-3 py-1 rounded-full">Active</span>
                )}
              </div>
              <div className="p-5">
                {aqiMsg && (
                  <div className={`mb-4 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2 ${aqiMsg.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                    <span>{aqiMsg.type === 'success' ? '✅' : '⚠️'}</span>
                    {aqiMsg.text}
                  </div>
                )}
                {aqiStatus?.active ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 text-sm text-gray-600">
                      <div className="flex items-center gap-2"><span className="text-green-500">✓</span><span>Phone: <strong>{aqiStatus.phone}</strong></span></div>
                      <div className="flex items-center gap-2"><span className="text-green-500">✓</span><span>City: <strong>{aqiStatus.city}</strong></span></div>
                      <div className="flex items-center gap-2"><span className="text-blue-500">🕗</span><span>Daily at <strong>8:00 AM IST</strong></span></div>
                    </div>
                    <button
                      onClick={handleUnsubscribeAQI}
                      disabled={aqiLoading}
                      className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-sm font-semibold transition disabled:opacity-50"
                    >
                      {aqiLoading ? 'Please wait...' : 'Unsubscribe'}
                    </button>
                  </div>
                ) : aqiStep === 'otp_sent' ? (
                  <div>
                    <p className="text-sm text-gray-600 mb-3">Enter the 6-digit OTP sent to <strong>{aqiPhone}</strong>:</p>
                    <div className="flex gap-3 items-center flex-wrap">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={aqiOtp}
                        onChange={e => setAqiOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="6-digit OTP"
                        className="flex-1 min-w-[140px] px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-300 text-sm tracking-widest font-mono text-center"
                      />
                      <button
                        onClick={handleVerifyOTP}
                        disabled={aqiLoading || aqiOtp.length < 6}
                        className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white font-semibold rounded-xl text-sm transition"
                      >
                        {aqiLoading ? 'Verifying...' : 'Verify OTP'}
                      </button>
                      <button
                        onClick={() => { setAqiStep('idle'); setAqiMsg(null); }}
                        className="text-sm text-gray-500 hover:text-gray-700 underline"
                      >
                        Back
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-gray-500">Subscribe to receive daily AQI SMS alerts (0–500 scale) at 8:00 AM IST.</p>
                    <div className="flex flex-wrap gap-3">
                      <div className="flex-1 min-w-[160px]">
                        <label className="block text-xs text-gray-400 font-medium mb-1">Phone Number</label>
                        <input
                          type="tel"
                          value={aqiPhone}
                          onChange={e => setAqiPhone(e.target.value)}
                          placeholder="e.g. 9876543210"
                          className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-300 text-sm"
                        />
                      </div>
                      <div className="flex-1 min-w-[160px]">
                        <label className="block text-xs text-gray-400 font-medium mb-1">City</label>
                        <select
                          value={aqiCity}
                          onChange={e => setAqiCity(e.target.value)}
                          className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-300 text-sm bg-white"
                        >
                          {['Hyderabad','Delhi','Mumbai','Bangalore','Chennai','Kolkata','Pune','Ahmedabad','Jaipur','Lucknow'].map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <button
                      onClick={handleRequestOTP}
                      disabled={aqiLoading || !aqiPhone.trim()}
                      className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white font-semibold rounded-xl text-sm shadow-sm transition"
                    >
                      {aqiLoading ? 'Sending OTP...' : 'Send OTP & Subscribe'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center mt-10 text-xs text-gray-400">
          Civic alerts by GHMC &bull; Weather &amp; AQI by OpenWeatherMap &bull; Hyderabad
        </div>
      </div>
    </div>
  );
};

export default Alerts;
