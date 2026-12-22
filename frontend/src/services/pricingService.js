import api from './api';

export const pricingService = {
  async getCurrent() {
    const { data } = await api.get('/pricing/current');
    return data;
  },
  async getEstimate(hours) {
    const { data } = await api.get('/pricing/estimate', { params: { hours } });
    return data;
  },
};
