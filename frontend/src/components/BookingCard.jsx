import { Link } from 'react-router-dom';
import { Calendar, Car, Clock, Gauge, IndianRupee, MapPin, Navigation, Phone, User } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { formatCurrency, formatDate, formatDurationMinutes, formatTime } from '../utils/format';

export default function BookingCard({ booking, viewerRole = 'customer', actions = null }) {
  const counterparty = viewerRole === 'driver' ? booking.customer : booking.driver;
  const v = booking.vehicle;
  const trip = booking.trip_details;
  const fare = booking.final_fare !== null && booking.final_fare !== undefined
    ? booking.final_fare
    : booking.estimated_fare;
  const fareLabel = booking.final_fare !== null && booking.final_fare !== undefined ? 'Final' : 'Est.';

  return (
    <article className="booking-card">
      <div className="booking-card-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <span className="booking-id">BOOKING #{booking.id}</span>
          {booking.payment && <StatusBadge status={booking.payment.payment_status} />}
        </div>
        <StatusBadge status={booking.status} />
      </div>

      <div className="booking-route">
        <div className="route-row">
          <MapPin size={16} color="var(--accent)" style={{ marginTop: 3, flexShrink: 0 }} />
          <span className="route-label">Pickup</span>
          <span>{booking.pickup_location}</span>
        </div>
        <div className="route-row">
          <Navigation size={16} color="var(--text-secondary)" style={{ marginTop: 3, flexShrink: 0 }} />
          <span className="route-label">Drop</span>
          <span>{booking.destination}</span>
        </div>
        {v && (
          <div className="route-row">
            <Car size={16} color="var(--text-secondary)" style={{ marginTop: 3, flexShrink: 0 }} />
            <span className="route-label">Vehicle</span>
            <span>
              {v.manufacturer} {v.model} ({v.colour}, {v.transmission_type}) ·{' '}
              <span className="mono">{v.registration_number}</span>
            </span>
          </div>
        )}
      </div>

      <div className="booking-meta">
        <span className="meta-item">
          <Calendar size={14} />
          {formatDate(booking.scheduled_at)}
        </span>
        <span className="meta-item">
          <Clock size={14} />
          {formatTime(booking.scheduled_at)}
        </span>
        <span className="meta-item">
          <IndianRupee size={14} />
          {fareLabel}: <strong>{formatCurrency(fare)}</strong>
        </span>
        {trip?.distance_km !== null && trip?.distance_km !== undefined && (
          <span className="meta-item">
            <Gauge size={14} />
            {trip.distance_km} km
          </span>
        )}
        {trip?.actual_duration_minutes !== null && trip?.actual_duration_minutes !== undefined ? (
          <span className="meta-item">Duration: {formatDurationMinutes(trip.actual_duration_minutes)}</span>
        ) : (
          <span className="meta-item">Est. {booking.estimated_duration_hours || 2} hrs</span>
        )}
        {counterparty ? (
          <>
            <span className="meta-item">
              <User size={14} />
              {viewerRole === 'driver' ? (
                <Link to={`/customers/${counterparty.id}`} className="auth-link">Customer: {counterparty.full_name}</Link>
              ) : (
                <Link to={`/drivers/${counterparty.id}`} className="auth-link">Driver: {counterparty.full_name}</Link>
              )}
            </span>
            {counterparty.phone && (
              <span className="meta-item">
                <Phone size={14} />
                {counterparty.phone}
              </span>
            )}
          </>
        ) : (
          viewerRole === 'customer' && (
            <span className="meta-item">Driver: Open to available drivers</span>
          )
        )}
      </div>

      <div className="booking-actions">
        <Link to={`/bookings/${booking.id}`} className="btn btn-secondary btn-sm">
          View Details &amp; Invoice
        </Link>
        {actions}
      </div>
    </article>
  );
}
