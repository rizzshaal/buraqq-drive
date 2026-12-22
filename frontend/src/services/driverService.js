import api from './api';

export const driverService = {
  async getProfile() {
    const { data } = await api.get('/driver/profile');
    return data;
  },

  async updateProfile(payload) {
    const { data } = await api.put('/driver/profile', payload);
    return data;
  },

  async updateAvailability(availability_status) {
    const { data } = await api.put('/driver/availability', { availability_status });
    return data;
  },

  async getBookings(status = '') {
    const params = status ? { status } : {};
    const { data } = await api.get('/driver/bookings', { params });
    return data;
  },

  async getOpenBookings() {
    const { data } = await api.get('/driver/open-bookings');
    return data;
  },

  async claimBooking(bookingId) {
    const { data } = await api.post(`/driver/bookings/${bookingId}/claim`);
    return data;
  },

  async rejectOpenRequest(bookingId) {
    const { data } = await api.post(`/driver/bookings/${bookingId}/reject-request`);
    return data;
  },

  async markArrived(bookingId) {
    const { data } = await api.post(`/driver/bookings/${bookingId}/arrive`);
    return data;
  },

  async startTrip(bookingId, payload) {
    const { data } = await api.post(`/driver/bookings/${bookingId}/start`, payload);
    return data;
  },

  async completeTrip(bookingId, payload) {
    const { data } = await api.post(`/driver/bookings/${bookingId}/complete`, payload);
    return data;
  },

  async getEarnings() {
    const { data } = await api.get('/driver/earnings');
    return data;
  },

  async getCustomers() {
    const { data } = await api.get('/driver/customers');
    return data;
  },

  async submitVerification(payload) {
    const { data } = await api.put('/driver/verification', payload);
    return data;
  },

  async updateBookingStatus(bookingId, status) {
    const { data } = await api.put(`/driver/bookings/${bookingId}/status`, { status });
    return data;
  },
};
