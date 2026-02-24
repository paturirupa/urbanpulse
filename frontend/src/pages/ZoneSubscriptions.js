import React, { useEffect, useState } from 'react';
import api from '../services/api';
import toast from 'react-hot-toast';

// ── Zone card ─────────────────────────────────────────────────────────────────
const ZoneCard = ({ zone, onToggle, loading }) => (
  <div className={`relative bg-white rounded-xl border-2 transition-all duration-200 p-5 flex flex-col gap-3
    ${zone.subscribed
      ? 'border-blue-500 shadow-md shadow-blue-100'
      : 'border-gray-100 shadow hover:border-blue-200 hover:shadow-md'}`}
  >
    {/* Subscribed badge */}
    {zone.subscribed && (
      <span className="absolute top-3 right-3 text-xs bg-blue-500 text-white font-semibold px-2 py-0.5 rounded-full">
        Subscribed
      </span>
    )}

    <div className="flex items-center gap-3">
      <span className="text-3xl leading-none">{zone.emoji}</span>
      <div>
        <h3 className="font-semibold text-gray-900 text-sm leading-tight">{zone.name}</h3>
        <p className="text-xs text-gray-400 mt-0.5">{zone.desc}</p>
      </div>
    </div>

    <button
      onClick={() => onToggle(zone)}
      disabled={loading === zone.id}
      className={`w-full py-2 rounded-lg text-sm font-medium transition-colors
        ${zone.subscribed
          ? 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-200'
          : 'bg-blue-50 text-blue-600 hover:bg-blue-100 border border-blue-200'
        }
        disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      {loading === zone.id
        ? 'Updating...'
        : zone.subscribed ? 'Unsubscribe' : 'Subscribe'}
    </button>
  </div>
);

// ── Main page ─────────────────────────────────────────────────────────────────
const ZoneSubscriptions = () => {
  const [zones,   setZones]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(null); // zone id being toggled

  useEffect(() => {
    api.get('/subscriptions')
      .then(res => {
        if (res.data.success) setZones(res.data.data.zones);
      })
      .catch(() => toast.error('Failed to load zone subscriptions'))
      .finally(() => setLoading(false));
  }, []);

  const handleToggle = async (zone) => {
    setToggling(zone.id);
    try {
      if (zone.subscribed) {
        await api.delete(`/subscriptions/${zone.id}`);
        toast.success(`Unsubscribed from ${zone.name}`);
      } else {
        await api.post(`/subscriptions/${zone.id}`);
        toast.success(`Subscribed to ${zone.name} — you'll get email alerts for new issues!`);
      }
      setZones(prev =>
        prev.map(z => z.id === zone.id ? { ...z, subscribed: !z.subscribed } : z)
      );
    } catch {
      toast.error('Failed to update subscription. Please try again.');
    } finally {
      setToggling(null);
    }
  };

  const subscribedCount = zones.filter(z => z.subscribed).length;

  return (
    <div className="max-w-4xl mx-auto space-y-6 py-6 px-4">

      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-xl p-6 text-white shadow-md">
        <h1 className="text-2xl font-bold">Zone Subscriptions</h1>
        <p className="text-blue-100 mt-1 text-sm">
          Subscribe to Hyderabad zones — get an email whenever a new issue is reported there.
        </p>
      </div>

      {/* Status bar */}
      <div className="bg-white rounded-xl shadow border border-gray-100 px-5 py-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-700">
            {subscribedCount === 0
              ? 'No zones subscribed yet'
              : `Subscribed to ${subscribedCount} zone${subscribedCount > 1 ? 's' : ''}`}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">
            Email notifications sent when issues are reported in your zones
          </p>
        </div>
        {subscribedCount > 0 && (
          <div className="flex gap-1 flex-wrap justify-end max-w-xs">
            {zones.filter(z => z.subscribed).map(z => (
              <span key={z.id} className="text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">
                {z.emoji} {z.name}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Zone grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400">
          <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-blue-500 mr-3" />
          Loading zones...
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {zones.map(zone => (
            <ZoneCard
              key={zone.id}
              zone={zone}
              onToggle={handleToggle}
              loading={toggling}
            />
          ))}
        </div>
      )}

      {/* Info note */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
        <strong>Note:</strong> Notifications are sent to your registered email address.
        Make sure email notifications are enabled in your profile preferences.
        Issues outside the defined zone boundaries will not trigger alerts.
      </div>

    </div>
  );
};

export default ZoneSubscriptions;
