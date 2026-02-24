import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';

const CATEGORY_EMOJI = {
  infrastructure: '🏗️',
  utilities:      '⚡',
  safety:         '🚨',
  environment:    '🌿',
  transportation: '🚦',
  roads:          '🛣️',
  water:          '💧',
  drainage:       '🚰',
  sanitation:     '🚮',
  health:         '🏥',
};

const AdminDashboard = () => {
  const navigate = useNavigate();

  const [eventStats,        setEventStats]        = useState({ pending: 0, approved: 0, rejected: 0, total: 0 });
  const [approvalStats,     setApprovalStats]      = useState({ pending: 0, approved: 0, rejected: 0, total: 0 });
  const [workflowStats,     setWorkflowStats]      = useState({ open: 0, inProgress: 0, resolved: 0 });
  const [priorityBandStats, setPriorityBandStats]  = useState({ high: 0, medium: 0, low: 0 });
  const [resolvedPct,       setResolvedPct]        = useState(0);
  const [spikeAlerts,       setSpikeAlerts]        = useState([]);
  const [spikeLoading,      setSpikeLoading]       = useState(true);
  const [spikeGeneratedAt,  setSpikeGeneratedAt]   = useState(null);

  const fetchSpikes = async () => {
    setSpikeLoading(true);
    try {
      const res = await api.get('/admin/spike-alerts');
      if (res.data.success) {
        setSpikeAlerts(res.data.data.alerts || []);
        setSpikeGeneratedAt(res.data.data.generatedAt || null);
      }
    } catch {
      // non-fatal — spike panel will just stay empty
    } finally {
      setSpikeLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      // ── Events ──────────────────────────────────────────────────────────
      const resEvents = await api.get('/admin/events?approvalStatus=all');
      if (resEvents.data.success) {
        const ev = resEvents.data.data.events;
        setEventStats({
          pending:  ev.filter(e => e.approvalStatus === 'pending').length,
          approved: ev.filter(e => e.approvalStatus === 'approved').length,
          rejected: ev.filter(e => e.approvalStatus === 'rejected').length,
          total:    ev.length,
        });
      }

      // ── Issues ──────────────────────────────────────────────────────────
      const resIssues = await api.get('/admin/issues?approvalStatus=all');
      if (resIssues.data.success) {
        const issues = resIssues.data.data.issues;
        const total  = issues.length;

        setApprovalStats({
          pending:  issues.filter(i => i.approvalStatus === 'pending').length,
          approved: issues.filter(i => i.approvalStatus === 'approved').length,
          rejected: issues.filter(i => i.approvalStatus === 'rejected').length,
          total,
        });

        const resolved   = issues.filter(i => i.status === 'Resolved').length;
        const inProgress = issues.filter(i => i.status === 'In Progress').length;
        const open       = issues.filter(i => i.status === 'Open').length;
        setWorkflowStats({ open, inProgress, resolved });
        setResolvedPct(total ? Math.round((resolved / total) * 100) : 0);

        const active = issues.filter(i => i.status !== 'Resolved');
        setPriorityBandStats({
          high:   active.filter(i => i.priorityBand === 'high').length,
          medium: active.filter(i => i.priorityBand === 'medium').length,
          low:    active.filter(i => i.priorityBand === 'low').length,
        });
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchStats();
    fetchSpikes();
  }, []);

  // ── small reusable stat card ───────────────────────────────────────────
  const StatCard = ({ label, value, iconBg, iconColor, iconChar, sub }) => (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex items-center gap-3">
      <div className={`p-2.5 ${iconBg} rounded-lg shrink-0`}>
        <span className={`text-base font-bold ${iconColor}`}>{iconChar}</span>
      </div>
      <div>
        <p className="text-xs text-gray-500 font-medium">{label}</p>
        <p className="text-xl font-bold text-gray-900">{value}</p>
        {sub && <p className="text-xs text-gray-400">{sub}</p>}
      </div>
    </div>
  );

  const activeIssues = workflowStats.open + workflowStats.inProgress;

  const timeAgo = (ts) => {
    if (!ts) return '';
    const diff = Math.round((Date.now() - new Date(ts)) / 1000);
    if (diff < 60)  return `${diff}s ago`;
    if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
    return `${Math.round(diff / 3600)}h ago`;
  };

  return (
    <div className="space-y-8">

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="bg-gradient-to-r from-red-600 to-rose-700 rounded-xl p-6 text-white shadow-md">
        <h1 className="text-2xl font-bold">Admin Dashboard</h1>
        <p className="text-red-100 mt-1 text-sm">Administrative tools and system overview</p>
      </div>

      {/* ── Quick Actions ───────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Approve Events',  onClick: () => navigate('/admin/events'),    bg: 'bg-blue-600   hover:bg-blue-700'    },
          { label: 'Approve Issues',  onClick: () => navigate('/admin/issues'),    bg: 'bg-orange-600 hover:bg-orange-700'  },
          { label: 'Data Analytics',  onClick: () => navigate('/admin/analytics'), bg: 'bg-emerald-600 hover:bg-emerald-700' },
          { label: 'Refresh Stats',   onClick: () => { fetchStats(); fetchSpikes(); }, bg: 'bg-gray-500 hover:bg-gray-600'  },
        ].map(({ label, onClick, bg }) => (
          <button key={label} onClick={onClick}
            className={`${bg} text-white font-semibold py-3 px-4 rounded-xl shadow text-sm transition`}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Spike Alerts ────────────────────────────────────────────────── */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <span className="text-base">⚡</span>
          <h2 className="text-base font-bold text-gray-800">Spike Alerts</h2>
          {!spikeLoading && spikeAlerts.length > 0 && (
            <span className="text-xs bg-red-100 text-red-700 font-semibold px-2 py-0.5 rounded-full border border-red-200 animate-pulse">
              {spikeAlerts.length} detected
            </span>
          )}
          {!spikeLoading && spikeAlerts.length === 0 && (
            <span className="text-xs bg-green-100 text-green-700 font-semibold px-2 py-0.5 rounded-full border border-green-200">
              All clear
            </span>
          )}
          {spikeGeneratedAt && (
            <span className="ml-auto text-xs text-gray-400">
              updated {timeAgo(spikeGeneratedAt)}
            </span>
          )}
        </div>

        {spikeLoading ? (
          <div className="bg-white rounded-xl border border-gray-100 p-6 flex items-center gap-3 text-gray-400 text-sm">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-400" />
            Checking for spikes…
          </div>
        ) : spikeAlerts.length === 0 ? (
          <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-xl p-5 flex items-center gap-3">
            <span className="text-2xl">✅</span>
            <div>
              <p className="text-sm font-semibold text-green-800">No abnormal activity detected</p>
              <p className="text-xs text-green-600 mt-0.5">
                All issue categories are reporting within normal baseline ranges.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {spikeAlerts.map(alert => {
              const emoji = CATEGORY_EMOJI[alert.category] || '📍';
              const isCritical = alert.level === 'critical';
              return (
                <div
                  key={alert.category}
                  className={`rounded-xl border p-4 flex items-start justify-between shadow-sm
                    ${isCritical
                      ? 'bg-red-50 border-red-200 border-l-4 border-l-red-600'
                      : 'bg-amber-50 border-amber-200 border-l-4 border-l-amber-500'
                    }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className={`text-xs font-bold uppercase tracking-wide
                        ${isCritical ? 'text-red-600' : 'text-amber-600'}`}>
                        {isCritical ? '🔴 Critical Spike' : '🟡 Spike Detected'}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-gray-900 capitalize">
                      {emoji} {alert.category}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      <span className="font-semibold text-gray-700">{alert.count24h}</span> reports in the last 24h
                      &nbsp;·&nbsp;
                      avg <span className="font-semibold text-gray-700">{alert.dailyAvg}</span>/day
                    </p>
                  </div>
                  <div className="text-right ml-4 shrink-0">
                    <p className={`text-3xl font-black leading-none
                      ${isCritical ? 'text-red-600' : 'text-amber-600'}`}>
                      {alert.ratio}×
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">above avg</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Event Stats ─────────────────────────────────────────────────── */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <h2 className="text-base font-bold text-gray-800">Event Stats</h2>
          <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{eventStats.total} total</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="Pending"  value={eventStats.pending}  iconBg="bg-yellow-100" iconColor="text-yellow-600" iconChar="⏳" />
          <StatCard label="Approved" value={eventStats.approved} iconBg="bg-green-100"  iconColor="text-green-600"  iconChar="✓" />
          <StatCard label="Rejected" value={eventStats.rejected} iconBg="bg-red-100"    iconColor="text-red-600"    iconChar="✕" />
          <StatCard label="Total"    value={eventStats.total}    iconBg="bg-blue-100"   iconColor="text-blue-600"   iconChar="#" />
        </div>
      </section>

      {/* ── Issue Approval Stats ─────────────────────────────────────────── */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <h2 className="text-base font-bold text-gray-800">Issue Approval</h2>
          <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{approvalStats.total} total</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="Pending Approval" value={approvalStats.pending}  iconBg="bg-yellow-100" iconColor="text-yellow-600" iconChar="⏳" sub="awaiting review" />
          <StatCard label="Approved"         value={approvalStats.approved} iconBg="bg-green-100"  iconColor="text-green-600"  iconChar="✓"  sub="live on platform" />
          <StatCard label="Rejected"         value={approvalStats.rejected} iconBg="bg-red-100"    iconColor="text-red-600"    iconChar="✕"  sub="not published" />
          <StatCard label="Total Submitted"  value={approvalStats.total}    iconBg="bg-blue-100"   iconColor="text-blue-600"   iconChar="#"  sub="all time" />
        </div>
      </section>

      {/* ── Issue Workflow Status ────────────────────────────────────────── */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <h2 className="text-base font-bold text-gray-800">Issue Workflow</h2>
          <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{activeIssues} active</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 border-l-4 border-l-blue-500">
            <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide mb-1">Open</p>
            <p className="text-3xl font-bold text-gray-900">{workflowStats.open}</p>
            <p className="text-xs text-gray-400 mt-1">awaiting action</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 border-l-4 border-l-yellow-400">
            <p className="text-xs font-semibold text-yellow-600 uppercase tracking-wide mb-1">In Progress</p>
            <p className="text-3xl font-bold text-gray-900">{workflowStats.inProgress}</p>
            <p className="text-xs text-gray-400 mt-1">being worked on</p>
          </div>
          <div className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-xl shadow-sm border border-emerald-200 p-5 border-l-4 border-l-emerald-500">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide mb-1">Resolved</p>
                <p className="text-3xl font-bold text-emerald-800">{workflowStats.resolved}</p>
                <p className="text-xs text-emerald-600 mt-1">successfully closed</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-emerald-600">{resolvedPct}%</p>
                <p className="text-xs text-emerald-500">resolution rate</p>
              </div>
            </div>
            <div className="mt-3 w-full bg-emerald-100 rounded-full h-1.5">
              <div
                className="h-1.5 bg-emerald-500 rounded-full transition-all duration-700"
                style={{ width: `${resolvedPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── ML Priority Breakdown (active issues only) ───────────────────── */}
      <section>
        <div className="flex items-baseline gap-3 mb-1">
          <h2 className="text-base font-bold text-gray-800">ML Priority Breakdown</h2>
          <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
            {priorityBandStats.high + priorityBandStats.medium + priorityBandStats.low} active issues
          </span>
        </div>
        <p className="text-xs text-gray-400 mb-3">
          Excluding resolved — 60% severity × confidence · 30% urgency · 10% community votes
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 border-l-4 border-l-red-500">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-red-600 uppercase tracking-wide mb-1">High Priority</p>
                <p className="text-3xl font-bold text-red-700">{priorityBandStats.high}</p>
                <p className="text-xs text-gray-400 mt-1">Score ≥ 65 — needs immediate attention</p>
              </div>
              <span className="text-xl text-red-400 font-black mt-1">!</span>
            </div>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 border-l-4 border-l-orange-400">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-orange-600 uppercase tracking-wide mb-1">Medium Priority</p>
                <p className="text-3xl font-bold text-orange-600">{priorityBandStats.medium}</p>
                <p className="text-xs text-gray-400 mt-1">Score 35–64 — monitor closely</p>
              </div>
              <span className="text-xl text-orange-300 font-black mt-1">~</span>
            </div>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 border-l-4 border-l-green-500">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-green-600 uppercase tracking-wide mb-1">Low Priority</p>
                <p className="text-3xl font-bold text-green-700">{priorityBandStats.low}</p>
                <p className="text-xs text-gray-400 mt-1">Score &lt; 35 — routine handling</p>
              </div>
              <span className="text-xl text-green-300 font-black mt-1">↓</span>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
};

export default AdminDashboard;
