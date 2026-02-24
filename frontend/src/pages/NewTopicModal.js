import React, { useState } from 'react';

const NewTopicModal = ({ onClose, onCreate }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [includePoll, setIncludePoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  const handleOptionChange = (idx, value) =>
    setPollOptions(opts => opts.map((opt, i) => (i === idx ? value : opt)));

  const addOption = () => {
    if (pollOptions.length < 6) setPollOptions(opts => [...opts, '']);
  };

  const removeOption = (idx) =>
    setPollOptions(opts => opts.filter((_, i) => i !== idx));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const poll =
      includePoll && pollQuestion.trim() && pollOptions.some(o => o.trim())
        ? {
            question: pollQuestion.trim(),
            options: pollOptions
              .filter(o => o.trim())
              .map(o => ({ text: o.trim(), votes: [] })),
          }
        : null;
    onCreate({ title: title.trim(), description: description.trim(), poll });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <form
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden"
        onSubmit={handleSubmit}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 px-6 py-5 text-white">
          <h2 className="text-lg font-bold">Create New Topic</h2>
          <p className="text-indigo-100 text-xs mt-0.5">Start a community discussion or poll</p>
        </div>

        <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
              Topic Title <span className="text-red-500">*</span>
            </label>
            <input
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 text-gray-800 placeholder-gray-400"
              placeholder="e.g. Improve street lighting in Banjara Hills"
              value={title}
              onChange={e => setTitle(e.target.value)}
              required
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
              Description <span className="text-gray-400 font-normal normal-case">(optional)</span>
            </label>
            <textarea
              rows={3}
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 text-gray-800 placeholder-gray-400 resize-none"
              placeholder="Briefly describe what this topic is about…"
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>

          {/* Poll toggle */}
          <div>
            <button
              type="button"
              onClick={() => setIncludePoll(v => !v)}
              className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl border-2 transition-all text-left
                ${includePoll
                  ? 'border-indigo-400 bg-indigo-50 text-indigo-700'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-indigo-200'
                }`}
            >
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0
                ${includePoll ? 'border-indigo-600 bg-indigo-600' : 'border-gray-300'}`}>
                {includePoll && <span className="text-white text-xs font-bold">✓</span>}
              </div>
              <div>
                <div className="text-sm font-semibold">Add a Poll</div>
                <div className="text-xs opacity-70">Let the community vote on options</div>
              </div>
            </button>
          </div>

          {/* Poll fields — only when includePoll */}
          {includePoll && (
            <div className="space-y-3 border border-indigo-100 bg-indigo-50/40 rounded-xl p-4">
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
                  Poll Question
                </label>
                <input
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white"
                  placeholder="e.g. Which location needs lighting most urgently?"
                  value={pollQuestion}
                  onChange={e => setPollQuestion(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  Options
                </label>
                <div className="space-y-2">
                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </div>
                      <input
                        className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white"
                        placeholder={`Option ${idx + 1}`}
                        value={opt}
                        onChange={e => handleOptionChange(idx, e.target.value)}
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => removeOption(idx)}
                          className="w-6 h-6 rounded-full bg-red-100 text-red-500 hover:bg-red-200 flex items-center justify-center text-sm font-bold transition-colors"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {pollOptions.length < 6 && (
                  <button
                    type="button"
                    onClick={addOption}
                    className="mt-2 text-xs text-indigo-600 font-semibold hover:text-indigo-800 flex items-center gap-1"
                  >
                    + Add Option
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-sm font-semibold text-gray-600 bg-white border border-gray-200 hover:bg-gray-100 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            className={`px-5 py-2 rounded-xl text-sm font-semibold text-white transition-all shadow-sm
              ${title.trim()
                ? 'bg-indigo-600 hover:bg-indigo-700'
                : 'bg-gray-300 cursor-not-allowed'
              }`}
          >
            Create Topic
          </button>
        </div>
      </form>
    </div>
  );
};

export default NewTopicModal;
