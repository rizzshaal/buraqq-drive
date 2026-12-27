import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Car,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  Edit3,
  Gift,
  HelpCircle,
  KeyRound,
  LogOut,
  PhoneCall,
  Plus,
  Save,
  Settings,
  Shield,
  ShieldAlert,
  Star,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import ImageUploader from '../components/ImageUploader';
import SecureImage from '../components/SecureImage';
import StatisticCard from '../components/StatisticCard';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import { authService } from '../services/authService';
import { bookingService } from '../services/bookingService';
import { driverService } from '../services/driverService';
import { mediaService } from '../services/mediaService';
import { notificationService } from '../services/notificationService';
import { ratingService } from '../services/ratingService';
import { vehicleService } from '../services/vehicleService';
import { formatCurrency, formatDate } from '../utils/format';
import { getFriendlyVerificationLabel } from '../utils/statusCopy';

const VEHICLE_PHOTO_SLOTS = [
  { key: 'front', label: 'Front' },
  { key: 'rear', label: 'Rear' },
  { key: 'left', label: 'Left' },
  { key: 'right', label: 'Right' },
  { key: 'plate', label: 'Plate' },
];

const DRIVER_DOC_SLOTS = [
  { key: 'profile_photo', label: 'Profile Photo' },
  { key: 'license_front', label: 'Licence Front' },
  { key: 'license_back', label: 'Licence Back' },
  { key: 'id_document', label: 'ID Document' },
];

const CATEGORIES = ['Hatchback', 'Sedan', 'SUV', 'MUV', 'Luxury', 'EV', 'Other'];

