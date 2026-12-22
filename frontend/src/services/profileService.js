import api from './api';

export const profileService = {
  async getPublicDriver(driverId) {
    const { data } = await api.get(`/profiles/drivers/${driverId}`);
    return data;
  },
  async getLimitedCustomer(customerId) {
    const { data } = await api.get(`/profiles/customers/${customerId}`);
    return data;
  },
};
