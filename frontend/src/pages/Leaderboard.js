import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../services/api';
import { Trophy, Star, ShieldCheck, Zap, BarChart2, CheckCircle, RefreshCw } from 'lucide-react';

// ── Badge definitions ──────────────────────────────────────────────────────────
const BADGES = [
  {
    key: 'civic-champion',
    label: 'Civic Champion',
    icon: '🏆',
    color: 'bg-yellow-100 text-yellow-800 border-yellow-300',
    check: (s) => (s.reputation || 0) >= 100,
    tip: '100+ reputation points',
  },
  {
    key: 'problem-solver',
    label: 'Problem Solver',
    icon: '✅',
    color: 'bg-green-100 text-green-800 border-green-300',
    check: (s) => (s.issuesResolved || 0) >= 3,
    tip: '3+ issues resolved',
  },
  {
    key: 'reporter',
    label: 'Active Reporter',
    icon: '📢',
    color: 'bg-blue-100 text-blue-800 border-blue-300',
    check: (s) => (s.issuesReported || 0) >= 5,
    tip: '5+ issues reported',
  },
  {
    key: 'voter',
    label: 'Poll Enthusiast',
    icon: '🗳️',
    color: 'bg-purple-100 text-purple-800 border-purple-300',
    check: (s) => (s.pollsParticipated || 0) >= 3,
    tip: '3+ polls voted',
  },
];

function getBadges(stats) {
  return BADGES.filter((b) => b.check(stats));
}

function RankMedal({ rank }) {
  if (rank === 1) return <span className="text-2xl">🥇</span>;
  if (rank === 2) return <span className="text-2xl">🥈</span>;
  if (rank === 3) return <span className="text-2xl">🥉</span>;
  return (
    <span className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 text-gray-600 font-bold text-sm">
      {rank}
    </span>
  );
}