export default function Profile() {
  const { user, updateUserLocal, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const isDriver = user?.role === 'driver';
  const isCustomer = user?.role === 'customer';

  const sections = isCustomer
    ? [
        { key: 'info', label: 'Personal Information', icon: User },
        { key: 'vehicles', label: 'My Vehicles', icon: Car },
        { key: 'reviews', label: 'My Reviews & Ratings', icon: Star },
        { key: 'payments', label: 'Payment History', icon: CreditCard },
        { key: 'notifications', label: 'Notifications', icon: Bell },
        { key: 'refer', label: 'Refer and Earn', icon: Gift },
        { key: 'sos', label: 'SOS / Emergency', icon: ShieldAlert },
        { key: 'help', label: 'Help and Support', icon: HelpCircle },
        { key: 'privacy', label: 'Privacy and Security', icon: Shield },
        { key: 'password', label: 'Change Password', icon: KeyRound },
        { key: 'settings', label: 'Settings', icon: Settings },
      ]
    : isDriver
      ? [
          { key: 'info', label: 'Personal Details', icon: User },
          { key: 'experience', label: 'Experience & Areas', icon: Car },
          { key: 'customers', label: 'Customer History', icon: Users },
          { key: 'reviews', label: 'Reviews & Ratings', icon: Star },
          { key: 'verification', label: 'Licence & Documents', icon: Shield },
          { key: 'notifications', label: 'Notifications', icon: Bell },
          { key: 'help', label: 'Help and Support', icon: HelpCircle },
          { key: 'privacy', label: 'Privacy and Security', icon: Shield },
          { key: 'password', label: 'Change Password', icon: KeyRound },
          { key: 'settings', label: 'Settings', icon: Settings },
        ]
      : [
          { key: 'info', label: 'Personal Information', icon: User },
          { key: 'notifications', label: 'Notifications', icon: Bell },
          { key: 'password', label: 'Change Password', icon: KeyRound },
          { key: 'settings', label: 'Settings', icon: Settings },
        ];

  const [activeTab, setActiveTab] = useState('info');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  // Personal + avatar
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [homeAddress, setHomeAddress] = useState(user?.address || '');
  const [avatarFile, setAvatarFile] = useState(null);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Shared real data
  const [notifications, setNotifications] = useState([]);
  const [myReviews, setMyReviews] = useState({ average_rating: null, count: 0, ratings: [] });

  // Customer data
  const [vehicles, setVehicles] = useState([]);
  const [vehiclePhotosMap, setVehiclePhotosMap] = useState({});
  const [editingVehicleId, setEditingVehicleId] = useState(null);
  const [carForm, setCarForm] = useState({
    manufacturer: '',
    model: '',
    category: 'SUV',
    registration_number: '',
    colour: '',
    transmission_type: 'automatic',
  });
  const [showCarForm, setShowCarForm] = useState(false);
  const [customerBookings, setCustomerBookings] = useState([]);
  const [activity, setActivity] = useState({
    total: 0,
    completed: 0,
    cancelled: 0,
    total_km: 0,
    total_spent: 0,
  });

  // Driver data
  const [licenseNumber, setLicenseNumber] = useState(user?.driver_profile?.license_number || '');
  const [licenseExpiry, setLicenseExpiry] = useState(user?.driver_profile?.license_expiry_date || '');
  const [driverAddress, setDriverAddress] = useState(user?.driver_profile?.address || '');
  const [experienceYears, setExperienceYears] = useState(String(user?.driver_profile?.experience_years ?? 0));
  const [bio, setBio] = useState(user?.driver_profile?.bio || '');
  const [previousExperience, setPreviousExperience] = useState(user?.driver_profile?.previous_experience || '');
  const [languagesSpoken, setLanguagesSpoken] = useState(user?.driver_profile?.languages_spoken || '');
  const [serviceAreas, setServiceAreas] = useState(user?.driver_profile?.service_areas || '');
  const [driverDocs, setDriverDocs] = useState([]);
  const [customerHistory, setCustomerHistory] = useState([]);

  const loadAvatar = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await mediaService.list('user_avatar', user.id);
      setAvatarFile((res.files || [])[0] || null);
    } catch {
      setAvatarFile(null);
    }
  }, [user?.id]);

  const loadVehicles = useCallback(async () => {
    if (!isCustomer) return;
    const data = await vehicleService.listVehicles().catch(() => ({ vehicles: [] }));
    const list = data.vehicles || [];
    setVehicles(list);
    const map = {};
    await Promise.all(
      list.map(async (v) => {
        const m = await mediaService.list('vehicle', v.id).catch(() => ({ files: [] }));
        map[v.id] = m.files || [];
      })
    );
    setVehiclePhotosMap(map);
  }, [isCustomer]);

  const loadDriverDocs = useCallback(async () => {
    if (!isDriver || !user?.driver_profile?.id) return;
    const data = await mediaService
      .list('driver_doc', user.driver_profile.id)
      .catch(() => ({ files: [] }));
    setDriverDocs(data.files || []);
  }, [isDriver, user?.driver_profile?.id]);

  const loadNotifications = useCallback(async () => {
    const res = await notificationService.list().catch(() => ({ notifications: [] }));
    setNotifications(res.notifications || []);
  }, []);

  useEffect(() => {
    setFullName(user?.full_name || '');
    setPhone(user?.phone || '');
    setHomeAddress(user?.address || '');
    setLicenseNumber(user?.driver_profile?.license_number || '');
    setLicenseExpiry(user?.driver_profile?.license_expiry_date || '');
    setDriverAddress(user?.driver_profile?.address || '');
    setExperienceYears(String(user?.driver_profile?.experience_years ?? 0));
    setBio(user?.driver_profile?.bio || '');
    setPreviousExperience(user?.driver_profile?.previous_experience || '');
    setLanguagesSpoken(user?.driver_profile?.languages_spoken || '');
    setServiceAreas(user?.driver_profile?.service_areas || '');
    loadAvatar();
    loadDriverDocs();
    loadNotifications();
    ratingService.getMyRatings().then(setMyReviews).catch(() => {});
    if (isCustomer) {
      loadVehicles();
      bookingService
        .getMyBookings('')
        .then((r) => {
          setCustomerBookings(r.bookings || []);
          if (r.summary) setActivity(r.summary);
        })
        .catch(() => {});
    }
    if (isDriver) {
      driverService
        .getCustomers()
        .then((r) => setCustomerHistory(r.customers || []))
        .catch(() => {});
    }
  }, [user, isCustomer, isDriver, loadAvatar, loadDriverDocs, loadVehicles, loadNotifications]);

  const selectTab = (key) => {
    setError('');
    setSuccess('');
    setActiveTab(key);
  };

  const handleSaveBasic = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const res = await authService.updateMe({
        full_name: fullName.trim(),
        phone: phone.trim(),
        address: homeAddress.trim() || null,
      });
      updateUserLocal(res.user);
      setSuccess('Profile updated successfully.');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update profile.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveExperience = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const res = await driverService.updateProfile({
        experience_years: Number(experienceYears),
        bio: bio.trim() || null,
        previous_experience: previousExperience.trim() || null,
        languages_spoken: languagesSpoken.trim() || null,
        service_areas: serviceAreas.trim() || null,
      });
      updateUserLocal(res.user);
      setSuccess('Professional experience updated.');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update experience.'));
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await authService.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess(res.message);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not change password.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitVerification = async () => {
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const res = await driverService.submitVerification({
        full_name: fullName.trim(),
        phone: phone.trim(),
        address: driverAddress.trim(),
        license_number: licenseNumber.trim(),
        license_expiry_date: licenseExpiry || null,
      });
      updateUserLocal(res.user);
      setSuccess(res.message);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not submit verification.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVehicle = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      if (editingVehicleId) {
        await vehicleService.updateVehicle(editingVehicleId, carForm);
        setSuccess('Vehicle updated.');
      } else {
        await vehicleService.addVehicle(carForm);
        setSuccess('Vehicle added.');
      }
      setEditingVehicleId(null);
      setShowCarForm(false);
      setCarForm({
        manufacturer: '',
        model: '',
        category: 'SUV',
        registration_number: '',
        colour: '',
        transmission_type: 'automatic',
      });
      await loadVehicles();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save vehicle.'));
    }
  };

  const handleSetDefault = async (id) => {
    setError('');
    try {
      await vehicleService.updateVehicle(id, { is_default: true });
      setSuccess('Default vehicle updated.');
      await loadVehicles();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not set default vehicle.'));
    }
  };

  const handleDeleteVehicle = async (id) => {
    if (!window.confirm('Remove this vehicle?')) return;
    setError('');
    try {
      await vehicleService.deleteVehicle(id);
      setSuccess('Vehicle removed.');
      await loadVehicles();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not remove vehicle.'));
    }
  };

  const startEditVehicle = (v) => {
    setEditingVehicleId(v.id);
    setCarForm({
      manufacturer: v.manufacturer,
      model: v.model,
      category: v.category,
      registration_number: v.registration_number,
      colour: v.colour,
      transmission_type: v.transmission_type,
    });
    setShowCarForm(true);
  };

  const handleMarkAllRead = async () => {
    await notificationService.markAllRead().catch(() => {});
    await loadNotifications();
  };

  const copyText = (text, label) => {
    navigator.clipboard?.writeText(text).then(
      () => setSuccess(`${label} copied.`),
      () => setError('Could not copy automatically. Please copy manually.')
    );
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const referralCode = `BURAQQ-${String(user?.id || 0).padStart(4, '0')}`;
  const activeTrip = customerBookings.find((b) =>
    ['pending', 'assigned', 'accepted', 'arrived', 'in_progress'].includes(b.status)
  );
  const paymentBookings = customerBookings.filter(
    (b) => b.payment || b.status === 'completed'
  );
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 960 }}>
        {/* Header Card */}
        <div className="card profile-hero-card">
          <div className="profile-avatar-lg">
            {avatarFile ? (
              <SecureImage mediaId={avatarFile.id} alt={user?.full_name} className="driver-avatar-img" />
            ) : (
              (user?.full_name || 'U')[0]
            )}
          </div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <h1 className="page-title" style={{ fontSize: '1.4rem' }}>{user?.full_name}</h1>
            <p className="page-subtitle" style={{ marginTop: 2 }}>{user?.email}</p>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
              <StatusBadge status={user?.role} />
              <StatusBadge status={user?.account_status} />
              {isDriver && user?.driver_profile && (
                <>
                  <StatusBadge status={user.driver_profile.verification_status} />
                  <StatusBadge status={user.driver_profile.availability_status} />
                </>
              )}
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
            <LogOut size={15} /> Logout
          </button>
        </div>

        <div className="profile-layout-grid">
          {/* Organized Section Navigation */}
          <aside className="card profile-menu-card" aria-label="Profile sections">
            {sections.map((sec) => {
              const Icon = sec.icon;
              return (
                <button
                  key={sec.key}
                  type="button"
                  className={`profile-menu-item ${activeTab === sec.key ? 'active' : ''}`}
                  onClick={() => selectTab(sec.key)}
                >
                  <span className="profile-menu-left">
                    <Icon size={16} />
                    <span>{sec.label}</span>
                  </span>
                  {sec.key === 'notifications' && unreadCount > 0 ? (
                    <span className="badge badge-pending">{unreadCount}</span>
                  ) : (
                    <ChevronRight size={15} className="profile-menu-arrow" />
                  )}
                </button>
              );
            })}
            <button type="button" className="profile-menu-item" onClick={handleLogout}>
              <span className="profile-menu-left">
                <LogOut size={16} />
                <span>Logout</span>
              </span>
            </button>
          </aside>

          {/* Active Section Panel */}
          <div className="profile-panel">
            {error && <div className="alert alert-error"><AlertCircle size={18} /><span>{error}</span></div>}
            {success && <div className="alert alert-success"><CheckCircle2 size={18} /><span>{success}</span></div>}

            {/* Personal Information / Overview */}
            {activeTab === 'info' && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>
                  {isDriver ? 'Personal Details' : 'Personal Information'}
                </h2>
                <div style={{ maxWidth: 220, marginBottom: '1.1rem' }}>
                  <ImageUploader
                    label="Profile Photograph"
                    entityType="user_avatar"
                    entityId={user?.id}
                    category="avatar"
                    existing={avatarFile}
                    onUploaded={loadAvatar}
                    onDeleted={loadAvatar}
                  />
                </div>
                <form onSubmit={handleSaveBasic} className="form-stack">
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label className="form-label">Full Name</label>
                      <input className="form-input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Phone Number</label>
                      <input className="form-input" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Email Address</label>
                    <input className="form-input" value={user?.email || ''} disabled />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Address</label>
                    <textarea className="form-textarea" rows={2} value={homeAddress} onChange={(e) => setHomeAddress(e.target.value)} placeholder="Optional saved address" />
                  </div>
                  <div className="info-row">
                    <span className="info-key">Member Since</span>
                    <span>{formatDate(user?.created_at)}</span>
                  </div>
                  {isCustomer && (
                    <div className="stats-grid-3" style={{ marginTop: '0.5rem' }}>
                      <StatisticCard label="Total Trips" value={activity.total} />
                      <StatisticCard label="Completed" value={activity.completed} />
                      <StatisticCard label="Distance" value={`${activity.total_km} km`} />
                    </div>
                  )}
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    <Save size={16} /> {busy ? 'Saving...' : 'Save Changes'}
                  </button>
                </form>
              </div>
            )}

            {/* Customer: My Vehicles */}
            {activeTab === 'vehicles' && isCustomer && (
              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">My Vehicles ({vehicles.length})</h2>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setEditingVehicleId(null);
                      setCarForm({ manufacturer: '', model: '', category: 'SUV', registration_number: '', colour: '', transmission_type: 'automatic' });
                      setShowCarForm((s) => !s);
                    }}
                  >
                    <Plus size={15} /> {showCarForm ? 'Close' : 'Add Vehicle'}
                  </button>
                </div>

                {showCarForm && (
                  <form onSubmit={handleSaveVehicle} className="form-stack" style={{ marginBottom: '1.2rem' }}>
                    <div className="form-grid-2">
                      <input className="form-input" placeholder="Manufacturer" value={carForm.manufacturer} onChange={(e) => setCarForm({ ...carForm, manufacturer: e.target.value })} required />
                      <input className="form-input" placeholder="Model" value={carForm.model} onChange={(e) => setCarForm({ ...carForm, model: e.target.value })} required />
                      <select className="form-select" value={carForm.category} onChange={(e) => setCarForm({ ...carForm, category: e.target.value })}>
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <input className="form-input" placeholder="Registration No" value={carForm.registration_number} onChange={(e) => setCarForm({ ...carForm, registration_number: e.target.value })} required />
                      <input className="form-input" placeholder="Colour" value={carForm.colour} onChange={(e) => setCarForm({ ...carForm, colour: e.target.value })} required />
                      <select className="form-select" value={carForm.transmission_type} onChange={(e) => setCarForm({ ...carForm, transmission_type: e.target.value })}>
                        <option value="automatic">Automatic</option>
                        <option value="manual">Manual</option>
                      </select>
                    </div>
                    <button type="submit" className="btn btn-primary btn-sm">
                      {editingVehicleId ? 'Update Vehicle' : 'Save Vehicle'}
                    </button>
                  </form>
                )}

                {vehicles.length === 0 ? (
                  <div className="empty-state">
                    <h3>No saved vehicles</h3>
                    <p>Add your car for faster bookings and driver verification.</p>
                  </div>
                ) : (
                  <div className="form-stack">
                    {vehicles.map((v) => (
                      <div key={v.id} className="booking-card">
                        <div className="booking-card-top">
                          <span style={{ fontWeight: 600 }}>
                            {v.manufacturer} {v.model} ({v.colour})
                            {v.is_default && <span className="badge badge-approved" style={{ marginLeft: 8 }}>Default</span>}
                          </span>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {!v.is_default && (
                              <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleSetDefault(v.id)}>Set Default</button>
                            )}
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEditVehicle(v)}><Edit3 size={14} /></button>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDeleteVehicle(v.id)}><Trash2 size={14} /></button>
                          </div>
                        </div>
                        <p className="form-hint" style={{ marginBottom: '0.7rem' }}>
                          {v.category} · <span className="mono">{v.registration_number}</span> · {v.transmission_type}
                        </p>
                        <div className="uploader-grid">
                          {VEHICLE_PHOTO_SLOTS.map((slot) => (
                            <ImageUploader
                              key={slot.key}
                              label={slot.label}
                              entityType="vehicle"
                              entityId={v.id}
                              category={slot.key}
                              existing={(vehiclePhotosMap[v.id] || []).find((f) => f.category === slot.key)}
                              onUploaded={loadVehicles}
                              onDeleted={loadVehicles}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Reviews & Ratings (Customer & Driver) */}
            {activeTab === 'reviews' && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.4rem' }}>
                  {isDriver ? 'Customer Reviews & Ratings' : 'My Reviews & Ratings'}
                </h2>
                <p className="form-hint" style={{ marginBottom: '1rem' }}>
                  Average rating: <strong>{myReviews.average_rating ?? 'No ratings yet'}</strong> ({myReviews.count || 0} reviews)
                </p>
                {!myReviews.ratings || myReviews.ratings.length === 0 ? (
                  <div className="empty-state">
                    <h3>No reviews yet</h3>
                    <p>Feedback from completed trips will appear here.</p>
                  </div>
                ) : (
                  <div className="form-stack">
                    {myReviews.ratings.map((r) => (
                      <div key={r.id} className="booking-card">
                        <div className="info-row">
                          <strong>{r.reviewer_name || 'User'}</strong>
                          <span><Star size={13} /> {r.overall_rating}/5</span>
                        </div>
                        {r.review && <p style={{ fontSize: '0.9rem', marginTop: 4 }}>{r.review}</p>}
                        <span className="form-hint">{formatDate(r.created_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Driver: Customer History */}
            {activeTab === 'customers' && isDriver && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>
                  Customer History ({customerHistory.length})
                </h2>
                {customerHistory.length === 0 ? (
                  <div className="empty-state">
                    <h3>No previous customers yet</h3>
                    <p>Completed trips and customer ratings will appear here.</p>
                  </div>
                ) : (
                  <div className="form-stack">
                    {customerHistory.map((c) => (
                      <div key={c.customer_id} className="booking-card">
                        <div className="booking-card-top">
                          <Link to={`/customers/${c.customer_id}`} style={{ fontWeight: 600 }}>
                            {c.full_name}
                          </Link>
                          <span className="form-hint">
                            {c.total_trips} trip(s) · <Star size={12} /> {c.average_rating ?? 'New'}
                          </span>
                        </div>
                        <div className="form-stack" style={{ gap: '0.45rem', marginTop: '0.4rem' }}>
                          {c.trips.map((t) => (
                            <div key={t.booking_id} className="info-row" style={{ fontSize: '0.86rem' }}>
                              <Link to={`/bookings/${t.booking_id}`}>
                                #{t.booking_id} · {t.pickup_location} → {t.destination}
                              </Link>
                              <span>{formatCurrency(t.final_fare)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Customer: Payment History */}
            {activeTab === 'payments' && isCustomer && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.4rem' }}>Payment History</h2>
                <p className="form-hint" style={{ marginBottom: '1rem' }}>
                  Total spent across trips: <strong>{formatCurrency(activity.total_spent)}</strong>
                </p>
                {paymentBookings.length === 0 ? (
                  <div className="empty-state">
                    <h3>No payment records yet</h3>
                    <p>Invoices and payment confirmations appear after trips complete.</p>
                  </div>
                ) : (
                  <div className="form-stack">
                    {paymentBookings.map((b) => (
                      <div key={b.id} className="booking-card">
                        <div className="booking-card-top">
                          <Link to={`/bookings/${b.id}`} className="booking-id">BOOKING #{b.id}</Link>
                          <StatusBadge status={b.payment?.payment_status || 'unpaid'} />
                        </div>
                        <div className="info-row">
                          <span style={{ fontSize: '0.9rem' }}>{b.pickup_location} → {b.destination}</span>
                          <strong>{formatCurrency(b.final_fare || b.estimated_fare)}</strong>
                        </div>
                        <span className="form-hint">
                          {formatDate(b.updated_at)} · Method: {(b.payment?.payment_method || 'pending').toUpperCase()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Driver: Experience & Service Areas */}
            {activeTab === 'experience' && isDriver && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>Professional Experience</h2>
                <form onSubmit={handleSaveExperience} className="form-stack">
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label className="form-label">Years of Experience</label>
                      <input type="number" min={0} max={80} className="form-input" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Languages Spoken</label>
                      <input className="form-input" placeholder="English, Malayalam, Hindi" value={languagesSpoken} onChange={(e) => setLanguagesSpoken(e.target.value)} />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Service Areas</label>
                    <input className="form-input" placeholder="Kozhikode, Kochi, Airport Road" value={serviceAreas} onChange={(e) => setServiceAreas(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Professional Introduction</label>
                    <textarea className="form-textarea" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Previous Driving Experience</label>
                    <textarea className="form-textarea" rows={2} value={previousExperience} onChange={(e) => setPreviousExperience(e.target.value)} />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    <Save size={16} /> Save Experience
                  </button>
                </form>
              </div>
            )}

            {/* Driver: Private Verification Documents */}
            {activeTab === 'verification' && isDriver && (
              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">Verification &amp; Documents</h2>
                  <StatusBadge status={user?.driver_profile?.verification_status || 'pending'} />
                </div>
                <p className="form-hint" style={{ marginBottom: '0.9rem' }}>
                  {getFriendlyVerificationLabel(user?.driver_profile?.verification_status || 'pending')}
                </p>
                {user?.driver_profile?.rejection_reason && (
                  <div className="alert alert-error">
                    <AlertCircle size={18} />
                    <span>Reason: {user.driver_profile.rejection_reason}</span>
                  </div>
                )}
                <div className="form-grid-2" style={{ marginBottom: '0.9rem' }}>
                  <div className="form-group">
                    <label className="form-label">Driving Licence Number</label>
                    <input className="form-input mono" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Licence Expiry Date</label>
                    <input type="date" className="form-input" value={licenseExpiry} onChange={(e) => setLicenseExpiry(e.target.value)} />
                  </div>
                </div>
                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Residential Address (Private)</label>
                  <textarea className="form-textarea" rows={2} value={driverAddress} onChange={(e) => setDriverAddress(e.target.value)} />
                </div>
                <div className="uploader-grid" style={{ marginBottom: '1rem' }}>
                  {DRIVER_DOC_SLOTS.map((slot) => (
                    <ImageUploader
                      key={slot.key}
                      label={slot.label}
                      entityType="driver_doc"
                      entityId={user?.driver_profile?.id}
                      category={slot.key}
                      existing={driverDocs.find((f) => f.category === slot.key)}
                      onUploaded={() => { loadDriverDocs(); refreshUser(); }}
                      onDeleted={loadDriverDocs}
                    />
                  ))}
                </div>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={handleSubmitVerification}>
                  Submit for Verification
                </button>
              </div>
            )}

            {/* Notifications */}
            {activeTab === 'notifications' && (
              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">Notifications ({notifications.length})</h2>
                  {unreadCount > 0 && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={handleMarkAllRead}>
                      Mark all read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <div className="empty-state">
                    <h3>All caught up</h3>
                    <p>Booking, trip, and payment alerts appear here.</p>
                  </div>
                ) : (
                  <div className="form-stack">
                    {notifications.map((n) => (
                      <div key={n.id} className="booking-card">
                        <div className="info-row">
                          <strong>{n.title}</strong>
                          <span className="form-hint">{formatDate(n.created_at)}</span>
                        </div>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                          {n.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Refer and Earn */}
            {activeTab === 'refer' && isCustomer && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.5rem' }}>Refer and Earn</h2>
                <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
                  Share your personal Buraqq Drive referral code with friends and family.
                </p>
                <div className="referral-code-box">
                  <span className="mono" style={{ fontSize: '1.15rem', fontWeight: 700 }}>{referralCode}</span>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => copyText(referralCode, 'Referral code')}>
                    <Copy size={14} /> Copy Code
                  </button>
                </div>
                <p className="form-hint" style={{ marginTop: '0.75rem' }}>
                  Promotional reward credits will be activated in an upcoming release. Your code is ready to share once referral rewards launch.
                </p>
              </div>
            )}

            {/* SOS / Emergency Assistance */}
            {activeTab === 'sos' && isCustomer && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.5rem' }}>SOS &amp; Emergency Assistance</h2>
                <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
                  If you ever feel unsafe or need urgent assistance during a trip, call emergency services immediately.
                </p>
                <div className="form-stack">
                  <a href="tel:112" className="btn btn-primary">
                    <PhoneCall size={16} /> Call Emergency Helpline (112)
                  </a>
                  <a href="tel:100" className="btn btn-secondary">
                    <PhoneCall size={16} /> Call Police Control Room (100)
                  </a>
                  {activeTrip && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() =>
                        copyText(
                          `Buraqq Drive Trip #${activeTrip.id} | From: ${activeTrip.pickup_location} | To: ${activeTrip.destination} | Driver: ${activeTrip.driver?.full_name || 'Pending'}`,
                          'Active trip details'
                        )
                      }
                    >
                      <Copy size={16} /> Copy Active Trip Details (#{activeTrip.id})
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Help & Support */}
            {activeTab === 'help' && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.6rem' }}>Help and Support</h2>
                <div className="info-list">
                  <div className="info-row">
                    <span className="info-key">Support Email</span>
                    <a href="mailto:support@buraqqdrive.com">support@buraqqdrive.com</a>
                  </div>
                  <div className="info-row">
                    <span className="info-key">Disputed Payments</span>
                    <span>Raise a dispute from Booking Details for admin review.</span>
                  </div>
                  <div className="info-row">
                    <span className="info-key">Driver Verification</span>
                    <span>Documents are reviewed privately by platform administrators.</span>
                  </div>
                </div>
              </div>
            )}

            {/* Privacy & Security */}
            {activeTab === 'privacy' && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.6rem' }}>Privacy and Security</h2>
                <ul className="booking-mode-points" style={{ marginTop: 0 }}>
                  <li>Your password is stored securely using salted cryptographic hashing.</li>
                  <li>All API routes enforce JWT authentication and strict role-based access control.</li>
                  <li>Driver contact details stay hidden until a booking is accepted.</li>
                  <li>Identity and driving licence documents are private to the driver and admins only.</li>
                  <li>Driver accounts can only be created by verified platform administrators.</li>
                </ul>
              </div>
            )}

            {/* Change Password */}
            {activeTab === 'password' && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>Change Password</h2>
                <form onSubmit={handleChangePassword} className="form-stack">
                  <div className="form-group">
                    <label className="form-label">Current Password</label>
                    <input type="password" className="form-input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">New Password</label>
                    <input type="password" className="form-input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Confirm New Password</label>
                    <input type="password" className="form-input" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    <KeyRound size={16} /> Update Password
                  </button>
                </form>
              </div>
            )}

            {/* Settings */}
            {activeTab === 'settings' && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: '0.75rem' }}>Account Settings</h2>
                <div className="info-list">
                  <div className="info-row">
                    <span className="info-key">Role</span>
                    <StatusBadge status={user?.role} />
                  </div>
                  <div className="info-row">
                    <span className="info-key">Account Status</span>
                    <StatusBadge status={user?.account_status} />
                  </div>
                  <div className="info-row">
                    <span className="info-key">Live Status Sync</span>
                    <span>Automatic (every 12s while active)</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
