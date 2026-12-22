import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Heart, Languages, MapPin, ShieldCheck, Star } from 'lucide-react';
import Loading from '../components/Loading';
import SecureImage from '../components/SecureImage';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import { favouriteService } from '../services/favouriteService';
import { profileService } from '../services/profileService';
import { formatDate } from '../utils/format';

export default function PublicDriverProfile() {
  const { driverId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [driver, setDriver] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setError('');
      setLoading(true);
    }
    try {
      const data = await profileService.getPublicDriver(driverId);
      setDriver(data.driver);
      setReviews(data.reviews || []);
    } catch (err) {
      if (!silent) setError(getApiErrorMessage(err, 'Could not load driver profile.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [driverId]);

  useEffect(() => {
    load(false);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        load(true);
      }
    }, 12000);
    return () => clearInterval(timer);
  }, [load]);

  const toggleFavourite = async () => {
    if (!driver) return;
    setBusy(true);
    setError('');
    try {
      if (driver.is_favourite) {
        await favouriteService.remove(driver.driver_id);
        setDriver((d) => ({ ...d, is_favourite: false }));
      } else {
        await favouriteService.add(driver.driver_id);
        setDriver((d) => ({ ...d, is_favourite: true }));
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update favourites.'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <section className="page-section">
        <div className="container"><Loading message="Loading driver profile..." /></div>
      </section>
    );
  }

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 740 }}>
        <button type="button" className="btn btn-ghost btn-sm" style={{ marginBottom: '0.9rem' }} onClick={() => navigate(-1)}>
          <ArrowLeft size={16} /> Back
        </button>

        {error && <div className="alert alert-error"><AlertCircle size={18} /><span>{error}</span></div>}

        {driver && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                <div className="profile-avatar-lg">
                  {driver.avatar_id ? (
                    <SecureImage mediaId={driver.avatar_id} alt={driver.full_name} className="driver-avatar-img" />
                  ) : (
                    (driver.full_name || 'D')[0]
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <h1 className="page-title" style={{ fontSize: '1.4rem' }}>{driver.full_name}</h1>
                    {driver.verification_status === 'approved' && (
                      <span className="badge badge-approved"><ShieldCheck size={12} /> Verified</span>
                    )}
                  </div>
                  <div className="fav-driver-meta" style={{ fontSize: '0.88rem', marginTop: '0.25rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Star size={14} /> {driver.average_rating ?? 'New'} ({driver.review_count} reviews)
                    </span>
                    <span>· {driver.completed_trips} completed trips</span>
                    <span>· {driver.experience_years} yrs exp</span>
                  </div>
                  <div style={{ marginTop: '0.45rem' }}>
                    <StatusBadge status={driver.availability_status} />
                  </div>
                </div>
              </div>

              {driver.bio && <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>{driver.bio}</p>}

              <div className="info-list" style={{ marginBottom: '1rem' }}>
                {driver.languages_spoken && (
                  <div className="info-row">
                    <span className="info-key" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Languages size={15} /> Languages
                    </span>
                    <span>{driver.languages_spoken}</span>
                  </div>
                )}
                {driver.service_areas && (
                  <div className="info-row">
                    <span className="info-key" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <MapPin size={15} /> Service Areas
                    </span>
                    <span>{driver.service_areas}</span>
                  </div>
                )}
                {driver.previous_experience && (
                  <div className="info-row">
                    <span className="info-key">Experience</span>
                    <span style={{ textAlign: 'right' }}>{driver.previous_experience}</span>
                  </div>
                )}
                <div className="info-row">
                  <span className="info-key">Member Since</span>
                  <span>{formatDate(driver.member_since)}</span>
                </div>
              </div>

              {!driver.is_available_now && driver.unavailable_reason && (
                <div className="alert alert-info" style={{ marginBottom: '1rem' }}>
                  <AlertCircle size={16} />
                  <span>{driver.unavailable_reason}</span>
                </div>
              )}

              {user?.role === 'customer' && (
                <div className="dual-cta-row">
                  {driver.is_available_now ? (
                    <Link to={`/book?preferred=${driver.driver_id}&type=instant`} className="btn btn-primary">
                      Book This Driver
                    </Link>
                  ) : (
                    <button type="button" className="btn btn-primary" disabled>
                      Book This Driver (Unavailable)
                    </button>
                  )}
                  <Link to={`/book?preferred=${driver.driver_id}&type=scheduled`} className="btn btn-secondary">
                    Schedule for Later
                  </Link>
                  <button type="button" className={`btn ${driver.is_favourite ? 'btn-primary' : 'btn-secondary'}`} disabled={busy} onClick={toggleFavourite}>
                    <Heart size={16} fill={driver.is_favourite ? 'currentColor' : 'none'} />
                    {driver.is_favourite ? 'Favourited' : 'Add to Favourite'}
                  </button>
                </div>
              )}
            </div>

            <div className="card">
              <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>
                Customer Reviews ({reviews.length})
              </h2>
              {reviews.length === 0 ? (
                <div className="empty-state">No reviews yet.</div>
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
                        {r.punctuality && `Punctuality: ${r.punctuality}/5 · `}
                        {r.driving_quality && `Driving: ${r.driving_quality}/5 · `}
                        {r.professionalism && `Professionalism: ${r.professionalism}/5 · `}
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
