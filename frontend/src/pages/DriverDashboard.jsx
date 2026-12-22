import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Briefcase, CheckCircle2, Phone, Wallet } from 'lucide-react';
import Loading from '../components/Loading';
import StatisticCard from '../components/StatisticCard';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import { driverService } from '../services/driverService';
import { formatCurrency } from '../utils/format';
import { getFriendlyBookingMessage, getFriendlyVerificationLabel } from '../utils/statusCopy';

export default function DriverDashboard() {
  const { user, refreshUser } = useAuth();
  const [availability, setAvailability] = useState(
    user?.driver_profile?.availability_status || 'offline'
  );
  const [offlineQueued, setOfflineQueued] = useState(false);
  const [verification, setVerification] = useState(
    user?.driver_profile?.verification_status || 'pending'
  );
  const [earnings, setEarnings] = useState({
    today_completed: 0,
    today_earnings: 0,
    total_completed: 0,
    total_earnings: 0,
    pending_total: 0,
  });
  const [currentBooking, setCurrentBooking] = useState(null);
  const [openCount, setOpenCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setError('');
      setLoading(true);
    }
    try {
      const [assignedRes, openRes, earnRes] = await Promise.all([
        driverService.getBookings(''),
        driverService.getOpenBookings(),
        driverService.getEarnings(),
      ]);
      setAvailability(assignedRes.availability_status || 'offline');
      setVerification(assignedRes.verification_status || 'pending');
      setOpenCount(openRes.count || 0);
      setEarnings({
        today_completed: earnRes.today_completed || 0,
        today_earnings: earnRes.today_earnings || 0,
        total_completed: earnRes.total_completed || 0,
        total_earnings: earnRes.total_earnings || 0,
        pending_total: earnRes.pending_total || 0,
      });
      const active = (assignedRes.bookings || []).find((b) =>
        ['assigned', 'accepted', 'arrived', 'in_progress'].includes(b.status)
      );
      setCurrentBooking(active || null);
    } catch (err) {
      if (!silent) setError(getApiErrorMessage(err, 'Could not load driver home.'));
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

  const handleAvailabilityChange = async (nextStatus) => {
    if (nextStatus === availability && !(nextStatus === 'offline' && !offlineQueued)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await driverService.updateAvailability(nextStatus);
      setAvailability(data.driver_profile.availability_status);
      setOfflineQueued(Boolean(data.offline_queued));
      setNotice(data.message);
      await refreshUser();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update availability.'));
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAction = async (bookingId, status) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (status === 'arrived') {
        await driverService.markArrived(bookingId);
        setNotice('Marked as arrived.');
      } else {
        const res = await driverService.updateBookingStatus(bookingId, status);
        if (res.availability_status) setAvailability(res.availability_status);
        setNotice(status === 'accepted' ? 'Booking accepted. Your status is now Busy.' : 'Booking updated.');
      }
      await load(true);
      await refreshUser();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update booking.'));
    } finally {
      setBusy(false);
    }
  };

  const hasActive = Boolean(currentBooking);

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 780 }}>
        {/* Header + Status Badge */}
        <div className="page-header" style={{ marginBottom: '1rem', alignItems: 'center' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
              <h1 className="page-title" style={{ fontSize: '1.45rem' }}>
                {user?.full_name}
              </h1>
              <StatusBadge status={verification} />
            </div>
            <p className="page-subtitle">
              {getFriendlyVerificationLabel(verification)}
            </p>
          </div>
          <StatusBadge status={availability} />
        </div>

        {/* Clean 3-State Availability Selector (Backend-enforced) */}
        <div className="card" style={{ marginBottom: '1.1rem', padding: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.65rem' }}>
            <div>
              <strong style={{ fontSize: '0.95rem' }}>Availability Status</strong>
              <p className="form-hint" style={{ marginTop: 2 }}>
                {hasActive
                  ? 'Automatically set to Busy while you have an active booking.'
                  : offlineQueued
                    ? 'You will automatically switch to Offline once finished.'
                    : 'Your status updates automatically when you accept or complete jobs.'}
              </p>
            </div>
          </div>
          <div className="availability-segmented" role="group" aria-label="Availability status">
            {['available', 'busy', 'offline'].map((st) => {
              const isActive = availability === st;
              const disabled = busy || (st === 'available' && hasActive);
              return (
                <button
                  key={st}
                  type="button"
                  className={`avail-option ${isActive ? `active ${st}` : ''}`}
                  disabled={disabled}
                  onClick={() => handleAvailabilityChange(st)}
                >
                  <span className={`avail-dot ${st}`} aria-hidden="true" />
                  {st.charAt(0).toUpperCase() + st.slice(1)}
                </button>
              );
            })}
          </div>
        </div>

        {verification !== 'approved' && (
          <div className="alert alert-info">
            <AlertCircle size={18} />
            <span>
              Complete your verification documents on your{' '}
              <Link to="/profile" className="auth-link">Profile page</Link> to accept jobs.
            </span>
          </div>
        )}

        {error && <div className="alert alert-error"><AlertCircle size={18} /><span>{error}</span></div>}
        {notice && <div className="alert alert-success"><CheckCircle2 size={18} /><span>{notice}</span></div>}

        {loading ? (
          <Loading message="Loading driver home..." />
        ) : (
          <>
            {/* Current Active Work */}
            {currentBooking ? (
              <div className="active-trip-card">
                <div className="booking-card-top" style={{ marginBottom: '0.35rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <span className="booking-id">ACTIVE WORK #{currentBooking.id}</span>
                    <StatusBadge status={currentBooking.booking_type || 'scheduled'} />
                  </div>
                  <StatusBadge status={currentBooking.status} />
                </div>
                <p className="active-trip-msg">
                  {getFriendlyBookingMessage(currentBooking.status)}
                </p>
                <div className="info-list" style={{ marginBottom: '1rem' }}>
                  <div className="info-row">
                    <span className="info-key">Customer</span>
                    {currentBooking.customer?.id ? (
                      <Link to={`/customers/${currentBooking.customer.id}`} style={{ fontWeight: 600 }}>
                        {currentBooking.customer.full_name}
                      </Link>
                    ) : (
                      <span>{currentBooking.customer?.full_name}</span>
                    )}
                  </div>
                  {currentBooking.vehicle && (
                    <div className="info-row">
                      <span className="info-key">Vehicle</span>
                      <span>
                        {currentBooking.vehicle.manufacturer} {currentBooking.vehicle.model} ·{' '}
                        <span className="mono">{currentBooking.vehicle.registration_number}</span>
                      </span>
                    </div>
                  )}
                  <div className="info-row">
                    <span className="info-key">Pickup</span>
                    <span style={{ textAlign: 'right' }}>{currentBooking.pickup_location}</span>
                  </div>
                  <div className="info-row">
                    <span className="info-key">Destination</span>
                    <span style={{ textAlign: 'right' }}>{currentBooking.destination}</span>
                  </div>
                  <div className="info-row">
                    <span className="info-key">Est. Fare</span>
                    <strong>{formatCurrency(currentBooking.estimated_fare)}</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  {currentBooking.status === 'assigned' && (
                    <>
                      <button type="button" className="btn btn-success" disabled={busy} onClick={() => handleQuickAction(currentBooking.id, 'accepted')}>ACCEPT</button>
                      <button type="button" className="btn btn-danger" disabled={busy} onClick={() => handleQuickAction(currentBooking.id, 'rejected')}>REJECT</button>
                    </>
                  )}
                  {currentBooking.status === 'accepted' && (
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => handleQuickAction(currentBooking.id, 'arrived')}>MARK ARRIVED</button>
                  )}
                  {currentBooking.status === 'arrived' && (
                    <Link to={`/bookings/${currentBooking.id}`} className="btn btn-primary">START TRIP</Link>
                  )}
                  {currentBooking.status === 'in_progress' && (
                    <Link to={`/bookings/${currentBooking.id}`} className="btn btn-success">COMPLETE TRIP</Link>
                  )}
                  {currentBooking.customer?.phone && (
                    <a href={`tel:${currentBooking.customer.phone}`} className="btn btn-secondary">
                      <Phone size={15} /> Call
                    </a>
                  )}
                  <Link to={`/bookings/${currentBooking.id}`} className="btn btn-secondary">Details</Link>
                </div>
              </div>
            ) : (
              <div className="hero-action-card">
                <div>
                  <h2>{openCount > 0 ? `${openCount} new work request(s)` : 'No active work right now'}</h2>
                  <p>
                    {openCount > 0
                      ? 'Inspect incoming requests and accept jobs when ready.'
                      : 'Stay Available to receive instant and scheduled booking requests.'}
                  </p>
                </div>
                <Link to="/driver/jobs" className="btn btn-primary">
                  <Briefcase size={16} /> View New Work <ArrowRight size={15} />
                </Link>
              </div>
            )}

            {/* Quick Summary: Completed Work & Earnings */}
            <div className="stats-grid-2" style={{ marginTop: '1rem' }}>
              <StatisticCard label="Today's Completed" value={earnings.today_completed} />
              <StatisticCard label="Today's Earnings" value={formatCurrency(earnings.today_earnings)} />
              <StatisticCard label="Total Completed" value={earnings.total_completed} />
              <StatisticCard label="Total Earnings" value={formatCurrency(earnings.total_earnings)} />
            </div>

            <div className="quick-links-row">
              <Link to="/driver/jobs" className="btn btn-secondary" style={{ flex: 1 }}>
                <Briefcase size={16} /> New Work &amp; Completed Jobs
              </Link>
              <Link to="/driver/earnings" className="btn btn-secondary" style={{ flex: 1 }}>
                <Wallet size={16} /> Payment History
                {earnings.pending_total > 0 && (
                  <span className="badge badge-pending" style={{ marginLeft: 4 }}>
                    {formatCurrency(earnings.pending_total)} pending
                  </span>
                )}
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
