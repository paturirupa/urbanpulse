import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import api from '../../services/api';
import { Bar, Pie, Line } from './AnalyticsCharts';
import AnalyticsHeatmap from './AnalyticsHeatmap';

// ── helpers ───────────────────────────────────────────────────────────────────
function isInHyderabad(issue) {
  if (!issue.location || !Array.isArray(issue.location.coordinates)) return false;
  const [lng, lat] = issue.location.coordinates;
  return lat >= 17.2 && lat <= 17.6 && lng >= 78.3 && lng <= 78.7;
}

function getType(issue) {
  const t = (issue.type || issue.category || '').toLowerCase();
  return ['infrastructure', 'utilities', 'safety', 'environment'].includes(t) ? t : 'other';
}

function countBy(arr, fn) {
  return arr.reduce((acc, item) => {
    const key = fn(item);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

// ── type-specific map icons ───────────────────────────────────────────────────
const TYPE_ICONS = {
  infrastructure: { emoji: '🏗️', bg: '#3b82f6' },  // blue  — roads, bridges
  utilities:      { emoji: '⚡',  bg: '#f59e0b' },  // amber — power, water
  safety:         { emoji: '🚨',  bg: '#ef4444' },  // red   — hazards
  environment:    { emoji: '🌿',  bg: '#10b981' },  // green — parks, pollution
  other:          { emoji: '📍',  bg: '#8b5cf6' },  // purple
};

function createDivIcon(type, band) {
  const { emoji, bg } = TYPE_ICONS[type] || TYPE_ICONS.other;
  const ring = band === 'high' ? '#ef4444' : band === 'medium' ? '#f97316' : '#22c55e';
  const html = `
    <div style="
      background:${bg};
      border:3px solid ${ring};
      border-radius:50% 50% 50% 0;
      transform:rotate(-45deg);
      width:32px;height:32px;
      display:flex;align-items:center;justify-content:center;
      box-shadow:0 2px 6px rgba(0,0,0,0.35);
    ">
      <span style="transform:rotate(45deg);font-size:15px;line-height:1">${emoji}</span>
    </div>`;
  return L.divIcon({
    html,
    className: '',
    iconSize:   [32, 32],
    iconAnchor: [16, 32],
    popupAnchor:[0, -34],
  });
}

// ── auto-fit map to visible markers ──────────────────────────────────────────
function MapAutoFit({ issues }) {
  const map = useMap();
  useEffect(() => {
    const pts = issues
      .filter(i => Array.isArray(i.location?.coordinates))
      .map(i => { const [lng, lat] = i.location.coordinates; return [lat, lng]; });
    if (pts.length === 0) return;
    if (pts.length === 1) {
      map.setView(pts[0], 14, { animate: true });
    } else {
      map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], animate: true, maxZoom: 15 });
    }
  }, [issues, map]);
  return null;
}

