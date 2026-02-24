import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Discussion from '../components/Issues/Discussion';
import api from '../services/api';

const DiscussionPage = () => {
  const { issueId } = useParams(); // issueId is the topicId
  const navigate = useNavigate();
  const [topic, setTopic] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [posting, setPosting] = useState(false);
  const [currentUser, setCurrentUser] = useState('');
  const bottomRef = useRef(null);

  // Decode current username from JWT for bubble alignment
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        setCurrentUser(payload.username || payload.name || '');
      } catch {}
    }
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        // Fetch topic info for title
        const topicRes = await api.get(`/topics/${issueId}`);
        if (topicRes.data.success) setTopic(topicRes.data.data.topic);

        // Fetch comments
        const commRes = await api.get(`/topics/${issueId}/comments`);
        setMessages(
          (commRes.data.data?.comments || []).map(c => ({
            user: c.user?.username || 'User',
            text: c.text,
            createdAt: c.createdAt || null,
          }))
        );
      } catch {
        setError('Failed to load discussion.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [issueId]);

  // Scroll to bottom when messages change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (text) => {
    setPosting(true);
    setError(null);
    try {
      const res = await api.post(`/topics/${issueId}/comments`, { text });
      const newComment = res.data.data?.comments?.slice(-1)[0];
      setMessages(prev => [
        ...prev,
        {
          user: newComment?.user?.username || currentUser || 'You',
          text,
          createdAt: newComment?.createdAt || new Date().toISOString(),
        }
      ]);
    } catch {
      setError('Failed to post message.');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-emerald-50 py-8 px-4">
      <div className="max-w-2xl mx-auto">

        {/* Back */}
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-emerald-600 mb-6 transition-colors"
        >
          ← Back to Community
        </button>

        <div className="bg-white rounded-2xl shadow-md overflow-hidden">
          {/* Top color bar */}
          <div className="h-1.5 bg-gradient-to-r from-emerald-500 to-teal-500" />

          <div className="p-7">
            {/* Topic header */}
            <div className="mb-6">
              {topic?.title ? (
                <>
                  <span className="text-xs font-semibold text-emerald-500 uppercase tracking-wider">Discussion</span>
                  <h1 className="text-xl font-bold text-gray-900 mt-0.5">{topic.title}</h1>
                  {topic.description && (
                    <p className="text-sm text-gray-500 mt-1 leading-relaxed">{topic.description}</p>
                  )}
                </>
              ) : (
                <h1 className="text-xl font-bold text-gray-900">Discussion</h1>
              )}

              <div className="flex items-center gap-3 mt-3">
                <span className="text-xs text-gray-400 bg-gray-50 border border-gray-100 px-2.5 py-1 rounded-full">
                  💬 {messages.length} message{messages.length !== 1 ? 's' : ''}
                </span>
                {topic?.poll && (
                  <button
                    onClick={() => navigate(`/polls/${issueId}`)}
                    className="text-xs text-indigo-600 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-full font-semibold hover:bg-indigo-100 transition-colors"
                  >
                    🗳️ View Poll
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-gray-100 pt-5">
              {error && (
                <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-3 mb-4">
                  {error}
                </div>
              )}

              {loading ? (
                <div className="flex flex-col items-center py-16">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600 mb-4" />
                  <p className="text-gray-400 text-sm">Loading discussion…</p>
                </div>
              ) : (
                <Discussion
                  messages={messages}
                  onSend={handleSend}
                  posting={posting}
                  currentUser={currentUser}
                />
              )}
              <div ref={bottomRef} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DiscussionPage;
