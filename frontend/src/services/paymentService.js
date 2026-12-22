import api from './api';

export const paymentService = {
  async customerConfirm(bookingId, payload) {
    const { data } = await api.post(`/payments/${bookingId}/customer-confirm`, payload);
    return data;
  },
  async driverVerify(bookingId, payload) {
    const { data } = await api.post(`/payments/${bookingId}/driver-verify`, payload);
    return data;
  },
  async dispute(bookingId, reason) {
    const { data } = await api.post(`/payments/${bookingId}/dispute`, { reason });
    return data;
  },
};
