import { useCallback, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import BottomNavigation from './components/BottomNavigation';
import Footer from './components/Footer';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import ScrollToTop from './components/ScrollToTop';
import SplashScreen from './components/SplashScreen';
import { AuthProvider, useAuth } from './context/AuthContext';
import AdminDashboard from './pages/AdminDashboard';
import Booking from './pages/Booking';
import BookingDetails from './pages/BookingDetails';
import CustomerDashboard from './pages/CustomerDashboard';
import CustomerPublicProfile from './pages/CustomerPublicProfile';
import DriverDashboard from './pages/DriverDashboard';
import DriverEarnings from './pages/DriverEarnings';
import DriverJobs from './pages/DriverJobs';
import Favourites from './pages/Favourites';
import ForgotPassword from './pages/ForgotPassword';
import Home from './pages/Home';
import Login from './pages/Login';
import MyBookings from './pages/MyBookings';
import NotFound from './pages/NotFound';
import Profile from './pages/Profile';
import PublicDriverProfile from './pages/PublicDriverProfile';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';

function AppShell() {
  const { isAuthenticated, user } = useAuth();
  const hasBottomNav = isAuthenticated && user && user.role !== 'admin';

  return (
    <div className={`app-shell ${hasBottomNav ? 'has-bottom-nav' : ''}`}>
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/home" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Customer */}
          <Route path="/customer" element={<ProtectedRoute allowedRoles={['customer']}><CustomerDashboard /></ProtectedRoute>} />
          <Route path="/my-bookings" element={<ProtectedRoute allowedRoles={['customer']}><MyBookings /></ProtectedRoute>} />
          <Route path="/favourites" element={<ProtectedRoute allowedRoles={['customer']}><Favourites /></ProtectedRoute>} />
          <Route path="/book" element={<ProtectedRoute allowedRoles={['customer']}><Booking /></ProtectedRoute>} />

          {/* Driver */}
          <Route path="/driver" element={<ProtectedRoute allowedRoles={['driver']}><DriverDashboard /></ProtectedRoute>} />
          <Route path="/driver/jobs" element={<ProtectedRoute allowedRoles={['driver']}><DriverJobs /></ProtectedRoute>} />
          <Route path="/driver/earnings" element={<ProtectedRoute allowedRoles={['driver']}><DriverEarnings /></ProtectedRoute>} />

          {/* Admin */}
          <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />

          {/* Shared */}
          <Route path="/bookings/:bookingId" element={<ProtectedRoute allowedRoles={['customer', 'driver', 'admin']}><BookingDetails /></ProtectedRoute>} />
          <Route path="/drivers/:driverId" element={<ProtectedRoute allowedRoles={['customer', 'driver', 'admin']}><PublicDriverProfile /></ProtectedRoute>} />
          <Route path="/customers/:customerId" element={<ProtectedRoute allowedRoles={['customer', 'driver', 'admin']}><CustomerPublicProfile /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute allowedRoles={['customer', 'driver', 'admin']}><Profile /></ProtectedRoute>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <BottomNavigation />
      <Footer />
    </div>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(
    () => !sessionStorage.getItem('buraqq_splash_v4')
  );

  const handleSplashFinish = useCallback(() => {
    sessionStorage.setItem('buraqq_splash_v4', '1');
    setShowSplash(false);
  }, []);

  return (
    <AuthProvider>
      {showSplash && <SplashScreen onFinish={handleSplashFinish} />}
      <BrowserRouter>
        <ScrollToTop />
        <AppShell />
      </BrowserRouter>
    </AuthProvider>
  );
}
