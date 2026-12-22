import api from './api';

export const favouriteService = {
  async list() {
    const { data } = await api.get('/favourites/');
    return data;
  },
  async getEligibleDrivers() {
    const { data } = await api.get('/favourites/eligible-drivers');
    return data;
  },
  async add(driverId) {
    const { data } = await api.post('/favourites/', { driver_id: driverId });
    return data;
  },
  async remove(driverId) {
    const { data } = await api.delete(`/favourites/${driverId}`);
    return data;
  },
};
