import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Poll from '../components/Issues/Poll';
import api from '../services/api';
import toast from 'react-hot-toast';

const PollPage = () => {
  const { issueId } = useParams(); // issueId is the topicId
  const navigate = useNavigate();
  const [topic, setTopic] = useState(null);
  const [poll, setPoll] = useState(null);
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState(false);
  const [hasVoted, setHasVoted] = useState(false);

  const fetchPoll = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/topics/${issueId}`);
      if (res.data.success && res.data.data.topic) {
        const t = res.data.data.topic;
        setTopic(t);
        if (t.poll) {
          const pollData = { ...t.poll, topicId: t._id };
          setPoll(pollData);

          // Detect if current user already voted
          const token = localStorage.getItem('token');
          let userId = null;
          if (token) {
            try {
              const payload = JSON.parse(atob(token.split('.')[1]));
              userId = payload.id;
            } catch {}
          }
          if (userId && pollData.options) {
            const voted = pollData.options.some(
              opt => Array.isArray(opt.votes) && opt.votes.some(v => v.user === userId)
            );
            setHasVoted(voted);
          }
        }
      }
    } catch {
      setPoll(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPoll(); }, [issueId]); // eslint-disable-line

  const handleVote = async (optionText) => {
    if (!poll) return;
    const optionIndex = poll.options.findIndex(o => o.text === optionText);
    if (optionIndex === -1) return toast.error('Invalid option');
    setVoting(true);
    try {
      const res = await api.post(`/topics/${poll.topicId}/vote`, { optionIndex });
      if (res.data.success && res.data.data.poll) {
        setPoll({ ...res.data.data.poll, topicId: poll.topicId });
        setHasVoted(true);
        toast.success('Vote submitted!');
      } else {
        toast.error(res.data.message || 'Failed to vote');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to vote');
    } finally {
      setVoting(false);
    }
  };

  const isExpired = useMemo(() => {
    if (!poll?.expiryDate) return false;
    try { return new Date(poll.expiryDate) < new Date(); } catch { return false; }
  }, [poll?.expiryDate]);

  const totalVotes = poll
    ? poll.options.reduce((s, o) => s + (Array.isArray(o.votes) ? o.votes.length : 0), 0)
    : 0;

  const pollDisabled = voting || hasVoted || isExpired;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-indigo-50 py-8 px-4">
      <div className="max-w-xl mx-auto">

        {/* Back */}
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-indigo-600 mb-6 transition-colors"
        >
          ← Back to Community
        </button>

        {loading ? (
          <div className="bg-white rounded-2xl shadow p-10 text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto mb-4" />
            <p className="text-gray-400 text-sm">Loading poll…</p>
          </div>
        ) : !poll ? (
          <div className="bg-white rounded-2xl shadow p-12 text-center">
            <div className="text-5xl mb-4">🗳️</div>
            <p className="text-gray-600 font-medium">No poll for this topic.</p>
            <button onClick={() => navigate(-1)} className="mt-4 text-sm text-indigo-600 underline">
              Go back
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-md overflow-hidden">
            {/* Top color bar */}
            <div className="h-1.5 bg-gradient-to-r from-indigo-500 to-purple-500" />

            <div className="p-7">
              {/* Topic title */}
              {topic?.title && (
                <div className="mb-1">
                  <span className="text-xs font-semibold text-indigo-500 uppercase tracking-wider">Topic</span>
                  <h1 className="text-xl font-bold text-gray-900 mt-0.5">{topic.title}</h1>
                </div>
              )}

              {/* Poll question */}
              <div className="mt-4 mb-2">
                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Question</span>
                <p className="text-base font-semibold text-gray-800 mt-1 leading-snug">{poll.question}</p>
              </div>

              {/* Status banners */}
              {hasVoted && !isExpired && (
                <div className="flex items-center gap-2 bg-green-50 border border-green-200 text-green-700 text-sm font-medium rounded-xl px-4 py-2.5 mb-4">
                  <span>✅</span> Your vote has been recorded. Here are the current results:
                </div>
              )}
              {isExpired && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-sm font-medium rounded-xl px-4 py-2.5 mb-4">
                  <span>⏰</span> This poll has ended. Final results below:
                </div>
              )}
              {voting && (
                <div className="flex items-center gap-2 bg-indigo-50 border border-indigo-200 text-indigo-600 text-sm font-medium rounded-xl px-4 py-2.5 mb-4">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-indigo-600" />
                  Submitting your vote…
                </div>
              )}

              {/* Poll options */}
              <div className="mt-2">
                <Poll
                  options={poll.options.map(o => o.text)}
                  votes={Object.fromEntries(
                    poll.options.map(o => [o.text, Array.isArray(o.votes) ? o.votes.length : 0])
                  )}
                  onVote={handleVote}
                  disabled={pollDisabled}
                />
              </div>

              {/* Footer meta */}
              {poll.expiryDate && !isExpired && (
                <p className="text-xs text-gray-400 mt-4 text-center">
                  Poll closes on {new Date(poll.expiryDate).toLocaleDateString('en-IN', { day:'numeric', month:'long', year:'numeric' })}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PollPage;
