import api from './api';

export const ratingService = {
  async submit(payload) {
    const { data } = await api.post('/ratings/', payload);
    return data;
  },
  async getMyRatings() {
    const { data } = await api.get('/ratings/me');
    return data;
  },
  async report(ratingId, reason) {
    const { data } = await api.post(`/ratings/${ratingId}/report`, { reason });
    return data;
  },
};
