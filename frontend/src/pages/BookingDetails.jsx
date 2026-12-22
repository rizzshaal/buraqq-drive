import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Heart, Printer, RefreshCw, Star } from 'lucide-react';
import ImageUploader from '../components/ImageUploader';
import Loading from '../components/Loading';
import SecureImage from '../components/SecureImage';
import StatusBadge from '../components/StatusBadge';
import TripTimeline from '../components/TripTimeline';
import { getDashboardPath, useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import { adminService } from '../services/adminService';
import { bookingService } from '../services/bookingService';
import { driverService } from '../services/driverService';
import { favouriteService } from '../services/favouriteService';
import { mediaService } from '../services/mediaService';
import { paymentService } from '../services/paymentService';
import { ratingService } from '../services/ratingService';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDurationMinutes,
  formatStatusLabel,
  formatTime,
} from '../utils/format';
import { getFriendlyBookingMessage, getFriendlyPaymentMessage } from '../utils/statusCopy';

export default function BookingDetails() {
  const { bookingId } = useParams();
  const { user } = useAuth();
  const location = useLocation();

  const [booking, setBooking] = useState(null);
  const [invoice, setInvoice] = useState(null);
  const [tripPhotos, setTripPhotos] = useState([]);
  const [vehiclePhotos, setVehiclePhotos] = useState([]);
  const [isFavouriteDriver, setIsFavouriteDriver] = useState(false);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(location.state?.message || '');

  // Driver start/complete inputs
  const [vehicleVerified, setVehicleVerified] = useState(false);
  const [startingOdo, setStartingOdo] = useState('');
  const [endingOdo, setEndingOdo] = useState('');

  // Payment inputs
  const [payMethod, setPayMethod] = useState('upi');
  const [upiRef, setUpiRef] = useState('');
  const [disputeReason, setDisputeReason] = useState('');

  // Rating inputs
  const [overallRating, setOverallRating] = useState(5);
  const [sub1, setSub1] = useState(5);
  const [sub2, setSub2] = useState(5);
  const [sub3, setSub3] = useState(5);
  const [reviewText, setReviewText] = useState('');

  const loadBooking = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [detailRes, invRes, tripMediaRes] = await Promise.all([
        bookingService.getBookingById(bookingId),
        bookingService.getInvoice(bookingId).catch(() => null),
        mediaService.list('trip', bookingId).catch(() => ({ files: [] })),
      ]);
      setBooking(detailRes.booking);
      if (invRes?.invoice) setInvoice(invRes.invoice);
      setTripPhotos(tripMediaRes.files || []);
      if (detailRes.booking?.vehicle_id) {
        const vm = await mediaService.list('vehicle', detailRes.booking.vehicle_id).catch(() => ({ files: [] }));
        setVehiclePhotos(vm.files || []);
      } else {
        setVehiclePhotos([]);
      }
      if (user?.role === 'customer' && detailRes.booking?.driver_id) {
        const favs = await favouriteService.list().catch(() => ({ favourites: [] }));
        setIsFavouriteDriver(
          (favs.favourites || []).some((f) => f.driver_id === detailRes.booking.driver_id)
        );
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load booking details.'));
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  const runAction = async (fn, successMsg) => {
    setActing(true);
    setError('');
    setNotice('');
    try {
      const data = await fn();
      setNotice(data?.message || successMsg);
      await loadBooking();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Action could not be completed.'));
    } finally {
      setActing(false);
    }
  };

  const handlePrintInvoice = () => window.print();

  if (loading) {
    return (
      <section className="page-section">
        <div className="container"><Loading message="Loading booking details..." /></div>
      </section>
    );
  }

  const trip = booking?.trip_details;
  const payment = booking?.payment;
  const v = booking?.vehicle;
  const myRating = (booking?.ratings || []).find((r) => r.reviewer_id === user?.id);

  return (
    <section className="page-section">
      <div className="container">
        <div className="page-header no-print">
          <div>
            <Link to={getDashboardPath(user?.role)} className="btn btn-ghost btn-sm" style={{ marginBottom: '0.5rem' }}>
              <ArrowLeft size={16} /> Back to Dashboard
            </Link>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <h1 className="page-title">Booking #{bookingId}</h1>
              {booking && <StatusBadge status={booking.booking_type || 'scheduled'} />}
              {booking && <StatusBadge status={booking.status} />}
              {payment && <StatusBadge status={payment.payment_status} />}
            </div>
          </div>
          <div className="header-actions">
            {invoice && (
              <button type="button" className="btn btn-secondary" onClick={handlePrintInvoice}>
                <Printer size={16} /> Download / Print Invoice
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={loadBooking} disabled={acting}>
              <RefreshCw size={16} /> Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="alert alert-error no-print" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="alert alert-success no-print" role="status">
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{notice}</span>
          </div>
        )}

        {booking && (
          <>
            {/* 9-Step Visual Trip Timeline */}
            <div className="card no-print" style={{ marginBottom: '1.25rem' }}>
              <div className="card-header" style={{ marginBottom: '0.5rem' }}>
                <h2 className="card-title">Trip Progress</h2>
                <span className="form-hint">{getFriendlyBookingMessage(booking.status)}</span>
              </div>
              <TripTimeline booking={booking} />
            </div>

            <div className="detail-grid">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Journey + Time Tracking */}
                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Journey &amp; Time Details</h2>
                  </div>
                  <div className="info-list">
                    <div className="info-row"><span className="info-key">Pickup</span><span style={{ textAlign: 'right' }}>{booking.pickup_location}</span></div>
                    {booking.pickup_instructions && (
                      <div className="info-row"><span className="info-key">Pickup Notes</span><span style={{ textAlign: 'right' }}>{booking.pickup_instructions}</span></div>
                    )}
                    <div className="info-row"><span className="info-key">Destination</span><span style={{ textAlign: 'right' }}>{booking.destination}</span></div>
                    <div className="info-row"><span className="info-key">Scheduled</span><span>{formatDate(booking.scheduled_at)}, {formatTime(booking.scheduled_at)}</span></div>
                    <div className="info-row"><span className="info-key">Estimated Duration</span><span>{booking.estimated_duration_hours} hrs</span></div>
                    {trip?.driver_arrival_at && (
                      <div className="info-row"><span className="info-key">Driver Arrived</span><span>{formatDateTime(trip.driver_arrival_at)}</span></div>
                    )}
                    {trip?.trip_started_at && (
                      <div className="info-row"><span className="info-key">Trip Started</span><span>{formatDateTime(trip.trip_started_at)}</span></div>
                    )}
                    {trip?.trip_completed_at && (
                      <div className="info-row"><span className="info-key">Trip Completed</span><span>{formatDateTime(trip.trip_completed_at)}</span></div>
                    )}
                    {trip?.actual_duration_minutes !== null && trip?.actual_duration_minutes !== undefined && (
                      <div className="info-row"><span className="info-key">Actual Duration</span><span><strong>{formatDurationMinutes(trip.actual_duration_minutes)}</strong></span></div>
                    )}
                    <div className="info-row">
                      <span className="info-key">Instructions</span>
                      <span style={{ textAlign: 'right', color: booking.instructions ? 'inherit' : 'var(--text-muted)' }}>
                        {booking.instructions || 'None'}
                      </span>
                    </div>
                  </div>

                  {/* Driver / Customer / Admin Actions */}
                  <div className="no-print" style={{ marginTop: '1.25rem' }}>
                    {user?.role === 'driver' && booking.status === 'pending' && !booking.driver_id && (
                      <button type="button" className="btn btn-primary" disabled={acting} onClick={() => runAction(() => driverService.claimBooking(bookingId), 'Booking accepted!')}>
                        Accept Job
                      </button>
                    )}

                    {user?.role === 'driver' && booking.status === 'assigned' && (
                      <div className="booking-actions" style={{ marginTop: 0 }}>
                        <button type="button" className="btn btn-success" disabled={acting} onClick={() => runAction(() => driverService.updateBookingStatus(bookingId, 'accepted'), 'Booking accepted!')}>Accept Booking</button>
                        <button type="button" className="btn btn-danger" disabled={acting} onClick={() => runAction(() => driverService.updateBookingStatus(bookingId, 'rejected'), 'Booking rejected.')}>Reject Booking</button>
                      </div>
                    )}

                    {user?.role === 'driver' && booking.status === 'accepted' && (
                      <button type="button" className="btn btn-primary" disabled={acting} onClick={() => runAction(() => driverService.markArrived(bookingId), 'Arrival marked!')}>
                        Mark Arrived at Pickup
                      </button>
                    )}

                    {user?.role === 'driver' && (booking.status === 'accepted' || booking.status === 'arrived') && (
                      <div className="action-panel" style={{ marginTop: '1rem' }}>
                        <h3 className="card-title" style={{ marginBottom: '0.65rem' }}>Start Trip (Vehicle Check &amp; Odometer)</h3>
                        <label className="checkbox-row" style={{ marginBottom: '0.75rem' }}>
                          <input type="checkbox" checked={vehicleVerified} onChange={(e) => setVehicleVerified(e.target.checked)} />
                          <span>I verified the customer&apos;s identity and vehicle details match this booking.</span>
                        </label>
                        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                          <input
                            type="number"
                            min="0"
                            className="form-input"
                            style={{ maxWidth: 220 }}
                            placeholder="Starting odometer (km)"
                            value={startingOdo}
                            onChange={(e) => setStartingOdo(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={acting}
                            onClick={() => runAction(() => driverService.startTrip(bookingId, { vehicle_verified: vehicleVerified, starting_odometer: Number(startingOdo) }), 'Trip started!')}
                          >
                            Start Trip
                          </button>
                        </div>
                      </div>
                    )}

                    {user?.role === 'driver' && booking.status === 'in_progress' && (
                      <div className="action-panel">
                        <h3 className="card-title" style={{ marginBottom: '0.5rem' }}>Complete Trip &amp; Generate Fare</h3>
                        <p className="form-hint" style={{ marginBottom: '0.75rem' }}>
                          Starting odometer: <strong>{trip?.starting_odometer?.toLocaleString('en-IN')} km</strong>
                        </p>
                        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                          <input
                            type="number"
                            min={trip?.starting_odometer || 0}
                            className="form-input"
                            style={{ maxWidth: 220 }}
                            placeholder="Ending odometer (km)"
                            value={endingOdo}
                            onChange={(e) => setEndingOdo(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-success"
                            disabled={acting}
                            onClick={() => runAction(() => driverService.completeTrip(bookingId, { ending_odometer: Number(endingOdo) }), 'Trip completed and invoice generated!')}
                          >
                            Complete Trip &amp; Generate Invoice
                          </button>
                        </div>
                      </div>
                    )}

                    {user?.role === 'customer' && ['pending', 'assigned', 'accepted', 'arrived'].includes(booking.status) && (
                      <button type="button" className="btn btn-danger" disabled={acting} onClick={() => { if (window.confirm('Cancel this booking?')) runAction(() => bookingService.cancelBooking(bookingId), 'Booking cancelled.'); }}>
                        Cancel Booking
                      </button>
                    )}

                    {user?.role === 'admin' && ['pending', 'assigned', 'accepted', 'arrived', 'rejected'].includes(booking.status) && (
                      <button type="button" className="btn btn-danger" disabled={acting} onClick={() => { if (window.confirm('Cancel this booking as administrator?')) runAction(() => adminService.cancelBooking(bookingId), 'Booking cancelled.'); }}>
                        Cancel Booking
                      </button>
                    )}
                  </div>
                </div>

                {/* Invoice / Fare Breakdown (Printable) */}
                {invoice && (
                  <div className="card invoice-card">
                    <div className="card-header">
                      <div>
                        <h2 className="card-title">
                          {invoice.is_final ? 'Final Invoice' : 'Estimated Fare Breakdown'} ({invoice.invoice_number})
                        </h2>
                        <span className="form-hint">Snapshot pricing — protected from future rate changes</span>
                      </div>
                      <StatusBadge status={invoice.is_final ? 'completed' : 'pending'} />
                    </div>
                    <div className="info-list">
                      <div className="info-row"><span className="info-key">Minimum charge ({invoice.fare_breakdown.included_hours} hrs included)</span><span>{formatCurrency(invoice.fare_breakdown.minimum_charge)}</span></div>
                      <div className="info-row"><span className="info-key">Additional hours ({invoice.fare_breakdown.additional_billable_hours} × {formatCurrency(invoice.fare_breakdown.additional_hourly_rate)})</span><span>{formatCurrency(invoice.fare_breakdown.additional_charge)}</span></div>
                      <div className="info-row" style={{ fontSize: '1.05rem', fontWeight: 700 }}><span>{invoice.is_final ? 'Final Total' : 'Estimated Total'}</span><span>{formatCurrency(invoice.final_total)}</span></div>
                    </div>
                  </div>
                )}

                {/* Dual-Confirmation Payment Panel */}
                {booking.status === 'completed' && payment && (
                  <div className="card no-print">
                    <div className="card-header">
                      <div>
                        <h2 className="card-title">Payment ({formatCurrency(payment.amount)})</h2>
                        <span className="form-hint">{getFriendlyPaymentMessage(payment.payment_status)}</span>
                      </div>
                      <StatusBadge status={payment.payment_status} />
                    </div>
                    <div className="info-list" style={{ marginBottom: '1rem' }}>
                      <div className="info-row"><span className="info-key">Method</span><span style={{ textTransform: 'uppercase' }}>{payment.payment_method || 'Not selected'}</span></div>
                      {payment.upi_id_snapshot && <div className="info-row"><span className="info-key">Business UPI ID</span><span className="mono">{payment.upi_id_snapshot}</span></div>}
                      {payment.transaction_reference && <div className="info-row"><span className="info-key">UPI Reference</span><span className="mono">{payment.transaction_reference}</span></div>}
                      <div className="info-row"><span className="info-key">Customer Confirmed</span><span>{payment.customer_confirmed_at ? formatDateTime(payment.customer_confirmed_at) : 'Pending'}</span></div>
                      <div className="info-row"><span className="info-key">Driver Verified</span><span>{payment.driver_confirmed_at ? formatDateTime(payment.driver_confirmed_at) : 'Pending'}</span></div>
                      {payment.dispute_reason && <div className="info-row"><span className="info-key">Dispute Reason</span><span>{payment.dispute_reason}</span></div>}
                    </div>

                    {user?.role === 'customer' && payment.payment_status !== 'paid' && (
                      <div className="action-panel">
                        <div className="role-toggle" style={{ maxWidth: 280, marginBottom: '0.85rem' }}>
                          <button type="button" className={`role-option ${payMethod === 'upi' ? 'active' : ''}`} onClick={() => setPayMethod('upi')}>Google Pay / UPI</button>
                          <button type="button" className={`role-option ${payMethod === 'cash' ? 'active' : ''}`} onClick={() => setPayMethod('cash')}>Cash</button>
                        </div>
                        {payMethod === 'upi' && (
                          <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                            <label className="form-label">Pay to UPI ID: <strong className="mono">{payment.upi_id_snapshot}</strong></label>
                            <input
                              type="text"
                              className="form-input mono"
                              placeholder="Enter UPI transaction reference number"
                              value={upiRef}
                              onChange={(e) => setUpiRef(e.target.value)}
                            />
                          </div>
                        )}
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={acting}
                          onClick={() => runAction(() => paymentService.customerConfirm(bookingId, { payment_method: payMethod, transaction_reference: payMethod === 'upi' ? upiRef : undefined }), 'Payment confirmed!')}
                        >
                          Confirm {payMethod === 'upi' ? 'UPI Payment Sent' : 'Cash Handed Over'}
                        </button>
                      </div>
                    )}

                    {user?.role === 'driver' && payment.payment_status !== 'paid' && (
                      <div className="action-panel">
                        <p className="form-hint" style={{ marginBottom: '0.75rem' }}>
                          Independently verify bank/UPI receipt or cash in hand before confirming.
                        </p>
                        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                          <button type="button" className="btn btn-success" disabled={acting} onClick={() => runAction(() => paymentService.driverVerify(bookingId, { received: true }), 'Payment verified!')}>
                            Confirm Payment Received
                          </button>
                        </div>
                        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                          <input
                            type="text"
                            className="form-input"
                            style={{ maxWidth: 280 }}
                            placeholder="Reason if not received..."
                            value={disputeReason}
                            onChange={(e) => setDisputeReason(e.target.value)}
                          />
                          <button type="button" className="btn btn-danger btn-sm" disabled={acting} onClick={() => runAction(() => paymentService.driverVerify(bookingId, { received: false, dispute_reason: disputeReason }), 'Payment flagged as disputed.')}>
                            Flag Not Received
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Two-Way Rating Section */}
                {booking.status === 'completed' && (user?.role === 'customer' || user?.role === 'driver') && (
                  <div className="card no-print">
                    <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>
                      {user.role === 'customer' ? 'Rate Your Driver' : 'Rate Customer'}
                    </h2>
                    {myRating ? (
                      <div className="alert alert-success" style={{ marginBottom: 0 }}>
                        <Star size={16} /> You rated this trip <strong>{myRating.overall_rating}/5</strong>. {myRating.review && `"${myRating.review}"`}
                      </div>
                    ) : (
                      <div className="form-stack">
                        <div className="form-row-2">
                          <div className="form-group">
                            <label className="form-label">Overall Rating (1–5)</label>
                            <select className="form-select" value={overallRating} onChange={(e) => setOverallRating(Number(e.target.value))}>
                              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} Stars</option>)}
                            </select>
                          </div>
                          <div className="form-group">
                            <label className="form-label">{user.role === 'customer' ? 'Punctuality' : 'Behaviour'}</label>
                            <select className="form-select" value={sub1} onChange={(e) => setSub1(Number(e.target.value))}>
                              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                            </select>
                          </div>
                        </div>
                        <div className="form-row-2">
                          <div className="form-group">
                            <label className="form-label">{user.role === 'customer' ? 'Driving Quality' : 'Communication'}</label>
                            <select className="form-select" value={sub2} onChange={(e) => setSub2(Number(e.target.value))}>
                              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                            </select>
                          </div>
                          <div className="form-group">
                            <label className="form-label">{user.role === 'customer' ? 'Professionalism' : 'Cooperation'}</label>
                            <select className="form-select" value={sub3} onChange={(e) => setSub3(Number(e.target.value))}>
                              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                            </select>
                          </div>
                        </div>
                        <textarea
                          className="form-textarea"
                          placeholder="Share a short review (optional)..."
                          value={reviewText}
                          onChange={(e) => setReviewText(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ alignSelf: 'flex-start' }}
                          disabled={acting}
                          onClick={() => {
                            const payload = user.role === 'customer'
                              ? { booking_id: Number(bookingId), overall_rating: overallRating, punctuality: sub1, driving_quality: sub2, professionalism: sub3, review: reviewText }
                              : { booking_id: Number(bookingId), overall_rating: overallRating, behaviour: sub1, communication: sub2, cooperation: sub3, review: reviewText };
                            runAction(() => ratingService.submit(payload), 'Thank you for your feedback!');
                          }}
                        >
                          Submit Rating
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Trip Evidence Photos (Odometer & Condition) */}
                <div className="card no-print">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Trip Evidence Photos</h2>
                      <span className="form-hint">Uploaded odometer and vehicle condition photos</span>
                    </div>
                  </div>
                  {(user?.role === 'driver' && ['accepted', 'arrived', 'in_progress', 'completed'].includes(booking.status)) || user?.role === 'admin' ? (
                    <div className="uploader-grid">
                      {[
                        { key: 'start_condition', label: 'Start Condition' },
                        { key: 'start_odometer', label: 'Start Odometer' },
                        { key: 'end_odometer', label: 'End Odometer' },
                        { key: 'damage', label: 'Damage (Optional)' },
                      ].map((slot) => (
                        <ImageUploader
                          key={slot.key}
                          label={slot.label}
                          entityType="trip"
                          entityId={booking.id}
                          category={slot.key}
                          existingFile={tripPhotos.find((p) => p.category === slot.key)}
                          onUploaded={loadBooking}
                          onDeleted={loadBooking}
                        />
                      ))}
                    </div>
                  ) : tripPhotos.length === 0 ? (
                    <p className="form-hint">No trip evidence photos uploaded yet.</p>
                  ) : (
                    <div className="uploader-grid">
                      {tripPhotos.map((p) => (
                        <div key={p.id} className="uploader-card">
                          <span className="uploader-label">{formatStatusLabel(p.category)}</span>
                          <SecureImage mediaId={p.id} alt={p.category} className="uploader-preview" />
                          <span className="form-hint" style={{ fontSize: '0.72rem' }}>{formatDateTime(p.created_at)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Status History */}
                <div className="card no-print">
                  <div className="card-header"><h2 className="card-title">Status History</h2></div>
                  {booking.history && booking.history.length > 0 ? (
                    <div className="timeline">
                      {booking.history.map((entry) => (
                        <div key={entry.id} className="timeline-item">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            {entry.previous_status ? (<><StatusBadge status={entry.previous_status} /><span>→</span></>) : <span className="form-hint">Created as</span>}
                            <StatusBadge status={entry.new_status} />
                          </div>
                          <div className="timeline-meta">{entry.changed_by_name} ({formatStatusLabel(entry.changed_by_role)}) · {formatDateTime(entry.created_at)}</div>
                        </div>
                      ))}
                    </div>
                  ) : <p className="form-hint">No status transitions recorded.</p>}
                </div>
              </div>

              {/* Right Column: Vehicle, Odometer, Customer & Driver Info */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div className="card">
                  <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>Vehicle Details</h2>
                  {v ? (
                    <div className="info-list">
                      <div className="info-row"><span className="info-key">Vehicle</span><span>{v.manufacturer} {v.model}</span></div>
                      <div className="info-row"><span className="info-key">Category</span><span>{v.category}</span></div>
                      <div className="info-row"><span className="info-key">Registration</span><span className="mono">{v.registration_number}</span></div>
                      <div className="info-row"><span className="info-key">Colour</span><span>{v.colour}</span></div>
                      <div className="info-row"><span className="info-key">Transmission</span><span style={{ textTransform: 'capitalize' }}>{v.transmission_type}</span></div>
                      {v.notes && <div className="info-row"><span className="info-key">Notes</span><span style={{ textAlign: 'right' }}>{v.notes}</span></div>}
                    </div>
                  ) : (
                    <p className="form-hint">No vehicle details attached to this booking.</p>
                  )}
                  {vehiclePhotos.length > 0 && (
                    <div style={{ marginTop: '0.9rem' }}>
                      <div className="form-label" style={{ marginBottom: '0.5rem' }}>Vehicle Photos</div>
                      <div className="uploader-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                        {vehiclePhotos.map((p) => (
                          <SecureImage key={p.id} mediaId={p.id} alt={p.category} className="secure-thumb" />
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {trip && (trip.starting_odometer !== null || trip.ending_odometer !== null) && (
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>Odometer Tracking (Manual)</h2>
                    <div className="info-list">
                      <div className="info-row"><span className="info-key">Start Reading</span><span>{trip.starting_odometer !== null ? `${trip.starting_odometer.toLocaleString('en-IN')} km` : '—'}</span></div>
                      <div className="info-row"><span className="info-key">End Reading</span><span>{trip.ending_odometer !== null ? `${trip.ending_odometer.toLocaleString('en-IN')} km` : '—'}</span></div>
                      <div className="info-row" style={{ fontWeight: 700 }}><span className="info-key">Distance Travelled</span><span>{trip.distance_km !== null ? `${trip.distance_km} km` : '—'}</span></div>
                      <div className="info-row"><span className="info-key">Customer Confirmed</span><span>{trip.customer_odometer_confirmed_at ? 'Yes' : 'Pending'}</span></div>
                    </div>
                    {user?.role === 'customer' && !trip.customer_odometer_confirmed_at && (
                      <button type="button" className="btn btn-secondary btn-sm no-print" style={{ marginTop: '0.85rem' }} disabled={acting} onClick={() => runAction(() => bookingService.confirmOdometer(bookingId), 'Odometer reading confirmed.')}>
                        Confirm Odometer Reading
                      </button>
                    )}
                  </div>
                )}

                {(user?.role === 'driver' || user?.role === 'admin') && booking.customer && (
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>Customer Information</h2>
                    <div className="info-list">
                      <div className="info-row"><span className="info-key">Name</span><Link to={`/customers/${booking.customer.id}`} className="auth-link">{booking.customer.full_name}</Link></div>
                      <div className="info-row"><span className="info-key">Phone</span><span>{booking.customer.phone || 'Available once accepted'}</span></div>
                      <div className="info-row"><span className="info-key">Email</span><span>{booking.customer.email || 'Hidden for privacy'}</span></div>
                    </div>
                  </div>
                )}

                <div className="card">
                  <div className="card-header" style={{ marginBottom: '0.85rem' }}>
                    <h2 className="card-title">Assigned Driver</h2>
                    {user?.role === 'customer' && booking.driver && (
                      <button
                        type="button"
                        className={`heart-btn ${isFavouriteDriver ? 'active' : ''}`}
                        aria-label={isFavouriteDriver ? 'Remove from favourites' : 'Add to favourites'}
                        onClick={() =>
                          runAction(
                            async () => {
                              if (isFavouriteDriver) {
                                const res = await favouriteService.remove(booking.driver.id);
                                setIsFavouriteDriver(false);
                                return res;
                              }
                              const res = await favouriteService.add(booking.driver.id);
                              setIsFavouriteDriver(true);
                              return res;
                            },
                            'Favourites updated.'
                          )
                        }
                      >
                        <Heart size={16} fill={isFavouriteDriver ? 'currentColor' : 'none'} />
                      </button>
                    )}
                  </div>
                  {booking.driver ? (
                    <div className="info-list">
                      <div className="info-row"><span className="info-key">Name</span><Link to={`/drivers/${booking.driver.id}`} className="auth-link">{booking.driver.full_name}</Link></div>
                      <div className="info-row"><span className="info-key">Phone</span><span>{booking.driver.phone || 'Available once accepted'}</span></div>
                      {booking.driver.license_number && <div className="info-row"><span className="info-key">Licence</span><span className="mono">{booking.driver.license_number}</span></div>}
                      {booking.driver.experience_years !== undefined && <div className="info-row"><span className="info-key">Experience</span><span>{booking.driver.experience_years} yrs</span></div>}
                    </div>
                  ) : (
                    <p className="form-hint">No driver assigned yet. Open to available verified drivers.</p>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