// ── sub-components ────────────────────────────────────────────────────────────
const StatCard = ({ label, value, sub, colorClass, borderClass }) => (
  <div className={`bg-white rounded-xl shadow p-5 border-l-4 ${borderClass} border border-gray-100`}>
    <p className={`text-xs font-semibold uppercase tracking-wide ${colorClass} mb-1`}>{label}</p>
    <p className="text-3xl font-bold text-gray-900">{value}</p>
    {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
  </div>
);

const PriorityBadge = ({ band }) => {
  const styles = {
    high:   'bg-red-100 text-red-700 border border-red-300',
    medium: 'bg-orange-100 text-orange-700 border border-orange-300',
    low:    'bg-green-100 text-green-700 border border-green-300',
  };
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${styles[band] || 'bg-gray-100 text-gray-600 border border-gray-300'}`}>
      {band ? band.charAt(0).toUpperCase() + band.slice(1) : '—'}
    </span>
  );
};

// ── main component ─────────────────────────────────────────────────────────────
const AdminAnalytics = () => {
  const [dateRange,      setDateRange]      = useState({ from: '', to: '' });
  const [typeFilter,     setTypeFilter]     = useState('all');
  const [regionFilter,   setRegionFilter]   = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sortBy,         setSortBy]         = useState('mlScore');
  const [issues,         setIssues]         = useState([]);
  const [loading,        setLoading]        = useState(true);

  useEffect(() => {
    api.get('/issues/prioritized?approvalStatus=approved&limit=200')
      .then(res => { if (res.data.success) setIssues(res.data.data.issues || []); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // ── filtered set ──────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let list = issues;
    if (priorityFilter !== 'all') list = list.filter(i => (i.priorityBand || '').toLowerCase() === priorityFilter);
    if (dateRange.from)           list = list.filter(i => new Date(i.createdAt) >= new Date(dateRange.from));
    if (dateRange.to)             list = list.filter(i => new Date(i.createdAt) <= new Date(dateRange.to));
    if (typeFilter !== 'all')     list = list.filter(i => getType(i) === typeFilter);
    return list;
  }, [issues, priorityFilter, dateRange, typeFilter]);

  const hydIssues = useMemo(() =>
    regionFilter === 'hyderabad' ? filtered.filter(isInHyderabad) : filtered,
    [filtered, regionFilter]
  );

  // ── derived stats ─────────────────────────────────────────────────────────
  const now      = new Date();
  const weekAgo  = new Date(now); weekAgo.setDate(now.getDate() - 7);
  const monthAgo = new Date(now); monthAgo.setMonth(now.getMonth() - 1);

  const total     = filtered.length;
  const resolved  = filtered.filter(i => i.status === 'Resolved').length;
  const resRate   = total ? Math.round((resolved / total) * 100) : 0;
  const thisWeek  = filtered.filter(i => new Date(i.createdAt) >= weekAgo).length;
  const weekRes   = filtered.filter(i => i.status === 'Resolved' && new Date(i.createdAt) >= weekAgo).length;
  const thisMonth = filtered.filter(i => new Date(i.createdAt) >= monthAgo).length;
  const monthRes  = filtered.filter(i => i.status === 'Resolved' && new Date(i.createdAt) >= monthAgo).length;

  // ── chart data ────────────────────────────────────────────────────────────
  const CHART_COLORS = ['#60a5fa', '#fbbf24', '#34d399', '#f87171', '#a78bfa', '#f472b6'];

  const typeCounts = countBy(filtered, getType);
  const typeLabels = Object.keys(typeCounts).map(l => l.charAt(0).toUpperCase() + l.slice(1));
  const typeValues = Object.values(typeCounts);

  const bandCounts = countBy(filtered, i => i.priorityBand || 'low');
  const bandLabels = Object.keys(bandCounts).map(l => l.charAt(0).toUpperCase() + l.slice(1));
  const bandValues = Object.values(bandCounts);
  const bandColors = Object.keys(bandCounts).map(b =>
    b === 'high' ? '#ef4444' : b === 'medium' ? '#f97316' : '#22c55e'
  );

  // ── 30-day trend derived from filtered issues (no extra API call) ──────────
  const trend30Start = new Date(now);
  trend30Start.setDate(now.getDate() - 29);
  trend30Start.setHours(0, 0, 0, 0);

  const trend30Labels = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(trend30Start);
    d.setDate(trend30Start.getDate() + i);
    return d.toISOString().slice(0, 10);
  });

  const reportedMap30 = countBy(
    filtered.filter(i => new Date(i.createdAt) >= trend30Start),
    i => new Date(i.createdAt).toISOString().slice(0, 10)
  );
  const resolvedMap30 = countBy(
    filtered.filter(i => i.status === 'Resolved' && new Date(i.updatedAt || i.createdAt) >= trend30Start),
    i => new Date(i.updatedAt || i.createdAt).toISOString().slice(0, 10)
  );

  const trend30Reported = trend30Labels.map(d => reportedMap30[d] || 0);
  const trend30Resolved = trend30Labels.map(d => resolvedMap30[d] || 0);
  const trend30HasData  = trend30Reported.some(v => v > 0) || trend30Resolved.some(v => v > 0);
  const trend30TotalRep = trend30Reported.reduce((s, v) => s + v, 0);
  const trend30TotalRes = trend30Resolved.reduce((s, v) => s + v, 0);
  const trend30Rate     = trend30TotalRep ? Math.round((trend30TotalRes / trend30TotalRep) * 100) : 0;
  const trend30PeakIdx  = trend30Reported.indexOf(Math.max(...trend30Reported));
  const trend30PeakDate = trend30Labels[trend30PeakIdx] || '';
  const trend30PeakVal  = trend30Reported[trend30PeakIdx] || 0;

  const sorted = [...filtered].sort((a, b) =>
    sortBy === 'mlScore'
      ? (b.mlPriorityScore || 0) - (a.mlPriorityScore || 0)
      : new Date(b.createdAt) - new Date(a.createdAt)
  );

  if (loading) return (
    <div className="flex items-center justify-center py-20 text-gray-500">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mr-3"></div>
      Loading analytics...
    </div>
  );

  return (
    <div className="space-y-8">

      {/* Page Header */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-xl p-6 text-white shadow-md">
        <h1 className="text-2xl font-bold">Data Analytics</h1>
        <p className="text-blue-100 mt-1 text-sm">
          Real-time civic issue insights — ML scores re-evaluated on every load
        </p>
      </div>

      {/* Filter Panel */}
      <div className="bg-white rounded-xl shadow p-5 border border-gray-100">
        <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-4">Filters</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: 'Priority Band', value: priorityFilter, onChange: e => setPriorityFilter(e.target.value),
              opts: [['all','All Bands'],['high','High'],['medium','Medium'],['low','Low']] },
            { label: 'Issue Type', value: typeFilter, onChange: e => setTypeFilter(e.target.value),
              opts: [['all','All Types'],['infrastructure','Infrastructure'],['utilities','Utilities'],
                     ['safety','Safety'],['environment','Environment'],['other','Other']] },
            { label: 'Region', value: regionFilter, onChange: e => setRegionFilter(e.target.value),
              opts: [['all','All Regions'],['hyderabad','Hyderabad Only']] },
            { label: 'Sort Table By', value: sortBy, onChange: e => setSortBy(e.target.value),
              opts: [['mlScore','ML Score'],['date','Date']] },
          ].map(({ label, value, onChange, opts }) => (
            <div key={label}>
              <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
              <select value={value} onChange={onChange}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white">
                {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          ))}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Date From</label>
            <input type="date" value={dateRange.from}
              onChange={e => setDateRange(d => ({ ...d, from: e.target.value }))}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Date To</label>
            <input type="date" value={dateRange.to}
              onChange={e => setDateRange(d => ({ ...d, to: e.target.value }))}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
          </div>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard label="Total Issues"     value={total}    sub="in filter"         colorClass="text-blue-600"    borderClass="border-blue-500" />
        <StatCard label="Resolved"         value={resolved} sub={`${resRate}% rate`} colorClass="text-green-600"   borderClass="border-green-500" />
        <StatCard label="This Week"        value={thisWeek} sub="reported"           colorClass="text-yellow-600"  borderClass="border-yellow-400" />
        <StatCard label="Week Resolved"    value={weekRes}  sub="last 7 days"        colorClass="text-emerald-600" borderClass="border-emerald-400" />
        <StatCard label="This Month"       value={thisMonth}sub="reported"           colorClass="text-indigo-600"  borderClass="border-indigo-500" />
        <StatCard label="Month Resolved"   value={monthRes} sub="last 30 days"       colorClass="text-teal-600"    borderClass="border-teal-500" />
      </div>

      {/* Charts Row 1: Pie + Band Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow p-5 border border-gray-100">
          <h2 className="text-sm font-semibold text-gray-700 mb-1">Issues by Type</h2>
          <p className="text-xs text-gray-400 mb-4">Distribution across all issue categories</p>
          {typeLabels.length === 0
            ? <p className="text-center text-gray-400 py-12">No data for current filters.</p>
            : <Pie
                data={{ labels: typeLabels, datasets: [{ data: typeValues, backgroundColor: CHART_COLORS, borderWidth: 1 }] }}
                options={{ responsive: true, plugins: { legend: { position: 'bottom', labels: { padding: 16, font: { size: 12 } } } } }}
              />
          }
        </div>

        <div className="bg-white rounded-xl shadow p-5 border border-gray-100">
          <h2 className="text-sm font-semibold text-gray-700 mb-1">ML Priority Band Distribution</h2>
          <p className="text-xs text-gray-400 mb-4">High / Medium / Low — dynamically scored</p>
          {bandLabels.length === 0
            ? <p className="text-center text-gray-400 py-12">No data for current filters.</p>
            : <Bar
                data={{
                  labels: bandLabels,
                  datasets: [{ label: 'Issues', data: bandValues, backgroundColor: bandColors, borderRadius: 6 }],
                }}
                options={{
                  responsive: true,
                  plugins: { legend: { display: false } },
                  scales: {
                    x: { grid: { display: false } },
                    y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#f3f4f6' } },
                  },
                }}
              />
          }
        </div>
      </div>

      {/* 30-Day Trend: Reported vs Resolved */}
      <div className="bg-white rounded-xl shadow p-5 border border-gray-100">
        <h2 className="text-sm font-semibold text-gray-700 mb-1">30-Day Trend — Reported vs Resolved</h2>
        <p className="text-xs text-gray-400 mb-4">Daily issue counts for the last 30 days (from current filter)</p>
        {!trend30HasData
          ? <p className="text-center text-gray-400 py-12">No issue activity in the last 30 days for current filters.</p>
          : <>
              <Line
                data={{
                  labels: trend30Labels.map(d => d.slice(5)), // MM-DD
                  datasets: [
                    {
                      label: 'Reported',
                      data: trend30Reported,
                      borderColor: '#6366f1',
                      backgroundColor: 'rgba(99,102,241,0.08)',
                      fill: true,
                      tension: 0.4,
                      pointRadius: 3,
                      pointHoverRadius: 5,
                    },
                    {
                      label: 'Resolved',
                      data: trend30Resolved,
                      borderColor: '#22c55e',
                      backgroundColor: 'rgba(34,197,94,0.08)',
                      fill: true,
                      tension: 0.4,
                      pointRadius: 3,
                      pointHoverRadius: 5,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  interaction: { mode: 'index', intersect: false },
                  plugins: {
                    legend: { display: true, position: 'top', labels: { usePointStyle: true, padding: 16 } },
                    tooltip: {
                      callbacks: {
                        footer: items => {
                          const r = items.find(i => i.dataset.label === 'Reported')?.raw || 0;
                          const s = items.find(i => i.dataset.label === 'Resolved')?.raw || 0;
                          return r > 0 ? `Resolution rate: ${Math.round((s / r) * 100)}%` : '';
                        },
                      },
                    },
                  },
                  scales: {
                    x: { grid: { display: false }, ticks: { maxTicksLimit: 15, font: { size: 11 } } },
                    y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#f3f4f6' } },
                  },
                }}
              />
              <div className="grid grid-cols-3 gap-4 mt-5 pt-4 border-t border-gray-100">
                <div className="text-center">
                  <p className="text-2xl font-bold text-indigo-600">{trend30TotalRep}</p>
                  <p className="text-xs text-gray-400 mt-0.5">Issues reported (30d)</p>
                </div>
                <div className="text-center border-x border-gray-100">
                  <p className="text-2xl font-bold text-green-600">{trend30TotalRes}</p>
                  <p className="text-xs text-gray-400 mt-0.5">Issues resolved (30d)</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-gray-700">{trend30Rate}%</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Resolution rate · peak {trend30PeakDate.slice(5)} ({trend30PeakVal})
                  </p>
                </div>
              </div>
            </>
        }
      </div>

      {/* Map */}
      <div className="bg-white rounded-xl shadow p-5 border border-gray-100">
        <h2 className="text-sm font-semibold text-gray-700 mb-1">Issue Map — Hyderabad</h2>
        <p className="text-xs text-gray-400 mb-4">Geographic distribution of reported issues</p>
        {hydIssues.filter(i => Array.isArray(i.location?.coordinates)).length === 0 ? (
          <div className="text-center text-gray-400 py-12">No issues with location data for current filter.</div>
        ) : (
          <>
            <MapContainer center={[17.385044, 78.486671]} zoom={12}
              style={{ height: 420, width: '100%', borderRadius: 10 }}>
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              />
              <MapAutoFit issues={hydIssues} />
              {hydIssues.filter(i => Array.isArray(i.location?.coordinates)).map((issue, idx) => {
                const [lng, lat] = issue.location.coordinates;
                const type = getType(issue);
                const band = issue.priorityBand || 'low';
                return (
                  <Marker key={issue._id || idx} position={[lat, lng]} icon={createDivIcon(type, band)}>
                    <Popup>
                      <div className="text-sm space-y-1 min-w-[160px]">
                        <div className="font-semibold text-gray-900">{issue.title || 'Issue'}</div>
                        <div className="flex items-center gap-1">
                          <span className="text-gray-400">Type:</span>
                          <span>{TYPE_ICONS[type]?.emoji} {issue.type || issue.category}</span>
                        </div>
                        <div><span className="text-gray-400">Status: </span>
                          <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                            issue.status === 'Resolved'    ? 'bg-green-100 text-green-700' :
                            issue.status === 'In Progress' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-blue-100 text-blue-700'
                          }`}>{issue.status || 'Open'}</span>
                        </div>
                        <div><span className="text-gray-400">ML Score: </span>
                          <span className="font-bold text-indigo-700">{issue.mlPriorityScore ?? '—'}</span>
                          <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-xs font-semibold ${
                            band === 'high'   ? 'bg-red-100 text-red-700' :
                            band === 'medium' ? 'bg-orange-100 text-orange-700' :
                            'bg-green-100 text-green-700'
                          }`}>{band.charAt(0).toUpperCase() + band.slice(1)}</span>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
            {/* Legend */}
            <div className="flex flex-wrap gap-4 mt-3">
              {Object.entries(TYPE_ICONS).map(([type, { emoji, bg }]) => (
                <div key={type} className="flex items-center gap-1.5 text-xs text-gray-600">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-sm"
                    style={{ background: bg }}>{emoji}</span>
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </div>
              ))}
              <div className="ml-4 flex items-center gap-3 text-xs text-gray-500 border-l pl-4">
                <span className="font-medium">Band ring:</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full border-2 border-red-500 inline-block"/> High</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full border-2 border-orange-400 inline-block"/> Medium</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full border-2 border-green-500 inline-block"/> Low</span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Heatmap */}
      <AnalyticsHeatmap issues={hydIssues} />

      {/* Prioritized Issues Table */}
      <div className="bg-white rounded-xl shadow border border-gray-100">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-700">Prioritized Issues</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            {sorted.length} issues — sorted by {sortBy === 'mlScore' ? 'ML score (highest first)' : 'date (newest first)'}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
              <tr>
                <th className="px-6 py-3 text-left">Title</th>
                <th className="px-6 py-3 text-left">Category</th>
                <th className="px-6 py-3 text-left">ML Score</th>
                <th className="px-6 py-3 text-left">Priority Band</th>
                <th className="px-6 py-3 text-left">Status</th>
                <th className="px-6 py-3 text-left">Reported</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-400">
                    No issues match the current filters.
                  </td>
                </tr>
              ) : sorted.map(issue => (
                <tr key={issue._id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-3 font-medium text-gray-900 max-w-xs truncate">{issue.title}</td>
                  <td className="px-6 py-3 text-gray-500">{issue.category || '—'}</td>
                  <td className="px-6 py-3">
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700">
                      {issue.mlPriorityScore ?? '—'}
                    </span>
                  </td>
                  <td className="px-6 py-3"><PriorityBadge band={issue.priorityBand} /></td>
                  <td className="px-6 py-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                      issue.status === 'Resolved'    ? 'bg-green-100 text-green-700'  :
                      issue.status === 'In Progress' ? 'bg-yellow-100 text-yellow-700' :
                      'bg-blue-100 text-blue-700'
                    }`}>{issue.status || 'Open'}</span>
                  </td>
                  <td className="px-6 py-3 text-gray-400 text-xs">
                    {new Date(issue.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};

export default AdminAnalytics;
