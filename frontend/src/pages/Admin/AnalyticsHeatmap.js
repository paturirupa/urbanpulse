
import React, { useEffect } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
// Load leaflet.heat after leaflet so `L` is available for the plugin
import 'leaflet.heat';

const HYDERABAD_CENTER = [17.385044, 78.486671];


// Custom HeatmapLayer for react-leaflet v4 and React 18
function HeatmapLayer({ points, ...options }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const layer = L.heatLayer(points, options).addTo(map);
    return () => {
      map.removeLayer(layer);
    };
  }, [map, points, options]);
  return null;
}

const AnalyticsHeatmap = ({ issues }) => {
  // Prepare heatmap points: [lat, lng, intensity]
  const points = issues
    .filter(issue => issue.location && Array.isArray(issue.location.coordinates) && issue.location.coordinates.length === 2)
    .map(issue => [issue.location.coordinates[1], issue.location.coordinates[0], 1]);

  return (
    <div className="bg-white rounded-lg shadow p-4 mt-8">
      <h2 className="text-lg font-semibold mb-2">Hotspot Heatmap (Hyderabad)</h2>
      <MapContainer center={HYDERABAD_CENTER} zoom={12} style={{ height: 400, width: '100%' }}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <HeatmapLayer
          points={points}
          radius={25}
          blur={20}
          max={1}
        />
      </MapContainer>
    </div>
  );
};

export default AnalyticsHeatmap;
