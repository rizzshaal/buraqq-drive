import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Star } from 'lucide-react';
import Loading from '../components/Loading';
import SecureImage from '../components/SecureImage';
import StatusBadge from '../components/StatusBadge';
import { getApiErrorMessage } from '../services/api';
import { profileService } from '../services/profileService';
import { formatDate } from '../utils/format';

export default function CustomerPublicProfile() {
  const { customerId } = useParams();
  const navigate = useNavigate();

  const [customer, setCustomer] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    profileService
      .getLimitedCustomer(customerId)
      .then((res) => {
        setCustomer(res.customer);
        setReviews(res.reviews || []);
      })
      .catch((err) => setError(getApiErrorMessage(err, 'Could not load customer profile.')))
      .finally(() => setLoading(false));
  }, [customerId]);

  if (loading) {
    return (
      <section className="page-section">
        <div className="container"><Loading message="Loading customer profile..." /></div>
      </section>
    );
  }

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 680 }}>
        <button type="button" className="btn btn-ghost btn-sm" style={{ marginBottom: '0.9rem' }} onClick={() => navigate(-1)}>
          <ArrowLeft size={16} /> Back
        </button>

        {error && <div className="alert alert-error"><AlertCircle size={18} /><span>{error}</span></div>}

        {customer && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                <div className="profile-avatar-lg">
                  {customer.avatar_id ? (
                    <SecureImage mediaId={customer.avatar_id} alt={customer.full_name} className="driver-avatar-img" />
                  ) : (
                    (customer.full_name || 'C')[0]
                  )}
                </div>
                <div>
                  <h1 className="page-title" style={{ fontSize: '1.4rem' }}>{customer.full_name}</h1>
                  <div style={{ marginTop: '0.35rem', display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <StatusBadge status={customer.account_status} />
                    <span className="form-hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Star size={14} /> {customer.average_rating ?? 'New'} ({customer.review_count})
                    </span>
                  </div>
                </div>
              </div>

              <div className="info-list">
                <div className="info-row"><span className="info-key">Member Since</span><span>{formatDate(customer.member_since)}</span></div>
                <div className="info-row"><span className="info-key">Completed Bookings</span><span>{customer.completed_bookings}</span></div>
              </div>
              <p className="form-hint" style={{ marginTop: '0.85rem' }}>
                Contact details and exact pickup address are only visible on accepted bookings.
              </p>
            </div>

            <div className="card">
              <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>Driver Reviews ({reviews.length})</h2>
              {reviews.length === 0 ? (
                <div className="empty-state">No driver reviews yet.</div>
              ) : (
                <div className="booking-list">
                  {reviews.map((r) => (
                    <div key={r.id} className="action-panel">
                      <div className="booking-card-top" style={{ marginBottom: '0.4rem' }}>
                        <strong>{r.reviewer_name}</strong>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Star size={14} /> {r.overall_rating}/5
                        </span>
                      </div>
                      {r.review && <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>{r.review}</p>}
                      <div className="form-hint">
                        {r.communication && `Communication: ${r.communication}/5 · `}
                        {r.behaviour && `Behaviour: ${r.behaviour}/5 · `}
                        {r.cooperation && `Cooperation: ${r.cooperation}/5 · `}
                        {formatDate(r.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
