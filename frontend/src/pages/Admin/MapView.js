import React, { useEffect, useState, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
// Ensure the heat plugin is loaded after Leaflet so `L` is defined for the plugin.
import 'leaflet.heat';
import { MapContainer, TileLayer, Marker, Popup, LayersControl, useMap, Polyline } from 'react-leaflet';
import api from '../../services/api';

const MAPBOX_TOKEN = process.env.REACT_APP_MAPBOX_TOKEN || '';
const HYDERABAD_CENTER = [17.385044, 78.486671];

// Category to Overpass tag mapping (approximate Mappls categories)
const CATEGORY_TO_OVERPASS = {
  Hospital: 'node["amenity"="hospital"]',
  'Police Station': 'node["amenity"="police"]',
  'Bus Stop': 'node["highway"="bus_stop"]',
  Restaurant: 'node["amenity"="restaurant"]',
  Cafe: 'node["amenity"="cafe"]',
  'Pubs & Bars': 'node["amenity"="bar"]',
};

// Custom Heatmap Layer
function HeatmapLayer({ points, ...options }) {
  const map = useMap();
  React.useEffect(() => {
    if (!map) return;
    const layer = L.heatLayer(points, options).addTo(map);
    return () => map.removeLayer(layer);
  }, [map, points, options]);
  return null;
}

// ── Issue icon: emoji by type/category + fill by status + ring by priority band ─
const ISSUE_TYPE_EMOJI = {
  infrastructure:  '🏗️',
  transportation:  '🚦',
  roads:           '🛣️',
  safety:          '🚨',
  environment:     '🌿',
  utilities:       '⚡',
  electricity:     '⚡',
  water:           '💧',
  drainage:        '🚰',
  sanitation:      '🚮',
  health:          '🏥',
  other:           '📍',
};

const STATUS_BG = {
  Reported:      '#ef4444',   // red    — just submitted
  Open:          '#ef4444',
  'In Progress': '#f59e0b',   // amber  — being worked on
  Resolved:      '#22c55e',   // green  — done
};

function getIssueEmoji(issue) {
  const t = (issue.type || issue.category || '').toLowerCase();
  return ISSUE_TYPE_EMOJI[t] || ISSUE_TYPE_EMOJI.other;
}

function createIssueIcon(issue) {
  const emoji = getIssueEmoji(issue);
  const bg    = STATUS_BG[issue.status] || STATUS_BG.Reported;
  const band  = issue.priorityBand || 'low';
  const ring  = band === 'high' ? '#7f1d1d' : band === 'medium' ? '#92400e' : '#14532d';
  const html  = `
    <div style="
      background:${bg};border:3px solid ${ring};
      border-radius:50% 50% 50% 0;transform:rotate(-45deg);
      width:34px;height:34px;display:flex;align-items:center;justify-content:center;
      box-shadow:0 2px 8px rgba(0,0,0,0.35);
    ">
      <span style="transform:rotate(45deg);font-size:15px;line-height:1">${emoji}</span>
    </div>`;
  return L.divIcon({ html, className: '', iconSize:[34,34], iconAnchor:[17,34], popupAnchor:[0,-36] });
}

// ── Facility icon: emoji badge (square) — distinct from diamond issue pins ────
const FACILITY_ICON_MAP = {
  'Hospital':       { emoji: '🏥', bg: '#dc2626' },  // red
  'Police Station': { emoji: '🚔', bg: '#1d4ed8' },  // blue
  'Bus Stop':       { emoji: '🚌', bg: '#16a34a' },  // green
  'Restaurant':     { emoji: '🍽️', bg: '#ea580c' },  // orange
  'Cafe':           { emoji: '☕', bg: '#92400e' },  // brown
  'Pubs & Bars':    { emoji: '🍺', bg: '#d97706' },  // amber
  'Fire Station':   { emoji: '🚒', bg: '#b91c1c' },  // dark-red
  'Park':           { emoji: '🌳', bg: '#15803d' },  // forest-green
};

function createFacilityIcon(type) {
  const { emoji, bg } = FACILITY_ICON_MAP[type] || { emoji: '📌', bg: '#6b7280' };
  const html = `
    <div style="
      background:${bg};border:2px solid rgba(0,0,0,0.25);
      border-radius:8px;
      width:36px;height:36px;display:flex;align-items:center;justify-content:center;
      box-shadow:0 2px 8px rgba(0,0,0,0.4);
      font-size:18px;line-height:1;
    ">${emoji}</div>`;
  return L.divIcon({ html, className: '', iconSize:[36,36], iconAnchor:[18,36], popupAnchor:[0,-38] });
}

// ── Auto-fit map to route when routeCoords changes (uses useMap — reliable) ──
function RouteAutoFit({ coords }) {
  const map = useMap();
  useEffect(() => {
    if (!coords || coords.length === 0) return;
    try {
      if (coords.length === 1) {
        map.setView(coords[0], 15, { animate: true });
      } else {
        map.fitBounds(L.latLngBounds(coords), { padding: [80, 80], maxZoom: 16, animate: true });
      }
    } catch (e) {}
  }, [coords, map]);
  return null;
}


const MapView = () => {
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [issues, setIssues] = useState([]);
  const [facilities, setFacilities] = useState([]);
  const [facilityLoading, setFacilityLoading] = useState(false);
  const [facilityError, setFacilityError] = useState(null);
  const [facilityType, setFacilityType] = useState('All');
  const [areaSearch, setAreaSearch] = useState('');
  const [routingLoading, setRoutingLoading] = useState(false);
  const [routeInfo, setRouteInfo] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [routeCoords, setRouteCoords] = useState(null);
  const [travelMode, setTravelMode] = useState('driving'); // driving, walking, cycling
  const [originMode, setOriginMode] = useState('current'); // current | custom
  const [originText, setOriginText] = useState('');
  const [originCoords, setOriginCoords] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('Hospital');
  const [radiusMeters, setRadiusMeters] = useState(3000);
  const [routes, setRoutes] = useState([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [directionsSteps, setDirectionsSteps] = useState([]);
  const [selectedFacility, setSelectedFacility] = useState(null);
  const mapRef = useRef();
  const selectedRouteRef = useRef(null);

  // Fetch issues
  useEffect(() => {
    api.get('/issues?city=Hyderabad').then(res => {
      setIssues(res.data.data?.issues || []);
    });
  }, []);

  // Auto-fit map whenever the facilities list changes
  useEffect(() => {
    if (!mapRef.current || facilities.length === 0) return;
    const pts = facilities.filter(f => f.lat && f.lng).map(f => [f.lat, f.lng]);
    if (pts.length === 0) return;
    try {
      if (pts.length === 1) {
        mapRef.current.setView(pts[0], 16, { animate: true });
      } else {
        mapRef.current.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 16, animate: true });
      }
    } catch (e) { /* ignore timing errors */ }
  }, [facilities]);

  // Resolve origin coordinates (current or custom geocode)
  const resolveOrigin = () => {
    return new Promise((resolve, reject) => {
      if (originMode === 'current') {
        if (!navigator.geolocation) return reject(new Error('Geolocation not supported'));
        navigator.geolocation.getCurrentPosition(
          p => resolve([p.coords.latitude, p.coords.longitude]),
          e => reject(e)
        );
      } else if (originText?.trim()) {
        // First try Nominatim (limit 1). If that fails or returns empty, fall back to Mapbox Geocoding.
        const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(originText)}`;
        fetch(nomUrl).then(r => r.json()).then(arr => {
          if (arr && arr.length) return resolve([parseFloat(arr[0].lat), parseFloat(arr[0].lon)]);
          // Nominatim returned no results; fall back to Mapbox
          const mbUrl = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(originText)}.json?limit=1&access_token=${MAPBOX_TOKEN}`;
          return fetch(mbUrl).then(r2 => r2.json()).then(j2 => {
            const ft = j2?.features?.[0];
            if (ft && Array.isArray(ft.center)) {
              // Mapbox center is [lng, lat]
              return resolve([parseFloat(ft.center[1]), parseFloat(ft.center[0])]);
            }
            return reject(new Error('Location not found'));
          });
        }).catch(err => {
          // Try Mapbox if Nominatim fetch errored
          const mbUrl = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(originText)}.json?limit=1&access_token=${MAPBOX_TOKEN}`;
          fetch(mbUrl).then(r2 => r2.json()).then(j2 => {
            const ft = j2?.features?.[0];
            if (ft && Array.isArray(ft.center)) {
              return resolve([parseFloat(ft.center[1]), parseFloat(ft.center[0])]);
            }
            return reject(err);
          }).catch(() => reject(err));
        });
      } else {
        reject(new Error('Enter an origin'));
      }
    });
  };

  // Manual fetch function for facilities (Overpass). Call via the Find button below.
  const fetchFacilities = async (useOriginCoords = true) => {
    setFacilityError(null);
    setFacilityLoading(true);
    try {
      let lat, lng;
      if (useOriginCoords && originCoords) {
        [lat, lng] = originCoords;
      } else if (useOriginCoords && originMode === 'custom' && originText?.trim()) {
        // try to resolve the custom origin text
        const resolved = await resolveOrigin();
        lat = resolved[0];
        lng = resolved[1];
        setOriginCoords([lat, lng]);
      } else {
        [lat, lng] = HYDERABAD_CENTER;
      }

      // Overpass around query with radius in meters
      const overpassExpr = CATEGORY_TO_OVERPASS[selectedCategory] || CATEGORY_TO_OVERPASS.Hospital;
      const query = `
        [out:json][timeout:25];
        (
          ${overpassExpr}(around:${radiusMeters},${lat},${lng});
        );
        out body;
      `;
      // Implement a small retry/backoff loop for transient Overpass errors (504/429 etc.)
      const maxAttempts = 3;
      let attempt = 0;
      let res = null;
      let lastText = null;
      while (attempt < maxAttempts) {
        attempt += 1;
        try {
          res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: query, headers: { 'Content-Type': 'text/plain' } });
          // If response is OK and looks like JSON, break out
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (res.ok && ct.includes('application/json')) break;
          // If server returned an error status, capture text for diagnostics
          lastText = await res.text();
          // If last attempt, we will break and handle below; otherwise wait and retry
          if (attempt < maxAttempts) await new Promise(r => setTimeout(r, 500 * attempt));
        } catch (e) {
          // network error - retry a couple times
          lastText = e.message;
          if (attempt < maxAttempts) await new Promise(r => setTimeout(r, 500 * attempt));
        }
      }

      if (!res) throw new Error('No response from Overpass API');
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok) {
        // Surface a concise error message for the UI and keep detailed text to console only
        const short = (lastText || '').slice(0,300);
        console.warn('Overpass API error', res.status, res.statusText, short);
        throw new Error(`Overpass API error: ${res.status} ${res.statusText}`);
      }

      let data;
      if (contentType.includes('application/json')) {
        data = await res.json();
      } else {
        // non-json response (likely HTML) returned even after retries
        const txt = lastText || await res.text();
        console.warn('Overpass returned non-JSON response (truncated):', txt.slice(0,300));
        throw new Error('Overpass service returned an unexpected response (server busy or rate-limited). Please try again later.');
      }

      const mapped = (data.elements || []).map(n => ({
        name: n.tags?.name || n.tags?.official_name || n.tags?.ref || 'Unnamed',
        type: selectedCategory,
        lat: n.lat,
        lng: n.lon
      }));
      setFacilities(mapped);
    } catch (err) {
      // Log for debugging but present a user-friendly message in the UI
      console.error('fetchFacilities failed', (err && err.message) || err);
      setFacilities([]);
      setFacilityError((err && err.message) || 'Failed to fetch facilities');
      return false;
    } finally {
      setFacilityLoading(false);
    }
  };

  // Filtered issues for map & heatmap
  const filteredIssues = issues.filter(issue => {
    let statusVal = issue.status || issue.approvalStatus || '';
    if (statusVal === 'pending') statusVal = 'Reported';
    let severityVal = issue.severity || issue.priority || '';
    let typeVal = issue.type || issue.category || '';
    return (statusFilter === 'All' || statusVal === statusFilter) &&
           (typeFilter === 'All' || typeVal === typeFilter) &&
           (severityFilter === 'All' || severityVal === severityFilter);
  });

  const heatmapPoints = filteredIssues
    .filter(i => i.location?.coordinates?.length === 2)
    .map(i => [i.location.coordinates[1], i.location.coordinates[0], 1]);

  // Routing to facility with alternatives and steps
  const getRouteToFacility = async (facility) => {
    setRoutingLoading(true);
    try {
      const [olat, olng] = originCoords || await resolveOrigin();
      setUserLocation([olat, olng]);
      setRouteCoords(null);
      setRouteInfo(null);
      setRoutes([]);
      setSelectedRouteIndex(0);
      setDirectionsSteps([]);

      const url = `https://api.mapbox.com/directions/v5/mapbox/${travelMode}/${olng},${olat};${facility.lng},${facility.lat}?geometries=geojson&alternatives=true&steps=true&overview=full&access_token=${MAPBOX_TOKEN}`;
      const res = await fetch(url);
      const data = await res.json();
      const foundRoutes = data.routes || [];
      if (foundRoutes.length === 0) {
        alert('No route found');
        setRoutingLoading(false);
        return;
      }

      setRoutes(foundRoutes);
  setSelectedFacility(facility);
  // hide heatmap when showing route to a facility
  setShowHeatmap(false);
      const primary = foundRoutes[0];
      const coords = primary.geometry.coordinates.map(c => [c[1], c[0]]);
      setRouteCoords(coords);
      setRouteInfo({ distance: primary.distance, duration: primary.duration });
      setDirectionsSteps(primary.legs?.[0]?.steps?.map(s => s.maneuver?.instruction || '') || []);
      // Zoom to route after setting coordinates
      zoomToRoute(coords);
    } catch (err) {
      console.error(err);
      alert('Routing failed');
    } finally {
      setRoutingLoading(false);
    }
  };

  const selectRoute = (idx) => {
    if (!routes[idx]) return;
    setSelectedRouteIndex(idx);
    const r = routes[idx];
    const coords = r.geometry.coordinates.map(c => [c[1], c[0]]);
    setRouteCoords(coords);
    setRouteInfo({ distance: r.distance, duration: r.duration });
    setDirectionsSteps(r.legs?.[0]?.steps?.map(s => s.maneuver?.instruction || '') || []);
    // zoomToRoute will be triggered by the effect that watches the selected route layer
  };

  // When a selected route layer is mounted/updated, fit the map to its bounds.
  React.useEffect(() => {
    const tryFitFromLayer = () => {
      try {
        const layer = selectedRouteRef.current;
        const map = mapRef.current;
        if (!layer || !map) return;
        try { map.invalidateSize(true); } catch(e) {}
        const bounds = layer.getBounds && layer.getBounds();
        if (bounds && bounds.isValid && typeof map.fitBounds === 'function') {
          map.fitBounds(bounds, { padding: [100,100], maxZoom: 16 });
        }
      } catch (e) {
        console.error('fit from selectedRouteRef failed', e);
      }
    };

    // Small delay to allow React-Leaflet to attach the layer
    const t = setTimeout(tryFitFromLayer, 250);
    return () => clearTimeout(t);
  }, [selectedRouteIndex, routeCoords]);

  // Helper: ensure map properly invalidates size then fit bounds to route
  // Accepts optional coordsParam; if omitted, uses `routeCoords` state
  const zoomToRoute = (coordsParam) => {
    const coords = coordsParam || routeCoords;
    if (!mapRef.current || !coords || coords.length === 0) return;
    try {
      // Invalidate size in case container changed, then attempt to fit bounds.
      // Some updates (layers, polylines) may render slightly after state updates,
      // so try several times with a short delay until the map bounds include the route.
      if (typeof mapRef.current.invalidateSize === 'function') mapRef.current.invalidateSize(true);

      const doFitOnce = () => {
        if (!mapRef.current) return;
        if (coords.length === 1) {
          mapRef.current.setView(coords[0], 15);
          return;
        }
        const bounds = L.latLngBounds(coords);
        try {
          mapRef.current.fitBounds(bounds, { padding: [100, 100], maxZoom: 16 });
        } catch (err) {
          // fallback to simple setView on error
          const center = bounds.getCenter();
          mapRef.current.setView([center.lat, center.lng], 13);
        }
      };

      let attempts = 0;
      const maxAttempts = 6;
      const tryFit = () => {
        attempts += 1;
        doFitOnce();
        // Verify whether the map bounds include at least one route point; if not, retry
        try {
          const mapBounds = mapRef.current.getBounds();
          const anyInside = coords.some(c => mapBounds.contains(L.latLng(c[0], c[1])));
          if (!anyInside && attempts < maxAttempts) {
            setTimeout(tryFit, 250);
          }
        } catch (e) {
          if (attempts < maxAttempts) setTimeout(tryFit, 250);
        }
      };

      // Start trying after the map is ready to ensure layers/polylines exist.
      try {
        if (typeof mapRef.current.whenReady === 'function') {
          mapRef.current.invalidateSize();
          mapRef.current.whenReady(() => {
            tryFit();
          });
        } else {
          // fallback
          setTimeout(() => {
            tryFit();
          }, 200);
        }
      } catch (e) {
        // fallback to timeout-based start
        setTimeout(() => {
          tryFit();
        }, 200);
      }
    } catch (e) {
      console.error('zoomToRoute failed', e);
    }
  };

  return (
    <div className="flex gap-4 min-h-screen bg-gradient-to-br from-slate-50 to-indigo-50 p-4">
      {/* Sidebar */}
      <aside className="w-80 bg-white rounded-2xl shadow-md border border-gray-100 flex flex-col overflow-hidden flex-shrink-0">
        {/* Sidebar header */}
        <div className="bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-4 text-white">
          <h2 className="text-base font-bold flex items-center gap-2">🗺️ Find Nearby</h2>
          <p className="text-indigo-200 text-xs mt-0.5">Search facilities around your location</p>
        </div>

        <div className="flex flex-col gap-4 p-4 flex-1 overflow-y-auto">
          {/* Origin */}
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">Your Location</label>
            <div className="flex gap-2 items-center">
              <select
                value={originMode}
                onChange={e=>setOriginMode(e.target.value)}
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm flex-1 focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-gray-50"
              >
                <option value="current">📍 Current location</option>
                <option value="custom">✏️ Custom</option>
              </select>
              <button
                className="px-3 py-2 text-xs bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold transition"
                onClick={async ()=>{
                  try {
                    const [lat,lng] = await resolveOrigin();
                    setOriginCoords([lat,lng]);
                    if (mapRef.current) mapRef.current.setView([lat,lng], 13);
                  } catch(err) { alert(err.message || 'Set origin failed'); }
                }}
              >Set</button>
            </div>
            {originMode === 'custom' && (
              <input
                value={originText}
                onChange={e=>setOriginText(e.target.value)}
                placeholder="Enter a place name..."
                className="mt-2 w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-gray-50"
              />
            )}
          </div>

          {/* Category chips */}
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">Facility Type</label>
            <div className="flex flex-wrap gap-1.5">
              {['Hospital','Bus Stop','Restaurant','Cafe','Pubs & Bars','Police Station'].map(cat => (
                <button
                  key={cat}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                    selectedCategory===cat
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-300 hover:text-indigo-600'
                  }`}
                  onClick={()=>setSelectedCategory(cat)}
                >{cat}</button>
              ))}
            </div>
          </div>

          {/* Radius + Travel Mode */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">Radius</label>
              <select
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-gray-50"
                value={radiusMeters}
                onChange={e=>setRadiusMeters(parseInt(e.target.value,10))}
              >
                <option value={1000}>1 km</option>
                <option value={3000}>3 km</option>
                <option value={5000}>5 km</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">Travel</label>
              <select
                value={travelMode}
                onChange={e => setTravelMode(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-gray-50"
              >
                <option value="driving">🚗 Car</option>
                <option value="walking">🚶 Walk</option>
                <option value="cycling">🚴 Bike</option>
              </select>
            </div>
          </div>

          {/* Find button */}
          <button
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-bold rounded-xl text-sm transition shadow-sm flex items-center justify-center gap-2"
            onClick={async () => {
              setFacilityError(null);
              try {
                if (originMode === 'custom' && !originCoords) {
                  try {
                    const resolved = await resolveOrigin();
                    setOriginCoords(resolved);
                  } catch (re) {
                    setFacilityError(re.message || 'Failed to resolve custom origin');
                    return;
                  }
                }
                await fetchFacilities(true);
              } catch (err) {
                console.error('fetchFacilities error', (err && err.message) || err);
              }
            }}
            disabled={facilityLoading}
          >
            {facilityLoading ? (
              <>
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                </svg>
                Searching...
              </>
            ) : '🔍 Find Facilities'}
          </button>

          {facilityError && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 flex items-start gap-2">
              <span>⚠️</span> {facilityError}
            </div>
          )}

          {/* Facility list */}
          {facilities.length > 0 && (
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">
                {facilities.length} Result{facilities.length !== 1 ? 's' : ''} Found
              </label>
              <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {facilities.map((f,i)=> {
                  const fi = FACILITY_ICON_MAP[f.type] || { emoji: '📌' };
                  return (
                    <li key={f.name+i} className="flex items-center gap-2 p-2.5 bg-gray-50 hover:bg-indigo-50 rounded-xl transition cursor-pointer group">
                      <span className="text-lg">{fi.emoji}</span>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-900 text-sm truncate">{f.name}</p>
                        <p className="text-gray-400 text-xs">{f.type}</p>
                      </div>
                      <button
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-100 hover:bg-indigo-200 px-2 py-1 rounded-lg transition whitespace-nowrap disabled:opacity-50"
                        disabled={routingLoading}
                        onClick={()=>getRouteToFacility(f)}
                      >
                        {routingLoading ? '...' : '→ Go'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Alternate routes */}
          {routes.length > 0 && (
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 block">Available Routes</label>
              <ul className="space-y-1.5">
                {routes.map((r,idx)=> (
                  <li
                    key={idx}
                    className={`p-3 border rounded-xl cursor-pointer transition ${
                      selectedRouteIndex===idx
                        ? 'bg-indigo-50 border-indigo-400 shadow-sm'
                        : 'bg-white border-gray-200 hover:border-indigo-200'
                    }`}
                    onClick={()=>selectRoute(idx)}
                  >
                    <div className="flex items-center gap-3 text-sm">
                      <span className="font-bold text-gray-900">{(r.distance/1000).toFixed(1)} km</span>
                      <span className="text-gray-500">{Math.round(r.duration/60)} min</span>
                      {idx===0 && <span className="ml-auto text-xs bg-emerald-500 text-white px-2 py-0.5 rounded-full font-semibold">Fastest</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </aside>

      {/* Map and filters */}
      <div className="flex-1 flex flex-col gap-3">
        {/* Filters */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-4 py-3 flex gap-3 items-center flex-wrap">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Filters:</span>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="border border-gray-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-gray-50"
          >
            <option value="All">All Status</option>
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Reported">Reported</option>
          </select>
          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
            className="border border-gray-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-gray-50"
          >
            <option value="All">All Types</option>
            {Array.from(new Set(issues.map(issue => issue.type).filter(Boolean))).map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select
            value={severityFilter}
            onChange={e => setSeverityFilter(e.target.value)}
            className="border border-gray-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-gray-50"
          >
            <option value="All">All Severity</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
          </select>
          <label className="flex items-center gap-2 ml-2 cursor-pointer select-none bg-gray-50 border border-gray-200 rounded-xl px-3 py-1.5">
            <input type="checkbox" checked={showHeatmap} onChange={e => setShowHeatmap(e.target.checked)} className="accent-indigo-600" />
            <span className="text-sm font-medium text-gray-700">🔥 Heatmap</span>
          </label>
          <span className="ml-auto text-xs text-gray-400">{filteredIssues.length} issue{filteredIssues.length !== 1 ? 's' : ''} shown</span>
        </div>

        {/* Icon legend */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-gray-600">
          <span className="font-bold text-gray-400 uppercase tracking-wide text-[10px]">Issues:</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full inline-block bg-red-500"/> Reported/Open</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full inline-block bg-amber-400"/> In Progress</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full inline-block bg-green-500"/> Resolved</span>
          <span className="border-l border-gray-200 pl-3 flex items-center gap-1">🏗️ Infra</span>
          <span className="flex items-center gap-1">🚦 Transport</span>
          <span className="flex items-center gap-1">🚨 Safety</span>
          <span className="flex items-center gap-1">🌿 Env</span>
          <span className="flex items-center gap-1">⚡ Utilities</span>
          <span className="flex items-center gap-1">💧 Water</span>
          <span className="border-l border-gray-200 pl-3 font-bold text-gray-400 uppercase tracking-wide text-[10px]">Places:</span>
          <span className="flex items-center gap-1">🏥 Hospital</span>
          <span className="flex items-center gap-1">🚔 Police</span>
          <span className="flex items-center gap-1">🚌 Bus Stop</span>
          <span className="flex items-center gap-1">🍽️ Restaurant</span>
          <span className="flex items-center gap-1">☕ Cafe</span>
          <span className="flex items-center gap-1">🍺 Bar</span>
        </div>

        {/* Route info banner */}
        {routeInfo && (
          <div className="bg-gradient-to-r from-indigo-600 to-blue-600 text-white rounded-2xl px-4 py-3 flex items-center gap-4 shadow-md flex-wrap">
            <span className="text-2xl">🗺️</span>
            <div>
              <p className="text-xs text-indigo-200 font-medium">Route Summary</p>
              <p className="font-bold text-lg">{(routeInfo.distance/1000).toFixed(2)} km &bull; {Math.round(routeInfo.duration/60)} min</p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button
                className="text-xs bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-lg font-medium transition"
                onClick={() => zoomToRoute()}
              >Zoom</button>
              <button
                className="text-xs bg-red-500/80 hover:bg-red-500 px-3 py-1.5 rounded-lg font-medium transition"
                onClick={() => {
                  setRoutes([]);
                  setRouteCoords(null);
                  setRouteInfo(null);
                  setDirectionsSteps([]);
                  setSelectedFacility(null);
                }}
              >✕ Clear</button>
            </div>
          </div>
        )}

        {/* Map */}
        <MapContainer
          center={HYDERABAD_CENTER}
          zoom={12}
          style={{height:520,width:'100%',borderRadius:'1rem',overflow:'hidden'}}
          whenCreated={map => {
            mapRef.current = map;
            try { if (typeof map.invalidateSize === 'function') map.invalidateSize(); } catch(e) { /* ignore */ }
          }}
          zoomControl={true}
          scrollWheelZoom={true}
        >
          <LayersControl position="topright">
            <LayersControl.BaseLayer checked name="OpenStreetMap">
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
            </LayersControl.BaseLayer>
          </LayersControl>

          {/* Auto-fit to route whenever routeCoords changes */}
          <RouteAutoFit coords={routeCoords} />

          {showHeatmap && <HeatmapLayer points={heatmapPoints} radius={25} blur={20} max={1}/>}

          {!showHeatmap && (
            <>
              {filteredIssues.map(issue => {
                if(issue.location?.coordinates?.length===2){
                  const lat = issue.location.coordinates[1];
                  const lng = issue.location.coordinates[0];
                  const band = issue.priorityBand || 'low';
                  return (
                    <Marker key={issue._id} position={[lat,lng]} icon={createIssueIcon(issue)}>
                      <Popup>
                        <div className="space-y-1.5 min-w-[180px]">
                          <div className="font-bold text-gray-900 text-sm">{issue.title || issue.type || 'Issue'}</div>
                          <div className="flex items-center gap-1 text-xs">
                            <span className="text-gray-500">Type:</span>
                            <span>{getIssueEmoji(issue)} {issue.type || issue.category || '—'}</span>
                          </div>
                          <div className="flex items-center gap-1 text-xs">
                            <span className="text-gray-500">Status:</span>
                            <span className={`px-1.5 py-0.5 rounded font-medium ${
                              issue.status === 'Resolved'    ? 'bg-green-100 text-green-700' :
                              issue.status === 'In Progress' ? 'bg-yellow-100 text-yellow-700' :
                              'bg-red-100 text-red-700'
                            }`}>{issue.status || 'Reported'}</span>
                          </div>
                          {band && (
                            <div className="flex items-center gap-1 text-xs">
                              <span className="text-gray-500">Priority:</span>
                              <span className={`px-1.5 py-0.5 rounded-full font-semibold ${
                                band === 'high'   ? 'bg-red-100 text-red-700' :
                                band === 'medium' ? 'bg-orange-100 text-orange-700' :
                                'bg-green-100 text-green-700'
                              }`}>{band.charAt(0).toUpperCase()+band.slice(1)}
                                {issue.mlPriorityScore != null && ` · ${issue.mlPriorityScore}`}
                              </span>
                            </div>
                          )}
                          {issue.description && (
                            <div className="text-xs text-gray-600 line-clamp-3 pt-1 border-t border-gray-100">{issue.description}</div>
                          )}
                        </div>
                      </Popup>
                    </Marker>
                  )
                }
                return null;
              })}
            </>
          )}

          {userLocation && (
            <Marker position={userLocation} icon={new L.Icon({iconUrl:'https://cdn-icons-png.flaticon.com/512/64/64113.png',iconSize:[32,32],iconAnchor:[16,32]})}>
              <Popup>Your Location</Popup>
            </Marker>
          )}

          {/* Facility markers clickable for directions */}
          <>
            {facilities.map((f,i) => {
                // when a facility is selected, only show that one
                if (selectedFacility && (f.lat !== selectedFacility.lat || f.lng !== selectedFacility.lng)) return null;
                const { emoji } = FACILITY_ICON_MAP[f.type] || { emoji: '📌' };
                return (
                  <Marker key={f.name+i} position={[f.lat,f.lng]} icon={createFacilityIcon(f.type)}>
                    <Popup>
                      <div className="space-y-1.5 min-w-[160px]">
                        <div className="font-bold text-gray-900">{emoji} {f.name}</div>
                        <div className="text-xs text-gray-500">{f.type}</div>
                        <button className="text-xs text-blue-600 underline w-fit" disabled={routingLoading} onClick={() => getRouteToFacility(f)}>
                          {routingLoading ? 'Loading...' : 'Get Directions'}
                        </button>
                      </div>
                    </Popup>
                  </Marker>
                )
            })}
          </>

          {routes && routes.length>0 && (
            (() => {
              // If a specific route is selected, show only that one (highlighted).
              if (selectedRouteIndex != null && routes[selectedRouteIndex]) {
                const r = routes[selectedRouteIndex];
                const coords = r.geometry.coordinates.map(c => [c[1], c[0]]);
                return <Polyline ref={selectedRouteRef} key={`selected-${selectedRouteIndex}`} positions={coords} color="#ff1744" weight={6} opacity={1}/>;
              }
              // Otherwise render all routes with a subtle style
              return routes.map((r,idx)=>{
                const coords = r.geometry.coordinates.map(c => [c[1], c[0]]);
                return <Polyline key={idx} positions={coords} color="#7c8a96" weight={4} opacity={0.6}/>;
              });
            })()
          )}
        </MapContainer>
        {/* Turn-by-turn directions - polished futuristic UI */}
        {directionsSteps.length>0 && (
          <div className="mt-4 p-4 bg-gray-900 border border-white/10 rounded-lg shadow-lg text-sm max-h-64 overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-gray-300">Route summary</div>
                <div className="flex items-baseline gap-3">
                  <div className="text-xl font-bold text-white">{(routeInfo?.distance/1000).toFixed(2)} km</div>
                  <div className="text-sm text-gray-300">• {Math.round(routeInfo?.duration/60)} min</div>
                </div>
                <div className="text-xs text-gray-300">Mode: {travelMode}</div>
              </div>

              <div className="flex items-center gap-2">
                <button onClick={() => {
                    const text = `${(routeInfo?.distance/1000).toFixed(2)} km, ${Math.round(routeInfo?.duration/60)} min\n\n${directionsSteps.map((s,i)=>`${i+1}. ${s}`).join('\n')}`;
                    navigator.clipboard?.writeText(text);
                  }}
                  className="px-3 py-1 bg-gradient-to-r from-indigo-600 to-cyan-500 text-white text-xs rounded-md shadow">Copy</button>
                <button onClick={() => { alert('Share feature not implemented'); }} className="px-3 py-1 border border-white/20 text-gray-200 text-xs rounded-md">Share</button>
              </div>
            </div>

            <div className="mt-3">
              <ol className="space-y-3">
                {directionsSteps.map((s,i)=> (
                  <li key={i} className="flex gap-3 items-start">
                    <div className="flex-shrink-0">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-600 to-pink-500 flex items-center justify-center text-white font-semibold">{i+1}</div>
                    </div>
                    <div className="flex-1">
                      <div className="text-sm text-gray-100">{s}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MapView;
