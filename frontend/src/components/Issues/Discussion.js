import React, { useState } from 'react';

/**
 * Discussion — chat-style component with message bubbles and avatar initials.
 *
 * Props:
 *   messages  [{user, text, createdAt?}]
 *   onSend    (text) => void
 *   posting   boolean
 *   currentUser string  — username of logged-in user (for right-align bubble)
 */
const Discussion = ({ messages = [], onSend, posting = false, currentUser = '' }) => {
  const [input, setInput] = useState('');

  const handleSend = () => {
    if (input.trim() && !posting) {
      onSend(input.trim());
      setInput('');
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const initials = (name) =>
    (name || 'U').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

  const avatarColors = [
    'bg-indigo-500', 'bg-emerald-500', 'bg-amber-500',
    'bg-rose-500', 'bg-violet-500', 'bg-cyan-500',
  ];

  const avatarColor = (name) => {
    const seed = (name || '').split('').reduce((s, c) => s + c.charCodeAt(0), 0);
    return avatarColors[seed % avatarColors.length];
  };

  const formatTime = (ts) => {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  };

  return (
    <div className="flex flex-col" style={{ minHeight: 0 }}>
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto space-y-3 pb-2" style={{ maxHeight: '480px', minHeight: '200px' }}>
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="text-4xl mb-3">💬</div>
            <p className="text-gray-500 text-sm font-medium">No messages yet</p>
            <p className="text-xs text-gray-400 mt-1">Be the first to start the discussion!</p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isMine = currentUser && msg.user === currentUser;
            return (
              <div key={idx} className={`flex items-end gap-2.5 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                {/* Avatar */}
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0
                    ${avatarColor(msg.user)}`}
                >
                  {initials(msg.user)}
                </div>

                {/* Bubble */}
                <div className={`max-w-[75%] ${isMine ? 'items-end' : 'items-start'} flex flex-col`}>
                  {!isMine && (
                    <span className="text-xs text-gray-400 font-medium mb-0.5 ml-1">{msg.user}</span>
                  )}
                  <div
                    className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-sm
                      ${isMine
                        ? 'bg-indigo-600 text-white rounded-br-md'
                        : 'bg-white border border-gray-100 text-gray-800 rounded-bl-md'
                      }`}
                  >
                    {msg.text}
                  </div>
                  {msg.createdAt && (
                    <span className="text-[10px] text-gray-400 mt-0.5 mx-1">{formatTime(msg.createdAt)}</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Input bar */}
      <div className="mt-4 flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-2xl p-2 shadow-inner">
        <input
          className="flex-1 bg-transparent text-sm px-3 py-1.5 focus:outline-none text-gray-800 placeholder-gray-400"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Write a message… (Enter to send)"
          disabled={posting}
        />
        <button
          onClick={handleSend}
          disabled={!input.trim() || posting}
          className={`px-4 py-1.5 rounded-xl text-sm font-semibold transition-all
            ${input.trim() && !posting
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
              : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            }`}
        >
          {posting ? '…' : 'Send'}
        </button>
      </div>
    </div>
  );
};

export default Discussion;
