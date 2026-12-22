import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  Route,
  X,
} from 'lucide-react';
import {
  BURAQQ_DARK_MAP_STYLES,
  calculateDrivingRoute,
  hasGoogleMapsApiKey,
  loadGoogleMaps,
  reverseGeocode,
} from '../utils/googleMaps';

// Neutral fallback map viewport (used only until GPS or user search sets coordinates)
const DEFAULT_CENTER = { lat: 11.2588, lng: 75.7804 };

export default function GoogleMapsLocationPicker({
  mode = 'pickup', // 'pickup' | 'destination'
  pickupLocation,
  onPickupChange,
  pickupCoords,
  onPickupCoordsChange,
  destination,
  onDestinationChange,
  destinationCoords,
  onDestinationCoordsChange,
  routeInfo,
  onRouteInfoChange,
}) {
  const mapContainerRef = useRef(null);
  const pickupInputRef = useRef(null);
  const destInputRef = useRef(null);

  const mapsApiRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const pickupMarkerRef = useRef(null);
  const destMarkerRef = useRef(null);
  const directionsRendererRef = useRef(null);
  const activeTargetRef = useRef(mode);

  const [mapsReady, setMapsReady] = useState(false);
  const [mapsError, setMapsError] = useState('');
  const [locatingGps, setLocatingGps] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [activePinTarget, setActivePinTarget] = useState(mode);

  useEffect(() => {
    setActivePinTarget(mode);
    activeTargetRef.current = mode;
  }, [mode]);

  useEffect(() => {
    activeTargetRef.current = activePinTarget;
  }, [activePinTarget]);

  const keyConfigured = hasGoogleMapsApiKey();

  const applyCoordinates = useCallback(
    async (target, lat, lng) => {
      const maps = mapsApiRef.current;
      if (target === 'pickup') {
        onPickupCoordsChange({ lat, lng });
      } else {
        onDestinationCoordsChange({ lat, lng });
      }
      if (!maps) return;
      try {
        const address = await reverseGeocode(maps, lat, lng);
        if (target === 'pickup') onPickupChange(address);
        else onDestinationChange(address);
      } catch {
        const fallback = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        if (target === 'pickup') onPickupChange(fallback);
        else onDestinationChange(fallback);
      }
    },
    [onPickupChange, onPickupCoordsChange, onDestinationChange, onDestinationCoordsChange]
  );

  // Initialize Google Map once key is present
  useEffect(() => {
    if (!keyConfigured) {
      setMapsError('missing_key');
      return;
    }

    let cancelled = false;

    loadGoogleMaps()
      .then((maps) => {
        if (cancelled || !mapContainerRef.current) return;
        mapsApiRef.current = maps;

        const initialCenter =
          (mode === 'destination' && destinationCoords) ||
          pickupCoords ||
          DEFAULT_CENTER;

        const map = new maps.Map(mapContainerRef.current, {
          center: initialCenter,
          zoom: pickupCoords || destinationCoords ? 14 : 12,
          styles: BURAQQ_DARK_MAP_STYLES,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: true,
        });
        mapInstanceRef.current = map;

        directionsRendererRef.current = new maps.DirectionsRenderer({
          map,
          suppressMarkers: true,
          polylineOptions: {
            strokeColor: '#F01D2D',
            strokeOpacity: 0.92,
            strokeWeight: 4,
          },
        });

        // Allow direct click-on-map to place or adjust active pin
        map.addListener('click', (event) => {
          if (!event.latLng) return;
          applyCoordinates(activeTargetRef.current, event.latLng.lat(), event.latLng.lng());
        });

        setMapsReady(true);
        setMapsError('');
      })
      .catch((err) => {
        if (cancelled) return;
        setMapsError(err.message || 'LOAD_FAILED');
      });

    return () => {
      cancelled = true;
    };
    // Initialize map once per mount/mode container
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyConfigured, applyCoordinates]);

  // Attach Places Autocomplete to Pickup & Destination inputs when mounted
  useEffect(() => {
    if (!mapsReady || !mapsApiRef.current) return;
    const maps = mapsApiRef.current;
    const listeners = [];

    if (pickupInputRef.current) {
      const ac = new maps.places.Autocomplete(pickupInputRef.current, {
        fields: ['formatted_address', 'geometry', 'name'],
      });
      const listener = ac.addListener('place_changed', () => {
        const place = ac.getPlace();
        if (!place?.geometry?.location) return;
        const lat = place.geometry.location.lat();
        const lng = place.geometry.location.lng();
        const label = place.formatted_address || place.name || '';
        onPickupChange(label);
        onPickupCoordsChange({ lat, lng });
        setGeoError('');
        mapInstanceRef.current?.panTo({ lat, lng });
        mapInstanceRef.current?.setZoom(15);
      });
      listeners.push(listener);
    }

    if (destInputRef.current) {
      const ac = new maps.places.Autocomplete(destInputRef.current, {
        fields: ['formatted_address', 'geometry', 'name'],
      });
      const listener = ac.addListener('place_changed', () => {
        const place = ac.getPlace();
        if (!place?.geometry?.location) return;
        const lat = place.geometry.location.lat();
        const lng = place.geometry.location.lng();
        const label = place.formatted_address || place.name || '';
        onDestinationChange(label);
        onDestinationCoordsChange({ lat, lng });
        setRouteError('');
        mapInstanceRef.current?.panTo({ lat, lng });
        mapInstanceRef.current?.setZoom(14);
      });
      listeners.push(listener);
    }

    return () => {
      listeners.forEach((l) => maps.event.removeListener(l));
    };
  }, [mapsReady, mode, onPickupChange, onPickupCoordsChange, onDestinationChange, onDestinationCoordsChange]);

  // Sync draggable Pickup & Destination markers
  useEffect(() => {
    if (!mapsReady || !mapsApiRef.current || !mapInstanceRef.current) return;
    const maps = mapsApiRef.current;
    const map = mapInstanceRef.current;

    if (pickupCoords) {
      if (!pickupMarkerRef.current) {
        pickupMarkerRef.current = new maps.Marker({
          map,
          position: pickupCoords,
          draggable: true,
          title: 'Pickup Location (drag to adjust)',
          label: { text: 'P', color: '#0B0F14', fontWeight: '700', fontSize: '12px' },
          icon: {
            path: maps.SymbolPath.CIRCLE,
            scale: 12,
            fillColor: '#2ECC87',
            fillOpacity: 1,
            strokeColor: '#F3F5F8',
            strokeWeight: 2,
          },
        });
        pickupMarkerRef.current.addListener('dragend', (ev) => {
          if (ev.latLng) applyCoordinates('pickup', ev.latLng.lat(), ev.latLng.lng());
        });
      } else {
        pickupMarkerRef.current.setMap(map);
        pickupMarkerRef.current.setPosition(pickupCoords);
      }
    } else if (pickupMarkerRef.current) {
      pickupMarkerRef.current.setMap(null);
    }

    if (destinationCoords) {
      if (!destMarkerRef.current) {
        destMarkerRef.current = new maps.Marker({
          map,
          position: destinationCoords,
          draggable: true,
          title: 'Destination (drag to adjust)',
          label: { text: 'D', color: '#FFFFFF', fontWeight: '700', fontSize: '12px' },
          icon: {
            path: maps.SymbolPath.CIRCLE,
            scale: 12,
            fillColor: '#F01D2D',
            fillOpacity: 1,
            strokeColor: '#F3F5F8',
            strokeWeight: 2,
          },
        });
        destMarkerRef.current.addListener('dragend', (ev) => {
          if (ev.latLng) applyCoordinates('destination', ev.latLng.lat(), ev.latLng.lng());
        });
      } else {
        destMarkerRef.current.setMap(map);
        destMarkerRef.current.setPosition(destinationCoords);
      }
    } else if (destMarkerRef.current) {
      destMarkerRef.current.setMap(null);
    }

    if (pickupCoords && !destinationCoords) {
      map.panTo(pickupCoords);
      map.setZoom(15);
    } else if (!pickupCoords && destinationCoords) {
      map.panTo(destinationCoords);
      map.setZoom(14);
    }
  }, [mapsReady, pickupCoords, destinationCoords, applyCoordinates]);

  // Calculate & draw driving route whenever both locations change
  useEffect(() => {
    if (!mapsReady || !mapsApiRef.current || !directionsRendererRef.current) return;
    const maps = mapsApiRef.current;
    const renderer = directionsRendererRef.current;

    const origin = pickupCoords || (pickupLocation.trim().length >= 5 ? pickupLocation.trim() : null);
    const dest = destinationCoords || (destination.trim().length >= 5 ? destination.trim() : null);

    if (!origin || !dest) {
      renderer.set('directions', null);
      onRouteInfoChange(null);
      setRouteError('');
      return;
    }

    let cancelled = false;
    setRouteLoading(true);
    setRouteError('');

    const timer = setTimeout(() => {
      calculateDrivingRoute(maps, origin, dest)
        .then((info) => {
          if (cancelled) return;
          renderer.setDirections(info.result);
          onRouteInfoChange({
            distanceText: info.distanceText,
            durationText: info.durationText,
            distanceMeters: info.distanceMeters,
            durationSeconds: info.durationSeconds,
          });
          if (!pickupCoords && info.startLocation) onPickupCoordsChange(info.startLocation);
          if (!destinationCoords && info.endLocation) onDestinationCoordsChange(info.endLocation);
        })
        .catch(() => {
          if (cancelled) return;
          renderer.set('directions', null);
          onRouteInfoChange(null);
          setRouteError('Could not calculate a driving route between these two locations.');
        })
        .finally(() => {
          if (!cancelled) setRouteLoading(false);
        });
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapsReady, pickupCoords, destinationCoords]);

  const handleUseCurrentLocation = () => {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('GPS / Geolocation is not supported by your browser. Please type your pickup address.');
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        onPickupCoordsChange({ lat, lng });
        setActivePinTarget('pickup');

        if (mapsApiRef.current) {
          try {
            const addr = await reverseGeocode(mapsApiRef.current, lat, lng);
            onPickupChange(addr);
          } catch {
            onPickupChange(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
            setGeoError('GPS coordinates detected, but address lookup failed. You can edit the text field or drag the pin.');
          }
          mapInstanceRef.current?.panTo({ lat, lng });
          mapInstanceRef.current?.setZoom(16);
        } else {
          // Even without a Google Maps key, still populate real GPS coords cleanly
          onPickupChange(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
        }
        setLocatingGps(false);
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location permission denied. Please allow location access in your browser or enter your pickup address manually.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError('Unable to determine your GPS position right now. Please enter your pickup address manually.');
        } else if (err.code === err.TIMEOUT) {
          setGeoError('Location detection timed out. Please retry or type your pickup address.');
        } else {
          setGeoError('Could not detect your current location. Please type it manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  return (
    <div className="gmaps-picker">
      {/* Pickup Field (always shown on step 1; shown compactly editable on step 2 too) */}
      <div className="form-group">
        <div className="gmaps-label-row">
          <label htmlFor="gmaps-pickup-input" className="form-label" style={{ marginBottom: 0 }}>
            Pickup Location <span className="required-star">*</span>
          </label>
          <button
            type="button"
            className="btn btn-secondary btn-sm gmaps-gps-btn"
            onClick={handleUseCurrentLocation}
            disabled={locatingGps}
          >
            {locatingGps ? (
              <><Loader2 size={14} className="spin" /> Detecting GPS...</>
            ) : (
              <><Navigation size={14} /> Use Current Location</>
            )}
          </button>
        </div>
        <div className="autocomplete-input-box">
          <Crosshair size={16} className="autocomplete-icon gmaps-icon-pickup" aria-hidden="true" />
          <input
            ref={pickupInputRef}
            id="gmaps-pickup-input"
            type="text"
            className="form-input autocomplete-input"
            placeholder="Enter pickup address, street, or landmark..."
            value={pickupLocation}
            onFocus={() => setActivePinTarget('pickup')}
            onChange={(e) => {
              onPickupChange(e.target.value);
              onPickupCoordsChange(null);
            }}
            required
            minLength={3}
            maxLength={255}
            autoComplete="off"
          />
          {pickupLocation && (
            <button
              type="button"
              className="autocomplete-clear"
              aria-label="Clear pickup location"
              onClick={() => {
                onPickupChange('');
                onPickupCoordsChange(null);
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Destination Field (shown on step 2) */}
      {mode === 'destination' && (
        <div className="form-group">
          <label htmlFor="gmaps-dest-input" className="form-label">
            Destination Location <span className="required-star">*</span>
          </label>
          <div className="autocomplete-input-box">
            <MapPin size={16} className="autocomplete-icon gmaps-icon-dest" aria-hidden="true" />
            <input
              ref={destInputRef}
              id="gmaps-dest-input"
              type="text"
              className="form-input autocomplete-input"
              placeholder="Search city, airport, building, or destination..."
              value={destination}
              onFocus={() => setActivePinTarget('destination')}
              onChange={(e) => {
                onDestinationChange(e.target.value);
                onDestinationCoordsChange(null);
              }}
              required
              minLength={3}
              maxLength={255}
              autoComplete="off"
            />
            {destination && (
              <button
                type="button"
                className="autocomplete-clear"
                aria-label="Clear destination"
                onClick={() => {
                  onDestinationChange('');
                  onDestinationCoordsChange(null);
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* GPS / Route feedback alerts */}
      {geoError && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 0 }}>
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{geoError}</span>
        </div>
      )}

      {routeError && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 0 }}>
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{routeError}</span>
        </div>
      )}

      {/* Route Distance & Travel Time Summary Bar */}
      {(routeLoading || routeInfo) && (
        <div className="gmaps-route-bar" role="status">
          {routeLoading ? (
            <span className="gmaps-route-stat">
              <Loader2 size={15} className="spin" /> Calculating route...
            </span>
          ) : (
            <>
              <span className="gmaps-route-stat">
                <Route size={15} className="gmaps-icon-dest" />
                <strong>{routeInfo.distanceText}</strong>
              </span>
              <span className="gmaps-route-stat">
                <Clock size={15} className="gmaps-icon-pickup" />
                <strong>{routeInfo.durationText}</strong> est. drive
              </span>
            </>
          )}
        </div>
      )}

      {/* Interactive Map Container OR Honest Missing-Key Notice */}
      {mapsError === 'missing_key' ? (
        <div className="gmaps-config-notice" role="status">
          <AlertCircle size={18} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Google Maps API key not configured</strong>
            <p>
              Add <code>VITE_GOOGLE_MAPS_API_KEY</code> to your <code>.env</code> file (with Maps JavaScript API,
              Places API, Geocoding API, and Directions API enabled) and rebuild the frontend to activate the
              interactive map, autocomplete, and route view. You can still type locations manually or use GPS
              coordinates above.
            </p>
          </div>
        </div>
      ) : mapsError ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 0 }}>
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            {mapsError === 'AUTH_FAILURE'
              ? 'Google Maps rejected the API key. Check your HTTP referrer restrictions and enabled APIs (Maps JavaScript, Places, Geocoding, Directions).'
              : 'Could not load Google Maps right now. You can still enter your address manually.'}
          </span>
        </div>
      ) : (
        <div className="gmaps-map-wrap">
          <div className="gmaps-pin-legend">
            <button
              type="button"
              className={`gmaps-pin-chip ${activePinTarget === 'pickup' ? 'active' : ''}`}
              onClick={() => setActivePinTarget('pickup')}
            >
              <span className="gmaps-dot pickup" /> Set Pickup Pin
            </button>
            {mode === 'destination' && (
              <button
                type="button"
                className={`gmaps-pin-chip ${activePinTarget === 'destination' ? 'active' : ''}`}
                onClick={() => setActivePinTarget('destination')}
              >
                <span className="gmaps-dot dest" /> Set Destination Pin
              </button>
            )}
          </div>
          <div ref={mapContainerRef} className="gmaps-canvas" aria-label="Interactive Google Map" />
          <p className="form-hint" style={{ marginTop: '0.45rem' }}>
            Tap the map or drag a marker to fine-tune the exact pin.
          </p>
        </div>
      )}
    </div>
  );
}
