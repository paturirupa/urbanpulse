import React, { useState } from 'react';

const OPTION_COLORS = [
  { bar: 'bg-indigo-500', light: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
  { bar: 'bg-emerald-500', light: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  { bar: 'bg-amber-500',   light: 'bg-amber-50',   text: 'text-amber-700',  border: 'border-amber-200'  },
  { bar: 'bg-rose-500',    light: 'bg-rose-50',     text: 'text-rose-700',   border: 'border-rose-200'   },
  { bar: 'bg-violet-500',  light: 'bg-violet-50',  text: 'text-violet-700', border: 'border-violet-200' },
];

/**
 * Poll — visual poll component with progress bars and vote counts.
 *
 * Props:
 *   options  {string[]}        — list of option text strings
 *   votes    {{[text]: number}} — map from option text to vote count
 *   onVote   (optionText)      — called when the user submits a vote
 *   disabled boolean           — disables voting (already voted / expired / loading)
 */
const Poll = ({ options = [], onVote, votes = {}, disabled = false }) => {
  const [selected, setSelected] = useState('');
  const total = options.reduce((s, o) => s + (votes[o] || 0), 0);
  const maxVotes = Math.max(...options.map(o => votes[o] || 0), 0);

  const pct = (count) => (total > 0 ? Math.round((count / total) * 100) : 0);

  const handleVote = () => {
    if (selected && !disabled) {
      onVote(selected);
    }
  };

  return (
    <div className="space-y-3">
      {options.map((opt, idx) => {
        const count   = votes[opt] || 0;
        const percent  = pct(count);
        const isWinner = disabled && count === maxVotes && count > 0;
        const color    = OPTION_COLORS[idx % OPTION_COLORS.length];
        const isChosen = selected === opt;

        return (
          <label
            key={opt}
            className={`block cursor-pointer rounded-xl border-2 transition-all duration-150 overflow-hidden
              ${disabled
                ? `${color.light} ${color.border}`
                : isChosen
                  ? `${color.light} ${color.border}`
                  : 'bg-white border-gray-200 hover:border-gray-300'
              }`}
            onClick={() => { if (!disabled) setSelected(opt); }}
          >
            <div className="px-4 py-3">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2.5">
                  {!disabled && (
                    <input
                      type="radio"
                      name="poll-option"
                      value={opt}
                      checked={isChosen}
                      onChange={() => setSelected(opt)}
                      className="accent-indigo-600 w-4 h-4"
                    />
                  )}
                  <span className={`text-sm font-medium ${disabled ? 'text-gray-700' : 'text-gray-800'}`}>
                    {opt}
                    {isWinner && (
                      <span className={`ml-2 text-xs font-bold px-2 py-0.5 rounded-full ${color.light} ${color.text} border ${color.border}`}>
                        Leading
                      </span>
                    )}
                  </span>
                </div>
                {disabled && (
                  <span className={`text-xs font-bold ${color.text}`}>
                    {percent}% · {count}
                  </span>
                )}
              </div>

              {/* Progress bar — only visible in results mode */}
              {disabled && (
                <div className="w-full bg-white rounded-full h-2 border border-gray-100">
                  <div
                    className={`h-2 rounded-full transition-all duration-700 ${color.bar}`}
                    style={{ width: `${percent}%`, minWidth: percent > 0 ? '8px' : '0' }}
                  />
                </div>
              )}
            </div>
          </label>
        );
      })}

      {/* Vote button — only when not disabled */}
      {!disabled && (
        <button
          onClick={handleVote}
          disabled={!selected}
          className={`w-full mt-2 py-2.5 rounded-xl text-sm font-bold transition-all duration-150
            ${selected
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
              : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
        >
          Submit Vote
        </button>
      )}

      {/* Total votes */}
      <div className="text-xs text-gray-400 text-center pt-1">
        {total} total vote{total !== 1 ? 's' : ''}
      </div>
    </div>
  );
};

export default Poll;
