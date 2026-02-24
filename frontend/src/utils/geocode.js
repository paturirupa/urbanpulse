// utils/geocode.js
// Simple geocoding using OpenStreetMap Nominatim API
export async function geocodeAddress(address) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Failed to geocode address');
  const data = await response.json();
  if (data.length === 0) throw new Error('No coordinates found for address');
  return {
    lat: parseFloat(data[0].lat),
    lon: parseFloat(data[0].lon)
  };
}
