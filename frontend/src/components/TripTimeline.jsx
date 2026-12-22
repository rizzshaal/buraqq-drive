import { Check } from 'lucide-react';

export default function TripTimeline({ booking }) {
  if (!booking) return null;
  const status = booking.status;
  const trip = booking.trip_details;
  const payment = booking.payment;
  const ratingsCount = (booking.ratings || []).length;

  const statusOrder = {
    pending: 1,
    rejected: 1,
    cancelled: 1,
    assigned: 2,
    accepted: 3,
    arrived: 4,
    in_progress: 5,
    completed: 6,
  };
  const rank = statusOrder[status] || 1;

  const steps = [
    { key: 'created', label: 'Booking Created', done: true },
    { key: 'assigned', label: 'Driver Assigned', done: rank >= 2 || Boolean(booking.driver_id) },
    { key: 'accepted', label: 'Driver Accepted', done: rank >= 3 },
    { key: 'arrived', label: 'Driver Arrived', done: rank >= 4 || Boolean(trip?.driver_arrival_at) },
    { key: 'started', label: 'Trip Started', done: rank >= 5 || Boolean(trip?.trip_started_at) },
    { key: 'completed', label: 'Trip Completed', done: rank >= 6 },
    { key: 'fare', label: 'Fare Generated', done: booking.final_fare !== null && booking.final_fare !== undefined },
    { key: 'paid', label: 'Payment Verified', done: payment?.payment_status === 'paid' },
    { key: 'rated', label: 'Rating Completed', done: ratingsCount >= 2 },
  ];

  return (
    <div className="trip-steps">
      {steps.map((step, idx) => (
        <div key={step.key} className={`trip-step ${step.done ? 'done' : ''}`}>
          <div className="trip-step-circle">
            {step.done ? <Check size={12} /> : idx + 1}
          </div>
          <span className="trip-step-label">{step.label}</span>
        </div>
      ))}
    </div>
  );
}
