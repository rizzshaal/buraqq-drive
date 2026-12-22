import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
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
  calculateOsrmRoute,
  reverseGeocodeOsm,
  searchPlaces,
} from '../utils/mapServices';

// Neutral default center used only until GPS or user search sets coordinates
const DEFAULT_CENTER = [11.2588, 75.7804];

function createPinIcon(label, bgColor, textColor) {
  return L.divIcon({
    className: 'buraqq-leaflet-pin-wrap',
    html: `<div class="buraqq-leaflet-pin" style="background:${bgColor};color:${textColor};">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function PlaceSearchInput({
  id,
  label,
  value,
  onChange,
  onSelectPlace,
  onFocus,
  placeholder,
  iconType = 'pickup',
  required = false,
  headerRight = null,
}) {
  const wrapRef = useRef(null);
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [searchError, setSearchError] = useState('');
  const suppressNextRef = useRef(false);

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    if (suppressNextRef.current) {
      suppressNextRef.current = false;
      return undefined;
    }
    const q = (value || '').trim();
    if (!open || q.length < 3) {
      setResults([]);
      setSearching(false);
      setSearchError('');
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      setSearchError('');
      searchPlaces(q, controller.signal)
        .then((list) => {
          setResults(list);
          if (list.length === 0) setSearchError('No matching places found.');
        })
        .catch((err) => {
          if (err.name !== 'AbortError') {
            setSearchError('Could not fetch suggestions right now. You can still type or tap the map.');
          }
        })
        .finally(() => setSearching(false));
    }, 380);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, open]);

  const handleChoose = (item) => {
    suppressNextRef.current = true;
    setOpen(false);
    setResults([]);
    setSearchError('');
    onSelectPlace(item);
  };

  return (
    <div className="form-group autocomplete-wrap" ref={wrapRef}>
      <div className="gmaps-label-row">
        <label htmlFor={id} className="form-label" style={{ marginBottom: 0 }}>
          {label} {required && <span className="required-star">*</span>}
        </label>
        {headerRight}
      </div>
      <div className="autocomplete-input-box">
        {iconType === 'pickup' ? (
          <Crosshair size={16} className="autocomplete-icon gmaps-icon-pickup" aria-hidden="true" />
        ) : (
          <MapPin size={16} className="autocomplete-icon gmaps-icon-dest" aria-hidden="true" />
        )}
        <input
          id={id}
          type="text"
          className="form-input autocomplete-input"
          placeholder={placeholder}
          value={value}
          onFocus={() => {
            setOpen(true);
            onFocus?.();
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          required={required}
          minLength={3}
          maxLength={255}
          autoComplete="off"
        />
        {searching ? (
          <span className="autocomplete-clear" style={{ pointerEvents: 'none' }}>
            <Loader2 size={14} className="spin" />
          </span>
        ) : (
          value && (
            <button
              type="button"
              className="autocomplete-clear"
              aria-label={`Clear ${label}`}
              onClick={() => {
                onChange('');
                setResults([]);
                setOpen(true);
              }}
            >
              <X size={15} />
            </button>
          )
        )}
      </div>

      {open && (results.length > 0 || searchError) && (
        <ul className="autocomplete-list osm-suggestions" role="listbox">
          {results.map((item) => (
            <li key={item.id} role="option">
              <button
                type="button"
                className="autocomplete-item"
                onClick={() => handleChoose(item)}
              >
                <div className="autocomplete-item-main">
                  <span className="autocomplete-item-name">{item.shortName}</span>
                  <span className="autocomplete-item-city">{item.label}</span>
                </div>
                <span className="autocomplete-item-type">{item.type}</span>
              </button>
            </li>
          ))}
          {results.length === 0 && searchError && (
            <li className="autocomplete-empty">{searchError}</li>
          )}
        </ul>
      )}
    </div>
  );
}

export default function OpenMapLocationPicker({
  mode = 'pickup',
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
  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const pickupMarkerRef = useRef(null);
  const destMarkerRef = useRef(null);
  const routeLineRef = useRef(null);
  const activeTargetRef = useRef(mode);

  const [activePinTarget, setActivePinTarget] = useState(mode);
  const [locatingGps, setLocatingGps] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState('');

  useEffect(() => {
    setActivePinTarget(mode);
    activeTargetRef.current = mode;
  }, [mode]);

  useEffect(() => {
    activeTargetRef.current = activePinTarget;
  }, [activePinTarget]);

  const applyCoordinates = useCallback(
    async (target, lat, lng) => {
      if (target === 'pickup') onPickupCoordsChange({ lat, lng });
      else onDestinationCoordsChange({ lat, lng });
      try {
        const addr = await reverseGeocodeOsm(lat, lng);
        if (target === 'pickup') onPickupChange(addr);
        else onDestinationChange(addr);
      } catch {
        const fallback = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        if (target === 'pickup') onPickupChange(fallback);
        else onDestinationChange(fallback);
      }
    },
    [onPickupChange, onPickupCoordsChange, onDestinationChange, onDestinationCoordsChange]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return undefined;

    const initialCenter = pickupCoords
      ? [pickupCoords.lat, pickupCoords.lng]
      : destinationCoords
        ? [destinationCoords.lat, destinationCoords.lng]
        : DEFAULT_CENTER;

    const map = L.map(mapElRef.current, {
      center: initialCenter,
      zoom: pickupCoords || destinationCoords ? 14 : 12,
      zoomControl: true,
    });

    // Free dark CartoDB basemap matching Buraqq Drive obsidian theme
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (ev) => {
      applyCoordinates(activeTargetRef.current, ev.latlng.lat, ev.latlng.lng);
    });

    mapRef.current = map;

    // Ensure proper size calculation inside animated/flex container
    const resizeTimer = setTimeout(() => map.invalidateSize(), 150);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      pickupMarkerRef.current = null;
      destMarkerRef.current = null;
      routeLineRef.current = null;
    };
    // Mount map once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync draggable Pickup & Destination markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (pickupCoords) {
      const pos = [pickupCoords.lat, pickupCoords.lng];
      if (!pickupMarkerRef.current) {
        const marker = L.marker(pos, {
          draggable: true,
          icon: createPinIcon('P', '#2ECC87', '#0B0F14'),
          title: 'Pickup Location (drag to adjust)',
        }).addTo(map);
        marker.on('dragend', () => {
          const ll = marker.getLatLng();
          applyCoordinates('pickup', ll.lat, ll.lng);
        });
        pickupMarkerRef.current = marker;
      } else {
        pickupMarkerRef.current.setLatLng(pos);
      }
    } else if (pickupMarkerRef.current) {
      map.removeLayer(pickupMarkerRef.current);
      pickupMarkerRef.current = null;
    }

    if (destinationCoords) {
      const pos = [destinationCoords.lat, destinationCoords.lng];
      if (!destMarkerRef.current) {
        const marker = L.marker(pos, {
          draggable: true,
          icon: createPinIcon('D', '#F01D2D', '#FFFFFF'),
          title: 'Destination (drag to adjust)',
        }).addTo(map);
        marker.on('dragend', () => {
          const ll = marker.getLatLng();
          applyCoordinates('destination', ll.lat, ll.lng);
        });
        destMarkerRef.current = marker;
      } else {
        destMarkerRef.current.setLatLng(pos);
      }
    } else if (destMarkerRef.current) {
      map.removeLayer(destMarkerRef.current);
      destMarkerRef.current = null;
    }

    if (pickupCoords && !destinationCoords) {
      map.setView([pickupCoords.lat, pickupCoords.lng], 15, { animate: true });
    } else if (!pickupCoords && destinationCoords) {
      map.setView([destinationCoords.lat, destinationCoords.lng], 14, { animate: true });
    }
  }, [pickupCoords, destinationCoords, applyCoordinates]);

  // Calculate & draw real OSRM driving route whenever both pins exist
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    if (!pickupCoords || !destinationCoords) {
      if (routeLineRef.current) {
        map.removeLayer(routeLineRef.current);
        routeLineRef.current = null;
      }
      onRouteInfoChange(null);
      setRouteError('');
      return undefined;
    }

    const controller = new AbortController();
    setRouteLoading(true);
    setRouteError('');

    calculateOsrmRoute(pickupCoords, destinationCoords, controller.signal)
      .then((info) => {
        if (routeLineRef.current) {
          map.removeLayer(routeLineRef.current);
        }
        const line = L.polyline(info.path, {
          color: '#F01D2D',
          weight: 4,
          opacity: 0.92,
        }).addTo(map);
        routeLineRef.current = line;
        map.fitBounds(line.getBounds(), { padding: [36, 36] });

        onRouteInfoChange({
          distanceText: info.distanceText,
          durationText: info.durationText,
          distanceMeters: info.distanceMeters,
          durationSeconds: info.durationSeconds,
        });
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        if (routeLineRef.current) {
          map.removeLayer(routeLineRef.current);
          routeLineRef.current = null;
        }
        onRouteInfoChange(null);
        setRouteError('Could not calculate a driving route between these two pins.');
      })
      .finally(() => setRouteLoading(false));

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickupCoords, destinationCoords]);

  const handleUseCurrentLocation = () => {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('GPS / Geolocation is not supported by your browser. Please search or tap the map.');
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        onPickupCoordsChange({ lat, lng });
        setActivePinTarget('pickup');
        mapRef.current?.setView([lat, lng], 16, { animate: true });
        try {
          const addr = await reverseGeocodeOsm(lat, lng);
          onPickupChange(addr);
        } catch {
          onPickupChange(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
          setGeoError('GPS detected, but address lookup failed. You can drag the green P pin or edit the text.');
        } finally {
          setLocatingGps(false);
        }
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location permission denied. Allow location access in your browser, or search/tap the map below.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError('Unable to determine your GPS location right now. Please search or tap the map.');
        } else if (err.code === err.TIMEOUT) {
          setGeoError('Location detection timed out. Retry or search manually.');
        } else {
          setGeoError('Could not detect your current location. Please search manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  return (
    <div className="gmaps-picker">
      <PlaceSearchInput
        id="osm-pickup-input"
        label="Pickup Location"
        value={pickupLocation}
        iconType="pickup"
        required
        placeholder="Search pickup street, landmark, or city..."
        onFocus={() => setActivePinTarget('pickup')}
        onChange={(text) => {
          onPickupChange(text);
          onPickupCoordsChange(null);
        }}
        onSelectPlace={(item) => {
          onPickupChange(item.label);
          onPickupCoordsChange({ lat: item.lat, lng: item.lng });
          setGeoError('');
          mapRef.current?.setView([item.lat, item.lng], 15, { animate: true });
        }}
        headerRight={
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
        }
      />

      {mode === 'destination' && (
        <PlaceSearchInput
          id="osm-dest-input"
          label="Destination Location"
          value={destination}
          iconType="destination"
          required
          placeholder="Search city, airport, building, or destination..."
          onFocus={() => setActivePinTarget('destination')}
          onChange={(text) => {
            onDestinationChange(text);
            onDestinationCoordsChange(null);
          }}
          onSelectPlace={(item) => {
            onDestinationChange(item.label);
            onDestinationCoordsChange({ lat: item.lat, lng: item.lng });
            setRouteError('');
            mapRef.current?.setView([item.lat, item.lng], 14, { animate: true });
          }}
        />
      )}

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

      {(routeLoading || routeInfo) && (
        <div className="gmaps-route-bar" role="status">
          {routeLoading ? (
            <span className="gmaps-route-stat">
              <Loader2 size={15} className="spin" /> Calculating driving route...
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
        <div ref={mapElRef} className="gmaps-canvas" aria-label="Interactive Map" />
        <p className="form-hint" style={{ marginTop: '0.45rem' }}>
          Search any address, use GPS, or tap/drag pins on the map to adjust the exact spot.
        </p>
      </div>
    </div>
  );
}
