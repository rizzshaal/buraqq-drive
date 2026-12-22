import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, CalendarClock, CheckCircle2, Heart, Zap } from 'lucide-react';
import OpenMapLocationPicker from '../components/OpenMapLocationPicker';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import { bookingService } from '../services/bookingService';
import { favouriteService } from '../services/favouriteService';
import { pricingService } from '../services/pricingService';
import { vehicleService } from '../services/vehicleService';
import { formatCurrency } from '../utils/format';

const STEPS = ['Pickup', 'Destination', 'Vehicle', 'Schedule', 'Price', 'Confirm'];
const CATEGORIES = ['Hatchback', 'Sedan', 'SUV', 'MUV', 'Luxury', 'EV', 'Other'];

function getTodayDateString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function Booking() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialType = searchParams.get('type') === 'instant' ? 'instant' : 'scheduled';
  const initialPref = searchParams.get('preferred') || '';

  const [bookingType, setBookingType] = useState(initialType);
  const [preferredDriverId, setPreferredDriverId] = useState(initialPref);
  const [favourites, setFavourites] = useState([]);

  const [step, setStep] = useState(1);
  const [pricing, setPricing] = useState({ minimum_hours: 2, minimum_charge: 300, additional_hourly_rate: 100 });
  const [savedVehicles, setSavedVehicles] = useState([]);
  const [vehicleMode, setVehicleMode] = useState('new');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');

  const [pickupLocation, setPickupLocation] = useState('');
  const [pickupCoords, setPickupCoords] = useState(null);
  const [pickupInstructions, setPickupInstructions] = useState('');
  const [destination, setDestination] = useState('');
  const [destinationCoords, setDestinationCoords] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [instructions, setInstructions] = useState('');

  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [category, setCategory] = useState('SUV');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [colour, setColour] = useState('');
  const [transmissionType, setTransmissionType] = useState('automatic');

  const [bookingDate, setBookingDate] = useState(getTodayDateString());
  const [bookingTime, setBookingTime] = useState('10:00');
  const [durationHours, setDurationHours] = useState(2);
  const [estimate, setEstimate] = useState(null);

  const [contactName, setContactName] = useState(user?.full_name || '');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [fareAccepted, setFareAccepted] = useState(false);

  const [error, setError] = useState('');
  const [noDriversAvailable, setNoDriversAvailable] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    pricingService.getCurrent().then((res) => {
      if (res.pricing) {
        setPricing(res.pricing);
        setDurationHours((prev) => Math.max(prev, res.pricing.minimum_hours));
      }
    }).catch(() => {});

    vehicleService.listVehicles().then((res) => {
      const list = res.vehicles || [];
      setSavedVehicles(list);
      if (list.length > 0) {
        setVehicleMode('saved');
        setSelectedVehicleId(String(list[0].id));
      }
    }).catch(() => {});

    favouriteService.list().then((res) => {
      setFavourites(res.favourites || []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    pricingService.getEstimate(durationHours).then((res) => {
      if (res.estimate) setEstimate(res.estimate);
    }).catch(() => {});
  }, [durationHours]);

  const preferredDriverObj = favourites.find((d) => String(d.driver_id) === String(preferredDriverId));

  const validateCurrentStep = () => {
    setError('');
    if (step === 1 && pickupLocation.trim().length < 3) {
      setError('Please enter or select your pickup location.');
      return false;
    }
    if (step === 2) {
      if (destination.trim().length < 3) {
        setError('Please enter or select your destination.');
        return false;
      }
      if (destination.trim().toLowerCase() === pickupLocation.trim().toLowerCase()) {
        setError('Pickup location and destination must be different.');
        return false;
      }
    }
    if (step === 3) {
      if (vehicleMode === 'saved' && !selectedVehicleId) {
        setError('Please select a saved vehicle or add a new one.');
        return false;
      }
      if (vehicleMode !== 'saved' && (!manufacturer.trim() || !model.trim() || !registrationNumber.trim() || !colour.trim())) {
        setError('Please complete manufacturer, model, registration number, and colour.');
        return false;
      }
    }
    if (step === 4 && bookingType === 'scheduled') {
      const dt = new Date(`${bookingDate}T${bookingTime}:00`);
      if (Number.isNaN(dt.getTime()) || dt.getTime() < Date.now() - 60 * 1000) {
        setError('Please choose a valid future date and time.');
        return false;
      }
    }
    return true;
  };

  const handleConfirm = async () => {
    setError('');
    setNoDriversAvailable(false);
    if (!fareAccepted) {
      setError('Please confirm the estimated price to place your booking.');
      return;
    }
    const payload = {
      booking_type: bookingType,
      preferred_driver_id: preferredDriverId ? Number(preferredDriverId) : null,
      allow_other_drivers: true,
      contact_name: contactName.trim(),
      contact_phone: contactPhone.trim(),
      pickup_location: pickupLocation.trim(),
      pickup_instructions: pickupInstructions.trim() || null,
      destination: destination.trim(),
      instructions: instructions.trim() || null,
      estimated_duration_hours: Number(durationHours),
    };
    if (bookingType === 'scheduled') {
      payload.scheduled_at = new Date(`${bookingDate}T${bookingTime}:00`).toISOString();
    }
    if (vehicleMode === 'saved' && selectedVehicleId) {
      payload.vehicle_id = Number(selectedVehicleId);
    } else {
      payload.vehicle = {
        manufacturer: manufacturer.trim(),
        model: model.trim(),
        category,
        registration_number: registrationNumber.trim().toUpperCase(),
        colour: colour.trim(),
        transmission_type: transmissionType,
      };
    }

    setSubmitting(true);
    try {
      const data = await bookingService.createBooking(payload);
      navigate(`/bookings/${data.booking.id}`, {
        state: {
          message: data.preferred_driver_warning
            ? `${data.message} Note: ${data.preferred_driver_warning}`
            : data.message,
        },
      });
    } catch (err) {
      if (err?.response?.data?.no_drivers_available) {
        setNoDriversAvailable(true);
      }
      setError(getApiErrorMessage(err, 'Could not submit booking.'));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedVehicleObj = savedVehicles.find((v) => String(v.id) === selectedVehicleId);
  const durationOptions = [];
  for (let h = pricing.minimum_hours; h <= 24; h += 1) durationOptions.push(h);

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 640 }}>
        <div style={{ marginBottom: '0.9rem' }}>
          <Link to="/customer" className="btn btn-ghost btn-sm"><ArrowLeft size={16} /> Back</Link>
        </div>

        <div className="card">
          {/* Book Now vs Schedule for Later */}
          <div className="role-toggle" style={{ marginBottom: '1.15rem' }}>
            <button
              type="button"
              className={`role-option ${bookingType === 'instant' ? 'active' : ''}`}
              onClick={() => { setBookingType('instant'); setNoDriversAvailable(false); setError(''); }}
            >
              <Zap size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              Book Now (Instant)
            </button>
            <button
              type="button"
              className={`role-option ${bookingType === 'scheduled' ? 'active' : ''}`}
              onClick={() => { setBookingType('scheduled'); setNoDriversAvailable(false); setError(''); }}
            >
              <CalendarClock size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              Schedule for Later
            </button>
          </div>

          {/* Preferred Favourite Driver Warning / Info */}
          {preferredDriverObj && (
            <div className={`alert ${preferredDriverObj.is_available_now ? 'alert-info' : 'alert-error'}`} style={{ marginBottom: '1rem' }}>
              <Heart size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ fontSize: '0.84rem' }}>
                Preferred driver: <strong>{preferredDriverObj.full_name}</strong>{' '}
                {preferredDriverObj.is_available_now
                  ? '(Available now — we will prioritize your request for them).'
                  : `(Currently ${preferredDriverObj.availability_status} / not guaranteed — you can still continue with another available driver).`}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ marginLeft: 6, padding: '0 6px', minHeight: 24 }}
                  onClick={() => setPreferredDriverId('')}
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div style={{ marginBottom: '1rem' }}>
            <span className="form-hint">Step {step} of 6 · {bookingType === 'instant' ? 'Instant Booking' : 'Scheduled Booking'}</span>
            <h1 className="page-title" style={{ fontSize: '1.35rem', marginTop: 2 }}>{STEPS[step - 1]}</h1>
          </div>

          <div className="wizard-progress">
            {STEPS.map((label, idx) => (
              <div key={label} className={`wizard-step ${idx + 1 < step ? 'done' : ''} ${idx + 1 === step ? 'active' : ''}`}>
                <div className="wizard-bar" />
                <span className="wizard-step-text">{label}</span>
              </div>
            ))}
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <div>{error}</div>
                {noDriversAvailable && (
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={handleConfirm}>Retry Instant</button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => { setBookingType('scheduled'); setNoDriversAvailable(false); setError(''); setStep(4); }}>
                      Schedule for Later
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {(step === 1 || step === 2) && (
            <div className="form-stack">
              <OpenMapLocationPicker
                mode={step === 1 ? 'pickup' : 'destination'}
                pickupLocation={pickupLocation}
                onPickupChange={setPickupLocation}
                pickupCoords={pickupCoords}
                onPickupCoordsChange={setPickupCoords}
                destination={destination}
                onDestinationChange={setDestination}
                destinationCoords={destinationCoords}
                onDestinationCoordsChange={setDestinationCoords}
                routeInfo={routeInfo}
                onRouteInfoChange={setRouteInfo}
              />
              {step === 1 ? (
                <div className="form-group">
                  <label className="form-label">Pickup Instructions (Optional)</label>
                  <input type="text" className="form-input" placeholder="Gate, landmark, or parking level..." value={pickupInstructions} onChange={(e) => setPickupInstructions(e.target.value)} />
                </div>
              ) : (
                <div className="form-group">
                  <label className="form-label">Journey Instructions (Optional)</label>
                  <textarea className="form-textarea" placeholder="Stops, route preferences..." value={instructions} onChange={(e) => setInstructions(e.target.value)} />
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="form-stack">
              {savedVehicles.length > 0 && (
                <div className="role-toggle">
                  <button type="button" className={`role-option ${vehicleMode === 'saved' ? 'active' : ''}`} onClick={() => setVehicleMode('saved')}>Saved ({savedVehicles.length})</button>
                  <button type="button" className={`role-option ${vehicleMode === 'new' ? 'active' : ''}`} onClick={() => setVehicleMode('new')}>Add New Car</button>
                </div>
              )}
              {vehicleMode === 'saved' && savedVehicles.length > 0 ? (
                <select className="form-select" value={selectedVehicleId} onChange={(e) => setSelectedVehicleId(e.target.value)}>
                  {savedVehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.manufacturer} {v.model} ({v.colour}, {v.transmission_type}) — {v.registration_number}</option>
                  ))}
                </select>
              ) : (
                <>
                  <div className="form-row-2">
                    <div className="form-group"><label className="form-label">Manufacturer</label><input type="text" className="form-input" placeholder="Hyundai" value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} /></div>
                    <div className="form-group"><label className="form-label">Model</label><input type="text" className="form-input" placeholder="Creta" value={model} onChange={(e) => setModel(e.target.value)} /></div>
                  </div>
                  <div className="form-row-2">
                    <div className="form-group"><label className="form-label">Category</label><select className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
                    <div className="form-group"><label className="form-label">Registration</label><input type="text" className="form-input mono" placeholder="KL 11 XX 1234" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())} /></div>
                  </div>
                  <div className="form-row-2">
                    <div className="form-group"><label className="form-label">Colour</label><input type="text" className="form-input" placeholder="Black" value={colour} onChange={(e) => setColour(e.target.value)} /></div>
                    <div className="form-group"><label className="form-label">Transmission</label><select className="form-select" value={transmissionType} onChange={(e) => setTransmissionType(e.target.value)}><option value="automatic">Automatic</option><option value="manual">Manual</option></select></div>
                  </div>
                </>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="form-stack">
              {bookingType === 'instant' ? (
                <div className="alert alert-info" style={{ marginBottom: 0 }}>
                  <Zap size={16} />
                  <span>Instant Booking uses the current date and time and sends requests immediately to eligible drivers.</span>
                </div>
              ) : (
                <div className="form-row-2">
                  <div className="form-group"><label className="form-label">Pickup Date</label><input type="date" className="form-input" min={getTodayDateString()} value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} /></div>
                  <div className="form-group"><label className="form-label">Starting Time</label><input type="time" className="form-input" value={bookingTime} onChange={(e) => setBookingTime(e.target.value)} /></div>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Expected Service Duration (min {pricing.minimum_hours} hrs)</label>
                <select className="form-select" value={durationHours} onChange={(e) => setDurationHours(Number(e.target.value))}>
                  {durationOptions.map((h) => <option key={h} value={h}>{h} hours</option>)}
                </select>
              </div>

              {favourites.length > 0 && (
                <div className="form-group">
                  <label className="form-label">Preferred Favourite Driver (Optional)</label>
                  <select className="form-select" value={preferredDriverId} onChange={(e) => setPreferredDriverId(e.target.value)}>
                    <option value="">Any available verified driver</option>
                    {favourites.map((f) => (
                      <option key={f.driver_id} value={f.driver_id}>
                        {f.full_name} ({f.is_available_now ? 'Available' : f.availability_status})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {step === 5 && estimate && (
            <div className="fare-box">
              <div className="info-list">
                <div className="info-row"><span className="info-key">Minimum Charge ({estimate.included_hours} hrs included)</span><span>{formatCurrency(estimate.minimum_charge)}</span></div>
                <div className="info-row"><span className="info-key">Additional Hours ({estimate.additional_billable_hours} × {formatCurrency(estimate.additional_hourly_rate)})</span><span>{formatCurrency(estimate.additional_charge)}</span></div>
                <div className="info-row" style={{ fontSize: '1.15rem', fontWeight: 700 }}><span>Estimated Total</span><span>{formatCurrency(estimate.total_charge)}</span></div>
              </div>
              <p className="form-hint" style={{ marginTop: '0.75rem' }}>Every started additional hour counts as 1 extra billable hour.</p>
            </div>
          )}

          {step === 6 && (
            <div className="form-stack">
              <div className="fare-box">
                <div className="info-list">
                  <div className="info-row"><span className="info-key">Type</span><span style={{ textTransform: 'capitalize' }}>{bookingType} Booking</span></div>
                  <div className="info-row"><span className="info-key">Pickup</span><span style={{ textAlign: 'right' }}>{pickupLocation}</span></div>
                  <div className="info-row"><span className="info-key">Destination</span><span style={{ textAlign: 'right' }}>{destination}</span></div>
                  {routeInfo && (
                    <div className="info-row">
                      <span className="info-key">Est. Route</span>
                      <span>{routeInfo.distanceText} · {routeInfo.durationText}</span>
                    </div>
                  )}
                  <div className="info-row"><span className="info-key">Vehicle</span><span>{vehicleMode === 'saved' && selectedVehicleObj ? `${selectedVehicleObj.manufacturer} ${selectedVehicleObj.model}` : `${manufacturer} ${model}`}</span></div>
                  <div className="info-row"><span className="info-key">Schedule</span><span>{bookingType === 'instant' ? `Now · ${durationHours} hrs` : `${bookingDate} at ${bookingTime} · ${durationHours} hrs`}</span></div>
                  {preferredDriverObj && <div className="info-row"><span className="info-key">Preferred Driver</span><span>{preferredDriverObj.full_name}</span></div>}
                  <div className="info-row" style={{ fontWeight: 700 }}><span className="info-key">Estimated Fare</span><span>{formatCurrency(estimate?.total_charge ?? pricing.minimum_charge)}</span></div>
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group"><label className="form-label">Contact Name</label><input type="text" className="form-input" value={contactName} onChange={(e) => setContactName(e.target.value)} /></div>
                <div className="form-group"><label className="form-label">Contact Number</label><input type="tel" className="form-input" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} /></div>
              </div>

              <label className="checkbox-row">
                <input type="checkbox" checked={fareAccepted} onChange={(e) => setFareAccepted(e.target.checked)} />
                <span>I confirm the estimated fare of <strong>{formatCurrency(estimate?.total_charge ?? pricing.minimum_charge)}</strong>.</span>
              </label>
            </div>
          )}

          <div className="wizard-actions">
            <button type="button" className="btn btn-secondary" onClick={() => { setError(''); setStep((s) => Math.max(1, s - 1)); }} disabled={step === 1 || submitting}><ArrowLeft size={16} /> Back</button>
            {step < 6 ? (
              <button type="button" className="btn btn-primary" onClick={() => { if (validateCurrentStep()) setStep((s) => Math.min(6, s + 1)); }}>Continue <ArrowRight size={16} /></button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={handleConfirm} disabled={submitting}>
                <CheckCircle2 size={16} />
                {submitting ? 'Confirming...' : bookingType === 'instant' ? 'Request Driver Now' : 'Confirm Booking'}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
