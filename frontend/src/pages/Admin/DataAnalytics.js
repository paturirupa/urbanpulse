import React, { useState, useEffect } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import api from '../../services/api';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

// ── helpers ───────────────────────────────────────────────────────────────────
const OPTION_COLORS = [
  { bg: 'rgba(99,102,241,0.75)',  border: 'rgba(99,102,241,1)',   bar: 'bg-indigo-500'  },
  { bg: 'rgba(16,185,129,0.75)', border: 'rgba(16,185,129,1)',   bar: 'bg-emerald-500' },
  { bg: 'rgba(245,158,11,0.75)', border: 'rgba(245,158,11,1)',   bar: 'bg-amber-500'   },
  { bg: 'rgba(239,68,68,0.75)',  border: 'rgba(239,68,68,1)',    bar: 'bg-red-500'     },
  { bg: 'rgba(168,85,247,0.75)', border: 'rgba(168,85,247,1)',   bar: 'bg-purple-500'  },
];

function getVoteCount(opt) {
  return Array.isArray(opt.votes) ? opt.votes.length : Number(opt.votes || 0);
}

// ── PollCard ──────────────────────────────────────────────────────────────────
const PollCard = ({ poll, index }) => {
  const total    = poll.options.reduce((s, o) => s + getVoteCount(o), 0);
  const maxVotes = Math.max(...poll.options.map(getVoteCount), 0);

  const chartData = {
    labels: poll.options.map(o => o.text),
    datasets: [{
      label: 'Votes',
      data: poll.options.map(getVoteCount),
      backgroundColor: OPTION_COLORS.map(c => c.bg),
      borderColor:     OPTION_COLORS.map(c => c.border),
      borderWidth: 1,
      borderRadius: 5,
    }],
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: ctx => {
            const v   = ctx.parsed.y || 0;
            const pct = total ? Math.round((v / total) * 100) : 0;
            return `${v} vote${v !== 1 ? 's' : ''} (${pct}%)`;
          },
        },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 12 } } },
      y: {
        beginAtZero: true,
        ticks: { precision: 0 },
        grid: { color: '#f3f4f6' },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden">

      {/* Card header */}
      <div className="px-6 py-4 bg-gradient-to-r from-indigo-50 to-purple-50 border-b border-gray-100">
        <div className="flex items-start justify-between">
          <div>
            <span className="text-xs font-semibold text-indigo-400 uppercase tracking-widest">
              Poll {index + 1}
            </span>
            <h3 className="text-base font-bold text-gray-900 mt-0.5">
              {poll.title || poll.issue || 'Community Poll'}
            </h3>
          </div>
          <div className="text-right ml-4 shrink-0">
            <p className="text-2xl font-bold text-indigo-700">{total}</p>
            <p className="text-xs text-gray-400">total votes</p>
          </div>
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">

          {/* Option breakdown — progress bars */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-4">
              Vote Breakdown
            </p>
            {total === 0 ? (
              <p className="text-sm text-gray-400 text-center py-8">No votes recorded yet.</p>
            ) : (
              <div className="space-y-4">
                {poll.options.map((opt, i) => {
                  const count    = getVoteCount(opt);
                  const pct      = total ? Math.round((count / total) * 100) : 0;
                  const isWinner = count === maxVotes && count > 0;
                  const color    = OPTION_COLORS[i % OPTION_COLORS.length];
                  return (
                    <div key={i}>
                      <div className="flex justify-between items-center mb-1.5">
                        <span className={`text-sm ${isWinner ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>
                          {opt.text}
                          {isWinner && (
                            <span className="ml-2 text-xs font-bold text-indigo-600 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                              Leading
                            </span>
                          )}
                        </span>
                        <span className="text-sm text-gray-500 ml-2 shrink-0">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-2.5">
                        <div
                          className={`h-2.5 rounded-full transition-all duration-500 ${color.bar}`}
                          style={{ width: `${pct}%`, minWidth: pct > 0 ? '6px' : '0' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bar chart */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-4">
              Chart View
            </p>
            <Bar data={chartData} options={chartOptions} />
          </div>

        </div>
      </div>
    </div>
  );
};

// ── main component ─────────────────────────────────────────────────────────────
const DataAnalytics = () => {
  const [pollData, setPollData] = useState([]);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    api.get('/poll-analytics')
      .then(res => { if (res.data.success) setPollData(res.data.data.polls || []); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="flex items-center justify-center py-20 text-gray-500">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mr-3"></div>
      Loading poll analytics...
    </div>
  );

  const totalPolls = pollData.length;
  const totalVotes = pollData.reduce(
    (s, p) => s + p.options.reduce((s2, o) => s2 + getVoteCount(o), 0), 0
  );
  const avgVotes = totalPolls ? Math.round(totalVotes / totalPolls) : 0;

  return (
    <div className="space-y-8">

      {/* Page Header */}
      <div className="bg-gradient-to-r from-indigo-600 to-purple-700 rounded-xl p-6 text-white shadow-md">
        <h1 className="text-2xl font-bold">Poll Analytics</h1>
        <p className="text-indigo-100 mt-1 text-sm">
          Community voting results and engagement summary
        </p>
      </div>

      {pollData.length === 0 ? (
        <div className="bg-white rounded-xl shadow p-16 text-center border border-gray-100">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <div className="w-8 h-8 border-4 border-gray-200 rounded-full" />
          </div>
          <p className="text-gray-600 font-medium">No poll data available</p>
          <p className="text-sm text-gray-400 mt-1">
            Polls will appear here once community votes are recorded.
          </p>
        </div>
      ) : (
        <>
          {/* Summary stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl shadow p-5 border-l-4 border-indigo-500 border border-gray-100">
              <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wide mb-1">
                Total Polls
              </p>
              <p className="text-3xl font-bold text-gray-900">{totalPolls}</p>
              <p className="text-xs text-gray-400 mt-1">active community topics</p>
            </div>
            <div className="bg-white rounded-xl shadow p-5 border-l-4 border-purple-500 border border-gray-100">
              <p className="text-xs font-semibold text-purple-600 uppercase tracking-wide mb-1">
                Total Votes Cast
              </p>
              <p className="text-3xl font-bold text-gray-900">{totalVotes}</p>
              <p className="text-xs text-gray-400 mt-1">across all polls</p>
            </div>
            <div className="bg-white rounded-xl shadow p-5 border-l-4 border-blue-500 border border-gray-100">
              <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide mb-1">
                Avg Votes per Poll
              </p>
              <p className="text-3xl font-bold text-gray-900">{avgVotes}</p>
              <p className="text-xs text-gray-400 mt-1">community engagement rate</p>
            </div>
          </div>

          {/* Individual poll cards */}
          <div className="space-y-6">
            {pollData.map((poll, idx) => (
              <PollCard key={poll._id || idx} poll={poll} index={idx} />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default DataAnalytics;
