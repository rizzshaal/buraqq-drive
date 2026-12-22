import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck, CheckCircle2, Clock, ShieldCheck, UserCheck } from 'lucide-react';
import { getDashboardPath, useAuth } from '../context/AuthContext';

export default function Home() {
  const { isAuthenticated, user } = useAuth();

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="eyebrow">Executive Personal Transportation</span>
            <h1 className="hero-title">
              Professional drivers, <span className="brand-accent">on your schedule.</span>
            </h1>
            <p className="hero-text">
              Buraqq Drive connects you with verified personal drivers for airport transfers,
              corporate meetings, and daily city journeys — with transparent status tracking from
              booking to drop-off.
            </p>
            <div className="hero-cta">
              {isAuthenticated ? (
                <>
                  <Link to={getDashboardPath(user.role)} className="btn btn-primary btn-lg">
                    Go to Dashboard
                    <ArrowRight size={18} />
                  </Link>
                  {user.role === 'customer' && (
                    <Link to="/book" className="btn btn-secondary btn-lg">
                      Book a Driver
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link to="/register" className="btn btn-primary btn-lg">
                    Book Your Driver
                    <ArrowRight size={18} />
                  </Link>
                  <Link to="/login" className="btn btn-secondary btn-lg">
                    Sign In
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="hero-panel">
            <div className="hero-panel-item">
              <div className="icon-box">
                <ShieldCheck size={20} />
              </div>
              <div>
                <h3>Verified Professionals</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  Every driver is reviewed and approved by our administration team before receiving
                  assignments.
                </p>
              </div>
            </div>
            <div className="hero-panel-item">
              <div className="icon-box">
                <Clock size={20} />
              </div>
              <div>
                <h3>Real-Time Status Lifecycle</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  Track every journey stage: pending, assigned, accepted, in progress, and completed.
                </p>
              </div>
            </div>
            <div className="hero-panel-item">
              <div className="icon-box">
                <CheckCircle2 size={20} />
              </div>
              <div>
                <h3>Complete Audit History</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  Every booking update is securely timestamped and recorded in PostgreSQL.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="features-section">
        <div className="container">
          <div className="section-heading">
            <h2>Built for Customers, Drivers &amp; Dispatch</h2>
            <p>
              One unified platform covering every role with strict security and clean workflows.
            </p>
          </div>
          <div className="features-grid">
            <div className="feature-card">
              <div className="icon-box">
                <CalendarCheck size={20} />
              </div>
              <h3>Customers</h3>
              <p>
                Schedule personal drivers with pickup, destination, date, time, and custom
                instructions. Track status and cancel eligible bookings anytime.
              </p>
            </div>
            <div className="feature-card">
              <div className="icon-box">
                <UserCheck size={20} />
              </div>
              <h3>Drivers</h3>
              <p>
                Register with your driving licence, toggle availability, accept or reject assigned
                trips, and update trip progress seamlessly.
              </p>
            </div>
            <div className="feature-card">
              <div className="icon-box">
                <ShieldCheck size={20} />
              </div>
              <h3>Administrators</h3>
              <p>
                Verify drivers, monitor platform KPIs, assign or reassign eligible drivers, manage
                accounts, and inspect full booking history.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
