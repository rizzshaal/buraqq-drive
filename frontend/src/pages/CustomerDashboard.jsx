import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CarFront,
  Compass,
  ParkingSquare,
  Phone,
  Wrench,
  Zap,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import { bookingService } from '../services/bookingService';
import { getFriendlyBookingMessage } from '../utils/statusCopy';

const ACTIVE_STATUSES = new Set(['pending', 'assigned', 'accepted', 'arrived', 'in_progress']);

const COMING_SOON_SERVICES = [
  {
    key: 'valet',
    title: 'Valet Parking',
    description: 'Professional valet attendants for events, residences, and commercial venues.',
    icon: ParkingSquare,
  },
  {
    key: 'rental',
    title: 'Car Rental',
    description: 'Self-drive and chauffeur-driven vehicles for city rides and outstation trips.',
    icon: CarFront,
  },
  {
    key: 'service',
    title: 'Car Service',
    description: 'Scheduled maintenance pickup, drop-off, washing, and workshop coordination.',
    icon: Wrench,
  },
  {
    key: 'other',
    title: 'More Mobility Services',
    description: 'Additional personal transport and fleet assistance solutions coming next.',
    icon: Compass,
  },
];

export default function CustomerDashboard() {
  const { user } = useAuth();
  const [activeBooking, setActiveBooking] = useState(null);
  const [error, setError] = useState('');

  const loadActiveBooking = useCallback(async () => {
    try {
      const bookRes = await bookingService.getMyBookings('');
      const found = (bookRes.bookings || []).find((b) => ACTIVE_STATUSES.has(b.status));
      setActiveBooking(found || null);
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not refresh booking status.'));
    }
  }, []);

  useEffect(() => {
    loadActiveBooking();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadActiveBooking();
      }
    }, 12000);
    return () => clearInterval(timer);
  }, [loadActiveBooking]);

  const firstName = user?.full_name?.split(' ')[0] || 'there';

  return (
    <section className="page-section">
      <div className="container customer-home-container">
        {/* Clean Welcome Header */}
        <div className="customer-home-header">
          <h1 className="page-title">Welcome, {firstName}</h1>
          <p className="page-subtitle">
            Book a verified personal driver for your car in seconds.
          </p>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* Active Booking Banner (only shown when customer has an active trip) */}
        {activeBooking && (
          <div className="active-trip-card">
            <div className="booking-card-top" style={{ marginBottom: '0.35rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span className="booking-id">ACTIVE #{activeBooking.id}</span>
                <StatusBadge status={activeBooking.booking_type || 'scheduled'} />
              </div>
              <StatusBadge status={activeBooking.status} />
            </div>
            <p className="active-trip-msg">
              {getFriendlyBookingMessage(activeBooking.status)}
            </p>
            <div className="info-list" style={{ marginBottom: '0.9rem' }}>
              {activeBooking.driver && (
                <div className="info-row">
                  <span className="info-key">Driver</span>
                  <Link to={`/drivers/${activeBooking.driver.id}`} style={{ fontWeight: 600 }}>
                    {activeBooking.driver.full_name}
                  </Link>
                </div>
              )}
              {activeBooking.vehicle && (
                <div className="info-row">
                  <span className="info-key">Vehicle</span>
                  <span>
                    {activeBooking.vehicle.manufacturer} {activeBooking.vehicle.model} ·{' '}
                    <span className="mono">{activeBooking.vehicle.registration_number}</span>
                  </span>
                </div>
              )}
              <div className="info-row">
                <span className="info-key">Route</span>
                <span style={{ textAlign: 'right' }}>
                  {activeBooking.pickup_location} → {activeBooking.destination}
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              {activeBooking.driver?.phone && (
                <a href={`tel:${activeBooking.driver.phone}`} className="btn btn-secondary btn-sm">
                  <Phone size={15} /> Call Driver
                </a>
              )}
              <Link to={`/bookings/${activeBooking.id}`} className="btn btn-primary btn-sm">
                View Trip
              </Link>
            </div>
          </div>
        )}

        {/* MAIN FOCUS: Only TWO Prominent Booking Cards */}
        <div className="booking-mode-grid">
          <Link to="/book?type=instant" className="booking-mode-card">
            <div className="booking-mode-icon">
              <Zap size={24} />
            </div>
            <div className="booking-mode-body">
              <div className="booking-mode-eyebrow">Immediate Dispatch</div>
              <h2>Instant Booking</h2>
              <p>
                Book a driver right now. Choose pickup, destination, your vehicle,
                duration, or a favourite driver and send your request immediately.
              </p>
              <ul className="booking-mode-points">
                <li>Live available driver matching</li>
                <li>Upfront estimated fare preview</li>
                <li>Optional favourite driver preference</li>
              </ul>
            </div>
            <span className="btn btn-primary booking-mode-cta">
              Book Now <ArrowRight size={16} />
            </span>
          </Link>

          <Link to="/book?type=scheduled" className="booking-mode-card">
            <div className="booking-mode-icon">
              <CalendarClock size={24} />
            </div>
            <div className="booking-mode-body">
              <div className="booking-mode-eyebrow">Plan Ahead</div>
              <h2>Scheduled Booking</h2>
              <p>
                Reserve a verified driver for a future date and time. Pick your route,
                vehicle, expected duration, and preferred driver in advance.
              </p>
              <ul className="booking-mode-points">
                <li>Choose exact pickup date &amp; time</li>
                <li>Transparent hourly pricing snapshot</li>
                <li>Optional favourite driver request</li>
              </ul>
            </div>
            <span className="btn btn-secondary booking-mode-cta">
              Schedule Driver <ArrowRight size={16} />
            </span>
          </Link>
        </div>

        {/* Future Services — Non-bookable Coming Soon Section */}
        <section className="coming-soon-section" aria-labelledby="coming-soon-heading">
          <div className="coming-soon-header">
            <h2 id="coming-soon-heading">Coming Soon</h2>
            <p>Future Buraqq Drive mobility services currently in planning.</p>
          </div>
          <div className="coming-soon-grid">
            {COMING_SOON_SERVICES.map((svc) => {
              const Icon = svc.icon;
              return (
                <div key={svc.key} className="coming-soon-card" aria-disabled="true">
                  <div className="coming-soon-top">
                    <div className="coming-soon-icon">
                      <Icon size={20} />
                    </div>
                    <span className="badge badge-coming-soon">Coming Soon</span>
                  </div>
                  <h3>{svc.title}</h3>
                  <p>{svc.description}</p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </section>
  );
}
