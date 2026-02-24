import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Topics from './Topics.js';
import api from '../services/api';

const Community = () => {
  const navigate = useNavigate();
  const [activePolls, setActivePolls] = useState([]);
  const [loadingPolls, setLoadingPolls] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/topics/polls/active');
        if (res.data.success) setActivePolls(res.data.data.polls || []);
      } catch {}
      finally { setLoadingPolls(false); }
    })();
  }, []);

  const totalVotes = (poll) =>
    (poll.poll?.options || []).reduce((s, o) => s + (Array.isArray(o.votes) ? o.votes.length : Number(o.votes || 0)), 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      {/* Hero */}
      <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-blue-600 text-white px-6 py-12">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-3 mb-2">
            <span className="text-3xl">🏙️</span>
            <h1 className="text-3xl font-bold tracking-tight">Community Hub</h1>
          </div>
          <p className="text-indigo-100 text-sm mt-1 max-w-xl">
            Your voice shapes Hyderabad's future — vote in polls, join discussions, and stay informed on civic topics.
          </p>
          <div className="flex gap-6 mt-6 text-sm">
            <div className="bg-white/15 backdrop-blur rounded-xl px-5 py-3 text-center">
              <div className="text-2xl font-bold">{activePolls.length}</div>
              <div className="text-indigo-100 text-xs">Active Polls</div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-8 space-y-10">
        {/* Active Polls spotlight */}
        {!loadingPolls && activePolls.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-4">
              <span className="inline-block w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <h2 className="text-lg font-bold text-gray-800">Live Polls</h2>
              <span className="text-xs bg-green-100 text-green-700 font-semibold px-2 py-0.5 rounded-full border border-green-200">
                {activePolls.length} active
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {activePolls.map(p => {
                const votes = totalVotes(p);
                const optCount = p.poll?.options?.length || 0;
                return (
                  <div
                    key={p._id}
                    className="group bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-md hover:border-indigo-200 transition-all duration-200 overflow-hidden cursor-pointer"
                    onClick={() => navigate(`/polls/${p._id}`)}
                  >
                    <div className="h-1.5 bg-gradient-to-r from-indigo-400 to-purple-400" />
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <h3 className="font-bold text-gray-900 text-sm leading-snug group-hover:text-indigo-700 transition-colors line-clamp-2">
                          {p.title}
                        </h3>
                        <span className="shrink-0 text-xs bg-indigo-50 text-indigo-600 border border-indigo-100 px-2 py-0.5 rounded-full font-semibold">
                          Poll
                        </span>
                      </div>
                      {p.poll?.question && (
                        <p className="text-xs text-gray-500 mb-3 line-clamp-2 italic">"{p.poll.question}"</p>
                      )}
                      <div className="flex items-center justify-between">
                        <div className="flex gap-3 text-xs text-gray-400">
                          <span>🗳️ {votes} vote{votes !== 1 ? 's' : ''}</span>
                          <span>📋 {optCount} option{optCount !== 1 ? 's' : ''}</span>
                        </div>
                        <span className="text-xs text-indigo-600 font-semibold group-hover:underline">
                          Vote →
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Topics section */}
        <section>
          <Topics />
        </section>
      </div>
    </div>
  );
};

export default Community;
