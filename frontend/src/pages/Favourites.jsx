import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Heart, RefreshCw, ShieldCheck, Star, UserPlus } from 'lucide-react';
import Loading from '../components/Loading';
import SecureImage from '../components/SecureImage';
import StatusBadge from '../components/StatusBadge';
import { getApiErrorMessage } from '../services/api';
import { favouriteService } from '../services/favouriteService';

export default function Favourites() {
  const [favourites, setFavourites] = useState([]);
  const [eligibleDrivers, setEligibleDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [favRes, eligRes] = await Promise.all([
        favouriteService.list(),
        favouriteService.getEligibleDrivers().catch(() => ({ drivers: [] })),
      ]);
      setFavourites(favRes.favourites || []);
      setEligibleDrivers(eligRes.drivers || []);
      setError('');
    } catch (err) {
      if (!silent) setError(getApiErrorMessage(err, 'Could not load drivers.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
    // Live availability polling so Available / Busy / Offline stays current
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        load(true);
      }
    }, 12000);
    return () => clearInterval(timer);
  }, [load]);

  const handleToggle = async (driver) => {
    setBusyId(driver.driver_id);
    setError('');
    setNotice('');
    try {
      if (driver.is_favourite) {
        await favouriteService.remove(driver.driver_id);
        setNotice(`${driver.full_name} removed from favourites.`);
      } else {
        await favouriteService.add(driver.driver_id);
        setNotice(`${driver.full_name} added to favourites.`);
      }
      await load(true);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update favourite driver.'));
    } finally {
      setBusyId(null);
    }
  };

  const discoverDrivers = eligibleDrivers.filter((d) => !d.is_favourite);

  const renderDriverCard = (d) => (
    <div key={d.driver_id} className="driver-directory-card">
      <div className="driver-directory-top">
        <Link to={`/drivers/${d.driver_id}`} className="driver-avatar-circle" aria-label={`View ${d.full_name}'s profile`}>
          {d.profile_photo_id ? (
            <SecureImage mediaId={d.profile_photo_id} alt={d.full_name} className="driver-avatar-img" />
          ) : (
            (d.full_name || 'D')[0]
          )}
        </Link>
        <div className="driver-directory-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Link to={`/drivers/${d.driver_id}`} className="driver-directory-name">
              {d.full_name}
            </Link>
            {d.verification_status === 'approved' && (
              <ShieldCheck size={14} className="verified-icon" title="Verified driver" />
            )}
          </div>
          <div className="fav-driver-meta">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <Star size={12} /> {d.average_rating ?? 'New'}
            </span>
            <span>· {d.experience_years} yrs exp</span>
            <span>· {d.completed_trips} trips</span>
          </div>
        </div>
        <button
          type="button"
          className={`fav-heart-btn ${d.is_favourite ? 'active' : ''}`}
          aria-label={d.is_favourite ? 'Remove from favourites' : 'Add to favourites'}
          disabled={busyId === d.driver_id}
          onClick={() => handleToggle(d)}
        >
          <Heart size={18} fill={d.is_favourite ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="driver-directory-meta-row">
        <StatusBadge status={d.availability_status} />
        <Link to={`/drivers/${d.driver_id}`} className="btn btn-ghost btn-sm">
          View Profile
        </Link>
      </div>

      <div className="driver-directory-actions">
        {d.is_available_now ? (
          <Link to={`/book?type=instant&preferred=${d.driver_id}`} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
            Book Now
          </Link>
        ) : (
          <span className="btn btn-secondary btn-sm disabled-pill" style={{ flex: 1, textAlign: 'center' }}>
            Currently {d.availability_status}
          </span>
        )}
        <Link to={`/book?type=scheduled&preferred=${d.driver_id}`} className="btn btn-secondary btn-sm" style={{ flex: 1 }}>
          Schedule
        </Link>
      </div>
    </div>
  );

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 860 }}>
        <div className="page-header">
          <div>
            <h1 className="page-title">Favourite Drivers</h1>
            <p className="page-subtitle">
              Your saved personal drivers with live availability updates.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => load(false)} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        {error && <div className="alert alert-error"><AlertCircle size={18} /><span>{error}</span></div>}
        {notice && <div className="alert alert-success"><CheckCircle2 size={18} /><span>{notice}</span></div>}

        {loading ? (
          <Loading message="Loading drivers..." />
        ) : (
          <div className="form-stack" style={{ gap: '1.75rem' }}>
            <div>
              <h2 className="section-label">My Saved Drivers ({favourites.length})</h2>
              {favourites.length === 0 ? (
                <div className="empty-state">
                  <Heart size={28} style={{ opacity: 0.45, marginBottom: '0.5rem' }} />
                  <h3>No favourite drivers yet</h3>
                  <p>Tap the heart icon on any driver below or after completing a trip.</p>
                </div>
              ) : (
                <div className="driver-directory-grid">
                  {favourites.map(renderDriverCard)}
                </div>
              )}
            </div>

            {discoverDrivers.length > 0 && (
              <div>
                <h2 className="section-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <UserPlus size={15} /> Available Verified Drivers ({discoverDrivers.length})
                </h2>
                <div className="driver-directory-grid">
                  {discoverDrivers.map(renderDriverCard)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
