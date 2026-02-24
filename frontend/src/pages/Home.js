import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  MapPin,
  Clock,
  Users,
  TrendingUp,
  Calendar,
  MessageSquare,
  BarChart3,
  Plus,
  RefreshCw,
  ChevronRight,
} from 'lucide-react';
import ReportIssueModal from '../components/Issues/ReportIssueModal';
import SubmitEventModal from '../components/Events/SubmitEventModal';
import IssueCard from '../components/Issues/IssueCard';
import api from '../services/api';
import toast from 'react-hot-toast';

const SEVERITY_STYLES = {
  High:   { bar: 'border-red-500',    badge: 'bg-red-100 text-red-700',    icon: '🚨' },
  Medium: { bar: 'border-orange-400', badge: 'bg-orange-100 text-orange-700', icon: '⚠️' },
  Low:    { bar: 'border-green-400',  badge: 'bg-green-100 text-green-700', icon: 'ℹ️' },
};

const Home = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [recentIssues, setRecentIssues] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchRecentIssues = async () => {
    try {
      const response = await api.get('/issues/recent?limit=5');
      if (response.data.success) {
        setRecentIssues(response.data.data.issues);
      }
    } catch (error) {
      console.error('Error fetching recent issues:', error);
      setRecentIssues([
        {
          _id: 1,
          title: 'Pothole on Main Street',
          description: 'Large pothole causing traffic issues',
          status: 'In Progress',
          priority: 'High',
          location: { address: 'Main Street & 5th Ave' },
          reportedBy: { username: 'john_doe' },
          createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
          upvotes: [], downvotes: [], comments: [],
        },
        {
          _id: 2,
          title: 'Broken Street Light',
          description: 'Street light not working for 3 days',
          status: 'Open',
          priority: 'Medium',
          location: { address: 'Oak Street' },
          reportedBy: { username: 'jane_smith' },
          createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          upvotes: [], downvotes: [], comments: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRecentIssues(); }, []);

  const handleIssueReported = () => {
    fetchRecentIssues();
    toast.success('Issue reported! It will appear once approved.');
  };

  const handleStatusUpdate = async (issueId, newStatus) => {
    try {
      const response = await api.patch(`/issues/${issueId}/status`, {
        status: newStatus,
        resolutionNotes: newStatus === 'Resolved' ? 'Issue has been resolved.' : ''
      });
      if (response.data.success) {
        setRecentIssues(prev =>
          prev.map(issue => issue._id === issueId ? { ...issue, status: newStatus } : issue)
        );
        toast.success(`Issue status updated to ${newStatus}`);
      }
    } catch (error) {
      console.error('Error updating issue status:', error);
      toast.error('Failed to update issue status');
    }
  };

  const handleIssueUpdate = () => { fetchRecentIssues(); };

  const handleEventSubmitted = () => { toast.success('Event submitted for approval!'); };

  const activeAlerts = [
    { id: 1, type: 'Traffic', message: 'Major traffic congestion on Highway 101', severity: 'High', time: '30 minutes ago' },
    { id: 2, type: 'Weather', message: 'Heavy rain expected in the next 2 hours', severity: 'Medium', time: '1 hour ago' },
  ];

  const upcomingEvents = [
    { id: 1, title: 'Community Cleanup Day', date: '2024-01-15', time: '9:00 AM', location: 'Central Park', attendees: 45 },
    { id: 2, title: 'City Council Meeting', date: '2024-01-18', time: '7:00 PM', location: 'City Hall', attendees: 23 },
  ];

  const statsData = [
    { label: 'Total Issues', value: recentIssues.length, icon: <BarChart3 size={20} />, gradient: 'from-blue-500 to-indigo-500', bg: 'bg-blue-50', text: 'text-blue-600' },
    { label: 'Resolved', value: recentIssues.filter(i => i.status === 'Resolved').length, icon: <TrendingUp size={20} />, gradient: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-50', text: 'text-emerald-600' },
    { label: 'In Progress', value: recentIssues.filter(i => i.status === 'In Progress').length, icon: <Clock size={20} />, gradient: 'from-amber-500 to-orange-400', bg: 'bg-amber-50', text: 'text-amber-600' },
    { label: 'Open', value: recentIssues.filter(i => i.status === 'Open').length, icon: <AlertTriangle size={20} />, gradient: 'from-red-500 to-rose-500', bg: 'bg-red-50', text: 'text-red-600' },
  ];

  const quickActions = [
    { label: 'Report Issue', icon: <Plus size={22} />, color: 'text-indigo-600', bg: 'bg-indigo-50 hover:bg-indigo-100', action: () => setIsReportModalOpen(true) },
    { label: 'Submit Event', icon: <Calendar size={22} />, color: 'text-violet-600', bg: 'bg-violet-50 hover:bg-violet-100', action: () => setIsEventModalOpen(true) },
    { label: 'View Events', icon: <MessageSquare size={22} />, color: 'text-cyan-600', bg: 'bg-cyan-50 hover:bg-cyan-100', action: () => navigate('/events') },
    { label: 'Analytics', icon: <BarChart3 size={22} />, color: 'text-emerald-600', bg: 'bg-emerald-50 hover:bg-emerald-100', action: () => navigate('/dashboard') },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 py-6 px-4">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Header Banner */}
        <div className="bg-gradient-to-r from-indigo-600 via-blue-600 to-violet-600 rounded-2xl p-6 text-white flex items-center justify-between flex-wrap gap-4 shadow-lg">
          <div>
            <p className="text-indigo-200 text-sm font-medium mb-1">Welcome back</p>
            <h1 className="text-2xl font-extrabold">{user?.profile?.firstName || user?.username || 'Citizen'} 👋</h1>
            <p className="text-indigo-200 text-sm mt-1">Here's what's happening in your community</p>
          </div>
          <button
            onClick={() => setIsReportModalOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-white text-indigo-700 font-bold rounded-xl shadow-sm hover:bg-indigo-50 transition text-sm"
          >
            <Plus size={18} /> Report Issue
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {statsData.map(stat => (
            <div key={stat.label} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${stat.bg} ${stat.text}`}>{stat.icon}</div>
              <div>
                <p className="text-xs text-gray-500 font-medium">{stat.label}</p>
                <p className="text-2xl font-extrabold text-gray-900">{stat.value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Quick Actions */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-4">Quick Actions</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {quickActions.map(qa => (
              <button
                key={qa.label}
                onClick={qa.action}
                className={`flex flex-col items-center p-4 ${qa.bg} rounded-xl transition group`}
              >
                <span className={`${qa.color} mb-2 group-hover:scale-110 transition-transform`}>{qa.icon}</span>
                <span className="text-sm font-semibold text-gray-800">{qa.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Main Content */}
        <div className="flex flex-col lg:flex-row gap-6">

          {/* Issues Section */}
          <div className="flex-1 space-y-5">
            {/* Report Banner */}
            <div className="bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-100 rounded-2xl p-5 flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h2 className="font-bold text-gray-900 text-base mb-1">Report a Civic Issue</h2>
                <p className="text-gray-500 text-sm">See something that needs attention? Notify the community and authorities.</p>
              </div>
              <button
                onClick={() => setIsReportModalOpen(true)}
                className="flex items-center gap-2 px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl shadow-sm transition text-sm whitespace-nowrap"
              >
                <Plus size={16} /> Report Issue
              </button>
            </div>

            {/* Recent Issues */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-bold text-gray-900">Recent Civic Issues</h2>
                <button
                  onClick={fetchRecentIssues}
                  className="flex items-center gap-1.5 text-xs text-indigo-600 hover:text-indigo-700 font-medium bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition"
                >
                  <RefreshCw size={13} /> Refresh
                </button>
              </div>
              {loading ? (
                <div className="space-y-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="bg-white rounded-xl p-4 animate-pulse">
                      <div className="h-4 bg-gray-200 rounded w-2/3 mb-2" />
                      <div className="h-3 bg-gray-200 rounded w-full mb-1" />
                      <div className="h-3 bg-gray-200 rounded w-1/2" />
                    </div>
                  ))}
                </div>
              ) : recentIssues.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 text-center border border-gray-100">
                  <div className="text-4xl mb-3">📋</div>
                  <p className="text-gray-500">No issues reported yet.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {recentIssues.map((issue) => (
                    <IssueCard
                      key={issue._id}
                      issue={issue}
                      onStatusChange={user?.role === 'admin' ? handleStatusUpdate : undefined}
                      showActions={user?.role === 'admin'}
                      onUpdate={handleIssueUpdate}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar */}
          <div className="w-full lg:w-80 flex-shrink-0 space-y-5">

            {/* Active Alerts */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
              <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-3">Active Alerts</h2>
              <div className="space-y-3">
                {activeAlerts.map((alert) => {
                  const s = SEVERITY_STYLES[alert.severity] || SEVERITY_STYLES.Low;
                  return (
                    <div key={alert.id} className={`bg-gray-50 border-l-4 ${s.bar} rounded-xl p-3`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span>{s.icon}</span>
                        <span className="font-semibold text-gray-900 text-sm">{alert.type}</span>
                        <span className={`ml-auto text-xs font-bold px-2 py-0.5 rounded-full ${s.badge}`}>{alert.severity}</span>
                      </div>
                      <p className="text-gray-600 text-sm">{alert.message}</p>
                      <p className="text-gray-400 text-xs mt-1">{alert.time}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Upcoming Events */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide">Upcoming Events</h2>
                <button
                  onClick={() => navigate('/events')}
                  className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 font-medium"
                >
                  View All <ChevronRight size={14} />
                </button>
              </div>
              <div className="space-y-3">
                {upcomingEvents.map((event, idx) => (
                  <div key={event.id} className="flex gap-3 items-start p-3 bg-gray-50 rounded-xl hover:bg-indigo-50 transition cursor-pointer">
                    <div className={`w-10 h-10 rounded-xl flex-shrink-0 flex items-center justify-center text-white font-bold text-sm ${idx % 2 === 0 ? 'bg-indigo-500' : 'bg-violet-500'}`}>
                      {new Date(event.date).getDate()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 text-sm truncate">{event.title}</p>
                      <div className="flex items-center gap-1 text-xs text-gray-400 mt-0.5">
                        <Clock size={11} /> {event.time}
                      </div>
                      <div className="flex items-center gap-1 text-xs text-gray-400">
                        <MapPin size={11} /> {event.location}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>

        <ReportIssueModal isOpen={isReportModalOpen} onClose={() => setIsReportModalOpen(false)} onSuccess={handleIssueReported} />
        <SubmitEventModal isOpen={isEventModalOpen} onClose={() => setIsEventModalOpen(false)} onSuccess={handleEventSubmitted} />
      </div>
    </div>
  );
};

export default Home;
