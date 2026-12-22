import api from './api';

export const adminService = {
  async getDashboard() {
    const { data } = await api.get('/admin/dashboard');
    return data;
  },

  async getUsers(params = {}) {
    const { data } = await api.get('/admin/users', { params });
    return data;
  },

  async updateUserStatus(userId, account_status) {
    const { data } = await api.put(`/admin/users/${userId}/status`, { account_status });
    return data;
  },

  async getDrivers(params = {}) {
    const { data } = await api.get('/admin/drivers', { params });
    return data;
  },

  async getCustomerDetail(customerId) {
    const { data } = await api.get(`/admin/customers/${customerId}`);
    return data;
  },

  async createDriver(payload) {
    const { data } = await api.post('/admin/drivers', payload);
    return data;
  },

  async getDriverDetail(driverProfileId) {
    const { data } = await api.get(`/admin/drivers/${driverProfileId}`);
    return data;
  },

  async updateDriverVerification(driverProfileId, payloadOrStatus) {
    const body =
      typeof payloadOrStatus === 'string'
        ? { verification_status: payloadOrStatus }
        : payloadOrStatus;
    const { data } = await api.put(`/admin/drivers/${driverProfileId}/verification`, body);
    return data;
  },

  async getBookings(params = {}) {
    const { data } = await api.get('/admin/bookings', { params });
    return data;
  },

  async assignDriver(bookingId, driver_id) {
    const { data } = await api.put(`/admin/bookings/${bookingId}/assign`, { driver_id });
    return data;
  },

  async cancelBooking(bookingId) {
    const { data } = await api.put(`/admin/bookings/${bookingId}/cancel`);
    return data;
  },

  async getBookingHistory(params = {}) {
    const { data } = await api.get('/admin/bookings/history', { params });
    return data;
  },

  async getDriverSuggestions(bookingId) {
    const { data } = await api.get(`/admin/drivers/suggestions/${bookingId}`);
    return data;
  },

  async getPricing() {
    const { data } = await api.get('/admin/pricing');
    return data;
  },

  async updatePricing(payload) {
    const { data } = await api.put('/admin/pricing', payload);
    return data;
  },

  async getPayments(params = {}) {
    const { data } = await api.get('/admin/payments', { params });
    return data;
  },

  async resolvePayment(paymentId, payload) {
    const { data } = await api.put(`/admin/payments/${paymentId}/resolve`, payload);
    return data;
  },

  async getAnalytics() {
    const { data } = await api.get('/admin/analytics');
    return data;
  },

  async getRatings(reported = false) {
    const { data } = await api.get('/admin/ratings', { params: { reported } });
    return data;
  },

  async getAuditLogs(params = {}) {
    const { data } = await api.get('/admin/audit-logs', { params });
    return data;
  },
};
