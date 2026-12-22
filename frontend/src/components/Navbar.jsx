import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, User, X } from 'lucide-react';
import BrandLogo from './BrandLogo';
import NotificationsBell from './NotificationsBell';
import { getDashboardPath, useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    navigate('/login');
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand-link" onClick={closeMenu} aria-label="Buraqq Drive">
          <BrandLogo size="sm" />
        </Link>

        {/* Compact right-side controls visible on mobile & desktop */}
        <div className="navbar-actions-right">
          {isAuthenticated && <NotificationsBell />}
          {isAuthenticated && user?.role !== 'admin' && (
            <Link to="/profile" className="icon-nav-btn" aria-label="Profile" onClick={closeMenu}>
              <User size={17} />
            </Link>
          )}
          <button
            type="button"
            className="mobile-menu-btn"
            aria-label="Toggle navigation menu"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>

        <nav className={`nav-links ${menuOpen ? 'open' : ''}`}>
          {!isAuthenticated ? (
            <>
              <NavLink to="/home" className="nav-link" onClick={closeMenu}>About</NavLink>
              <NavLink to="/login" className="nav-link" onClick={closeMenu}>Sign In</NavLink>
              <Link to="/register" className="btn btn-primary btn-sm" onClick={closeMenu}>Register</Link>
            </>
          ) : (
            <>
              <NavLink to={getDashboardPath(user.role)} end className="nav-link" onClick={closeMenu}>
                Home
              </NavLink>
              {user.role === 'customer' && (
                <>
                  <NavLink to="/my-bookings" className="nav-link" onClick={closeMenu}>My Bookings</NavLink>
                  <NavLink to="/favourites" className="nav-link" onClick={closeMenu}>Favourites</NavLink>
                </>
              )}
              {user.role === 'driver' && (
                <>
                  <NavLink to="/driver/jobs" className="nav-link" onClick={closeMenu}>Jobs</NavLink>
                  <NavLink to="/driver/earnings" className="nav-link" onClick={closeMenu}>Payment History</NavLink>
                </>
              )}
              <NavLink to="/profile" className="nav-link" onClick={closeMenu}>Profile</NavLink>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                <LogOut size={15} />
                Logout
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
