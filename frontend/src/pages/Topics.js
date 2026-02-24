import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import NewTopicModal from './NewTopicModal';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';

const ACCENT_COLORS = [
  'from-violet-500 to-indigo-500',
  'from-blue-500 to-cyan-500',
  'from-emerald-500 to-teal-500',
  'from-orange-500 to-amber-500',
  'from-pink-500 to-rose-500',
];

const Topics = () => {
  const [topics, setTopics] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    const fetchTopics = async () => {
      try {
        const res = await api.get('/topics');
        if (res.data.success) {
          setTopics(res.data.data.topics.map(t => ({
            ...t,
            id: t._id,
            comments: t.comments || []
          })));
        }
      } catch {
        setTopics([]);
      } finally {
        setLoading(false);
      }
    };
    fetchTopics();
  }, []);

  const totalVotes = (topic) =>
    (topic.poll?.options || []).reduce(
      (s, o) => s + (Array.isArray(o.votes) ? o.votes.length : Number(o.votes || 0)),
      0
    );

  return (
    <div className="space-y-5">
      {/* Section header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Community Topics</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {loading ? 'Loading…' : `${topics.length} topic${topics.length !== 1 ? 's' : ''}`}
          </p>
        </div>
        {user?.role === 'admin' && (
          <button
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-xl shadow transition-colors"
            onClick={() => setShowModal(true)}
          >
            <span className="text-lg leading-none">+</span> New Topic
          </button>
        )}
      </div>

      {error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      {/* Cards */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3].map(n => (
            <div key={n} className="bg-white rounded-2xl border border-gray-100 p-5 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-3/4 mb-3" />
              <div className="h-3 bg-gray-100 rounded w-full mb-2" />
              <div className="h-3 bg-gray-100 rounded w-2/3" />
            </div>
          ))}
        </div>
      ) : topics.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-100 shadow-sm">
          <div className="text-4xl mb-3">💬</div>
          <p className="text-gray-600 font-medium">No topics yet</p>
          <p className="text-sm text-gray-400 mt-1">Topics created by admins will appear here.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {topics.map((topic, idx) => {
            const accentClass = ACCENT_COLORS[idx % ACCENT_COLORS.length];
            const votes = totalVotes(topic);
            const commentCount = topic.comments?.length || 0;
            return (
              <div
                key={topic.id}
                className="group bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-md hover:border-indigo-100 transition-all duration-200 overflow-hidden"
              >
                {/* Color strip */}
                <div className={`h-1.5 bg-gradient-to-r ${accentClass}`} />

                <div className="p-5">
                  <h3 className="font-bold text-gray-900 text-base leading-snug mb-1.5 line-clamp-2">
                    {topic.title}
                  </h3>
                  {topic.description && (
                    <p className="text-sm text-gray-500 mb-3 line-clamp-2 leading-relaxed">
                      {topic.description}
                    </p>
                  )}

                  {/* Badges */}
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {topic.poll && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100 px-2.5 py-0.5 rounded-full">
                        🗳️ Poll · {votes} vote{votes !== 1 ? 's' : ''}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100 px-2.5 py-0.5 rounded-full">
                      💬 {commentCount} comment{commentCount !== 1 ? 's' : ''}
                    </span>
                    {topic.createdAt && (
                      <span className="text-xs text-gray-400 px-2 py-0.5 bg-gray-50 rounded-full border border-gray-100">
                        {new Date(topic.createdAt).toLocaleDateString('en-IN', { day:'numeric', month:'short' })}
                      </span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2">
                    {topic.poll && (
                      <button
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-sm"
                        onClick={() => navigate(`/polls/${topic.id}`)}
                      >
                        🗳️ Vote / Results
                      </button>
                    )}
                    <button
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-sm"
                      onClick={() => navigate(`/discussion/${topic.id}`)}
                    >
                      💬 Discuss
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && (
        <NewTopicModal
          onClose={() => setShowModal(false)}
          onCreate={async topic => {
            try {
              setError('');
              const res = await api.post('/topics', topic);
              if (res.data.success) {
                setTopics(ts => [
                  ...ts,
                  { ...res.data.data.topic, id: res.data.data.topic._id, comments: res.data.data.topic.comments || [] }
                ]);
              }
            } catch (err) {
              if (err.response?.status === 403) {
                setError('Only admins can create topics.');
              } else if (err.response?.status === 401) {
                setError('You must be logged in.');
              } else {
                setError(err.response?.data?.message || 'Failed to create topic. Please try again.');
              }
            }
          }}
        />
      )}
    </div>
  );
};

export default Topics;
