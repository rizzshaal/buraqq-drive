import api from './api';

export const bookingService = {
  async createBooking(payload) {
    const { data } = await api.post('/bookings/', payload);
    return data;
  },

  async getMyBookings(status = '') {
    const params = status ? { status } : {};
    const { data } = await api.get('/bookings/', { params });
    return data;
  },

  async getBookingById(bookingId) {
    const { data } = await api.get(`/bookings/${bookingId}`);
    return data;
  },

  async getInvoice(bookingId) {
    const { data } = await api.get(`/bookings/${bookingId}/invoice`);
    return data;
  },

  async confirmOdometer(bookingId) {
    const { data } = await api.post(`/bookings/${bookingId}/confirm-odometer`);
    return data;
  },

  async cancelBooking(bookingId) {
    const { data } = await api.put(`/bookings/${bookingId}/cancel`);
    return data;
  },
};
