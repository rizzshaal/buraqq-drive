import { Link } from 'react-router-dom';
import { Heart, Star } from 'lucide-react';
import SecureImage from './SecureImage';
import StatusBadge from './StatusBadge';

export default function FavouriteDriversSection({ drivers = [], onToggleFavourite }) {
  if (!drivers || drivers.length === 0) {
    return (
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="card-header" style={{ marginBottom: '0.4rem' }}>
          <h2 className="card-title">My Favourite Drivers</h2>
        </div>
        <p className="form-hint">
          Tap the heart icon on any completed trip to save a driver here for quick rebooking.
        </p>
      </div>
    );
  }

  return (
    <div className="card" style={{ marginBottom: '1.25rem' }}>
      <div className="card-header">
        <h2 className="card-title">My Favourite Drivers</h2>
        <span className="form-hint">{drivers.length} saved</span>
      </div>

      <div className="fav-scroll-row">
        {drivers.map((drv) => (
          <div key={drv.driver_id} className="fav-driver-card">
            <div className="fav-driver-top">
              <Link to={`/drivers/${drv.driver_id}`} className="driver-avatar-circle" aria-label={`View ${drv.full_name}'s profile`}>
                {drv.profile_photo_id ? (
                  <SecureImage
                    mediaId={drv.profile_photo_id}
                    alt={drv.full_name}
                    className="driver-avatar-img"
                  />
                ) : (
                  (drv.full_name || 'D')[0]
                )}
              </Link>
              <button
                type="button"
                className="heart-btn active"
                aria-label={`Remove ${drv.full_name} from favourites`}
                onClick={() => onToggleFavourite(drv.driver_id)}
              >
                <Heart size={16} fill="currentColor" />
              </button>
            </div>

            <Link to={`/drivers/${drv.driver_id}`} className="fav-driver-name auth-link">{drv.full_name}</Link>
            <div className="fav-driver-meta">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <Star size={12} /> {drv.average_rating ?? 'New'}
              </span>
              <span>· {drv.completed_trips} trips</span>
            </div>

            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', margin: '0.55rem 0 0.75rem' }}>
              <StatusBadge status={drv.verification_status} />
              <StatusBadge status={drv.availability_status} />
            </div>

            <Link
              to={`/book?preferred=${drv.driver_id}`}
              className={`btn btn-sm btn-block ${drv.is_available_now ? 'btn-primary' : 'btn-secondary'}`}
            >
              Book This Driver
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
