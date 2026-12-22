import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import Loading from '../components/Loading';
import StatisticCard from '../components/StatisticCard';
import StatusBadge from '../components/StatusBadge';
import { getApiErrorMessage } from '../services/api';
import { driverService } from '../services/driverService';
import { formatCurrency, formatDate } from '../utils/format';

export default function DriverEarnings() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    driverService
      .getEarnings()
      .then(setData)
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load payment history.')))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 820 }}>
        <div className="page-header">
          <div>
            <h1 className="page-title" style={{ fontSize: '1.45rem' }}>Payment History</h1>
            <p className="page-subtitle">Daily, weekly, and monthly earnings with UPI and cash breakdowns.</p>
          </div>
        </div>

        {error && <div className="alert alert-error"><AlertCircle size={18} /><span>{error}</span></div>}

        {loading || !data ? (
          <Loading message="Loading payment history..." />
        ) : (
          <>
            <div className="stats-grid-2" style={{ marginBottom: '0.85rem' }}>
              <StatisticCard label="Total Earnings" value={formatCurrency(data.total_earnings)} />
              <StatisticCard label="Today" value={formatCurrency(data.today_earnings)} />
              <StatisticCard label="Last 7 Days" value={formatCurrency(data.weekly_earnings ?? data.today_earnings)} />
              <StatisticCard label="This Month" value={formatCurrency(data.monthly_earnings ?? data.total_earnings)} />
            </div>

            <div className="card" style={{ marginBottom: '1.15rem' }}>
              <h2 className="card-title" style={{ marginBottom: '0.75rem' }}>Payment Breakdown</h2>
              <div className="info-list">
                <div className="info-row">
                  <span className="info-key">Paid Trips Total</span>
                  <strong>{formatCurrency(data.paid_total ?? 0)}</strong>
                </div>
                <div className="info-row">
                  <span className="info-key">Pending Payments</span>
                  <strong>{formatCurrency(data.pending_total ?? 0)}</strong>
                </div>
                <div className="info-row">
                  <span className="info-key">UPI / Google Pay Received</span>
                  <span>{formatCurrency(data.upi_total ?? 0)}</span>
                </div>
                <div className="info-row">
                  <span className="info-key">Cash Received</span>
                  <span>{formatCurrency(data.cash_total ?? 0)}</span>
                </div>
                <div className="info-row">
                  <span className="info-key">Total Distance Driven</span>
                  <span>{data.total_km} km</span>
                </div>
              </div>
            </div>

            <div className="card">
              <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>
                Booking Payment Breakdowns ({data.total_completed})
              </h2>
              {data.trips.length === 0 ? (
                <div className="empty-state">
                  <h3>No completed trips yet</h3>
                  <p>Payment records will appear once you complete journeys.</p>
                </div>
              ) : (
                <div className="booking-list">
                  {data.trips.map((t) => (
                    <div key={t.booking_id} className="booking-card">
                      <div className="booking-card-top">
                        <Link to={`/bookings/${t.booking_id}`} className="booking-id">
                          BOOKING #{t.booking_id}
                        </Link>
                        <StatusBadge status={t.payment_status} />
                      </div>
                      <div style={{ fontSize: '0.92rem', marginBottom: '0.45rem' }}>
                        {t.pickup_location} → {t.destination}
                      </div>
                      <div className="info-list" style={{ marginBottom: '0.45rem' }}>
                        <div className="info-row">
                          <span className="info-key">Customer</span>
                          {t.customer_id ? (
                            <Link to={`/customers/${t.customer_id}`}>{t.customer_name || 'Customer'}</Link>
                          ) : (
                            <span>{t.customer_name || 'Customer'}</span>
                          )}
                        </div>
                        <div className="info-row">
                          <span className="info-key">Method</span>
                          <span style={{ textTransform: 'uppercase' }}>{t.payment_method || 'Pending selection'}</span>
                        </div>
                        {t.transaction_reference && (
                          <div className="info-row">
                            <span className="info-key">UPI Reference</span>
                            <span className="mono">{t.transaction_reference}</span>
                          </div>
                        )}
                        <div className="info-row">
                          <span className="info-key">Distance / Duration</span>
                          <span>{t.distance_km} km · {t.duration_minutes ?? 0} min</span>
                        </div>
                      </div>
                      <div className="info-row">
                        <span className="form-hint">{formatDate(t.completed_at)}</span>
                        <strong>{formatCurrency(t.amount)}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
