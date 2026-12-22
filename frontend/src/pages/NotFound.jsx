import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="auth-page">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '3rem', fontWeight: 700, color: 'var(--accent)' }}>404</div>
        <h1 style={{ marginTop: '0.5rem' }}>Page Not Found</h1>
        <p style={{ color: 'var(--text-secondary)', margin: '0.6rem 0 1.4rem' }}>
          The page you&apos;re looking for does not exist or has been moved.
        </p>
        <Link to="/" className="btn btn-primary">
          Return Home
        </Link>
      </div>
    </div>
  );
}
