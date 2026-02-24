import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  AlertTriangle, BarChart3, Bell, BookOpen, ClipboardList,
  Home, MapPin, MessageCircle, TrendingUp, Vote,
} from 'lucide-react';
import api from '../services/api';

const PRIORITY_STYLES = {
  critical: { cls: 'bg-red-100 text-red-700 border border-red-200', dot: 'bg-red-500' },
  high:     { cls: 'bg-orange-100 text-orange-700 border border-orange-200', dot: 'bg-orange-500' },
  medium:   { cls: 'bg-yellow-100 text-yellow-700 border border-yellow-200', dot: 'bg-yellow-500' },
  low:      { cls: 'bg-green-100 text-green-700 border border-green-200', dot: 'bg-green-500' },
};

const STATUS_STYLES = {
  Resolved:      { cls: 'bg-green-100 text-green-700', dot: 'bg-green-500' },
  'In Progress': { cls: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500' },
  Open:          { cls: 'bg-red-100 text-red-700', dot: 'bg-red-500' },
  Reported:      { cls: 'bg-blue-100 text-blue-700', dot: 'bg-blue-500' },
};

const PriorityBadge = ({ level, score }) => {
  const s = PRIORITY_STYLES[level] || PRIORITY_STYLES.medium;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${s.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {level || 'medium'}{typeof score === 'number' ? ` · ${score}` : ''}
    </span>
  );
};

const StatusDot = ({ status }) => {
  const s = STATUS_STYLES[status] || STATUS_STYLES.Reported;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${s.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {status}
    </span>
  );
};

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [myIssues, setMyIssues] = useState([]);
  const [nearbyIssues, setNearbyIssues] = useState([]);
  const [activePolls, setActivePolls] = useState([]);
  const [topics, setTopics] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const [myIssuesRes, pollsRes, topicsRes, analyticsRes] = await Promise.all([
          api.get('/issues?myIssues=true&limit=5'),
          api.get('/topics/polls/active'),
          api.get('/topics'),
          api.get('/analytics/summary').catch(() => ({ data: { success: true, data: {} } }))
        ]);
        if (!mounted) return;
        setMyIssues(myIssuesRes.data?.data?.issues || []);
        setActivePolls(pollsRes.data?.data?.polls || []);
        setTopics(topicsRes.data?.data?.topics || []);
        setAnalytics(analyticsRes.data?.data || null);
      } catch (e) {
        // best-effort
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await api.get(`/issues/nearby?lat=${latitude}&lng=${longitude}&radius=5000&limit=8`);
          setNearbyIssues(res.data?.data?.issues || []);
        } catch {
          try {
            const r = await api.get('/issues/prioritized?limit=8');
            setNearbyIssues(r.data?.data?.issues || []);
          } catch {}
        }
      }, async () => {
        try {
          const r = await api.get('/issues/prioritized?limit=8');
          setNearbyIssues(r.data?.data?.issues || []);
        } catch {}
      }, { enableHighAccuracy: false, maximumAge: 60000, timeout: 8000 });
    } else {
      (async () => {
        try {
          const r = await api.get('/issues/prioritized?limit=8');
          setNearbyIssues(r.data?.data?.issues || []);
        } catch {}
      })();
    }

    return () => { mounted = false; };
  }, []);

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const statCards = [
    { label: 'My Issues', value: myIssues.length, icon: <ClipboardList size={20}/>, gradient: 'from-blue-500 to-indigo-500', bg: 'bg-blue-50', color: 'text-blue-600' },
    { label: 'Nearby Issues', value: nearbyIssues.length, icon: <MapPin size={20}/>, gradient: 'from-rose-500 to-pink-500', bg: 'bg-rose-50', color: 'text-rose-600' },
    { label: 'Active Polls', value: activePolls.length, icon: <Vote size={20}/>, gradient: 'from-violet-500 to-purple-500', bg: 'bg-violet-50', color: 'text-violet-600' },
    { label: 'Topics', value: topics.length, icon: <MessageCircle size={20}/>, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-50', color: 'text-emerald-600' },
  ];

  const quickActions = [
    { label: 'Report Issue', icon: '📌', color: 'bg-blue-600 hover:bg-blue-700', action: () => navigate('/') },
    { label: 'Community', icon: '👥', color: 'bg-violet-600 hover:bg-violet-700', action: () => navigate('/community') },
    { label: 'Events', icon: '🗓️', color: 'bg-emerald-600 hover:bg-emerald-700', action: () => navigate('/events') },
    { label: 'Alerts', icon: '🔔', color: 'bg-orange-500 hover:bg-orange-600', action: () => navigate('/alerts') },
  ];

  const IssueRow = ({ issue }) => (
    <div className="flex items-start gap-3 p-3 bg-gray-50 hover:bg-indigo-50 rounded-xl transition group">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <p className="font-semibold text-gray-900 text-sm truncate">{issue.title}</p>
          <StatusDot status={issue.status} />
        </div>
        <p className="text-gray-500 text-xs line-clamp-1">{issue.description}</p>
      </div>
      <PriorityBadge level={issue.priorityLevel} score={issue.severityScore} />
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50 to-purple-50 py-6 px-4">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Welcome Banner */}
        <div className="bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 rounded-2xl p-6 text-white shadow-lg">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <p className="text-indigo-200 text-sm font-medium">{greeting}</p>
              <h1 className="text-2xl font-extrabold mt-0.5">{user?.username || 'Citizen'}</h1>
              <span className="inline-block mt-2 bg-white/20 text-white/90 text-xs font-semibold px-3 py-1 rounded-full capitalize">
                {user?.role || 'user'}
              </span>
            </div>
            <div className="text-5xl">🏙️</div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {statCards.map(s => (
            <div key={s.label} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${s.bg} ${s.color}`}>{s.icon}</div>
              <div>
                <p className="text-xs text-gray-500 font-medium">{s.label}</p>
                <p className="text-2xl font-extrabold text-gray-900">{s.value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* My Issues */}
          <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <ClipboardList size={18} className="text-indigo-500" /> My Reported Issues
              </h2>
            </div>
            {loading ? (
              <div className="space-y-2">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : myIssues.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <div className="text-3xl mb-2">📋</div>
                <p className="text-sm">You haven't reported any issues yet.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {myIssues.map(i => <IssueRow key={i._id} issue={i} />)}
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <h2 className="text-base font-bold text-gray-900 mb-4 flex items-center gap-2">
              <TrendingUp size={18} className="text-indigo-500" /> Quick Actions
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {quickActions.map(qa => (
                <button
                  key={qa.label}
                  onClick={qa.action}
                  className={`flex flex-col items-center justify-center gap-2 p-4 ${qa.color} text-white rounded-xl font-semibold text-sm transition shadow-sm`}
                >
                  <span className="text-xl">{qa.icon}</span>
                  {qa.label}
                </button>
              ))}
              <button
                className="col-span-2 flex items-center justify-center gap-2 p-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-sm transition shadow-sm"
                onClick={() => navigate('/zone-subscriptions')}
              >
                📍 Zone Alerts
              </button>
              {user?.role === 'admin' && (
                <button
                  className="col-span-2 flex items-center justify-center gap-2 p-3 bg-gray-800 hover:bg-gray-900 text-white rounded-xl font-semibold text-sm transition"
                  onClick={() => navigate('/admin/polls-analysis')}
                >
                  <BarChart3 size={16} /> Polls Analysis
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Nearby Issues */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <MapPin size={18} className="text-rose-500" /> Nearby Civic Issues
              </h2>
            </div>
            {loading ? (
              <div className="space-y-2">
                {[...Array(3)].map((_, i) => <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />)}
              </div>
            ) : nearbyIssues.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <div className="text-3xl mb-2">📍</div>
                <p className="text-sm">No priority issues found.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {nearbyIssues.map(i => (
                  <div key={i._id} className="flex items-start gap-3 p-3 bg-gray-50 hover:bg-rose-50 rounded-xl transition">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 text-sm truncate">{i.title}</p>
                      <p className="text-gray-500 text-xs line-clamp-1">{i.description}</p>
                      <p className="text-gray-400 text-xs mt-0.5">Category: {i.category}</p>
                    </div>
                    <PriorityBadge level={i.priorityLevel} score={i.severityScore} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Active Polls */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Vote size={18} className="text-violet-500" /> Active Polls
              </h2>
              <button className="text-xs text-indigo-600 hover:underline" onClick={() => navigate('/community')}>See more</button>
            </div>
            {activePolls.length === 0 ? (
              <div className="text-center py-6 text-gray-400">
                <div className="text-3xl mb-2">🗳️</div>
                <p className="text-sm">No active polls.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {activePolls.slice(0, 4).map(p => (
                  <div key={p._id} className="p-3 bg-violet-50 rounded-xl border border-violet-100">
                    <p className="font-semibold text-gray-900 text-sm">{p.title}</p>
                    <p className="text-gray-500 text-xs mt-0.5 line-clamp-1">{p.poll?.question}</p>
                    <button
                      className="mt-2 text-xs font-semibold text-violet-600 hover:text-violet-700"
                      onClick={() => navigate(`/poll/${p._id}`)}
                    >
                      Open Poll →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Notifications */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <h2 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
              <Bell size={18} className="text-amber-500" /> Notifications
            </h2>
            <div className="text-center py-6 text-gray-400">
              <div className="text-3xl mb-2">✅</div>
              <p className="text-sm">You're all caught up!</p>
            </div>
          </div>

          {/* Community Forum */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <BookOpen size={18} className="text-emerald-500" /> Community Forum
              </h2>
              <button className="text-xs text-indigo-600 hover:underline" onClick={() => navigate('/community')}>Go to forum</button>
            </div>
            {topics.length === 0 ? (
              <div className="text-center py-6 text-gray-400">
                <p className="text-sm">No topics yet.</p>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-3">
                {topics.slice(0, 6).map(t => (
                  <div key={t._id} className="p-3 bg-gray-50 rounded-xl border border-gray-100 hover:bg-emerald-50 hover:border-emerald-100 transition">
                    <p className="font-semibold text-gray-900 text-sm">{t.title}</p>
                    <p className="text-gray-500 text-xs mt-0.5 line-clamp-2">{t.description}</p>
                    <div className="mt-2 flex gap-2">
                      {t.poll?.question && (
                        <button
                          className="px-2.5 py-1 text-xs bg-violet-100 text-violet-700 rounded-lg font-medium hover:bg-violet-200 transition"
                          onClick={() => navigate(`/polls/${t._id}`)}
                        >Poll</button>
                      )}
                      <button
                        className="px-2.5 py-1 text-xs bg-emerald-100 text-emerald-700 rounded-lg font-medium hover:bg-emerald-200 transition"
                        onClick={() => navigate(`/discussion/${t._id}`)}
                      >Discuss</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Analytics */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <BarChart3 size={18} className="text-blue-500" /> Analytics
            </h2>
            {user?.role === 'admin' && (
              <button
                className="text-xs text-indigo-600 hover:underline"
                onClick={() => navigate('/admin/polls-analysis')}
              >Open Polls Analysis</button>
            )}
          </div>
          {analytics ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total Topics', value: analytics.totalTopics ?? '-', icon: <BookOpen size={16}/>, color: 'text-blue-500', bg: 'bg-blue-50' },
                { label: 'Total Polls', value: analytics.totalPolls ?? '-', icon: <Vote size={16}/>, color: 'text-violet-500', bg: 'bg-violet-50' },
                { label: 'Total Votes', value: analytics.totalVotes ?? '-', icon: <TrendingUp size={16}/>, color: 'text-emerald-500', bg: 'bg-emerald-50' },
                { label: 'Active Comments', value: analytics.mostActiveTopic?.comments ?? '-', icon: <MessageCircle size={16}/>, color: 'text-amber-500', bg: 'bg-amber-50' },
              ].map(s => (
                <div key={s.label} className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                  <div className={`p-2 rounded-lg ${s.bg} ${s.color}`}>{s.icon}</div>
                  <div>
                    <p className="text-xs text-gray-500">{s.label}</p>
                    <p className="text-xl font-extrabold text-gray-900">{s.value}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-gray-400 text-sm text-center py-4">No analytics available.</div>
          )}
        </div>

      </div>
    </div>
  );
};

export default Dashboard;
