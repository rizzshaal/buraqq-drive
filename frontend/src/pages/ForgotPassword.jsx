import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { authService } from '../services/authService';
import { getApiErrorMessage } from '../services/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setSubmitting(true);
    try {
      const data = await authService.forgotPassword(email);
      setResult(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not process request.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <h1>Forgot Password</h1>
          <p>Enter your account email to generate a password reset token.</p>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="alert alert-success" role="status">
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <span>{result.message}</span>
              {result.dev_reset_token && (
                <>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                    Local dev reset token (expires in {result.expires_in_minutes} min):
                  </span>
                  <code
                    className="mono"
                    style={{
                      wordBreak: 'break-all',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      padding: '0.45rem 0.6rem',
                      borderRadius: 6,
                      border: '1px solid var(--border)',
                    }}
                  >
                    {result.dev_reset_token}
                  </code>
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(result.dev_reset_token)}`}
                    className="btn btn-primary btn-sm"
                    style={{ alignSelf: 'flex-start' }}
                  >
                    Proceed to Reset Password
                  </Link>
                </>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-stack">
          <div className="form-group">
            <label htmlFor="fp-email" className="form-label">
              Email Address
            </label>
            <input
              id="fp-email"
              type="email"
              className="form-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Submitting...' : 'Send Reset Token'}
          </button>
        </form>

        <div className="auth-footer">
          <Link to="/login" className="auth-link">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
