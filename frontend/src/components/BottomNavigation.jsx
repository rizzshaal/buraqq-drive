import { NavLink } from 'react-router-dom';
import { Briefcase, Heart, Home, ListChecks, User, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function BottomNavigation() {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated || !user || user.role === 'admin') return null;

  const items =
    user.role === 'customer'
      ? [
          { to: '/customer', label: 'Home', icon: Home, end: true },
          { to: '/my-bookings', label: 'My Bookings', icon: ListChecks },
          { to: '/favourites', label: 'Favourites', icon: Heart },
          { to: '/profile', label: 'Profile', icon: User },
        ]
      : [
          { to: '/driver', label: 'Home', icon: Home, end: true },
          { to: '/driver/jobs', label: 'New Work', icon: Briefcase },
          { to: '/driver/earnings', label: 'Payments', icon: Wallet },
          { to: '/profile', label: 'Profile', icon: User },
        ];

  return (
    <nav className="bottom-nav" aria-label="Primary mobile navigation">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}
          >
            <Icon size={20} />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
