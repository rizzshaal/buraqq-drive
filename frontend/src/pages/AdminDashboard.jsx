import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  History,
  IndianRupee,
  LayoutDashboard,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Loading from '../components/Loading';
import Modal from '../components/Modal';
import SecureImage from '../components/SecureImage';
import Sidebar from '../components/Sidebar';
import StatisticCard from '../components/StatisticCard';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import { adminService } from '../services/adminService';
import { mediaService } from '../services/mediaService';
import { formatCurrency, formatDateTime, formatStatusLabel } from '../utils/format';
import { getFriendlyVerificationLabel } from '../utils/statusCopy';

const SIDEBAR_ITEMS = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'bookings', label: 'Bookings', icon: CalendarCheck },
  { key: 'drivers', label: 'Drivers', icon: ShieldCheck },
  { key: 'users', label: 'Customers', icon: Users },
  { key: 'payments', label: 'Payments', icon: CreditCard },
  { key: 'pricing', label: 'Pricing & UPI', icon: IndianRupee },
  { key: 'analytics', label: 'Analytics', icon: BarChart3 },
  { key: 'history', label: 'Audit Logs', icon: History },
];

export default function AdminDashboard() {
  const { user: currentAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Overview
  const [stats, setStats] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [recentBookings, setRecentBookings] = useState([]);

  // Bookings
  const [bookings, setBookings] = useState([]);
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatus, setBookingStatus] = useState('');
  const [eligibleDrivers, setEligibleDrivers] = useState([]);
  const [selectedDriverMap, setSelectedDriverMap] = useState({});
  const [suggestionsModal, setSuggestionsModal] = useState(null);

  // Drivers + review modal
  const [drivers, setDrivers] = useState([]);
  const [driverSearch, setDriverSearch] = useState('');
  const [driverVerification, setDriverVerification] = useState('');
  const [driverDetailModal, setDriverDetailModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showCreateDriver, setShowCreateDriver] = useState(false);
  const [creatingDriver, setCreatingDriver] = useState(false);
  const [createDriverError, setCreateDriverError] = useState('');
  const [newDriverPhoto, setNewDriverPhoto] = useState(null);
  const [newDriverForm, setNewDriverForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    temporary_password: '',
    experience_years: '0',
    languages_spoken: '',
    service_areas: '',
  });

  // Customers / Users
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRole, setUserRole] = useState('customer');
  const [customerDetailModal, setCustomerDetailModal] = useState(null);

  // Pricing
  const [pricingForm, setPricingForm] = useState({
    minimum_hours: 2,
    minimum_charge: 300,
    additional_hourly_rate: 100,
    upi_id: 'buraqqdrive@upi',
  });
  const [pricingHistory, setPricingHistory] = useState([]);

  // Payments
  const [payments, setPayments] = useState([]);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [resolveNotesMap, setResolveNotesMap] = useState({});

  // Analytics & Ratings
  const [analytics, setAnalytics] = useState(null);
  const [ratingsList, setRatingsList] = useState([]);

  // History & Audit logs
  const [historyRows, setHistoryRows] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [historyBookingId, setHistoryBookingId] = useState('');

  const loadEligibleDrivers = useCallback(async () => {
    try {
      const data = await adminService.getDrivers({
        verification_status: 'approved',
        availability_status: 'available',
        per_page: 100,
      });
      setEligibleDrivers((data.drivers || []).filter((d) => d.user?.account_status === 'active'));
    } catch {
      setEligibleDrivers([]);
    }
  }, []);

  const loadTab = useCallback(async (tab = activeTab) => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'overview') {
        const data = await adminService.getDashboard();
        setStats(data.stats);
        setAlerts(data.alerts || []);
        setRecentBookings(data.recent_bookings || []);
      } else if (tab === 'bookings') {
        const [data] = await Promise.all([
          adminService.getBookings({
            page: 1,
            per_page: 20,
            status: bookingStatus || undefined,
            search: bookingSearch.trim() || undefined,
          }),
          loadEligibleDrivers(),
        ]);
        setBookings(data.bookings || []);
      } else if (tab === 'drivers') {
        const data = await adminService.getDrivers({
          page: 1,
          per_page: 20,
          verification_status: driverVerification || undefined,
          search: driverSearch.trim() || undefined,
        });
        setDrivers(data.drivers || []);
      } else if (tab === 'users') {
        const data = await adminService.getUsers({
          page: 1,
          per_page: 25,
          role: userRole || undefined,
          search: userSearch.trim() || undefined,
        });
        setUsers(data.users || []);
      } else if (tab === 'pricing') {
        const data = await adminService.getPricing();
        if (data.active) {
          setPricingForm({
            minimum_hours: data.active.minimum_hours,
            minimum_charge: data.active.minimum_charge,
            additional_hourly_rate: data.active.additional_hourly_rate,
            upi_id: data.active.upi_id,
          });
        }
        setPricingHistory(data.history || []);
      } else if (tab === 'payments') {
        const data = await adminService.getPayments({
          page: 1,
          per_page: 25,
          payment_status: paymentStatusFilter || undefined,
        });
        setPayments(data.payments || []);
      } else if (tab === 'analytics') {
        const [anaData, ratData] = await Promise.all([
          adminService.getAnalytics(),
          adminService.getRatings(false),
        ]);
        setAnalytics(anaData);
        setRatingsList(ratData.ratings || []);
      } else if (tab === 'history') {
        const [histData, auditData] = await Promise.all([
          adminService.getBookingHistory({
            page: 1,
            per_page: 25,
            booking_id: historyBookingId.trim() || undefined,
          }),
          adminService.getAuditLogs({ page: 1, per_page: 25 }),
        ]);
        setHistoryRows(histData.history || []);
        setAuditLogs(auditData.logs || []);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load admin data.'));
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    bookingStatus,
    bookingSearch,
    driverVerification,
    driverSearch,
    userRole,
    userSearch,
    paymentStatusFilter,
    historyBookingId,
    loadEligibleDrivers,
  ]);

  useEffect(() => {
    setNotice('');
    setSuggestionsModal(null);
    loadTab(activeTab);
  }, [activeTab, loadTab]);

  const openDriverDetail = async (driverProfileId) => {
    setError('');
    setRejectReason('');
    try {
      const data = await adminService.getDriverDetail(driverProfileId);
      setDriverDetailModal(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load driver profile.'));
    }
  };

  const openCustomerDetail = async (customerId) => {
    setError('');
    try {
      const data = await adminService.getCustomerDetail(customerId);
      setCustomerDetailModal(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load customer profile.'));
    }
  };

  const handleCreateDriver = async (e) => {
    e.preventDefault();
    setCreateDriverError('');
    setNotice('');
    setCreatingDriver(true);
    try {
      const res = await adminService.createDriver({
        full_name: newDriverForm.full_name.trim(),
        email: newDriverForm.email.trim(),
        phone: newDriverForm.phone.trim(),
        temporary_password: newDriverForm.temporary_password,
        experience_years: Number(newDriverForm.experience_years || 0),
        languages_spoken: newDriverForm.languages_spoken.trim() || undefined,
        service_areas: newDriverForm.service_areas.trim() || undefined,
      });
      if (newDriverPhoto && res.driver?.id) {
        try {
          await mediaService.upload(newDriverPhoto, 'driver_doc', res.driver.id, 'profile_photo');
        } catch {
          // Account created; photo can be uploaded later from driver profile
        }
      }
      setNotice(res.message || 'Driver account created.');
      setShowCreateDriver(false);
      setNewDriverPhoto(null);
      setNewDriverForm({
        full_name: '',
        email: '',
        phone: '',
        temporary_password: '',
        experience_years: '0',
        languages_spoken: '',
        service_areas: '',
      });
      await loadTab('drivers');
    } catch (err) {
      setCreateDriverError(getApiErrorMessage(err, 'Could not create driver account.'));
    } finally {
      setCreatingDriver(false);
    }
  };

  const handleVerifyDriver = async (driverProfileId, nextStatus, reason = '') => {
    setError('');
    setNotice('');
    try {
      await adminService.updateDriverVerification(driverProfileId, {
        verification_status: nextStatus,
        rejection_reason: reason.trim() || undefined,
      });
      setNotice(`Driver verification set to "${getFriendlyVerificationLabel(nextStatus)}".`);
      setDriverDetailModal(null);
      await loadTab('drivers');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update driver verification.'));
    }
  };

  const handleUserToggle = async (targetUser) => {
    const nextStatus = targetUser.account_status === 'active' ? 'inactive' : 'active';
    setError('');
    setNotice('');
    try {
      await adminService.updateUserStatus(targetUser.id, nextStatus);
      setNotice(`${targetUser.full_name} is now "${nextStatus}".`);
      setDriverDetailModal(null);
      await loadTab(activeTab);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update account status.'));
    }
  };

  const handleAssign = async (bookingId, driverUserId) => {
    const chosen = driverUserId || selectedDriverMap[bookingId];
    if (!chosen) {
      setError('Select an eligible driver first.');
      return;
    }
    setError('');
    setNotice('');
    try {
      await adminService.assignDriver(bookingId, Number(chosen));
      setNotice(`Driver assigned to Booking #${bookingId}.`);
      setSuggestionsModal(null);
      await loadTab('bookings');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not assign driver.'));
    }
  };

  const handleShowSuggestions = async (bookingId) => {
    setError('');
    try {
      const data = await adminService.getDriverSuggestions(bookingId);
      setSuggestionsModal({ bookingId, suggestions: data.suggestions || [] });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load suggestions.'));
    }
  };

  const handleCancelBooking = async (bookingId) => {
    if (!window.confirm(`Cancel Booking #${bookingId}?`)) return;
    setError('');
    try {
      await adminService.cancelBooking(bookingId);
      setNotice(`Booking #${bookingId} cancelled.`);
      await loadTab('bookings');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not cancel booking.'));
    }
  };

  const handlePricingSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const data = await adminService.updatePricing({
        minimum_hours: Number(pricingForm.minimum_hours),
        minimum_charge: Number(pricingForm.minimum_charge),
        additional_hourly_rate: Number(pricingForm.additional_hourly_rate),
        upi_id: pricingForm.upi_id.trim(),
      });
      setNotice(data.message);
      await loadTab('pricing');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update pricing.'));
    }
  };

  const handleResolvePayment = async (paymentId, status) => {
    const notes = (resolveNotesMap[paymentId] || '').trim() || `Resolved as ${status} by administrator.`;
    setError('');
    setNotice('');
    try {
      const data = await adminService.resolvePayment(paymentId, {
        payment_status: status,
        resolution_notes: notes,
      });
      setNotice(data.message);
      await loadTab('payments');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not resolve payment.'));
    }
  };

  return (
    <div className="container">
      <div className="dashboard-layout">
        <Sidebar title="Admin" items={SIDEBAR_ITEMS} activeKey={activeTab} onSelect={setActiveTab} />

        <main style={{ minWidth: 0 }}>
          <div className="page-header">
            <div>
              <h1 className="page-title" style={{ fontSize: '1.45rem' }}>
                {SIDEBAR_ITEMS.find((i) => i.key === activeTab)?.label}
              </h1>
              <p className="page-subtitle">Buraqq Drive operations console.</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => loadTab(activeTab)}>
              <RefreshCw size={15} /> Refresh
            </button>
          </div>

          {error && <div className="alert alert-error"><AlertCircle size={18} /><span>{error}</span></div>}
          {notice && <div className="alert alert-success"><CheckCircle2 size={18} /><span>{notice}</span></div>}

          {loading ? (
            <div className="card"><Loading message="Loading..." /></div>
          ) : (
            <>
              {/* SIMPLIFIED OVERVIEW: EXACTLY 5 CORE CARDS + ALERTS + RECENT BOOKINGS */}
              {activeTab === 'overview' && stats && (
                <>
                  <div className="stats-grid-5">
                    <StatisticCard label="Total Bookings" value={stats.total_bookings} accent />
                    <StatisticCard label="Active Trips" value={stats.active_trips} />
                    <StatisticCard label="Total Revenue" value={formatCurrency(stats.total_revenue)} />
                    <StatisticCard label="Pending Payments" value={formatCurrency(stats.outstanding_payments)} />
                    <StatisticCard label="Available Drivers" value={stats.available_verified_drivers} />
                  </div>

                  {alerts.length > 0 && (
                    <div className="alerts-strip">
                      {alerts.map((a, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="alert-row-btn"
                          onClick={() => setActiveTab(a.action_tab)}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                            <AlertCircle size={16} />
                            {a.title}
                          </span>
                          <ChevronRight size={16} />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="card">
                    <div className="card-header">
                      <h2 className="card-title">Recent Bookings</h2>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActiveTab('bookings')}>
                        View All
                      </button>
                    </div>
                    {recentBookings.length === 0 ? (
                      <div className="empty-state">No bookings yet.</div>
                    ) : (
                      <>
                        {/* Desktop Table */}
                        <div className="desktop-only table-wrap">
                          <table className="data-table">
                            <thead><tr><th>ID</th><th>Customer</th><th>Route</th><th>Fare</th><th>Status</th></tr></thead>
                            <tbody>
                              {recentBookings.map((b) => (
                                <tr key={b.id}>
                                  <td><Link to={`/bookings/${b.id}`} className="auth-link">#{b.id}</Link></td>
                                  <td>{b.customer?.full_name}</td>
                                  <td>{b.pickup_location} → {b.destination}</td>
                                  <td>{formatCurrency(b.final_fare ?? b.estimated_fare)}</td>
                                  <td><StatusBadge status={b.status} /></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {/* Mobile Cards */}
                        <div className="mobile-only">
                          {recentBookings.map((b) => (
                            <Link key={b.id} to={`/bookings/${b.id}`} className="booking-card" style={{ display: 'block' }}>
                              <div className="booking-card-top">
                                <span className="booking-id">#{b.id} · {b.customer?.full_name}</span>
                                <StatusBadge status={b.status} />
                              </div>
                              <div style={{ fontSize: '0.88rem', marginBottom: 4 }}>
                                {b.pickup_location} → {b.destination}
                              </div>
                              <div className="form-hint">{formatCurrency(b.final_fare ?? b.estimated_fare)}</div>
                            </Link>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </>
              )}

              {/* BOOKINGS */}
              {activeTab === 'bookings' && (
                <div className="card">
                  <div className="table-toolbar">
                    <div className="toolbar-group">
                      <input type="text" className="form-input" style={{ width: 220 }} placeholder="Search route/customer..." value={bookingSearch} onChange={(e) => setBookingSearch(e.target.value)} />
                      <select className="form-select" style={{ width: 165 }} value={bookingStatus} onChange={(e) => setBookingStatus(e.target.value)}>
                        <option value="">All Statuses</option>
                        <option value="pending">Pending</option>
                        <option value="assigned">Assigned</option>
                        <option value="accepted">Accepted</option>
                        <option value="arrived">Arrived</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>

                  {suggestionsModal && (
                    <div className="action-panel" style={{ marginBottom: '1rem' }}>
                      <div className="card-header" style={{ marginBottom: '0.6rem' }}>
                        <h3 className="card-title">Suggested Drivers (#{suggestionsModal.bookingId})</h3>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSuggestionsModal(null)}>Close</button>
                      </div>
                      {suggestionsModal.suggestions.length === 0 ? (
                        <p className="form-hint">No verified available drivers right now.</p>
                      ) : (
                        <div className="booking-list">
                          {suggestionsModal.suggestions.map((s) => (
                            <div key={s.user_id} className="info-row" style={{ alignItems: 'center' }}>
                              <span>{s.full_name} · Rating {s.average_rating ?? 'New'} · Score {s.match_score}</span>
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => handleAssign(suggestionsModal.bookingId, s.user_id)}>Assign</button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="table-wrap">
                    <table className="data-table">
                      <thead><tr><th>ID</th><th>Customer &amp; Route</th><th>Fare</th><th>Status</th><th>Assign</th><th>Actions</th></tr></thead>
                      <tbody>
                        {bookings.map((b) => {
                          const canAssign = ['pending', 'assigned', 'accepted', 'arrived', 'rejected'].includes(b.status);
                          return (
                            <tr key={b.id}>
                              <td><Link to={`/bookings/${b.id}`} className="auth-link">#{b.id}</Link></td>
                              <td>
                                <div style={{ fontWeight: 600 }}>{b.customer?.full_name}</div>
                                <div className="form-hint">{b.pickup_location} → {b.destination}</div>
                              </td>
                              <td>{formatCurrency(b.final_fare ?? b.estimated_fare)}</td>
                              <td><StatusBadge status={b.status} />{b.driver && <div className="form-hint">{b.driver.full_name}</div>}</td>
                              <td>
                                {canAssign ? (
                                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                    <select className="form-select" style={{ minWidth: 130, padding: '0.35rem 0.5rem', fontSize: '0.8rem' }} value={selectedDriverMap[b.id] || ''} onChange={(e) => setSelectedDriverMap((p) => ({ ...p, [b.id]: e.target.value }))}>
                                      <option value="">Select...</option>
                                      {eligibleDrivers.map((d) => <option key={d.user_id} value={d.user_id}>{d.user.full_name}</option>)}
                                    </select>
                                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleAssign(b.id)}>Assign</button>
                                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleShowSuggestions(b.id)}>Suggest</button>
                                  </div>
                                ) : <span className="form-hint">Locked</span>}
                              </td>
                              <td>
                                <div style={{ display: 'flex', gap: '0.35rem' }}>
                                  <Link to={`/bookings/${b.id}`} className="btn btn-secondary btn-sm">Details</Link>
                                  {canAssign && <button type="button" className="btn btn-danger btn-sm" onClick={() => handleCancelBooking(b.id)}>Cancel</button>}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* DRIVERS MANAGEMENT */}
              {activeTab === 'drivers' && (
                <div className="card">
                  <div className="table-toolbar">
                    <div className="toolbar-group">
                      <input type="text" className="form-input" style={{ width: 220 }} placeholder="Search driver or licence..." value={driverSearch} onChange={(e) => setDriverSearch(e.target.value)} />
                      <select className="form-select" style={{ width: 185 }} value={driverVerification} onChange={(e) => setDriverVerification(e.target.value)}>
                        <option value="">All Verifications</option>
                        <option value="pending">Pending Review</option>
                        <option value="approved">Verified</option>
                        <option value="resubmission_required">Resubmission Required</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => { setCreateDriverError(''); setShowCreateDriver(true); }}
                    >
                      <Plus size={15} /> Create Driver
                    </button>
                  </div>
                  <div className="booking-list">
                    {drivers.map((d) => (
                      <div key={d.id} className="booking-card">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div className="driver-avatar-circle">{(d.user?.full_name || 'D')[0]}</div>
                            <div>
                              <div style={{ fontWeight: 600 }}>{d.user?.full_name}</div>
                              <div className="form-hint">{d.user?.phone} · {d.completed_trips} trips · Rating {d.average_rating ?? '—'}</div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                            <StatusBadge status={d.availability_status} />
                            <StatusBadge status={d.verification_status} />
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => openDriverDetail(d.id)}>Review Profile</button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* CUSTOMERS / USERS */}
              {activeTab === 'users' && (
                <div className="card">
                  <div className="table-toolbar">
                    <div className="toolbar-group">
                      <input type="text" className="form-input" style={{ width: 220 }} placeholder="Search name/email/phone..." value={userSearch} onChange={(e) => setUserSearch(e.target.value)} />
                      <select className="form-select" style={{ width: 140 }} value={userRole} onChange={(e) => setUserRole(e.target.value)}>
                        <option value="customer">Customers</option>
                        <option value="driver">Drivers</option>
                        <option value="admin">Admins</option>
                        <option value="">All Roles</option>
                      </select>
                    </div>
                  </div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Name</th><th>Contact</th><th>Role</th><th>Rating</th><th>Status</th><th>Action</th></tr></thead>
                      <tbody>
                        {users.map((u) => (
                          <tr key={u.id}>
                            <td style={{ fontWeight: 600 }}>{u.full_name}</td>
                            <td><div>{u.email}</div><div className="form-hint">{u.phone}</div></td>
                            <td style={{ textTransform: 'capitalize' }}>{u.role}</td>
                            <td>{u.average_rating ?? '—'}</td>
                            <td><StatusBadge status={u.account_status} /></td>
                            <td>
                              {u.id === currentAdmin?.id ? (
                                <span className="form-hint">You</span>
                              ) : (
                                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                  {u.role === 'customer' && (
                                    <button type="button" className="btn btn-primary btn-sm" onClick={() => openCustomerDetail(u.id)}>View</button>
                                  )}
                                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleUserToggle(u)}>
                                    {u.account_status === 'active' ? 'Suspend' : 'Reactivate'}
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* PAYMENTS */}
              {activeTab === 'payments' && (
                <div className="card">
                  <div className="table-toolbar">
                    <select className="form-select" style={{ width: 200 }} value={paymentStatusFilter} onChange={(e) => setPaymentStatusFilter(e.target.value)}>
                      <option value="">All Payment Statuses</option>
                      <option value="unpaid">Unpaid</option>
                      <option value="customer_confirmed">Customer Confirmed</option>
                      <option value="driver_confirmed">Driver Confirmed</option>
                      <option value="paid">Paid</option>
                      <option value="disputed">Disputed</option>
                    </select>
                  </div>
                  {payments.length === 0 ? <div className="empty-state">No payment records.</div> : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead><tr><th>Booking</th><th>Parties</th><th>Amount</th><th>Status</th><th>Resolve</th></tr></thead>
                        <tbody>
                          {payments.map((p) => (
                            <tr key={p.id}>
                              <td><Link to={`/bookings/${p.booking_id}`} className="auth-link">#{p.booking_id}</Link></td>
                              <td><div>{p.customer_name}</div><div className="form-hint">{p.driver_name || '—'}</div></td>
                              <td><strong>{formatCurrency(p.amount)}</strong> <span className="form-hint">{(p.payment_method || '').toUpperCase()}</span></td>
                              <td><StatusBadge status={p.payment_status} /></td>
                              <td>
                                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                  <input type="text" className="form-input" style={{ width: 140, padding: '0.3rem 0.5rem', fontSize: '0.78rem' }} placeholder="Note..." value={resolveNotesMap[p.id] || ''} onChange={(e) => setResolveNotesMap((m) => ({ ...m, [p.id]: e.target.value }))} />
                                  <button type="button" className="btn btn-success btn-sm" onClick={() => handleResolvePayment(p.id, 'paid')}>Paid</button>
                                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleResolvePayment(p.id, 'unpaid')}>Unpaid</button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* PRICING & UPI */}
              {activeTab === 'pricing' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>Hourly Pricing &amp; Business UPI</h2>
                    <form onSubmit={handlePricingSubmit} className="form-stack">
                      <div className="form-row-2">
                        <div className="form-group"><label className="form-label">Minimum Hours</label><input type="number" min="1" max="24" className="form-input" value={pricingForm.minimum_hours} onChange={(e) => setPricingForm((p) => ({ ...p, minimum_hours: e.target.value }))} required /></div>
                        <div className="form-group"><label className="form-label">Minimum Charge (₹)</label><input type="number" min="0" className="form-input" value={pricingForm.minimum_charge} onChange={(e) => setPricingForm((p) => ({ ...p, minimum_charge: e.target.value }))} required /></div>
                      </div>
                      <div className="form-row-2">
                        <div className="form-group"><label className="form-label">Additional Hourly Rate (₹)</label><input type="number" min="0" className="form-input" value={pricingForm.additional_hourly_rate} onChange={(e) => setPricingForm((p) => ({ ...p, additional_hourly_rate: e.target.value }))} required /></div>
                        <div className="form-group"><label className="form-label">Business UPI ID</label><input type="text" className="form-input mono" value={pricingForm.upi_id} onChange={(e) => setPricingForm((p) => ({ ...p, upi_id: e.target.value }))} required /></div>
                      </div>
                      <button type="submit" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }}>Save Pricing</button>
                    </form>
                  </div>
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>History</h2>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead><tr><th>Ver</th><th>Min</th><th>Extra/hr</th><th>UPI</th><th>Status</th></tr></thead>
                        <tbody>
                          {pricingHistory.map((p) => (
                            <tr key={p.id}><td>v{p.id}</td><td>{p.minimum_hours}h / {formatCurrency(p.minimum_charge)}</td><td>{formatCurrency(p.additional_hourly_rate)}</td><td className="mono">{p.upi_id}</td><td><StatusBadge status={p.is_active ? 'active' : 'offline'} /></td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ANALYTICS */}
              {activeTab === 'analytics' && analytics && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div className="stats-grid-5">
                    <StatisticCard label="Paid Revenue" value={formatCurrency(analytics.summary.total_paid_revenue)} />
                    <StatisticCard label="Total Distance" value={`${analytics.summary.total_distance_km} km`} />
                    <StatisticCard label="Instant / Scheduled" value={`${analytics.summary.instant_bookings} / ${analytics.summary.scheduled_bookings}`} />
                    <StatisticCard label="Favourite Requests" value={analytics.summary.favourite_requests} />
                    <StatisticCard label="Acceptance Rate" value={`${analytics.summary.driver_acceptance_rate}%`} />
                  </div>
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>Driver Performance</h2>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead><tr><th>Driver</th><th>Trips</th><th>KM</th><th>Rating</th></tr></thead>
                        <tbody>
                          {analytics.driver_performance.map((d) => (
                            <tr key={d.driver_name}><td>{d.driver_name}</td><td>{d.completed_trips}</td><td>{d.total_km}</td><td>{d.average_rating ?? '—'}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>Reviews</h2>
                    {ratingsList.length === 0 ? <div className="empty-state">No reviews yet.</div> : (
                      <div className="booking-list">
                        {ratingsList.map((r) => (
                          <div key={r.id} className="info-row"><span><strong>#{r.booking_id}</strong> {r.reviewer_name} → {r.reviewee_name}: {r.review || '—'}</span><strong>{r.overall_rating}/5</strong></div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* AUDIT LOGS */}
              {activeTab === 'history' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div className="card">
                    <div className="table-toolbar">
                      <h2 className="card-title">Booking Status History</h2>
                      <input type="number" className="form-input" style={{ width: 160 }} placeholder="Booking ID" value={historyBookingId} onChange={(e) => setHistoryBookingId(e.target.value)} />
                    </div>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead><tr><th>Booking</th><th>Transition</th><th>By</th><th>Time</th></tr></thead>
                        <tbody>
                          {historyRows.map((h) => (
                            <tr key={h.id}><td>#{h.booking_id}</td><td>{formatStatusLabel(h.previous_status || 'created')} → {formatStatusLabel(h.new_status)}</td><td>{h.changed_by_name}</td><td>{formatDateTime(h.created_at)}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="card">
                    <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>Admin Audit Log</h2>
                    {auditLogs.length === 0 ? <div className="empty-state">No admin actions yet.</div> : (
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead><tr><th>Admin</th><th>Action</th><th>Details</th><th>Time</th></tr></thead>
                          <tbody>
                            {auditLogs.map((a) => (
                              <tr key={a.id}><td>{a.admin_name}</td><td className="mono">{a.action}</td><td>{a.details || '—'}</td><td>{formatDateTime(a.created_at)}</td></tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Driver Review Modal with Private Documents & Controls */}
      <Modal
        open={Boolean(driverDetailModal)}
        title={driverDetailModal ? `Driver Review: ${driverDetailModal.driver.user?.full_name}` : ''}
        onClose={() => setDriverDetailModal(null)}
        maxWidth={740}
      >
        {driverDetailModal && (
          <div className="form-stack">
            <div className="info-list">
              <div className="info-row"><span className="info-key">Status</span><StatusBadge status={driverDetailModal.driver.verification_status} /></div>
              <div className="info-row"><span className="info-key">Phone</span><span>{driverDetailModal.driver.user?.phone}</span></div>
              <div className="info-row"><span className="info-key">Email</span><span>{driverDetailModal.driver.user?.email}</span></div>
              <div className="info-row"><span className="info-key">Address</span><span>{driverDetailModal.driver.address || 'Not provided'}</span></div>
              <div className="info-row"><span className="info-key">Licence</span><span className="mono">{driverDetailModal.driver.license_number}</span></div>
              <div className="info-row"><span className="info-key">Expiry Date</span><span>{driverDetailModal.driver.license_expiry_date || 'Not provided'}</span></div>
              <div className="info-row"><span className="info-key">Trips / Rating</span><span>{driverDetailModal.driver.completed_trips} completed · {driverDetailModal.driver.average_rating ?? '—'}</span></div>
            </div>

            <div>
              <h3 className="card-title" style={{ marginBottom: '0.65rem' }}>Uploaded Verification Documents</h3>
              {driverDetailModal.documents.length === 0 ? (
                <p className="form-hint">No verification photos uploaded yet.</p>
              ) : (
                <div className="uploader-grid">
                  {driverDetailModal.documents.map((doc) => (
                    <div key={doc.id} className="uploader-card">
                      <span className="uploader-label">{formatStatusLabel(doc.category)}</span>
                      <SecureImage mediaId={doc.id} alt={doc.category} className="uploader-preview" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Reason / Note (required for Reject or Resubmission)</label>
              <input type="text" className="form-input" placeholder="e.g. Licence image blurry, please re-upload..." value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-success btn-sm" onClick={() => handleVerifyDriver(driverDetailModal.driver.id, 'approved')}>Approve</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleVerifyDriver(driverDetailModal.driver.id, 'resubmission_required', rejectReason)}>Request Resubmission</button>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => handleVerifyDriver(driverDetailModal.driver.id, 'rejected', rejectReason)}>Reject</button>
              {driverDetailModal.driver.user && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleUserToggle(driverDetailModal.driver.user)}>
                  {driverDetailModal.driver.user.account_status === 'active' ? 'Suspend Account' : 'Reactivate Account'}
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
      {/* Admin-Only Create Driver Modal */}
      <Modal
        open={showCreateDriver}
        title="Create New Driver Account"
        onClose={() => setShowCreateDriver(false)}
        maxWidth={560}
      >
        <form onSubmit={handleCreateDriver} className="form-stack">
          <p className="form-hint">
            New driver accounts start as <strong>Pending</strong> verification. The driver can log in with the temporary password and complete their verification documents.
          </p>
          {createDriverError && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={18} />
              <span>{createDriverError}</span>
            </div>
          )}
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input type="text" className="form-input" placeholder="e.g. Rahul Nair" value={newDriverForm.full_name} onChange={(e) => setNewDriverForm((f) => ({ ...f, full_name: e.target.value }))} required />
          </div>
          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input type="email" className="form-input" placeholder="driver@buraqqdrive.com" value={newDriverForm.email} onChange={(e) => setNewDriverForm((f) => ({ ...f, email: e.target.value }))} required />
            </div>
            <div className="form-group">
              <label className="form-label">Phone Number</label>
              <input type="tel" className="form-input" placeholder="+91 9876543210" value={newDriverForm.phone} onChange={(e) => setNewDriverForm((f) => ({ ...f, phone: e.target.value }))} required />
            </div>
          </div>
          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label">Temporary Password</label>
              <input type="password" className="form-input" placeholder="Min 8 chars, letters & numbers" value={newDriverForm.temporary_password} onChange={(e) => setNewDriverForm((f) => ({ ...f, temporary_password: e.target.value }))} required minLength={8} />
            </div>
            <div className="form-group">
              <label className="form-label">Driving Experience (years)</label>
              <input type="number" min="0" max="80" className="form-input" value={newDriverForm.experience_years} onChange={(e) => setNewDriverForm((f) => ({ ...f, experience_years: e.target.value }))} required />
            </div>
          </div>
          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label">Languages Spoken</label>
              <input type="text" className="form-input" placeholder="English, Hindi, Malayalam" value={newDriverForm.languages_spoken} onChange={(e) => setNewDriverForm((f) => ({ ...f, languages_spoken: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Service Areas</label>
              <input type="text" className="form-input" placeholder="Kochi, Airport, Kakkanad" value={newDriverForm.service_areas} onChange={(e) => setNewDriverForm((f) => ({ ...f, service_areas: e.target.value }))} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Profile Photograph (Optional)</label>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="form-input" onChange={(e) => setNewDriverPhoto(e.target.files?.[0] || null)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreateDriver(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={creatingDriver}>
              {creatingDriver ? 'Creating...' : 'Create Driver Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer Detail Modal */}
      <Modal
        open={Boolean(customerDetailModal)}
        title={customerDetailModal ? `Customer Profile: ${customerDetailModal.customer.full_name}` : ''}
        onClose={() => setCustomerDetailModal(null)}
        maxWidth={700}
      >
        {customerDetailModal && (
          <div className="form-stack">
            <div className="info-list">
              <div className="info-row"><span className="info-key">Email</span><span>{customerDetailModal.customer.email}</span></div>
              <div className="info-row"><span className="info-key">Phone</span><span>{customerDetailModal.customer.phone}</span></div>
              <div className="info-row"><span className="info-key">Address</span><span>{customerDetailModal.customer.address || 'Not provided'}</span></div>
              <div className="info-row"><span className="info-key">Status</span><StatusBadge status={customerDetailModal.customer.account_status} /></div>
              <div className="info-row"><span className="info-key">Trips / Rating</span><span>{customerDetailModal.customer.completed_trips} completed · {customerDetailModal.customer.average_rating ?? '—'}</span></div>
            </div>
            <div>
              <h3 className="card-title" style={{ marginBottom: '0.5rem' }}>Registered Vehicles ({customerDetailModal.vehicles.length})</h3>
              {customerDetailModal.vehicles.length === 0 ? <p className="form-hint">No vehicles registered.</p> : (
                <div className="info-list">
                  {customerDetailModal.vehicles.map((v) => (
                    <div key={v.id} className="info-row"><span>{v.manufacturer} {v.model} ({v.colour}, {v.transmission_type})</span><span className="mono">{v.registration_number}</span></div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h3 className="card-title" style={{ marginBottom: '0.5rem' }}>Recent Bookings ({customerDetailModal.bookings.length})</h3>
              {customerDetailModal.bookings.slice(0, 6).map((b) => (
                <div key={b.id} className="info-row"><span><Link to={`/bookings/${b.id}`} className="auth-link">#{b.id}</Link> {b.pickup_location} → {b.destination}</span><StatusBadge status={b.status} /></div>
              ))}
            </div>
            <button type="button" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => handleUserToggle(customerDetailModal.customer)}>
              {customerDetailModal.customer.account_status === 'active' ? 'Suspend Account' : 'Reactivate Account'}
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
