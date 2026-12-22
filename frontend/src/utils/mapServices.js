/**
 * Free, zero-API-key geocoding, autocomplete & routing helpers
 * powered by OpenStreetMap Nominatim + OSRM driving router.
 */

export async function searchPlaces(query, signal) {
  const q = (query || '').trim();
  if (q.length < 3) return [];

  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    signal,
    headers: {
      Accept: 'application/json',
    },
  });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const rows = await res.json();
  if (!Array.isArray(rows)) return [];

  return rows.map((item) => ({
    id: String(item.place_id),
    label: item.display_name,
    shortName:
      item.name ||
      item.address?.road ||
      item.address?.suburb ||
      item.address?.city ||
      item.display_name.split(',')[0],
    lat: Number(item.lat),
    lng: Number(item.lon),
    type: item.type ? String(item.type).replace(/_/g, ' ') : 'place',
  }));
}

export async function reverseGeocodeOsm(lat, lng) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });
  if (!res.ok) throw new Error(`Reverse geocode failed (${res.status})`);
  const data = await res.json();
  return data.display_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

function formatDistance(meters) {
  if (meters == null || Number.isNaN(meters)) return '';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatDuration(seconds) {
  if (seconds == null || Number.isNaN(seconds)) return '';
  const totalMins = Math.max(1, Math.round(seconds / 60));
  if (totalMins < 60) return `${totalMins} min${totalMins === 1 ? '' : 's'}`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

export async function calculateOsrmRoute(origin, dest, signal) {
  const coords = `${origin.lng},${origin.lat};${dest.lng},${dest.lat}`;
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
  const res = await fetch(url, {
    signal,
    headers: {
      Accept: 'application/json',
    },
  });
  if (!res.ok) throw new Error(`Routing failed (${res.status})`);
  const data = await res.json();
  const route = data?.routes?.[0];
  if (!route || !route.geometry?.coordinates) {
    throw new Error('No driving route found');
  }

  // Convert GeoJSON [lng, lat] pairs to Leaflet [lat, lng]
  const path = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
  return {
    path,
    distanceMeters: route.distance,
    durationSeconds: route.duration,
    distanceText: formatDistance(route.distance),
    durationText: formatDuration(route.duration),
  };
}
