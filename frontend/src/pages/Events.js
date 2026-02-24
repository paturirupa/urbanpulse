import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, MapPin, Users, Clock, Settings, AlertTriangle, Share2, Copy, MessageCircle, ImageDown } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';

const EVENT_COLORS = [
  'from-violet-500 to-purple-600',
  'from-blue-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-rose-500 to-pink-600',
  'from-amber-500 to-orange-500',
  'from-cyan-500 to-blue-500',
];

const Events = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [sharingEventId, setSharingEventId] = useState(null);
  const [highlightedId, setHighlightedId] = useState(() => searchParams.get('id'));
  const shareRef = useRef(null);
  const cardRefs = useRef({});

  const fetchEvents = async (page = 1) => {
    try {
      setLoading(true);
      const response = await api.get(`/events?page=${page}&limit=12`);
      if (response.data.success) {
        setEvents(response.data.data.events);
        setTotalPages(response.data.data.pagination.total);
        setCurrentPage(page);
      }
    } catch (error) {
      console.error('Error fetching events:', error);
      toast.error('Failed to fetch events');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchEvents(); }, []);

  // Close share dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (shareRef.current && !shareRef.current.contains(e.target)) {
        setSharingEventId(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Scroll to and highlight the shared event
  useEffect(() => {
    if (!highlightedId || loading) return;
    const el = cardRefs.current[highlightedId];
    if (el) {
      setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
      const t = setTimeout(() => setHighlightedId(null), 3000);
      return () => clearTimeout(t);
    }
  }, [events, highlightedId, loading]);

  const handleRSVP = async (eventId, status) => {
    try {
      const response = await api.post(`/events/${eventId}/rsvp`, { status });
      if (response.data.success) {
        toast.success('RSVP updated successfully');
        fetchEvents(currentPage);
      }
    } catch (error) {
      console.error('Error updating RSVP:', error);
      toast.error('Failed to update RSVP');
    }
  };

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('en-IN', {
      weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
    });

  const formatTime = (dateString) =>
    new Date(dateString).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  // ── Share ──────────────────────────────────────────────────────
  const buildShareUrl = (event) =>
    `${window.location.origin}/events?id=${event.id || event._id}`;

  const buildShareText = (event) => {
    const lines = [
      '📅 *UrbanPulse — Community Event*',
      '─────────────────────────',
      `*${event.title}*`,
      '',
      `📂 *Category:* ${event.category || 'Community'}`,
      event.location?.address ? `📍 *Location:* ${event.location.address}` : null,
      event.startDate ? `🗓️ *Date:* ${formatDate(event.startDate)} at ${formatTime(event.startDate)}` : null,
      event.isFree ? '🎟️ *Entry:* Free' : `🎟️ *Entry:* ₹${event.price}`,
      '',
      `👉 ${buildShareUrl(event)}`,
    ];
    return lines.filter(l => l !== null).join('\n');
  };

  const handleCopyLink = async (event) => {
    const url = buildShareUrl(event);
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
    setSharingEventId(null);
  };

  const handleWhatsApp = (event) => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(buildShareText(event))}`,
      '_blank'
    );
    setSharingEventId(null);
  };

  const handleTwitter = (event) => {
    const url = buildShareUrl(event);
    const text = `${event.title} | ${event.category || 'Community Event'}${event.location?.address ? ` | 📍 ${event.location.address}` : ''}`;
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
      '_blank'
    );
    setSharingEventId(null);
  };

  const generateEventCard = (event) => {
    const W = 800, H = 450;
    const PANEL = 240;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    const pill = (x, y, w, h, r, fill) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
      ctx.arcTo(x + w, y, x + w, y + r, r); ctx.lineTo(x + w, y + h - r);
      ctx.arcTo(x + w, y + h, x + w - r, y + h, r); ctx.lineTo(x + r, y + h);
      ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r);
      ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
    };

    // ── Dark background (right area) ──
    ctx.fillStyle = '#0d0d1f'; ctx.fillRect(0, 0, W, H);

    // ── Left accent panel ──
    const pg = ctx.createLinearGradient(0, 0, 0, H);
    pg.addColorStop(0, '#4338ca'); pg.addColorStop(1, '#6d28d9');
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

    // ── Category vertical text (panel center) ──
    const cat = (event.category || 'Community').toUpperCase();
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 12px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.translate(PANEL / 2, H / 2 + 10);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(cat, 0, 0);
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

    // Event type label
    ctx.fillStyle = '#818cf8';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.letterSpacing = '2px';
    ctx.fillText('COMMUNITY  EVENT', cx, 32);

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px Arial, sans-serif';
    const words = (event.title || '').split(' ');
    let line = '', ty = 105;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > cw && line) {
        ctx.fillText(line, cx, ty); line = word; ty += 60;
        if (ty > 165) { ctx.fillText(line + '…', cx, ty); line = ''; break; }
      } else line = test;
    }
    if (line) ctx.fillText(line, cx, ty);

    // Indigo accent underline
    const lineGrad = ctx.createLinearGradient(cx, 0, cx + 200, 0);
    lineGrad.addColorStop(0, '#6366f1'); lineGrad.addColorStop(1, 'transparent');
    ctx.strokeStyle = lineGrad; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, ty + 14); ctx.lineTo(cx + 220, ty + 14); ctx.stroke();

    // Price / entry pill
    const isFree = event.isFree;
    const priceLabel = isFree ? '✦  FREE ENTRY' : `₹${event.price}`;
    ctx.font = 'bold 14px Arial, sans-serif';
    const pw = ctx.measureText(priceLabel).width + 26;
    pill(cx, ty + 28, pw, 30, 15, isFree ? 'rgba(74,222,128,0.18)' : 'rgba(251,191,36,0.18)');
    ctx.fillStyle = isFree ? '#86efac' : '#fde68a';
    ctx.fillText(priceLabel, cx + 13, ty + 48);

    // Info rows
    const infoStart = ty + 80;
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.font = '14px Arial, sans-serif';

    if (event.startDate) {
      ctx.fillText(
        '🗓  ' + formatDate(event.startDate) + '   ·   ' + formatTime(event.startDate),
        cx, infoStart
      );
    }
    if (event.location?.address) {
      const addr = event.location.address.length > 52
        ? event.location.address.slice(0, 52) + '…' : event.location.address;
      ctx.fillText('📍  ' + addr, cx, infoStart + 26);
    }

    // URL bottom
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.font = '11px monospace';
    ctx.fillText(buildShareUrl(event), cx, H - 14);

    return canvas.toDataURL('image/png');
  };

  const handleShareCard = async (event) => {
    try {
      const dataUrl = generateEventCard(event);
      // Try native share sheet (works on mobile Chrome/Safari)
      if (navigator.canShare) {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        const file = new File([blob], 'urbanpulse-event.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: event.title });
          setSharingEventId(null);
          return;
        }
      }
      // Desktop fallback: download
      const a = document.createElement('a');
      a.href = dataUrl; a.download = `event-card-${event.id || event._id}.png`;
      a.click(); toast.success('Card downloaded!');
    } catch (err) {
      if (err?.name !== 'AbortError') toast.error('Failed to generate card');
    }
    setSharingEventId(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-indigo-50 py-6 px-4">
      <div className="max-w-6xl mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="inline-flex items-center gap-2 bg-indigo-100 text-indigo-700 rounded-full px-4 py-1 text-xs font-semibold uppercase tracking-wider mb-2">
              <Calendar size={13} /> Community Events
            </div>
            <h1 className="text-3xl font-extrabold text-gray-900">Upcoming Events</h1>
            <p className="text-gray-500 text-sm mt-1">Discover and join upcoming community events in your area</p>
          </div>
          {user?.role === 'admin' && (
            <button
              onClick={() => navigate('/admin/events')}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 font-medium rounded-xl shadow-sm hover:bg-gray-50 transition text-sm"
            >
              <Settings size={15} /> Manage Events
            </button>
          )}
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-white rounded-2xl shadow-sm overflow-hidden animate-pulse">
                <div className="h-2 bg-gray-200" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-gray-200 rounded w-3/4" />
                  <div className="h-3 bg-gray-200 rounded w-full" />
                  <div className="h-3 bg-gray-200 rounded w-2/3" />
                  <div className="h-8 bg-gray-200 rounded-lg mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-2xl shadow-sm border border-gray-100">
            <div className="text-6xl mb-4">📅</div>
            <h3 className="text-xl font-semibold text-gray-700 mb-2">No Events Yet</h3>
            <p className="text-gray-500">Check back later for upcoming community events.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {events.map((event, idx) => {
                const eventId = event.id || event._id;
                return (
                  <div
                    key={eventId}
                    ref={el => { cardRefs.current[eventId] = el; }}
                    className={`bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 flex flex-col${highlightedId === eventId ? ' ring-2 ring-indigo-500 ring-offset-2 shadow-lg' : ''}`}
                  >
                    <div className={`bg-gradient-to-r ${EVENT_COLORS[idx % EVENT_COLORS.length]} h-2 rounded-t-2xl`} />
                    <div className="p-5 flex flex-col flex-1">
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <h3 className="text-base font-bold text-gray-900 leading-tight line-clamp-2 flex-1">
                          {event.title}
                        </h3>
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
                          event.isFree ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                        }`}>
                          {event.isFree ? 'Free' : `₹${event.price}`}
                        </span>
                      </div>
                      <p className="text-gray-500 text-sm mb-4 line-clamp-2 flex-1">{event.description}</p>

                      <div className="space-y-2 mb-4 pt-3 border-t border-gray-50">
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          <Calendar size={14} className="text-indigo-400 shrink-0" />
                          <span className="truncate">{formatDate(event.startDate)}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          <Clock size={14} className="text-indigo-400 shrink-0" />
                          <span>{formatTime(event.startDate)}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          <MapPin size={14} className="text-indigo-400 shrink-0" />
                          <span className="truncate">{event.location.address}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          <Users size={14} className="text-indigo-400 shrink-0" />
                          <span>{event.attendeeCount} attending</span>
                        </div>
                      </div>

                      {/* Linked issues chips */}
                      {event.linkedIssues && event.linkedIssues.length > 0 && (
                        <div className="mb-4">
                          <p className="text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1">
                            <AlertTriangle size={11} className="text-orange-400" /> Related Issues
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {event.linkedIssues.map((issue) => {
                              const issueId = issue._id || issue;
                              const issueTitle = issue.title || 'Issue';
                              const statusColor = issue.status === 'Resolved'
                                ? 'bg-green-50 text-green-700 border-green-200'
                                : issue.status === 'In Progress'
                                  ? 'bg-orange-50 text-orange-700 border-orange-200'
                                  : 'bg-red-50 text-red-700 border-red-200';
                              return (
                                <span key={issueId}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 border rounded-full text-xs ${statusColor}`}>
                                  <AlertTriangle size={9} />
                                  {issueTitle}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* RSVP button */}
                      <button
                        onClick={() => handleRSVP(eventId, 'attending')}
                        className={`w-full py-2.5 rounded-xl font-semibold text-sm bg-gradient-to-r ${EVENT_COLORS[idx % EVENT_COLORS.length]} text-white shadow-sm hover:opacity-90 transition mb-2`}
                      >
                        RSVP Now
                      </button>

                      {/* Share row */}
                      <div className="relative flex justify-end"
                        ref={sharingEventId === eventId ? shareRef : null}>
                        <button
                          onClick={() => setSharingEventId(prev => prev === eventId ? null : eventId)}
                          className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 font-medium py-1 px-2 rounded-lg hover:bg-gray-50 transition">
                          <Share2 size={12} /> Share
                        </button>

                        {sharingEventId === eventId && (
                          <div className="absolute bottom-full right-0 mb-1 z-20 w-64 bg-white border border-gray-200 rounded-xl shadow-lg p-3">

                            {/* Preview */}
                            <div className="mb-3 pb-2 border-b border-gray-100">
                              <p className="text-xs font-semibold text-gray-800 line-clamp-1">{event.title}</p>
                              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                <span className="text-xs px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded font-medium capitalize">
                                  {event.category || 'Community'}
                                </span>
                                <span className="text-xs text-gray-400 flex items-center gap-0.5">
                                  <Calendar size={9} />
                                  {formatDate(event.startDate)}
                                </span>
                              </div>
                              {event.location?.address && (
                                <p className="text-xs text-gray-400 flex items-center gap-0.5 mt-1 truncate">
                                  <MapPin size={9} />
                                  {event.location.address}
                                </p>
                              )}
                            </div>

                            {/* Options */}
                            <div className="space-y-1.5">
                              <button
                                onClick={() => handleShareCard(event)}
                                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition font-medium">
                                <ImageDown size={13} />
                                Share Card
                              </button>
                              <button
                                onClick={() => handleCopyLink(event)}
                                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-700 hover:bg-gray-50 rounded-lg border border-gray-200 transition">
                                <Copy size={13} className="text-gray-400" />
                                Copy link
                              </button>
                              <button
                                onClick={() => handleWhatsApp(event)}
                                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white bg-green-500 hover:bg-green-600 rounded-lg transition font-medium">
                                <MessageCircle size={13} />
                                Share on WhatsApp
                              </button>
                              <button
                                onClick={() => handleTwitter(event)}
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

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex justify-center items-center gap-2 mt-10">
                <button
                  onClick={() => fetchEvents(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm"
                >
                  ← Prev
                </button>
                <div className="flex gap-1">
                  {[...Array(Math.min(totalPages, 7))].map((_, i) => (
                    <button
                      key={i}
                      onClick={() => fetchEvents(i + 1)}
                      className={`w-9 h-9 rounded-xl text-sm font-semibold transition ${
                        currentPage === i + 1
                          ? 'bg-indigo-600 text-white shadow'
                          : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => fetchEvents(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm"
                >
                  Next →
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Events;
