
import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import toast from 'react-hot-toast';
import { Calendar, Link2, X, Share2, Copy, MapPin, MessageCircle, ImageDown } from 'lucide-react';

const Issues = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sortByPriority, setSortByPriority] = useState(true);
  const [events, setEvents] = useState([]);
  const [linkingIssueId, setLinkingIssueId] = useState(null);
  const [sharingIssueId, setSharingIssueId] = useState(null);
  const [highlightedId, setHighlightedId] = useState(() => searchParams.get('id'));
  const dropdownRef = useRef(null);
  const shareRef = useRef(null);
  const cardRefs = useRef({});

  const fetchIssues = async () => {
    try {
      setLoading(true);
      const endpoint = sortByPriority ? '/issues/prioritized' : '/issues';
      const response = await api.get(endpoint);
      if (response.data.success) {
        setIssues(response.data.data.issues || response.data.data || []);
      } else {
        setIssues([]);
      }
    } catch {
      toast.error('Failed to fetch issues');
    } finally {
      setLoading(false);
    }
  };

  const fetchEvents = async () => {
    if (events.length > 0) return;
    try {
      const res = await api.get('/events');
      if (res.data.success) setEvents(res.data.data.events || []);
    } catch {
      // silently fail
    }
  };

  useEffect(() => {
    fetchIssues();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortByPriority]);

  // Scroll to and highlight the shared issue
  useEffect(() => {
    if (!highlightedId || loading) return;
    const el = cardRefs.current[highlightedId];
    if (el) {
      setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
      const t = setTimeout(() => setHighlightedId(null), 3000);
      return () => clearTimeout(t);
    }
  }, [issues, highlightedId, loading]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setLinkingIssueId(null);
      }
      if (shareRef.current && !shareRef.current.contains(e.target)) {
        setSharingIssueId(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const badgeForPriority = (band) => {
    switch (band) {
      case 'high':   return 'bg-red-100 text-red-700 border border-red-300';
      case 'medium': return 'bg-orange-100 text-orange-700 border border-orange-300';
      case 'low':    return 'bg-green-100 text-green-700 border border-green-300';
      default:       return 'bg-gray-100 text-gray-600 border border-gray-300';
    }
  };

  const borderForPriority = (band) => {
    switch (band) {
      case 'high':   return 'border-l-4 border-l-red-500';
      case 'medium': return 'border-l-4 border-l-orange-400';
      case 'low':    return 'border-l-4 border-l-green-500';
      default:       return 'border-l-4 border-l-gray-300';
    }
  };

  // ── Link / Unlink ──────────────────────────────────────────────
  const handleLinkEvent = async (issueId, eventId) => {
    if (!eventId) return;
    setLinkingIssueId(null);
    try {
      await api.post(`/issues/${issueId}/link-event`, { eventId });
      toast.success('Event linked');
      fetchIssues();
    } catch {
      toast.error('Failed to link event');
    }
  };

  const handleUnlinkEvent = async (issueId, eventId) => {
    try {
      await api.delete(`/issues/${issueId}/link-event/${eventId}`);
      toast.success('Event unlinked');
      fetchIssues();
    } catch {
      toast.error('Failed to unlink event');
    }
  };

  const canLink = () => !!user;
  const canUnlink = (issue) => {
    if (user?.role === 'admin') return true;
    const reporterId = issue.reportedBy && (issue.reportedBy._id || issue.reportedBy);
    return reporterId && reporterId.toString() === user?._id?.toString();
  };

  const unlinkableEvents = (issue) => {
    const linked = (issue.linkedEvents || []).map(e => (e._id || e).toString());
    return events.filter(ev => !linked.includes((ev._id || ev.id || ev).toString()));
  };

  // ── Share ──────────────────────────────────────────────────────
  const buildShareUrl = (issue) =>
    `${window.location.origin}/issues?id=${issue._id || issue.id}`;

  const buildShareText = (issue) => {
    const addr = issue.location?.address;
    const lines = [
      '🏙️ *UrbanPulse — Civic Issue*',
      '─────────────────────────',
      `*${issue.title}*`,
      '',
      `📂 *Category:* ${issue.category || 'General'}`,
      addr ? `📍 *Location:* ${addr}` : null,
      `🔴 *Priority:* ${(issue.priorityBand || 'low').charAt(0).toUpperCase() + (issue.priorityBand || 'low').slice(1)}`,
      '',
      `👉 ${buildShareUrl(issue)}`,
    ];
    return lines.filter(l => l !== null).join('\n');
  };

  const handleCopyLink = async (issue) => {
    const url = buildShareUrl(issue);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const el = document.createElement('textarea');
      el.value = url;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    toast.success('Link copied');
    setSharingIssueId(null);
  };

  const handleWhatsApp = (issue) => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(buildShareText(issue))}`,
      '_blank'
    );
    setSharingIssueId(null);
  };

  const handleTwitter = (issue) => {
    const url = buildShareUrl(issue);
    const addr = issue.location?.address;
    const text = `Civic Issue: ${issue.title} | ${issue.category || 'General'}${addr ? ` | 📍 ${addr}` : ''}`;
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
      '_blank'
    );
    setSharingIssueId(null);
  };

  const generateIssueCard = (issue) => {
    const W = 800, H = 450;
    const PANEL = 240;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    const band = issue.priorityBand || 'low';
    const panelTop  = band === 'high' ? '#991b1b' : band === 'medium' ? '#92400e' : '#14532d';
    const panelBot  = band === 'high' ? '#7f1d1d' : band === 'medium' ? '#78350f' : '#052e16';
    const accentHex = band === 'high' ? '#f87171' : band === 'medium' ? '#fb923c' : '#4ade80';
    const chipBg    = band === 'high' ? 'rgba(248,113,113,0.18)' : band === 'medium' ? 'rgba(251,146,60,0.18)' : 'rgba(74,222,128,0.18)';

    const pill = (x, y, w, h, r, fill) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
      ctx.arcTo(x + w, y, x + w, y + r, r); ctx.lineTo(x + w, y + h - r);
      ctx.arcTo(x + w, y + h, x + w - r, y + h, r); ctx.lineTo(x + r, y + h);
      ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r);
      ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
    };

    // ── Dark background ──
    ctx.fillStyle = '#0d0d1f'; ctx.fillRect(0, 0, W, H);

    // ── Left accent panel ──
    const pg = ctx.createLinearGradient(0, 0, 0, H);
    pg.addColorStop(0, panelTop); pg.addColorStop(1, panelBot);
    ctx.fillStyle = pg; ctx.fillRect(0, 0, PANEL, H);

    // ── Giant "UP" watermark inside panel ──
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.font = 'bold 200px Arial, sans-serif';
    ctx.fillText('UP', PANEL / 2, H + 20);

    // ── Three dot accent top of panel ──
    [36, 56, 76].forEach(y => {
      ctx.beginPath(); ctx.arc(PANEL / 2, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fill();
    });

    // ── Priority vertical text (panel center) ──
    const prioText = (band.charAt(0).toUpperCase() + band.slice(1) + ' Priority').toUpperCase();
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 12px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.translate(PANEL / 2, H / 2 + 10);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(prioText, 0, 0);
    ctx.restore();

    // ── UrbanPulse branding (panel bottom) ──
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText('UrbanPulse', PANEL / 2, H - 26);
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.font = '10px Arial, sans-serif';
    ctx.fillText('urbanpulse.app', PANEL / 2, H - 10);

    // ── Thin separator line ──
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(PANEL, 0); ctx.lineTo(PANEL, H); ctx.stroke();

    // ── Content area ──
    ctx.textAlign = 'left';
    const cx = PANEL + 44;
    const cw = W - cx - 36;

    // Issue type label
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.fillText('CIVIC  ISSUE  REPORT', cx, 32);

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px Arial, sans-serif';
    const words = (issue.title || '').split(' ');
    let line = '', ty = 105;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > cw && line) {
        ctx.fillText(line, cx, ty); line = word; ty += 60;
        if (ty > 165) { ctx.fillText(line + '…', cx, ty); line = ''; break; }
      } else line = test;
    }
    if (line) ctx.fillText(line, cx, ty);

    // Accent underline
    const lg = ctx.createLinearGradient(cx, 0, cx + 200, 0);
    lg.addColorStop(0, accentHex); lg.addColorStop(1, 'transparent');
    ctx.strokeStyle = lg; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, ty + 14); ctx.lineTo(cx + 220, ty + 14); ctx.stroke();

    // Priority pill
    const prioLabel = '▲  ' + band.charAt(0).toUpperCase() + band.slice(1) + ' Priority';
    ctx.font = 'bold 14px Arial, sans-serif';
    const pw = ctx.measureText(prioLabel).width + 26;
    pill(cx, ty + 28, pw, 30, 15, chipBg);
    ctx.fillStyle = accentHex;
    ctx.fillText(prioLabel, cx + 13, ty + 48);

    // Info rows
    const infoStart = ty + 80;
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.font = '14px Arial, sans-serif';

    ctx.fillText('⚡  Status: ' + (issue.status || 'Open'), cx, infoStart);
    if (issue.location?.address) {
      const addr = issue.location.address.length > 52
        ? issue.location.address.slice(0, 52) + '…' : issue.location.address;
      ctx.fillText('📍  ' + addr, cx, infoStart + 26);
    }

    // URL bottom
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.font = '11px monospace';
    ctx.fillText(buildShareUrl(issue), cx, H - 14);

    return canvas.toDataURL('image/png');
  };

  const handleShareCard = async (issue) => {
    try {
      const dataUrl = generateIssueCard(issue);
      // Try native share sheet (works on mobile Chrome/Safari)
      if (navigator.canShare) {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        const file = new File([blob], 'urbanpulse-issue.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: issue.title });
          setSharingIssueId(null);
          return;
        }
      }
      // Desktop fallback: download
      const a = document.createElement('a');
      a.href = dataUrl; a.download = `issue-card-${issue._id || issue.id}.png`;
      a.click(); toast.success('Card downloaded!');
    } catch (err) {
      if (err?.name !== 'AbortError') toast.error('Failed to generate card');
    }
    setSharingIssueId(null);
  };

  // ── Render ─────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Community Issues</h1>
      <div className="flex items-center justify-end">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={sortByPriority}
            onChange={(e) => setSortByPriority(e.target.checked)}
          />
          Sort by priority
        </label>
      </div>

      {loading ? (
        <div className="text-center py-8">Loading issues...</div>
      ) : issues.length === 0 ? (
        <div className="text-center py-8 text-gray-500">No issues found.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {issues.map((issue) => {
            const issueId = issue._id || issue.id;
            const band    = issue.priorityBand || 'low';
            const score   = issue.mlPriorityScore ?? issue.severityScore ?? 0;
            const linked  = issue.linkedEvents || [];

            return (
              <div key={issueId}
                ref={el => { cardRefs.current[issueId] = el; }}
                className={`bg-white rounded-lg shadow-md p-6 ${borderForPriority(band)} flex flex-col transition-shadow duration-300${highlightedId === issueId ? ' ring-2 ring-indigo-500 ring-offset-2 shadow-lg' : ''}`}>

                {/* Title + description */}
                <h3 className="text-lg font-semibold text-gray-900 mb-2">{issue.title}</h3>
                <p className="text-gray-600 text-sm mb-4 line-clamp-3">{issue.description}</p>

                {/* Status + priority */}
                <div className="flex items-center justify-between mb-3 text-xs">
                  <div className="text-gray-500">Status: {issue.status || 'Open'}</div>
                  <span className={`px-2 py-0.5 rounded-full font-medium ${badgeForPriority(band)}`}>
                    {band.charAt(0).toUpperCase() + band.slice(1)} · {score}
                  </span>
                </div>

                {/* Location preview */}
                {issue.location?.address && (
                  <div className="flex items-center gap-1 text-xs text-gray-400 mb-3">
                    <MapPin size={11} />
                    <span className="truncate">{issue.location.address}</span>
                  </div>
                )}

                {/* Linked events chips */}
                {linked.length > 0 && (
                  <div className="mb-3">
                    <p className="text-xs font-medium text-gray-500 mb-1 flex items-center gap-1">
                      <Calendar size={11} /> Linked Events
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {linked.map((ev) => {
                        const evId    = ev._id || ev;
                        const evTitle = ev.title || 'Event';
                        return (
                          <span key={evId}
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs">
                            <Calendar size={10} />
                            {evTitle}
                            {canUnlink(issue) && (
                              <button
                                onClick={() => handleUnlinkEvent(issueId, evId)}
                                className="ml-0.5 text-blue-400 hover:text-red-500 transition-colors"
                                title="Unlink event">
                                <X size={10} />
                              </button>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Action row: Link Event + Share */}
                <div className="mt-auto pt-3 border-t border-gray-100 flex items-center gap-3">

                  {/* Link Event dropdown */}
                  {canLink() && (
                    <div className="relative"
                      ref={linkingIssueId === issueId ? dropdownRef : null}>
                      <button
                        onClick={() => {
                          fetchEvents();
                          setSharingIssueId(null);
                          setLinkingIssueId(prev => prev === issueId ? null : issueId);
                        }}
                        className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium">
                        <Link2 size={12} /> Link Event
                      </button>

                      {linkingIssueId === issueId && (
                        <div className="absolute z-20 mt-1 w-56 bg-white border border-gray-200 rounded-lg shadow-lg">
                          {unlinkableEvents(issue).length === 0 ? (
                            <p className="px-3 py-2 text-xs text-gray-500">
                              {events.length === 0
                                ? 'Loading events…'
                                : 'All events already linked or none available.'}
                            </p>
                          ) : (
                            <ul className="max-h-48 overflow-y-auto">
                              {unlinkableEvents(issue).map((ev) => (
                                <li key={ev._id || ev.id}>
                                  <button
                                    className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 text-gray-700"
                                    onClick={() => handleLinkEvent(issueId, ev._id || ev.id)}>
                                    <span className="font-medium">{ev.title}</span>
                                    {ev.startDate && (
                                      <span className="text-gray-400 ml-1">
                                        · {new Date(ev.startDate).toLocaleDateString()}
                                      </span>
                                    )}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Share dropdown */}
                  <div className="relative ml-auto"
                    ref={sharingIssueId === issueId ? shareRef : null}>
                    <button
                      onClick={() => {
                        setLinkingIssueId(null);
                        setSharingIssueId(prev => prev === issueId ? null : issueId);
                      }}
                      className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 font-medium">
                      <Share2 size={12} /> Share
                    </button>

                    {sharingIssueId === issueId && (
                      <div className="absolute right-0 z-20 mt-1 w-64 bg-white border border-gray-200 rounded-xl shadow-lg p-3">

                        {/* Preview */}
                        <div className="mb-3 pb-2 border-b border-gray-100">
                          <p className="text-xs font-semibold text-gray-800 line-clamp-1">{issue.title}</p>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className="text-xs px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded font-medium">
                              {issue.category || 'General'}
                            </span>
                            {issue.location?.address && (
                              <span className="text-xs text-gray-400 flex items-center gap-0.5 truncate max-w-[160px]">
                                <MapPin size={9} />
                                {issue.location.address}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Options */}
                        <div className="space-y-1.5">
                          <button
                            onClick={() => handleShareCard(issue)}
                            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition font-medium">
                            <ImageDown size={13} />
                            Share Card
                          </button>
                          <button
                            onClick={() => handleCopyLink(issue)}
                            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-700 hover:bg-gray-50 rounded-lg border border-gray-200 transition">
                            <Copy size={13} className="text-gray-400" />
                            Copy link
                          </button>
                          <button
                            onClick={() => handleWhatsApp(issue)}
                            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white bg-green-500 hover:bg-green-600 rounded-lg transition font-medium">
                            <MessageCircle size={13} />
                            Share on WhatsApp
                          </button>
                          <button
                            onClick={() => handleTwitter(issue)}
                            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white bg-black hover:bg-gray-800 rounded-lg transition font-medium">
                            <span className="font-bold text-sm leading-none">𝕏</span>
                            Share on X (Twitter)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Issues;
