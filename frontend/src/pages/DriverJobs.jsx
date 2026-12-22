import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import BookingCard from '../components/BookingCard';
import Loading from '../components/Loading';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import { driverService } from '../services/driverService';
import { formatCurrency, formatDate } from '../utils/format';

export default function DriverJobs() {
  const { user, refreshUser } = useAuth();
  const [openBookings, setOpenBookings] = useState([]);
  const [myBookings, setMyBookings] = useState([]);
  const [verification, setVerification] = useState(user?.driver_profile?.verification_status || 'pending');
  const [availability, setAvailability] = useState(user?.driver_profile?.availability_status || 'offline');
  const [tab, setTab] = useState('open');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setError('');
      setLoading(true);
    }
    try {
      const [openRes, mineRes] = await Promise.all([
        driverService.getOpenBookings(),
        driverService.getBookings(''),
      ]);
      setOpenBookings(openRes.bookings || []);
      setMyBookings(mineRes.bookings || []);
      setVerification(mineRes.verification_status || 'pending');
      setAvailability(mineRes.availability_status || 'offline');
    } catch (err) {
      if (!silent) setError(getApiErrorMessage(err, 'Could not load jobs.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        load(true);
      }
    }, 12000);
    return () => clearInterval(timer);
  }, [load]);

  const activeTrips = myBookings.filter((b) =>
    ['assigned', 'accepted', 'arrived', 'in_progress'].includes(b.status)
  );
  const completedTrips = myBookings.filter((b) => b.status === 'completed');

  const canClaim =
    verification === 'approved' &&
    availability === 'available' &&
    activeTrips.length === 0;

  const handleClaim = async (id) => {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      const data = await driverService.claimBooking(id);
      setNotice(data.message);
      setTab('active');
      await load(true);
      await refreshUser();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not accept job.'));
      await load(true);
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectOpen = async (id) => {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      const data = await driverService.rejectOpenRequest(id);
      setNotice(data.message);
      await load(true);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not reject request.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleStatus = async (id, status) => {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      if (status === 'arrived') await driverService.markArrived(id);
      else await driverService.updateBookingStatus(id, status);
      setNotice(
        status === 'accepted'
          ? 'Booking accepted. Your status is now Busy.'
          : status === 'rejected'
            ? 'Booking rejected. Your availability has been recalculated.'
            : 'Booking updated.'
      );
      await load(true);
      await refreshUser();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update booking.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 820 }}>
        <div className="page-header">
          <div>
            <h1 className="page-title" style={{ fontSize: '1.45rem' }}>New Work &amp; Jobs</h1>
            <p className="page-subtitle">
              Current status: <StatusBadge status={availability} />
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => load(false)} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        <div className="role-toggle" style={{ maxWidth: 420, marginBottom: '1.1rem' }}>
          <button type="button" className={`role-option ${tab === 'open' ? 'active' : ''}`} onClick={() => setTab('open')}>
            New Work ({openBookings.length})
          </button>
          <button type="button" className={`role-option ${tab === 'active' ? 'active' : ''}`} onClick={() => setTab('active')}>
            Active ({activeTrips.length})
          </button>
          <button type="button" className={`role-option ${tab === 'completed' ? 'active' : ''}`} onClick={() => setTab('completed')}>
            Completed ({completedTrips.length})
          </button>
        </div>

        {error && <div className="alert alert-error"><AlertCircle size={18} /><span>{error}</span></div>}
        {notice && <div className="alert alert-success"><CheckCircle2 size={18} /><span>{notice}</span></div>}

        {loading ? (
          <Loading message="Loading jobs..." />
        ) : tab === 'open' ? (
          openBookings.length === 0 ? (
            <div className="empty-state">
              <h3>No new work requests</h3>
              <p>Incoming instant and scheduled requests appear here automatically.</p>
            </div>
          ) : (
            <div className="booking-list">
              {openBookings.map((b) => (
                <div key={b.id}>
                  <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
                    <StatusBadge status={b.booking_type || 'scheduled'} />
                    {b.is_preferred_for_me && <span className="badge badge-preferred">Preferred by Customer</span>}
                  </div>
                  <BookingCard
                    booking={b}
                    viewerRole="driver"
                    actions={
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={!canClaim || busyId === b.id}
                          onClick={() => handleClaim(b.id)}
                        >
                          {busyId === b.id
                            ? 'Accepting...'
                            : verification !== 'approved'
                              ? 'Verification Required'
                              : activeTrips.length > 0
                                ? 'Finish Active Trip First'
                                : availability !== 'available'
                                  ? 'Set Available to Accept'
                                  : 'ACCEPT'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyId === b.id}
                          onClick={() => handleRejectOpen(b.id)}
                        >
                          REJECT
                        </button>
                      </>
                    }
                  />
                </div>
              ))}
            </div>
          )
        ) : tab === 'active' ? (
          activeTrips.length === 0 ? (
            <div className="empty-state">
              <h3>No active jobs</h3>
              <p>Accept a new work request to start driving.</p>
            </div>
          ) : (
            <div className="booking-list">
              {activeTrips.map((b) => (
                <BookingCard
                  key={b.id}
                  booking={b}
                  viewerRole="driver"
                  actions={
                    <>
                      {b.status === 'assigned' && (
                        <>
                          <button type="button" className="btn btn-success btn-sm" disabled={busyId === b.id} onClick={() => handleStatus(b.id, 'accepted')}>ACCEPT</button>
                          <button type="button" className="btn btn-danger btn-sm" disabled={busyId === b.id} onClick={() => handleStatus(b.id, 'rejected')}>REJECT</button>
                        </>
                      )}
                      {b.status === 'accepted' && (
                        <button type="button" className="btn btn-primary btn-sm" disabled={busyId === b.id} onClick={() => handleStatus(b.id, 'arrived')}>MARK ARRIVED</button>
                      )}
                      {b.status === 'arrived' && (
                        <Link to={`/bookings/${b.id}`} className="btn btn-primary btn-sm">START TRIP</Link>
                      )}
                      {b.status === 'in_progress' && (
                        <Link to={`/bookings/${b.id}`} className="btn btn-success btn-sm">COMPLETE TRIP</Link>
                      )}
                    </>
                  }
                />
              ))}
            </div>
          )
        ) : completedTrips.length === 0 ? (
          <div className="empty-state">
            <h3>No completed work yet</h3>
            <p>Finished trips with final fares and payment status will appear here.</p>
          </div>
        ) : (
          <div className="booking-list">
            {completedTrips.map((b) => (
              <div key={b.id} className="booking-card">
                <div className="booking-card-top">
                  <Link to={`/bookings/${b.id}`} className="booking-id">TRIP #{b.id}</Link>
                  <StatusBadge status={b.payment?.payment_status || 'unpaid'} />
                </div>
                <div className="info-list" style={{ marginBottom: '0.65rem' }}>
                  <div className="info-row">
                    <span className="info-key">Date</span>
                    <span>{formatDate(b.trip_details?.trip_completed_at || b.updated_at)}</span>
                  </div>
                  <div className="info-row">
                    <span className="info-key">Customer</span>
                    {b.customer?.id ? (
                      <Link to={`/customers/${b.customer.id}`}>{b.customer.full_name}</Link>
                    ) : (
                      <span>{b.customer?.full_name || 'Customer'}</span>
                    )}
                  </div>
                  <div className="info-row">
                    <span className="info-key">Route</span>
                    <span style={{ textAlign: 'right' }}>{b.pickup_location} → {b.destination}</span>
                  </div>
                  <div className="info-row">
                    <span className="info-key">Distance / Duration</span>
                    <span>
                      {b.trip_details?.distance_km ?? 0} km ·{' '}
                      {b.trip_details?.actual_duration_minutes ?? (b.estimated_duration_hours * 60)} min
                    </span>
                  </div>
                  <div className="info-row">
                    <span className="info-key">Final Fare</span>
                    <strong>{formatCurrency(b.final_fare || b.estimated_fare)}</strong>
                  </div>
                </div>
                <Link to={`/bookings/${b.id}`} className="btn btn-secondary btn-sm">View Details &amp; Invoice</Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
