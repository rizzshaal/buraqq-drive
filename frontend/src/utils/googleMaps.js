/**
 * Dynamic Google Maps JavaScript API loader & helpers.
 * API key is strictly read from import.meta.env.VITE_GOOGLE_MAPS_API_KEY (never hardcoded).
 */

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

let loadPromise = null;
let authFailed = false;

export function hasGoogleMapsApiKey() {
  return Boolean(GOOGLE_MAPS_API_KEY);
}

export function loadGoogleMaps() {
  if (!GOOGLE_MAPS_API_KEY) {
    return Promise.reject(
      new Error('MISSING_API_KEY')
    );
  }
  if (authFailed) {
    return Promise.reject(new Error('AUTH_FAILURE'));
  }
  if (window.google?.maps?.places) {
    return Promise.resolve(window.google.maps);
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = new Promise((resolve, reject) => {
    const prevAuthFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      authFailed = true;
      loadPromise = null;
      if (typeof prevAuthFailure === 'function') prevAuthFailure();
      reject(new Error('AUTH_FAILURE'));
    };

    const callbackName = `__buraqqGoogleMapsInit_${Date.now()}`;
    window[callbackName] = () => {
      delete window[callbackName];
      if (window.google?.maps?.places) {
        resolve(window.google.maps);
      } else {
        loadPromise = null;
        reject(new Error('LOAD_FAILED'));
      }
    };

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      GOOGLE_MAPS_API_KEY
    )}&libraries=places&v=weekly&callback=${callbackName}`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      delete window[callbackName];
      loadPromise = null;
      reject(new Error('LOAD_FAILED'));
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}

export function reverseGeocode(maps, lat, lng) {
  return new Promise((resolve, reject) => {
    const geocoder = new maps.Geocoder();
    geocoder.geocode({ location: { lat, lng } }, (results, status) => {
      if (status === 'OK' && results && results[0]) {
        resolve(results[0].formatted_address);
      } else {
        reject(new Error(`Reverse geocoding failed: ${status}`));
      }
    });
  });
}

export function calculateDrivingRoute(maps, origin, destination) {
  return new Promise((resolve, reject) => {
    const service = new maps.DirectionsService();
    service.route(
      {
        origin,
        destination,
        travelMode: maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === 'OK' && result?.routes?.[0]?.legs?.[0]) {
          const leg = result.routes[0].legs[0];
          resolve({
            result,
            distanceText: leg.distance?.text || '',
            durationText: leg.duration?.text || '',
            distanceMeters: leg.distance?.value ?? null,
            durationSeconds: leg.duration?.value ?? null,
            startLocation: leg.start_location
              ? { lat: leg.start_location.lat(), lng: leg.start_location.lng() }
              : null,
            endLocation: leg.end_location
              ? { lat: leg.end_location.lat(), lng: leg.end_location.lng() }
              : null,
          });
        } else {
          reject(new Error(`Directions request failed: ${status}`));
        }
      }
    );
  });
}

/* Dark obsidian & slate Google Map style matching Buraqq Drive */
export const BURAQQ_DARK_MAP_STYLES = [
  { elementType: 'geometry', stylers: [{ color: '#10151C' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0B0F14' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#A4AEBC' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#F3F5F8' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#737F90' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#151E1D' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1D2530' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#0B0F14' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#2B3442' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#F3F5F8' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#151B24' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#080C10' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#737F90' }] },
];
