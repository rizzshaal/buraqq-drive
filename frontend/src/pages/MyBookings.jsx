import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CalendarPlus, RefreshCw } from 'lucide-react';
import BookingCard from '../components/BookingCard';
import Loading from '../components/Loading';
import { getApiErrorMessage } from '../services/api';
import { bookingService } from '../services/bookingService';

const CANCELLABLE = new Set(['pending', 'assigned', 'accepted', 'arrived']);

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionId, setActionId] = useState(null);

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const data = await bookingService.getMyBookings(statusFilter);
      setBookings(data.bookings || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load bookings.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCancel = async (id) => {
    if (!window.confirm(`Cancel Booking #${id}?`)) return;
    setActionId(id);
    setError('');
    try {
      await bookingService.cancelBooking(id);
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not cancel booking.'));
    } finally {
      setActionId(null);
    }
  };

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 820 }}>
        <div className="page-header">
          <div>
            <h1 className="page-title" style={{ fontSize: '1.45rem' }}>My Bookings</h1>
            <p className="page-subtitle">Your upcoming, active, and past driver trips.</p>
          </div>
          <Link to="/book" className="btn btn-primary btn-sm">
            <CalendarPlus size={16} /> Book Driver
          </Link>
        </div>

        <div className="table-toolbar">
          <select
            className="form-select"
            style={{ maxWidth: 200 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter bookings by status"
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="assigned">Assigned</option>
            <option value="accepted">Accepted</option>
            <option value="arrived">Driver Arrived</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <button type="button" className="btn btn-secondary btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <Loading message="Loading booking history..." />
        ) : bookings.length === 0 ? (
          <div className="empty-state">
            <h3>No bookings found</h3>
            <p>Try selecting another status filter or book a new driver.</p>
          </div>
        ) : (
          <div className="booking-list">
            {bookings.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                viewerRole="customer"
                actions={
                  CANCELLABLE.has(booking.status) ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={actionId === booking.id}
                      onClick={() => handleCancel(booking.id)}
                    >
                      {actionId === booking.id ? 'Cancelling...' : 'Cancel'}
                    </button>
                  ) : null
                }
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