function StatPill({ icon: Icon, value, label, color }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${color}`}>
      <Icon size={11} />
      {value} {label}
    </span>
  );
}

export default function Leaderboard() {
  const { user } = useAuth();
  const [leaderboard, setLeaderboard] = useState([]);
  const [myRank, setMyRank] = useState(null);
  const [myStats, setMyStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [backfilling, setBackfilling] = useState(false);
  const [backfillMsg, setBackfillMsg] = useState('');

  const loadLeaderboard = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const { data } = await api.get('/users/leaderboard');
      setLeaderboard(data.data.leaderboard || []);
      setMyRank(data.data.myRank);
      setMyStats(data.data.myStats || {});
    } catch (err) {
      setError('Could not load leaderboard. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  const handleBackfill = async () => {
    setBackfilling(true);
    setBackfillMsg('');
    try {
      const { data } = await api.post('/admin/backfill-stats');
      setBackfillMsg(data.message || 'Stats recalculated.');
      await loadLeaderboard();
    } catch (err) {
      setBackfillMsg('Backfill failed: ' + (err.response?.data?.message || err.message));
    } finally {
      setBackfilling(false);
    }
  };

  const myBadges = getBadges(myStats);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-yellow-100 rounded-xl">
          <Trophy className="text-yellow-600" size={24} />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">Leaderboard</h1>
          <p className="text-sm text-gray-500">Top civic contributors in UrbanPulse</p>
        </div>
        {user?.role === 'admin' && (
          <div className="flex flex-col items-end gap-1">
            <button
              onClick={handleBackfill}
              disabled={backfilling}
              className="flex items-center gap-2 px-3 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              <RefreshCw size={13} className={backfilling ? 'animate-spin' : ''} />
              {backfilling ? 'Recalculating…' : 'Recalculate Stats'}
            </button>
            {backfillMsg && (
              <p className="text-xs text-green-600 font-medium">{backfillMsg}</p>
            )}
          </div>
        )}
      </div>

      {/* My Stats Card */}
      {user && !loading && (
        <div className="bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-3 flex-1">
            <div className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-lg">
              {(user.username || 'U')[0].toUpperCase()}
            </div>
            <div>
              <p className="font-semibold text-gray-900">{user.username}</p>
              <p className="text-sm text-indigo-600 font-medium">
                {myRank ? `Rank #${myRank}` : '—'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatPill icon={Star}        value={myStats.reputation      || 0} label="rep"      color="bg-yellow-50 text-yellow-700 border-yellow-200" />
            <StatPill icon={Zap}         value={myStats.issuesReported  || 0} label="reported" color="bg-blue-50 text-blue-700 border-blue-200" />
            <StatPill icon={CheckCircle} value={myStats.issuesResolved  || 0} label="resolved" color="bg-green-50 text-green-700 border-green-200" />
            <StatPill icon={BarChart2}   value={myStats.pollsParticipated || 0} label="polls"  color="bg-purple-50 text-purple-700 border-purple-200" />
          </div>
          {myBadges.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {myBadges.map((b) => (
                <span key={b.key} title={b.tip}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${b.color}`}>
                  {b.icon} {b.label}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Points guide */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">How to earn reputation</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-sm">
          {[
            { icon: '📢', label: 'Report issue',    pts: '+10 pts' },
            { icon: '✅', label: 'Get approved',    pts: '+15 pts' },
            { icon: '🔧', label: 'Issue resolved',  pts: '+20 pts' },
            { icon: '🗳️', label: 'Vote on poll',    pts: '+5 pts'  },
          ].map((item) => (
            <div key={item.label} className="bg-gray-50 rounded-xl p-3 flex flex-col items-center gap-1">
              <span className="text-xl">{item.icon}</span>
              <p className="text-gray-700 font-medium leading-tight">{item.label}</p>
              <p className="text-indigo-600 font-bold text-xs">{item.pts}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Leaderboard table */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <p className="font-semibold text-gray-800">Top 20 Contributors</p>
          <ShieldCheck size={16} className="text-indigo-500" />
        </div>

        {loading && (
          <div className="py-16 text-center text-gray-400">
            <div className="animate-spin w-8 h-8 border-2 border-indigo-300 border-t-indigo-600 rounded-full mx-auto mb-3" />
            Loading leaderboard…
          </div>
        )}

        {error && !loading && (
          <div className="py-10 text-center text-red-500 text-sm">{error}</div>
        )}

        {!loading && !error && leaderboard.length === 0 && (
          <div className="py-10 text-center text-gray-400 text-sm">No data yet. Start contributing!</div>
        )}

        {!loading && !error && leaderboard.length > 0 && (
          <ul className="divide-y divide-gray-50">
            {leaderboard.map((entry) => {
              const isMe = user && entry._id?.toString() === user._id?.toString();
              const badges = getBadges(entry.stats || {});
              const displayName = entry.firstName
                ? `${entry.firstName} ${entry.lastName}`.trim()
                : entry.username;

              return (
                <li
                  key={entry._id}
                  className={`flex items-center gap-4 px-5 py-3.5 transition-colors ${
                    isMe ? 'bg-indigo-50 border-l-4 border-l-indigo-500' : 'hover:bg-gray-50'
                  }`}
                >
                  {/* Rank */}
                  <div className="w-10 flex-shrink-0 flex justify-center">
                    <RankMedal rank={entry.rank} />
                  </div>

                  {/* Avatar */}
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0 ${
                      isMe ? 'bg-indigo-600' : 'bg-gray-400'
                    }`}
                  >
                    {(entry.username || 'U')[0].toUpperCase()}
                  </div>

                  {/* Name + badges */}
                  <div className="flex-1 min-w-0">
                    <p className={`font-semibold truncate text-sm ${isMe ? 'text-indigo-700' : 'text-gray-800'}`}>
                      {displayName}
                      {isMe && <span className="ml-1.5 text-xs font-normal text-indigo-500">(you)</span>}
                    </p>
                    {badges.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        {badges.map((b) => (
                          <span key={b.key} title={b.tip}
                            className={`text-xs px-1.5 py-0 rounded-full border ${b.color}`}>
                            {b.icon} {b.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Stats */}
                  <div className="flex flex-col items-end gap-1 flex-shrink-0">
                    <span className="flex items-center gap-1 text-yellow-600 font-bold text-sm">
                      <Star size={13} className="fill-yellow-400 stroke-yellow-500" />
                      {entry.stats?.reputation || 0}
                    </span>
                    <div className="hidden sm:flex gap-2 text-xs text-gray-400">
                      <span title="Issues reported">📢 {entry.stats?.issuesReported || 0}</span>
                      <span title="Issues resolved">✅ {entry.stats?.issuesResolved || 0}</span>
                      <span title="Polls voted">🗳️ {entry.stats?.pollsParticipated || 0}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
